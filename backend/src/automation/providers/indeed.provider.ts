import { Page } from 'playwright';
import { BaseProvider, JobData, ApplicationResult } from '../base.provider';
import { logToDb } from '../../utils/logger';
import { browserService } from '../../services/browser.service';
import { aiService } from '../../services/ai.service';
import fs from 'fs';
import path from 'path';

export class IndeedProvider extends BaseProvider {
  platformName = 'Indeed';

  async searchJobs(keywords: string[], location: string, limit: number): Promise<JobData[]> {
    const page = await browserService.createPage();
    const jobs: JobData[] = [];

    try {
      for (const keyword of keywords) {
        if (jobs.length >= limit) break;

        const encodedKeyword = encodeURIComponent(keyword);
        const encodedLocation = encodeURIComponent(location);
        const searchUrl = `https://www.indeed.com/jobs?q=${encodedKeyword}&l=${encodedLocation}`;

        await logToDb('info', `Indeed: Searching for "${keyword}" in "${location}"`, { searchUrl });
        await page.goto(searchUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(3000);

        // Accept cookies/consent if present
        await this.handlePopups(page, ['#onetrust-accept-btn-handler', 'button.gnav-CookieConsent-accept']);

        // Collect job cards
        const cardSelectors = [
          '.job_seen_beacon',
          'td.resultContent',
          'div.slider_container'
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
        await logToDb('info', `Indeed: Found ${count} job cards for keyword "${keyword}"`);

        for (let i = 0; i < count; i++) {
          if (jobs.length >= limit) break;

          try {
            const card = cards.nth(i);
            
            // Extract job key (jk)
            let jobKey = '';
            // Often Indeed has jk on the parent a tag, or search result containers
            const linkLoc = card.locator('a[data-jk], a[href*="/rc/clk"], a[href*="/pagead/clk"]').first();
            if (await linkLoc.count() > 0) {
              const jk = await linkLoc.getAttribute('data-jk');
              if (jk) {
                jobKey = jk;
              } else {
                const href = await linkLoc.getAttribute('href') || '';
                const match = href.match(/[?&]jk=([^&]+)/);
                if (match) {
                  jobKey = match[1];
                }
              }
            }

            if (!jobKey) continue;

            const jobUrl = `https://www.indeed.com/viewjob?jk=${jobKey}`;

            // Extract Title
            let title = '';
            const titleLoc = card.locator('h2.jobTitle span, a.jcs-JobTitle span').first();
            if (await titleLoc.count() > 0) {
              title = (await titleLoc.innerText()).trim();
            }

            // Extract Company
            let company = '';
            const companyLoc = card.locator('[data-testid="company-name"], .companyName').first();
            if (await companyLoc.count() > 0) {
              company = (await companyLoc.innerText()).trim();
            }

            // Extract Location
            let jobLocation = '';
            const locLoc = card.locator('[data-testid="text-location"], .companyLocation').first();
            if (await locLoc.count() > 0) {
              jobLocation = (await locLoc.innerText()).trim();
            }

            if (title && company) {
              if (!jobs.some(j => j.jobKey === `indeed_${jobKey}`)) {
                jobs.push({
                  jobKey: `indeed_${jobKey}`,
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

      // Fill in descriptions and apply-urls for collected jobs
      await logToDb('info', `Indeed: Fetching job descriptions for ${jobs.length} collected jobs`);
      for (const job of jobs) {
        try {
          await page.goto(job.url, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(2000);

          // Scrape description with robust fallbacks
          const descSelectors = [
            '#jobDescriptionText',
            '.jobsearch-JobComponent-description',
            '.jobsearch-jobDescriptionText',
            '.jobDescriptionText',
            '#jobsearch-ViewJobLayout-jobDisplay',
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
              // ignore selector error
            }
          }
          job.description = descText;

          // Check for external apply link
          const applyBtn = page.locator('#applyButtonLinkContainer a, a:has-text("Apply on company site")').first();
          if (await applyBtn.count() > 0) {
            const href = await applyBtn.getAttribute('href');
            if (href) {
              // Indeed redirect links are nested. Navigate to it to resolve final destination
              try {
                await page.goto(href, { waitUntil: 'domcontentloaded' });
                await page.waitForTimeout(3000);
                job.url = page.url(); // Resolve final destination (e.g. greenhouse / lever)
              } catch (e) {
                // Ignore redirection failure and keep original link
              }
            }
          }
        } catch (e) {
          await logToDb('warn', `Indeed: Failed to scrape details for ${job.title} at ${job.company}`);
        }
      }

    } catch (err) {
      await logToDb('error', 'Indeed: Search failed', { error: String(err) });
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
    // If external redirect URLs pointing to Greenhouse/Lever/Ashby were resolved,
    // this shouldn't be executed directly; instead, the orchestrator redirects to the correct ATS provider.
    // Indeed-native Apply (Indeed Apply) can be automated using simple page objects.
    try {
      await logToDb('info', `Indeed Apply: Navigating to ${job.url}`);
      await page.goto(job.url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);

      const applyBtn = page.locator('button.ia-IndeedApplyButton, #indeedApplyButton').first();
      if (await applyBtn.count() === 0) {
        return { success: false, status: 'failed', error: 'Indeed Apply button not found' };
      }

      await applyBtn.click();
      await page.waitForTimeout(3000);

      // Handle multi-step indeed apply modal
      let step = 0;
      const maxSteps = 10;
      
      const screenshotDir = path.resolve('./data/screenshots');
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }

      while (step < maxSteps) {
        step++;
        
        const nextBtn = page.locator('button:has-text("Continue"), button:has-text("Next")').first();
        const submitBtn = page.locator('button:has-text("Submit"), button:has-text("Submit application")').first();

        // 1. Upload Resume
        const fileInput = page.locator('input[type="file"]').first();
        if (await fileInput.count() > 0 && fs.existsSync(resumePath)) {
          const sectionText = await page.locator('body').innerText().catch(() => '');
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
            // Find parent label
            const label = await input.evaluate(el => {
              const labelEl = (el as any).closest('div')?.querySelector('label');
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
          const screenshotPath = path.join(screenshotDir, `indeed_${job.company}_${Date.now()}.png`);
          if (autoSubmit) {
            await logToDb('info', 'Indeed Apply: Submitting application');
            await submitBtn.click();
            await page.waitForTimeout(3000);
            await page.screenshot({ path: screenshotPath });
            return { success: true, status: 'applied', screenshotPath };
          } else {
            await logToDb('info', 'Indeed Apply: Stopping before submit for user review');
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

      return { success: false, status: 'failed', error: 'Exceeded steps or got stuck in Indeed Apply modal' };

    } catch (err) {
      await logToDb('error', 'Indeed Apply: Automation failed', { error: String(err) });
      return { success: false, status: 'failed', error: String(err) };
    }
  }
}

export const indeedProvider = new IndeedProvider();
