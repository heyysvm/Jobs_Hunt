import winston from 'winston';
import { db } from '../database/db';

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, ...metadata }) => {
    let msg = `[${timestamp}] ${level}: ${message}`;
    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata)}`;
    }
    return msg;
  })
);

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  transports: [
    new winston.transports.Console()
  ]
});

// Helper to save structured logs to the SQLite DB
export async function logToDb(level: 'info' | 'warn' | 'error', message: string, meta?: any) {
  logger.log(level, message, meta);
  try {
    // If the db service is initialized and has the logs table
    await db.run(
      `INSERT INTO logs (level, message, metadata, timestamp) VALUES (?, ?, ?, ?)`,
      [level, message, meta ? JSON.stringify(meta) : null, new Date().toISOString()]
    );
    // Notify log streams if any
    notifyLogListeners({ level, message, meta, timestamp: new Date().toISOString() });
  } catch (err) {
    // Fail silently to avoid infinite loops or crashes during DB setup
  }
}

type LogListener = (log: any) => void;
const logListeners: Set<LogListener> = new Set();

export function addLogListener(listener: LogListener) {
  logListeners.add(listener);
}

export function removeLogListener(listener: LogListener) {
  logListeners.delete(listener);
}

function notifyLogListeners(log: any) {
  for (const listener of logListeners) {
    try {
      listener(log);
    } catch (e) {
      // Ignored
    }
  }
}
