import { apiClient } from './apiClient.js';

/**
 * Fetch the API readiness report. A 503 still carries a report
 * (status "degraded"), so it is returned instead of thrown.
 * @returns {Promise<{ status: 'ok' | 'degraded', database: { state: string, reachable: boolean }, version: string, uptimeSeconds: number, timestamp: string }>}
 */
export async function fetchHealth({ signal } = {}) {
  const response = await apiClient.get('/health', {
    signal,
    validateStatus: (status) => status === 200 || status === 503,
  });
  return response.data.data;
}
