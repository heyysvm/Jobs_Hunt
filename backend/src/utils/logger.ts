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


export async function logToDb(level: 'info' | 'warn' | 'error', message: string, meta?: any) {
  logger.log(level, message, meta);
  try {
    
    await db.run(
      `INSERT INTO logs (level, message, metadata, timestamp) VALUES (?, ?, ?, ?)`,
      [level, message, meta ? JSON.stringify(meta) : null, new Date().toISOString()]
    );
    
    notifyLogListeners({ level, message, meta, timestamp: new Date().toISOString() });
  } catch (err) {
    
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
      
    }
  }
}
