import { Page } from 'playwright';
import { BaseProvider, JobData, ApplicationResult } from '../base.provider';
import { logToDb } from '../../utils/logger';
import { aiService } from '../../services/ai.service';
import fs from 'fs';
import path from 'path';

export class GreenhouseProvider extends BaseProvider {
  platformName = 'Greenhouse';

  async searchJobs(keywords: string[], location: string, limit: number): Promise<JobData[]> {
    // Greenhouse doesn't have a centralized job portal to search; it's an ATS.
    // Companies host their own boards.
    // Discovered via LinkedIn/Indeed external links, so searchJobs is empty or scans known targets.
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
      await logToDb('info', `Greenhouse: Navigating to ${job.url}`);
      await page.goto(job.url, { waitUntil: 'domcontentloaded' });

      // Dismiss cookie popups
      await this.handlePopups(page, ['#onetrust-accept-btn-handler', '.accept-cookies', '#cookie-consent-accept']);

      // 1. Fill basic details
      await logToDb('info', 'Greenhouse: Filling basic details');
      
      const basicMappings = [
        { selector: 'input[name="first_name"], input[id="first_name"]', value: profile.name?.split(' ')[0] || '' },
        { selector: 'input[name="last_name"], input[id="last_name"]', value: profile.name?.split(' ').slice(1).join(' ') || '' },
        { selector: 'input[name="email"], input[id="email"]', value: profile.email || '' },
        { selector: 'input[name="phone"], input[id="phone"]', value: profile.phone || '' },
        { selector: 'input[name="org"], input[id="org"]', value: profile.current_employer || '' },
      ];

      for (const map of basicMappings) {
        if (await page.locator(map.selector).count() > 0 && map.value) {
          await this.typeLikeHuman(page, map.selector, map.value);
        }
      }

      // 2. Upload Resume
      await logToDb('info', 'Greenhouse: Uploading resume file', { resumePath });
      const resumeInput = page.locator('input[type="file"][name*="resume"], input[type="file"][id*="resume"], input[type="file"][id="resume_file"]').first();
      if (await resumeInput.count() > 0 && fs.existsSync(resumePath)) {
        await resumeInput.setInputFiles(resumePath);
        await page.waitForTimeout(2000); // Wait for upload
      } else {
        await logToDb('warn', 'Greenhouse: Resume input field not found or resume path does not exist');
      }

      // 3. Handle Cover Letter
      if (coverLetter) {
        await logToDb('info', 'Greenhouse: Handling cover letter');
        
        // Check if there is a cover letter file upload
        const clFileInput = page.locator('input[type="file"][name*="cover_letter"], input[type="file"][id*="cover_letter"]').first();
        const clTextArea = page.locator('textarea[name*="cover_letter"], textarea[id*="cover_letter"]').first();
        
        if (await clTextArea.count() > 0) {
          await clTextArea.fill(coverLetter);
        } else if (await clFileInput.count() > 0) {
          // Write cover letter to temporary file and upload
          const tempClPath = path.resolve('./data/temp_cover_letter.txt');
          fs.writeFileSync(tempClPath, coverLetter);
          await clFileInput.setInputFiles(tempClPath);
          await page.waitForTimeout(1000);
        }
      }

      // 4. Fill common / custom questions (LinkedIn, GitHub, Portfolio)
      await logToDb('info', 'Greenhouse: Filling social URLs and custom questions');
      
      const customInputs = page.locator('input[type="text"], textarea, select');
      const count = await customInputs.count();

      for (let i = 0; i < count; i++) {
        const input = customInputs.nth(i);
        const nameAttr = await input.getAttribute('name') || '';
        const idAttr = await input.getAttribute('id') || '';
        
        // Skip basic details and file inputs we handled already
        if (
          nameAttr.includes('first_name') || idAttr.includes('first_name') ||
          nameAttr.includes('last_name') || idAttr.includes('last_name') ||
          nameAttr.includes('email') || idAttr.includes('email') ||
          nameAttr.includes('phone') || idAttr.includes('phone') ||
          nameAttr.includes('resume') || nameAttr.includes('cover_letter')
        ) {
          continue;
        }

        // Try mapping known fields
        let valueToFill = '';
        const nameLower = nameAttr.toLowerCase();
        const idLower = idAttr.toLowerCase();

        // Get associated label text
        let questionLabel = '';
        try {
          const parent = input.locator('xpath=..');
          const label = parent.locator('label').first();
          if (await label.count() > 0) {
            questionLabel = await label.innerText();
          } else {
            // Check preceding sibling or for attribute
            const forLabel = page.locator(`label[for="${idAttr}"]`);
            if (await forLabel.count() > 0) {
              questionLabel = await forLabel.innerText();
            }
          }
        } catch (e) {
          // Silent catch
        }

        const questionText = (questionLabel + ' ' + nameAttr + ' ' + idAttr).toLowerCase();

        if (questionText.includes('linkedin')) {
          valueToFill = profile.linkedin_url || '';
        } else if (questionText.includes('github')) {
          valueToFill = profile.github_url || '';
        } else if (questionText.includes('portfolio') || questionText.includes('website')) {
          valueToFill = profile.portfolio_url || '';
        } else if (questionText.includes('work authorization') || questionText.includes('authorized to work')) {
          valueToFill = profile.work_authorization || 'Yes';
        } else if (questionText.includes('visa sponsorship') || questionText.includes('sponsor')) {
          valueToFill = profile.visa_status === 'Requires Sponsorship' ? 'Yes' : 'No';
        } else if (questionText.includes('education') || questionText.includes('university') || questionText.includes('degree')) {
          valueToFill = profile.education || '';
        }

        if (valueToFill) {
          const tagName = await input.evaluate(el => (el as any).tagName.toLowerCase());
          if (tagName === 'select') {
            await input.selectOption({ label: valueToFill });
          } else {
            await input.fill(valueToFill);
          }
        } else if (questionLabel && questionLabel.trim().length > 5) {
          // It's a custom screening question, ask AI!
          try {
            await logToDb('info', `Greenhouse: Dynamic question found: "${questionLabel.trim()}"`);
            const answer = await aiService.answerScreeningQuestion(questionLabel, profile, job.description || '');
            await logToDb('info', `Greenhouse: AI Answer: "${answer}"`);
            
            const tagName = await input.evaluate(el => (el as any).tagName.toLowerCase());
            if (tagName === 'select') {
              // Try selection
              await input.selectOption({ label: answer });
            } else {
              await input.fill(answer);
            }
          } catch (err) {
            await logToDb('warn', `Greenhouse: Failed to auto-answer custom question "${questionLabel.trim()}"`, { error: String(err) });
          }
        }
      }

      // 5. Submit form
      const submitBtn = page.locator('#submit_app, button[type="submit"], input[type="submit"]').first();
      
      const screenshotDir = path.resolve('./data/screenshots');
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }
      const screenshotPath = path.join(screenshotDir, `greenhouse_${job.company}_${Date.now()}.png`);

      if (autoSubmit) {
        await logToDb('info', 'Greenhouse: Submitting application');
        await submitBtn.click();
        await page.waitForTimeout(5000); // Wait for navigate/confirm
        await page.screenshot({ path: screenshotPath });
        return { success: true, status: 'applied', screenshotPath };
      } else {
        await logToDb('info', 'Greenhouse: Auto Submit is OFF. Stopping for user review.');
        await page.screenshot({ path: screenshotPath });
        return { success: true, status: 'skipped', screenshotPath };
      }

    } catch (err) {
      await logToDb('error', 'Greenhouse: Application submission encountered an error', { error: String(err) });
      return { success: false, status: 'failed', error: String(err) };
    }
  }
}

export const greenhouseProvider = new GreenhouseProvider();
