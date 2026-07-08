import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { apiRouter } from './routes/api';
import { db } from './database/db';
import { logger, logToDb } from './utils/logger';


dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const app = express();

app.use(cors());

app.use(express.json({ limit: '10mb' }));


app.use('/api', apiRouter);


app.use('/data/screenshots', express.static(path.resolve('./data/screenshots')));
app.use('/data/resumes', express.static(path.resolve('./data/resumes')));

// Serve frontend static assets in production
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  // SPA fallback routing (must be placed after other routes like /api)
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/data/')) {
      return next();
    }
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}


export async function initApp() {
  const dbPath = process.env.DATABASE_PATH || './data/applypilot.sqlite';
  await db.init(dbPath);
  logger.info(`Database initialized at: ${dbPath}`);
  await logToDb('info', 'ApplyPilot API Server successfully initialized');
}
