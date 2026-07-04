import { Page } from 'playwright';
import { BaseProvider, JobData, ApplicationResult } from '../base.provider';
import { logToDb } from '../../utils/logger';
import { aiService } from '../../services/ai.service';
import fs from 'fs';
import path from 'path';

export class AshbyProvider extends BaseProvider {
  platformName = 'Ashby';

  async searchJobs(keywords: string[], location: string, limit: number): Promise<JobData[]> {
    // Ashby is an ATS; jobs are found externally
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
      await logToDb('info', `Ashby: Navigating to ${job.url}`);
      await page.goto(job.url, { waitUntil: 'domcontentloaded' });

      // Dismiss cookie consent banners
      await this.handlePopups(page, ['#onetrust-accept-btn-handler', '.accept-cookies', 'button:has-text("Accept")']);

      // 1. Basic Details
      await logToDb('info', 'Ashby: Filling basic details');
      
      const basicMappings = [
        { selector: 'input[name="firstName"], input[id*="firstName"]', value: profile.name?.split(' ')[0] || '' },
        { selector: 'input[name="lastName"], input[id*="lastName"]', value: profile.name?.split(' ').slice(1).join(' ') || '' },
        { selector: 'input[name="email"], input[id*="email"]', value: profile.email || '' },
        { selector: 'input[name="phone"], input[id*="phone"]', value: profile.phone || '' }
      ];

      for (const map of basicMappings) {
        if (await page.locator(map.selector).count() > 0 && map.value) {
          await this.typeLikeHuman(page, map.selector, map.value);
        }
      }

      // 2. Upload Resume
      await logToDb('info', 'Ashby: Uploading resume file', { resumePath });
      const resumeInput = page.locator('input[type="file"][name*="resume"], input[type="file"][id*="resume"], input[type="file"]').first();
      if (await resumeInput.count() > 0 && fs.existsSync(resumePath)) {
        await resumeInput.setInputFiles(resumePath);
        await page.waitForTimeout(2000); // Wait for upload
      } else {
        await logToDb('warn', 'Ashby: Resume input field not found');
      }

      // 3. Social Links
      const linkMappings = [
        { selector: 'input[name*="linkedin"], input[id*="linkedin"]', value: profile.linkedin_url || '' },
        { selector: 'input[name*="github"], input[id*="github"]', value: profile.github_url || '' },
        { selector: 'input[name*="portfolio"], input[name*="website"], input[id*="portfolio"]', value: profile.portfolio_url || '' }
      ];

      for (const map of linkMappings) {
        if (await page.locator(map.selector).count() > 0 && map.value) {
          await this.typeLikeHuman(page, map.selector, map.value);
        }
      }

      // 4. Custom Screening Questions
      await logToDb('info', 'Ashby: Filling custom questions');
      // Look for form rows or fields containing inputs/textareas
      const formFields = page.locator('div[class*="field"], div[class*="question"]');
      const count = await formFields.count();

      for (let i = 0; i < count; i++) {
        const field = formFields.nth(i);
        const label = field.locator('label').first();
        if (await label.count() === 0) continue;

        const questionText = await label.innerText();
        const textLower = questionText.toLowerCase();

        const input = field.locator('input[type="text"], textarea, select');
        if (await input.count() === 0) continue;

        // Skip basic details
        if (
          textLower.includes('first name') || textLower.includes('last name') ||
          textLower.includes('email') || textLower.includes('phone') ||
          textLower.includes('resume') || textLower.includes('cv') ||
          textLower.includes('linkedin') || textLower.includes('github') ||
          textLower.includes('portfolio') || textLower.includes('website')
        ) {
          continue;
        }

        // Fill custom screening question
        try {
          await logToDb('info', `Ashby: Dynamic question found: "${questionText.trim()}"`);
          const answer = await aiService.answerScreeningQuestion(questionText, profile, job.description || '');
          await logToDb('info', `Ashby: AI Answer: "${answer}"`);

          const tagName = await input.first().evaluate(el => (el as any).tagName.toLowerCase());
          if (tagName === 'select') {
            await input.first().selectOption({ label: answer });
          } else {
            await input.first().fill(answer);
          }
        } catch (err) {
          await logToDb('warn', `Ashby: Failed to answer question "${questionText.trim()}"`, { error: String(err) });
        }
      }

      // 5. Submit Application
      const screenshotDir = path.resolve('./data/screenshots');
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }
      const screenshotPath = path.join(screenshotDir, `ashby_${job.company}_${Date.now()}.png`);

      const submitBtn = page.locator('button[type="submit"], input[type="submit"]').first();

      if (autoSubmit) {
        await logToDb('info', 'Ashby: Submitting application');
        await submitBtn.click();
        await page.waitForTimeout(5000); // Wait for confirmation
        await page.screenshot({ path: screenshotPath });
        return { success: true, status: 'applied', screenshotPath };
      } else {
        await logToDb('info', 'Ashby: Auto Submit is OFF. Stopping for user review.');
        await page.screenshot({ path: screenshotPath });
        return { success: true, status: 'skipped', screenshotPath };
      }

    } catch (err) {
      await logToDb('error', 'Ashby: Application submission encountered an error', { error: String(err) });
      return { success: false, status: 'failed', error: String(err) };
    }
  }
}

export const ashbyProvider = new AshbyProvider();
