import { Page } from 'playwright';
import { BaseProvider, JobData, ApplicationResult } from '../base.provider';
import { logToDb } from '../../utils/logger';
import { aiService } from '../../services/ai.service';
import fs from 'fs';
import path from 'path';

export class LeverProvider extends BaseProvider {
  platformName = 'Lever';

  async searchJobs(keywords: string[], location: string, limit: number): Promise<JobData[]> {
    // Lever is an ATS; jobs are found externally
    return [];
  }

  async applyToJob(
    page: Page,
    job: JobData,
    profile: any,
    resumePath: string,
    coverLetter?: string,
    autoSubmit?: boolean
  ): Promise<ApplicationResult> {
    try {
      await logToDb('info', `Lever: Navigating to ${job.url}`);
      await page.goto(job.url, { waitUntil: 'domcontentloaded' });

      // Handle cookie accept
      await this.handlePopups(page, ['#onetrust-accept-btn-handler', '.accept-cookies', 'button:has-text("Accept")']);

      // Click "Apply to Position" button if it is a detail page first
      const applyBtn = page.locator('a:has-text("Apply for this job"), a:has-text("Apply to Position")').first();
      if (await applyBtn.count() > 0) {
        await applyBtn.click();
        await page.waitForTimeout(2000);
      }

      // 1. Upload Resume (this autofills some Lever fields, but we will double-fill to be safe)
      await logToDb('info', 'Lever: Uploading resume file', { resumePath });
      const resumeInput = page.locator('input[type="file"][id="resume-upload-input"]').first();
      if (await resumeInput.count() > 0 && fs.existsSync(resumePath)) {
        await resumeInput.setInputFiles(resumePath);
        await page.waitForTimeout(4000); // Wait for Lever parse/upload
      } else {
        await logToDb('warn', 'Lever: Resume input field not found');
      }

      // 2. Fill basic details
      await logToDb('info', 'Lever: Filling basic details');
      const mappings = [
        { selector: 'input[name="name"]', value: profile.name || '' },
        { selector: 'input[name="email"]', value: profile.email || '' },
        { selector: 'input[name="phone"]', value: profile.phone || '' },
        { selector: 'input[name="org"]', value: profile.current_employer || '' },
        { selector: 'input[name="urls[LinkedIn]"]', value: profile.linkedin_url || '' },
        { selector: 'input[name="urls[GitHub]"]', value: profile.github_url || '' },
        { selector: 'input[name="urls[Portfolio]"]', value: profile.portfolio_url || '' },
      ];

      for (const map of mappings) {
        try {
          const locator = page.locator(map.selector);
          if (await locator.count() > 0 && map.value) {
            // Check if it's already filled by the parser
            const currentVal = await locator.inputValue();
            if (!currentVal) {
              await this.typeLikeHuman(page, map.selector, map.value);
            }
          }
        } catch (e) {
          // ignore
        }
      }

      // 3. Handle custom fields / screening questions
      await logToDb('info', 'Lever: Checking custom fields');
      // Lever custom questions are often grouped inside cards/containers with label text
      const applicationQuestions = page.locator('.application-question');
      const questionCount = await applicationQuestions.count();

      for (let i = 0; i < questionCount; i++) {
        const questionContainer = applicationQuestions.nth(i);
        const labelLocator = questionContainer.locator('.application-label, label');
        if (await labelLocator.count() === 0) continue;

        const questionText = await labelLocator.innerText();
        const textLower = questionText.toLowerCase();

        // Check if there is an input or textarea
        const input = questionContainer.locator('input[type="text"], textarea, select');
        if (await input.count() === 0) continue;

        // Skip fields that might be standard but placed differently
        if (
          textLower.includes('name') || textLower.includes('email') || 
          textLower.includes('phone') || textLower.includes('resume')
        ) {
          continue;
        }

        // Fill custom field
        let valueToFill = '';
        if (textLower.includes('linkedin')) {
          valueToFill = profile.linkedin_url || '';
        } else if (textLower.includes('github')) {
          valueToFill = profile.github_url || '';
        } else if (textLower.includes('portfolio') || textLower.includes('website')) {
          valueToFill = profile.portfolio_url || '';
        } else if (textLower.includes('work authorization') || textLower.includes('authorized to work')) {
          valueToFill = profile.work_authorization || 'Yes';
        } else if (textLower.includes('visa sponsorship') || textLower.includes('sponsor')) {
          valueToFill = profile.visa_status === 'Requires Sponsorship' ? 'Yes' : 'No';
        }

        if (valueToFill) {
          const tagName = await input.first().evaluate(el => (el as any).tagName.toLowerCase());
          if (tagName === 'select') {
            await input.first().selectOption({ label: valueToFill });
          } else {
            await input.first().fill(valueToFill);
          }
        } else {
          // AI dynamic answering
          try {
            await logToDb('info', `Lever: Dynamic question found: "${questionText.trim()}"`);
            const answer = await aiService.answerScreeningQuestion(questionText, profile, job.description || '');
            await logToDb('info', `Lever: AI Answer: "${answer}"`);
            
            const tagName = await input.first().evaluate(el => (el as any).tagName.toLowerCase());
            if (tagName === 'select') {
              await input.first().selectOption({ label: answer });
            } else {
              await input.first().fill(answer);
            }
          } catch (err) {
            await logToDb('warn', `Lever: Failed to answer question "${questionText.trim()}"`, { error: String(err) });
          }
        }
      }

      // 4. Screenshots & Submission
      const screenshotDir = path.resolve('./data/screenshots');
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }
      const screenshotPath = path.join(screenshotDir, `lever_${job.company}_${Date.now()}.png`);

      const submitBtn = page.locator('#btn-submit, button[type="submit"], input[type="submit"]').first();

      if (autoSubmit) {
        await logToDb('info', 'Lever: Submitting application');
        await submitBtn.click();
        await page.waitForTimeout(5000); // Wait for confirmation page
        await page.screenshot({ path: screenshotPath });
        return { success: true, status: 'applied', screenshotPath };
      } else {
        await logToDb('info', 'Lever: Auto Submit is OFF. Stopping for user review.');
        await page.screenshot({ path: screenshotPath });
        return { success: true, status: 'skipped', screenshotPath };
      }

    } catch (err) {
      await logToDb('error', 'Lever: Application submission encountered an error', { error: String(err) });
      return { success: false, status: 'failed', error: String(err) };
    }
  }
}

export const leverProvider = new LeverProvider();
