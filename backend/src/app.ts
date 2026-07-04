import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { apiRouter } from './routes/api';
import { db } from './database/db';
import { logger, logToDb } from './utils/logger';

// Load env variables
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const app = express();

app.use(cors());
// Allow large payloads for base64 resume uploads
app.use(express.json({ limit: '10mb' }));

// Mount API router
app.use('/api', apiRouter);

// Serve screenshots and generated resumes statically so they can be viewed/downloaded
app.use('/data/screenshots', express.static(path.resolve('./data/screenshots')));
app.use('/data/resumes', express.static(path.resolve('./data/resumes')));

// Initialize dependencies
export async function initApp() {
  const dbPath = process.env.DATABASE_PATH || './data/applypilot.sqlite';
  await db.init(dbPath);
  logger.info(`Database initialized at: ${dbPath}`);
  await logToDb('info', 'ApplyPilot API Server successfully initialized');
}
