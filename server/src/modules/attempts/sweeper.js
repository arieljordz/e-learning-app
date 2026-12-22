import { logger } from '../../config/logger.js';
import { sweepOverdue } from './finalize.js';

const SWEEP_INTERVAL_MS = 60_000;

/**
 * Close abandoned attempts in the background, so they get a result even if the
 * student never returns. Safe to run in several API processes.
 * @returns {() => void} stop
 */
export function startAttemptSweeper(intervalMs = SWEEP_INTERVAL_MS) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const count = await sweepOverdue();
      if (count > 0) logger.info({ count }, 'Closed overdue quiz attempts');
    } catch (error) {
      logger.error({ err: error.message }, 'Closing overdue quiz attempts failed');
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
