import { Page } from 'playwright';
import { BaseProvider, JobData, ApplicationResult } from '../base.provider';
import { logToDb } from '../../utils/logger';
import { browserService } from '../../services/browser.service';
import { aiService } from '../../services/ai.service';
import fs from 'fs';
import path from 'path';

export class LinkedInProvider extends BaseProvider {
  platformName = 'LinkedIn';

  async searchJobs(keywords: string[], location: string, limit: number): Promise<JobData[]> {
    const page = await browserService.createPage();
    const jobs: JobData[] = [];

    try {
      for (const keyword of keywords) {
        if (jobs.length >= limit) break;

        const encodedKeyword = encodeURIComponent(keyword);
        const encodedLocation = encodeURIComponent(location);
        const searchUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodedKeyword}&location=${encodedLocation}`;

        await logToDb('info', `LinkedIn: Searching for "${keyword}" in "${location}"`, { searchUrl });
        await page.goto(searchUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(3000);

        // Handle login checks or guest barriers
        const loginButton = page.locator('a.nav__button-secondary:has-text("Sign in")');
        if (await loginButton.count() > 0) {
          await logToDb('warn', 'LinkedIn: Browser is currently unauthenticated. Limited results may return. Please log in through the browser GUI to unlock full automated search.');
        }

        // Simulating human scroll down to trigger lazy loading of cards
        await page.evaluate(async () => {
          const listElement = document.querySelector('.jobs-search-results-list') || window;
          listElement.scrollBy(0, 1000);
          await new Promise(r => setTimeout(r, 1000));
          listElement.scrollBy(0, 1000);
        });

        // Collect job cards. Try multiple common selectors for robustness
        const cardSelectors = [
          'li.jobs-search-results__list-item',
          'div.job-card-container',
          '.jobs-search-two-pane__jobs-list li',
          'a.job-card-list__title'
        ];

        let cards = page.locator(cardSelectors[0]);
        for (const selector of cardSelectors) {
          const loc = page.locator(selector);
          if (await loc.count() > 0) {
            cards = loc;
            break;
          }
        }

        const count = await cards.count();
        await logToDb('info', `LinkedIn: Found ${count} job cards for keyword "${keyword}"`);

        for (let i = 0; i < count; i++) {
          if (jobs.length >= limit) break;

          try {
            const card = cards.nth(i);
            
            // Extract job link and jobId
            let jobUrl = '';
            let jobId = '';
            
            const linkLocator = card.locator('a[href*="/jobs/view/"], a[href*="/jobs/current-results"]').first();
            if (await linkLocator.count() > 0) {
              const href = await linkLocator.getAttribute('href') || '';
              jobUrl = href.split('?')[0]; // strip query params
              const match = jobUrl.match(/\/view\/(\d+)/);
              if (match) {
                jobId = match[1];
              }
            }

            if (!jobId) {
              // Try getting data-job-id attribute
              const dataId = await card.getAttribute('data-job-id');
              if (dataId) {
                jobId = dataId;
                jobUrl = `https://www.linkedin.com/jobs/view/${jobId}/`;
              }
            }

            if (!jobId || !jobUrl) continue;

            // Extract Title
            let title = '';
            const titleLoc = card.locator('.job-card-list__title, .job-card-container__link, h3, h4').first();
            if (await titleLoc.count() > 0) {
              title = (await titleLoc.innerText()).trim();
            }

            // Extract Company
            let company = '';
            const companyLoc = card.locator('.job-card-container__company-name, .job-card-container__primary-description, .job-card-list__company-name').first();
            if (await companyLoc.count() > 0) {
              company = (await companyLoc.innerText()).trim().split('\n')[0]; // Sometimes contains ratings
            }

            // Extract Location
            let jobLocation = '';
            const locLoc = card.locator('.job-card-container__metadata-item, .job-card-container__location').first();
            if (await locLoc.count() > 0) {
              jobLocation = (await locLoc.innerText()).trim();
            }

            if (title && company) {
              // Prevent duplicates in current session list
              if (!jobs.some(j => j.jobKey === `linkedin_${jobId}`)) {
                jobs.push({
                  jobKey: `linkedin_${jobId}`,
                  title,
                  company,
                  location: jobLocation,
                  url: jobUrl,
                  platform: this.platformName
                });
              }
            }
          } catch (err) {
            // Skip cards that fail parsing
          }
        }
      }

      // Now fill in descriptions for collected jobs
      await logToDb('info', `LinkedIn: Fetching job descriptions for ${jobs.length} collected jobs`);
      for (const job of jobs) {
        try {
          await page.goto(job.url, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(2000);

          // Scrape description text with robust fallbacks
          const descSelectors = [
            '.jobs-description__content',
            '#job-details',
            '.description__text',
            '.jobs-box__html-content',
            '.jobs-description',
            'body'
          ];
          
          let descText = '';
          for (const selector of descSelectors) {
            try {
              const loc = page.locator(selector).first();
              if (await loc.count() > 0) {
                const text = (await loc.innerText()).trim();
                if (text && text.length > 100) {
                  descText = text;
                  break;
                }
              }
            } catch (e) {
              // ignore
            }
          }
          job.description = descText;

          // Check for external apply link (otherwise it is LinkedIn Easy Apply)
          const applyBtn = page.locator('button.jobs-apply-button, a.jobs-apply-button');
          if (await applyBtn.count() > 0) {
            // Note: External links open in a new tab when clicked.
            // We can capture the navigate event or read the text to identify Easy Apply.
            const btnText = await applyBtn.innerText();
            if (btnText.includes('Easy Apply')) {
              // Easy Apply is inside LinkedIn
              job.url = job.url; // Stays on LinkedIn
            } else {
              // Clicking opens a new tab. We can capture it or if it is a link, grab the href
              const href = await applyBtn.getAttribute('href');
              if (href) {
                job.url = href;
              } else {
                // If it is a button that opens popup/redirects, we click and wait for new page
                try {
                  const [newPage] = await Promise.all([
                    page.context().waitForEvent('page', { timeout: 5000 }),
                    applyBtn.click()
                  ]);
                  await newPage.waitForLoadState();
                  job.url = newPage.url();
                  await newPage.close();
                } catch (e) {
                  // Fallback
                }
              }
            }
          }
        } catch (e) {
          await logToDb('warn', `LinkedIn: Failed to scrape description for ${job.title} at ${job.company}`);
        }
      }

    } catch (err) {
      await logToDb('error', 'LinkedIn: Search failed', { error: String(err) });
    } finally {
      await page.close();
    }

    return jobs;
  }

  async applyToJob(
    page: Page,
    job: JobData,
    profile: any,
    resumePath: string,
    coverLetter?: string,
    autoSubmit?: boolean
  ): Promise<ApplicationResult> {
    // For external redirect URLs pointing to Greenhouse/Lever/Ashby,
    // this shouldn't be executed directly; instead, the orchestrator redirects to the correct ATS provider.
    // However, if it's LinkedIn Easy Apply, we can implement basic multi-step page clicks.
    try {
      await logToDb('info', `LinkedIn Easy Apply: Navigating to ${job.url}`);
      await page.goto(job.url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);

      const applyBtn = page.locator('button.jobs-apply-button').first();
      if (await applyBtn.count() === 0) {
        return { success: false, status: 'failed', error: 'Easy Apply button not found' };
      }

      await applyBtn.click();
      await page.waitForTimeout(2000);

      // Simple implementation of multi-step flow loop
      let step = 0;
      const maxSteps = 10;
      
      const screenshotDir = path.resolve('./data/screenshots');
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }

      while (step < maxSteps) {
        step++;
        
        // Find next/submit buttons
        const nextBtn = page.locator('button[aria-label*="Next"], button:has-text("Next"), button:has-text("Review")').first();
        const submitBtn = page.locator('button[aria-label*="Submit"], button:has-text("Submit application")').first();

        // 1. Check for file inputs (resume)
        const fileInput = page.locator('input[type="file"]').first();
        if (await fileInput.count() > 0 && fs.existsSync(resumePath)) {
          // Only upload if it's requesting a resume
          const sectionText = await page.locator('role=dialog').innerText().catch(() => '');
          if (sectionText.toLowerCase().includes('resume') || sectionText.toLowerCase().includes('cv')) {
            await fileInput.setInputFiles(resumePath);
            await page.waitForTimeout(2000);
          }
        }

        // 2. Answer text fields or select boxes
        const textInputs = page.locator('input[type="text"], textarea, select');
        const inputCount = await textInputs.count();
        for (let j = 0; j < inputCount; j++) {
          const input = textInputs.nth(j);
          const val = await input.inputValue();
          if (!val) {
            // Find parent question label
            const label = await input.evaluate(el => {
              const labelEl = (el as any).closest('.jobs-easy-apply-form-section__group')?.querySelector('label');
              return labelEl ? (labelEl as any).innerText : '';
            });
            if (label) {
              const answer = await aiService.answerScreeningQuestion(label, profile, job.description || '');
              const tagName = await input.evaluate(el => (el as any).tagName.toLowerCase());
              if (tagName === 'select') {
                await input.selectOption({ label: answer });
              } else {
                await input.fill(answer);
              }
            }
          }
        }

        // 3. Handle buttons
        if (await submitBtn.count() > 0) {
          const screenshotPath = path.join(screenshotDir, `linkedin_${job.company}_${Date.now()}.png`);
          if (autoSubmit) {
            await logToDb('info', 'LinkedIn Easy Apply: Submitting application');
            await submitBtn.click();
            await page.waitForTimeout(3000);
            await page.screenshot({ path: screenshotPath });
            return { success: true, status: 'applied', screenshotPath };
          } else {
            await logToDb('info', 'LinkedIn Easy Apply: Stopping before submit for user review');
            await page.screenshot({ path: screenshotPath });
            return { success: true, status: 'skipped', screenshotPath };
          }
        }

        if (await nextBtn.count() > 0) {
          await nextBtn.click();
          await page.waitForTimeout(2000);
        } else {
          break;
        }
      }

      return { success: false, status: 'failed', error: 'Exceeded steps or got stuck in Easy Apply modal' };

    } catch (err) {
      await logToDb('error', 'LinkedIn Easy Apply: Automation failed', { error: String(err) });
      return { success: false, status: 'failed', error: String(err) };
    }
  }
}

export const linkedinProvider = new LinkedInProvider();
