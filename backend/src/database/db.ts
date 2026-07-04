// @ts-ignore
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';

let databaseInstance: DatabaseSync | null = null;

export const db = {
  get instance(): DatabaseSync {
    if (!databaseInstance) {
      throw new Error("Database has not been initialized. Call db.init() first.");
    }
    return databaseInstance;
  },

  async run(sql: string, params: any[] = []): Promise<any> {
    const stmt = this.instance.prepare(sql);
    const result = stmt.run(...params);
    return {
      changes: result.changes,
      lastInsertRowid: result.lastInsertRowid
    };
  },

  async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    const stmt = this.instance.prepare(sql);
    return stmt.get(...params) as T | undefined;
  },

  async all<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    const stmt = this.instance.prepare(sql);
    return stmt.all(...params) as T[];
  },

  async init(dbPath: string): Promise<DatabaseSync> {
    if (databaseInstance) return databaseInstance;

    // Resolve absolute path and ensure directories exist
    const resolvedPath = path.resolve(dbPath);
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Open connection natively
    databaseInstance = new DatabaseSync(resolvedPath);

    this.runMigrations();
    return databaseInstance;
  },

  runMigrations(): void {
    // 1. Logs Table
    this.instance.exec(`
      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        metadata TEXT,
        timestamp TEXT NOT NULL
      )
    `);

    // 2. Profile Table (Single row store)
    this.instance.exec(`
      CREATE TABLE IF NOT EXISTS profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT,
        email TEXT,
        phone TEXT,
        address TEXT,
        country TEXT,
        linkedin_url TEXT,
        github_url TEXT,
        portfolio_url TEXT,
        resume_path TEXT,
        skills TEXT, -- Comma-separated or JSON list
        preferred_roles TEXT,
        preferred_locations TEXT,
        salary_preference TEXT,
        visa_status TEXT,
        work_authorization TEXT,
        years_of_experience INTEGER,
        education TEXT,
        graduation_year TEXT
      )
    `);

    // 3. Settings Table (Key-Value)
    this.instance.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);

    // Pre-populate settings if empty
    const settingsCount = this.instance.prepare(`SELECT COUNT(*) as count FROM settings`).get() as any;
    if (settingsCount.count === 0) {
      const defaults = [
        ['auto_submit', 'false'],
        ['max_applications_per_day', '10'],
        ['minimum_match_score', '70'],
        ['preferred_roles', ''],
        ['blacklisted_companies', ''],
        ['preferred_companies', ''],
        ['preferred_locations', ''],
        ['remote_only', 'false'],
        ['internship_only', 'false']
      ];
      for (const [k, v] of defaults) {
        this.instance.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)`).run(k, v);
      }
    }

    // Ensure at least one profile row exists
    const profileCount = this.instance.prepare(`SELECT COUNT(*) as count FROM profile`).get() as any;
    if (profileCount.count === 0) {
      this.instance.prepare(`INSERT INTO profile (id) VALUES (1)`).run();
    }

    // 4. Jobs Table
    this.instance.exec(`
      CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_key TEXT UNIQUE,
        platform TEXT NOT NULL,
        company TEXT NOT NULL,
        title TEXT NOT NULL,
        location TEXT,
        description TEXT,
        url TEXT NOT NULL,
        match_score INTEGER,
        match_explanation TEXT,
        status TEXT DEFAULT 'discovered', -- 'discovered', 'skipped', 'processing', 'applied', 'failed'
        missing_skills TEXT,
        recommendation TEXT,
        date_discovered TEXT NOT NULL
      )
    `);

    // 5. Applications Table
    this.instance.exec(`
      CREATE TABLE IF NOT EXISTS applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id INTEGER,
        company TEXT NOT NULL,
        role TEXT NOT NULL,
        platform TEXT NOT NULL,
        resume_used_path TEXT,
        cover_letter_text TEXT,
        date_applied TEXT NOT NULL,
        status TEXT NOT NULL, -- 'applied', 'failed'
        match_score INTEGER,
        job_url TEXT NOT NULL,
        screenshot_path TEXT,
        response_received TEXT DEFAULT 'pending',
        FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE SET NULL
      )
    `);
  }
};
