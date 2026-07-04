import { Router, Request, Response } from 'express';
import { db } from '../database/db';
import { automationService } from '../services/automation.service';
import { browserService } from '../services/browser.service';
import { logToDb, addLogListener, removeLogListener } from '../utils/logger';
import fs from 'fs';
import path from 'path';

export const apiRouter = Router();

// --- PROFILE ENDPOINTS ---
apiRouter.get('/profile', async (req: Request, res: Response) => {
  try {
    const profile = await db.get(`SELECT * FROM profile WHERE id = 1`);
    res.json(profile || {});
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/profile', async (req: Request, res: Response) => {
  try {
    const p = req.body;
    await db.run(
      `UPDATE profile SET 
        name = ?, email = ?, phone = ?, address = ?, country = ?, 
        linkedin_url = ?, github_url = ?, portfolio_url = ?, 
        skills = ?, preferred_roles = ?, preferred_locations = ?, 
        salary_preference = ?, visa_status = ?, work_authorization = ?, 
        years_of_experience = ?, education = ?, graduation_year = ?
       WHERE id = 1`,
      [
        p.name, p.email, p.phone, p.address, p.country,
        p.linkedin_url, p.github_url, p.portfolio_url,
        p.skills, p.preferred_roles, p.preferred_locations,
        p.salary_preference, p.visa_status, p.work_authorization,
        p.years_of_experience, p.education, p.graduation_year
      ]
    );
    res.json({ success: true, message: 'Profile updated successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// JSON Base64 Master Resume Upload
apiRouter.post('/profile/resume', async (req: Request, res: Response) => {
  try {
    const { filename, base64 } = req.body;
    if (!filename || !base64) {
      return res.status(400).json({ error: 'Filename and base64 content are required' });
    }

    const uploadDir = path.resolve('./data/uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const filePath = path.join(uploadDir, `${Date.now()}_${filename}`);
    const buffer = Buffer.from(base64, 'base64');
    fs.writeFileSync(filePath, buffer);

    // Save path to profile
    await db.run(`UPDATE profile SET resume_path = ? WHERE id = 1`, [filePath]);
    await logToDb('info', `Master resume uploaded and saved to: ${filePath}`);

    res.json({ success: true, resumePath: filePath });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- SETTINGS ENDPOINTS ---
apiRouter.get('/settings', async (req: Request, res: Response) => {
  try {
    const rows = await db.all(`SELECT key, value FROM settings`);
    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    res.json(settings);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/settings', async (req: Request, res: Response) => {
  try {
    const settings = req.body;
    for (const [key, value] of Object.entries(settings)) {
      await db.run(
        `INSERT INTO settings (key, value) VALUES (?, ?) 
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, String(value)]
      );
    }
    res.json({ success: true, message: 'Settings updated successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- JOBS ENDPOINTS ---
apiRouter.get('/jobs', async (req: Request, res: Response) => {
  try {
    const rows = await db.all(`SELECT * FROM jobs ORDER BY date_discovered DESC`);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- APPLICATIONS ENDPOINTS ---
apiRouter.get('/applications', async (req: Request, res: Response) => {
  try {
    const rows = await db.all(`SELECT * FROM applications ORDER BY date_applied DESC`);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- REAL-TIME SSE LOGS STREAM ---
apiRouter.get('/automation/logs/stream', (req: Request, res: Response) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  const listener = (log: any) => {
    res.write(`data: ${JSON.stringify(log)}\n\n`);
  };

  addLogListener(listener);

  req.on('close', () => {
    removeLogListener(listener);
  });
});

// Fetch historical logs from DB
apiRouter.get('/logs', async (req: Request, res: Response) => {
  try {
    const rows = await db.all(`SELECT * FROM logs ORDER BY timestamp DESC LIMIT 200`);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- RUNNER CONTROLS ---
apiRouter.post('/automation/login-setup', async (req: Request, res: Response) => {
  try {
    const page = await browserService.createPage();
    await logToDb('info', 'Login Setup: Opening LinkedIn and Indeed in headed mode. Please sign in to your accounts, then close the browser window when done.');
    
    // Navigate to LinkedIn Login page
    await page.goto('https://www.linkedin.com/login');
    
    // Open a second tab for Indeed
    const context = page.context();
    const indeedPage = await context.newPage();
    await indeedPage.goto('https://www.indeed.com');
    
    // Wait for the browser context to close (saves state automatically on close)
    await new Promise<void>((resolve) => {
      context.on('close', () => {
        resolve();
      });
    });
    
    await logToDb('info', 'Login Setup: Browser closed. Session cookies have been successfully saved.');
    res.json({ success: true, message: 'Session cookies successfully saved' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.get('/automation/status', (req: Request, res: Response) => {
  res.json({ active: automationService.isActive });
});

apiRouter.post('/automation/start', async (req: Request, res: Response) => {
  if (automationService.isActive) {
    return res.status(400).json({ error: 'Automation is already running' });
  }
  // Run async
  automationService.run().catch(err => {
    logToDb('error', 'Automation run crashed asynchronously', { error: String(err) });
  });
  res.json({ success: true, message: 'Automation loop started' });
});

apiRouter.post('/automation/stop', async (req: Request, res: Response) => {
  await automationService.stop();
  res.json({ success: true, message: 'Stop request registered' });
});
