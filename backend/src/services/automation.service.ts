import { Page } from 'playwright';
import { db } from '../database/db';
import { logToDb } from '../utils/logger';
import { browserService } from './browser.service';
import { aiService } from './ai.service';
import { linkedinProvider } from '../automation/providers/linkedin.provider';
import { indeedProvider } from '../automation/providers/indeed.provider';
import { greenhouseProvider } from '../automation/providers/greenhouse.provider';
import { leverProvider } from '../automation/providers/lever.provider';
import { ashbyProvider } from '../automation/providers/ashby.provider';
import { JobData, ApplicationResult } from '../automation/base.provider';
import fs from 'fs';
import path from 'path';

export class AutomationService {
  private isRunning = false;
  private shouldStop = false;

  get isActive() {
    return this.isRunning;
  }

  /**
   * Helper to fetch configurations.
   */
  private async getSetting(key: string, defaultValue: string): Promise<string> {
    const row = await db.get(`SELECT value FROM settings WHERE key = ?`, [key]);
    return row ? row.value : defaultValue;
  }

  /**
   * Stop the active loop.
   */
  async stop(): Promise<void> {
    if (this.isRunning) {
      this.shouldStop = true;
      await logToDb('info', 'Automation: Stop requested by user. Terminating loop after current job...');
    }
  }

  /**
   * Main orchestrator loop.
   */
  async run(): Promise<void> {
    if (this.isRunning) {
      await logToDb('warn', 'Automation: Scraper loop is already running');
      return;
    }

    this.isRunning = true;
    this.shouldStop = false;

    await logToDb('info', 'Automation: Starting job application automation run');

    try {
      // 1. Load Settings
      const autoSubmit = (await this.getSetting('auto_submit', 'false')) === 'true';
      const maxAppsPerDay = parseInt(await this.getSetting('max_applications_per_day', '10'), 10);
      const minMatchScore = parseInt(await this.getSetting('minimum_match_score', '70'), 10);
      const preferredRoles = (await this.getSetting('preferred_roles', ''))
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const preferredLocations = await this.getSetting('preferred_locations', 'United States');
      
      const blacklistedCompanies = (await this.getSetting('blacklisted_companies', ''))
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);

      if (preferredRoles.length === 0) {
        await logToDb('error', 'Automation: No preferred roles configured. Please add keywords in Settings.');
        this.isRunning = false;
        return;
      }

      // 2. Fetch User Profile
      const profile = await db.get(`SELECT * FROM profile WHERE id = 1`);
      if (!profile || !profile.name || !profile.email) {
        await logToDb('error', 'Automation: User profile is incomplete. Please fill out your profile details.');
        this.isRunning = false;
        return;
      }

      // Check daily applications limit
      const today = new Date().toISOString().split('T')[0];
      const appsTodayRow = await db.get(
        `SELECT COUNT(*) as count FROM applications WHERE date_applied LIKE ? AND status = 'applied'`,
        [`${today}%`]
      );
      const appsToday = appsTodayRow ? appsTodayRow.count : 0;

      if (appsToday >= maxAppsPerDay) {
        await logToDb('warn', `Automation: Already reached daily application limit (${appsToday}/${maxAppsPerDay}). Stopping.`);
        this.isRunning = false;
        return;
      }

      // 3. Search & Discovery phase
      let discoveredJobs: JobData[] = [];
      
      await logToDb('info', 'Automation: Starting discovery phase');
      
      // LinkedIn search
      try {
        const liJobs = await linkedinProvider.searchJobs(preferredRoles, preferredLocations, 15);
        discoveredJobs.push(...liJobs);
      } catch (err) {
        await logToDb('error', 'Automation: LinkedIn search failed', { error: String(err) });
      }

      if (this.shouldStop) return;

      // Indeed search
      try {
        const indJobs = await indeedProvider.searchJobs(preferredRoles, preferredLocations, 15);
        discoveredJobs.push(...indJobs);
      } catch (err) {
        await logToDb('error', 'Automation: Indeed search failed', { error: String(err) });
      }

      await logToDb('info', `Automation: Discovery phase completed. Discovered ${discoveredJobs.length} total jobs.`);

      // 4. Filtering & Matching phase
      let processedAppsCount = appsToday;
      
      for (const job of discoveredJobs) {
        if (this.shouldStop) {
          await logToDb('info', 'Automation: Stopped processing queue.');
          break;
        }

        if (processedAppsCount >= maxAppsPerDay) {
          await logToDb('warn', 'Automation: Reached daily application limit during this run.');
          break;
        }

        // Check if job company is blacklisted
        if (blacklistedCompanies.includes(job.company.toLowerCase())) {
          await logToDb('info', `Automation: Skipping job at blacklisted company: ${job.company}`);
          continue;
        }

        // Check if job exists in db to avoid duplicates
        const exists = await db.get(`SELECT id, status FROM jobs WHERE job_key = ?`, [job.jobKey]);
        if (exists) {
          // If we already processed it, skip
          if (exists.status !== 'discovered') {
            continue;
          }
        }

        await logToDb('info', `Automation: Evaluating job "${job.title}" at "${job.company}"`);

        // Get detailed score from AI
        if (!job.description) {
          await logToDb('warn', `Automation: Missing description for ${job.title}, skipping AI scoring.`);
          continue;
        }

        const evaluation = await aiService.scoreJob(job.description, profile);
        job.matchScore = evaluation.score;
        job.matchExplanation = evaluation.explanation;
        job.missingSkills = evaluation.missingSkills.join(', ');
        job.recommendation = evaluation.recommendation;

        await logToDb('info', `Automation: Job match score: ${job.matchScore}%`, { recommendation: job.recommendation });

        // Save job to db
        if (exists) {
          await db.run(
            `UPDATE jobs SET match_score = ?, match_explanation = ?, status = ?, missing_skills = ?, recommendation = ? WHERE job_key = ?`,
            [job.matchScore, job.matchExplanation, job.matchScore >= minMatchScore ? 'processing' : 'skipped', job.missingSkills, job.recommendation, job.jobKey]
          );
        } else {
          await db.run(
            `INSERT INTO jobs (job_key, platform, company, title, location, description, url, match_score, match_explanation, status, missing_skills, recommendation, date_discovered)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              job.jobKey, job.platform, job.company, job.title, job.location || '', job.description, job.url,
              job.matchScore, job.matchExplanation, job.matchScore >= minMatchScore ? 'processing' : 'skipped',
              job.missingSkills, job.recommendation, new Date().toISOString()
            ]
          );
        }

        // Skip low matches
        if (job.matchScore < minMatchScore) {
          await logToDb('info', `Automation: Score ${job.matchScore}% is below minimum match score threshold (${minMatchScore}%). Skipping.`);
          continue;
        }

        // 5. Tailor Documents & Apply Phase
        await logToDb('info', `Automation: Processing application for ${job.title} at ${job.company}`);
        
        try {
          // Generate tailored resume HTML & JSON
          const tailored = await aiService.generateTailoredResume(job.description, profile);
          
          // Compile Tailored Resume HTML to PDF
          const resumePdfPath = await this.compileHtmlToPdf(tailored.resumeHtml, job.company);

          // Generate cover letter text
          const coverLetter = await aiService.generateCoverLetter(job.description, profile, job.company);

          // Launch browser context
          const page = await browserService.createPage();

          // Select provider based on URL
          let result: ApplicationResult;
          const urlLower = job.url.toLowerCase();

          if (urlLower.includes('greenhouse.io')) {
            result = await greenhouseProvider.applyToJob(page, job, profile, resumePdfPath, coverLetter, autoSubmit);
          } else if (urlLower.includes('lever.co')) {
            result = await leverProvider.applyToJob(page, job, profile, resumePdfPath, coverLetter, autoSubmit);
          } else if (urlLower.includes('ashbyhq.com')) {
            result = await ashbyProvider.applyToJob(page, job, profile, resumePdfPath, coverLetter, autoSubmit);
          } else if (urlLower.includes('linkedin.com') && job.platform === 'LinkedIn') {
            result = await linkedinProvider.applyToJob(page, job, profile, resumePdfPath, coverLetter, autoSubmit);
          } else if (urlLower.includes('indeed.com') && job.platform === 'Indeed') {
            result = await indeedProvider.applyToJob(page, job, profile, resumePdfPath, coverLetter, autoSubmit);
          } else {
            // Fallback try common selectors / Greenhouse detection on custom domains
            const isGreenhouse = (await page.locator('#submit_app').count()) > 0;
            if (isGreenhouse) {
              result = await greenhouseProvider.applyToJob(page, job, profile, resumePdfPath, coverLetter, autoSubmit);
            } else {
              throw new Error(`Unsupported platform / ATS for URL: ${job.url}`);
            }
          }

          await page.close();

          // Record application result
          const jobRow = await db.get(`SELECT id FROM jobs WHERE job_key = ?`, [job.jobKey]);
          const dbJobId = jobRow ? jobRow.id : null;

          if (result.success) {
            await db.run(
              `INSERT INTO applications (job_id, company, role, platform, resume_used_path, cover_letter_text, date_applied, status, match_score, job_url, screenshot_path)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                dbJobId, job.company, job.title, job.platform, resumePdfPath, coverLetter,
                new Date().toISOString(), result.status, job.matchScore, job.url, result.screenshotPath || null
              ]
            );

            await db.run(`UPDATE jobs SET status = ? WHERE job_key = ?`, [result.status === 'applied' ? 'applied' : 'skipped', job.jobKey]);
            
            if (result.status === 'applied') {
              processedAppsCount++;
              await logToDb('info', `Automation: Successfully applied to ${job.title} at ${job.company}!`);
            } else {
              await logToDb('info', `Automation: Finished application dry-run for ${job.title} at ${job.company} (Auto Submit OFF).`);
            }
          } else {
            await db.run(`UPDATE jobs SET status = 'failed' WHERE job_key = ?`, [job.jobKey]);
            await logToDb('error', `Automation: Application failed for ${job.title} at ${job.company}`, { error: result.error });
            
            // Still log failure in history for review
            await db.run(
              `INSERT INTO applications (job_id, company, role, platform, resume_used_path, cover_letter_text, date_applied, status, match_score, job_url, screenshot_path)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                dbJobId, job.company, job.title, job.platform, resumePdfPath, coverLetter,
                new Date().toISOString(), 'failed', job.matchScore, job.url, null
              ]
            );
          }

        } catch (appErr) {
          await db.run(`UPDATE jobs SET status = 'failed' WHERE job_key = ?`, [job.jobKey]);
          await logToDb('error', `Automation: Process failed for job "${job.title}" at "${job.company}"`, { error: String(appErr) });
        }

        // Delay between applications to look natural
        await new Promise(r => setTimeout(r, 8000 + Math.random() * 5000));
      }

      await logToDb('info', 'Automation: Automation run completed successfully');

    } catch (err) {
      await logToDb('error', 'Automation: Loop crashed with fatal error', { error: String(err) });
    } finally {
      this.isRunning = false;
      this.shouldStop = false;
      await browserService.close();
    }
  }

  /**
   * Compiles HTML content into a PDF file using a headless Playwright page.
   */
  private async compileHtmlToPdf(html: string, company: string): Promise<string> {
    const context = await browserService.getContext();
    const page = await context.newPage();
    
    await page.setContent(html, { waitUntil: 'load' });
    
    const pdfDir = path.resolve('./data/resumes');
    if (!fs.existsSync(pdfDir)) {
      fs.mkdirSync(pdfDir, { recursive: true });
    }

    const cleanCompany = company.replace(/[^a-zA-Z0-9]/g, '_');
    const pdfPath = path.join(pdfDir, `resume_tailored_${cleanCompany}_${Date.now()}.pdf`);
    
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      margin: {
        top: '0.8in',
        bottom: '0.8in',
        left: '0.8in',
        right: '0.8in'
      },
      printBackground: true
    });

    await page.close();
    return pdfPath;
  }
}

export const automationService = new AutomationService();
