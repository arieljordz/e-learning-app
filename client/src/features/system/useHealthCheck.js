import { useCallback, useEffect, useState } from 'react';
import { fetchHealth } from '../../services/healthService.js';

/**
 * Load the API health report.
 * @returns {{ state: 'loading' | 'success' | 'error', report: object | null, error: Error | null, retry: () => void }}
 */
export function useHealthCheck() {
  const [result, setResult] = useState({ state: 'loading', report: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetchHealth({ signal: controller.signal })
      .then((report) => setResult({ state: 'success', report, error: null }))
      .catch((error) => {
        if (error?.code === 'ERR_CANCELED' || controller.signal.aborted) return;
        setResult({ state: 'error', report: null, error });
      });

    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setResult({ state: 'loading', report: null, error: null });
    setAttempt((n) => n + 1);
  }, []);

  return { ...result, retry };
}
