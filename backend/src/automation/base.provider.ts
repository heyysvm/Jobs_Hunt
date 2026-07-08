import { Page } from 'playwright';
import { logToDb } from '../utils/logger';

export interface JobData {
  jobKey: string;
  title: string;
  company: string;
  location?: string;
  description?: string;
  url: string;
  platform: string;
  matchScore?: number;
  matchExplanation?: string;
  missingSkills?: string;
  recommendation?: string;
}

export interface ApplicationResult {
  success: boolean;
  status: 'applied' | 'failed' | 'skipped';
  screenshotPath?: string;
  error?: string;
}

export abstract class BaseProvider {
  abstract platformName: string;

  


  abstract searchJobs(keywords: string[], location: string, limit: number): Promise<JobData[]>;

  


  abstract applyToJob(
    page: Page,
    job: JobData,
    profile: any,
    resumePath: string,
    coverLetter?: string,
    autoSubmit?: boolean
  ): Promise<ApplicationResult>;

  


  protected async typeLikeHuman(page: Page, selector: string, text: string): Promise<void> {
    await page.waitForSelector(selector, { state: 'visible' });
    const element = page.locator(selector);
    await element.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    for (const char of text) {
      await page.keyboard.type(char);
      
      await page.waitForTimeout(Math.floor(Math.random() * 100) + 50);
    }
  }

  


  protected async scrollSimulate(page: Page): Promise<void> {
    await page.evaluate(async () => {
      const scrollHeight = document.body.scrollHeight;
      const step = 250;
      for (let i = 0; i < scrollHeight; i += step) {
        window.scrollTo(0, i);
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 80 + 40));
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
      window.scrollTo(0, 0);
    });
  }

  


  protected async handlePopups(page: Page, selectors: string[]): Promise<void> {
    for (const selector of selectors) {
      try {
        const popup = page.locator(selector).first();
        if (await popup.isVisible()) {
          await popup.click();
          await logToDb('info', `Dismissed popup using selector: ${selector}`);
          await page.waitForTimeout(1000);
        }
      } catch (err) {
        
      }
    }
  }

  


  protected async retryOperation<T>(
    operation: () => Promise<T>,
    retries = 3,
    delayMs = 2000
  ): Promise<T> {
    let attempt = 0;
    while (attempt < retries) {
      try {
        return await operation();
      } catch (err) {
        attempt++;
        if (attempt >= retries) throw err;
        await logToDb('warn', `Operation failed, retrying (${attempt}/${retries})...`, { error: String(err) });
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
    throw new Error('Unreachable retry state reached');
  }
}
