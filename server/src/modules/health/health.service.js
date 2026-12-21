import { getDatabaseState, pingDatabase } from '../../config/db.js';

const startedAt = Date.now();

/**
 * Readiness report: the API is "ok" only when the database answers a ping.
 */
export async function getHealthReport() {
  const reachable = await pingDatabase();
  return {
    status: reachable ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    version: process.env.npm_package_version ?? '0.1.0',
    database: { state: getDatabaseState(), reachable },
  };
}
