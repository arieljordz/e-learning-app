import { getHealthReport } from './health.service.js';

/** Readiness: 200 when API + database are healthy, 503 when degraded. */
export async function getReadiness(req, res) {
  const report = await getHealthReport();
  const healthy = report.status === 'ok';
  res.set('Cache-Control', 'no-store');
  res.status(healthy ? 200 : 503).json({
    success: healthy,
    data: report,
    message: healthy ? 'Service is healthy.' : 'Service is degraded: database unavailable.',
  });
}

/** Liveness: the process is up. No dependency checks (safe for platform restarts). */
export function getLiveness(req, res) {
  res.set('Cache-Control', 'no-store');
  res.status(200).json({ success: true, data: { status: 'alive' }, message: 'OK' });
}
