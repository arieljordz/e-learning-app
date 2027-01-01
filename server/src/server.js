import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { findWebsiteBuild } from './middleware/website.js';
import { startAttemptSweeper } from './modules/attempts/sweeper.js';
import { recoverRestore } from './modules/backup/restore.service.js';
import { removeOldUploads } from './modules/backup/restoreJobs.js';

const websiteDir = findWebsiteBuild(env);
let ready = false;
const app = createApp(env, { websiteDir, isReady: () => ready });

const server = app.listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV})`);
  logger.info(websiteDir ? 'Serving the website and the API' : 'Serving the API only');
});

let stopSweeper = () => {};

/** An interrupted restore must be finished before anyone sees or changes data. */
async function prepareData() {
  for (;;) {
    try {
      await recoverRestore();
      return;
    } catch (error) {
      logger.error(
        { name: error.name, code: error.code },
        'Checking for a restore failed; retrying',
      );
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  }
}

// Listen immediately; /health reports "degraded" until MongoDB is reachable.
connectDatabase(env.MONGODB_URI)
  .then(async () => {
    await prepareData();
    ready = true;
    stopSweeper = startAttemptSweeper();
  })
  .catch((error) => {
    logger.error({ err: error.message }, 'MongoDB unavailable after retries; API remains degraded');
  });
removeOldUploads().catch(() => {});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down');
  stopSweeper();
  const forceExit = setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await disconnectDatabase().catch(() => {});
    clearTimeout(forceExit);
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Uncaught exception');
  process.exit(1);
});
