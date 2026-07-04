import { chromium, BrowserContext, Page } from 'playwright';
import path from 'path';
import fs from 'fs';
import { logToDb } from '../utils/logger';

export class BrowserService {
  private context: BrowserContext | null = null;
  private storageStatePath: string;
  private userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  constructor() {
    // Save storage state file in data directory
    this.storageStatePath = path.resolve('./data/browser_state.json');
  }

  /**
   * Initializes and returns a BrowserContext.
   */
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

    // Launch a persistent context to store sessions, cookies, and localStorage
    this.context = await chromium.launchPersistentContext(profileDir, {
      headless: mode,
      viewport: { width: 1280, height: 800 },
      userAgent: this.userAgent,
      args: [
        '--disable-blink-features=AutomationControlled', // Evade bot detection
        '--no-sandbox',
        '--disable-dev-shm-usage'
      ],
      slowMo: 50 // Adds slight delay to every action to look human
    });

    // If storage state exists, apply it (sometimes useful for overriding/refreshing)
    if (fs.existsSync(this.storageStatePath)) {
      try {
        const state = JSON.parse(fs.readFileSync(this.storageStatePath, 'utf-8'));
        await this.context.addCookies(state.cookies || []);
      } catch (err) {
        await logToDb('warn', 'Failed to load custom storage state cookies', { error: String(err) });
      }
    }

    // Set default timeout
    this.context.setDefaultTimeout(30000);
    return this.context;
  }

  /**
   * Helper to create a new page with standard configurations.
   */
  async createPage(): Promise<Page> {
    const context = await this.getContext();
    const page = await context.newPage();
    
    // Add extra evasions
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });

    return page;
  }

  /**
   * Saves the browser state (cookies and local storage) to a JSON file.
   */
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

  /**
   * Closes the active browser context.
   */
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
