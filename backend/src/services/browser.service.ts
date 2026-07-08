import { chromium, BrowserContext, Page } from 'playwright';
import path from 'path';
import fs from 'fs';
import { logToDb } from '../utils/logger';

export class BrowserService {
  private context: BrowserContext | null = null;
  private storageStatePath: string;
  private userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  constructor() {
    
    this.storageStatePath = path.resolve('./data/browser_state.json');
  }

  


  async getContext(): Promise<BrowserContext> {
    if (this.context) return this.context;

    const mode = (process.env.BROWSER_MODE || 'headed') === 'headless';
    const profileDir = path.resolve(process.env.BROWSER_STORAGE_DIR || './data/browser_profile');

    if (!fs.existsSync(profileDir)) {
      fs.mkdirSync(profileDir, { recursive: true });
    }

    await logToDb('info', 'Launching browser context', {
      headless: mode,
      profileDir,
      storageStatePath: this.storageStatePath
    });

    
    this.context = await chromium.launchPersistentContext(profileDir, {
      headless: mode,
      viewport: { width: 1280, height: 800 },
      userAgent: this.userAgent,
      args: [
        '--disable-blink-features=AutomationControlled', 
        '--no-sandbox',
        '--disable-dev-shm-usage'
      ],
      slowMo: 50 
    });

    
    if (fs.existsSync(this.storageStatePath)) {
      try {
        const state = JSON.parse(fs.readFileSync(this.storageStatePath, 'utf-8'));
        await this.context.addCookies(state.cookies || []);
      } catch (err) {
        await logToDb('warn', 'Failed to load custom storage state cookies', { error: String(err) });
      }
    }

    
    this.context.setDefaultTimeout(30000);
    return this.context;
  }

  


  async createPage(): Promise<Page> {
    const context = await this.getContext();
    const page = await context.newPage();
    
    
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });

    return page;
  }

  


  async saveState(): Promise<void> {
    if (!this.context) return;
    try {
      const state = await this.context.storageState();
      const dir = path.dirname(this.storageStatePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.storageStatePath, JSON.stringify(state, null, 2), 'utf-8');
      await logToDb('info', 'Browser session state successfully saved');
    } catch (err) {
      await logToDb('error', 'Failed to save browser session state', { error: String(err) });
    }
  }

  


  async close(): Promise<void> {
    if (this.context) {
      await this.saveState();
      await this.context.close();
      this.context = null;
      await logToDb('info', 'Browser context closed');
    }
  }
}

export const browserService = new BrowserService();
