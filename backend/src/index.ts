import dotenv from 'dotenv';
import path from 'path';
// Load env variables BEFORE any other imports to prevent static import ordering issues
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { app, initApp } from './app';
import { logger } from './utils/logger';

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await initApp();
    app.listen(PORT, () => {
      logger.info(`ApplyPilot backend listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    logger.error('Failed to start ApplyPilot backend server', { error: String(err) });
    process.exit(1);
  }
}

startServer();
