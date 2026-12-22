import { useCallback, useEffect, useState } from 'react';

/**
 * Load data with `fetcher(params, { signal })` and reload when params change.
 * Aborts stale requests so a slow response can never overwrite newer results.
 * `fetcher` must be a stable reference (a service function).
 */
export function useApiQuery(fetcher, params) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const key = JSON.stringify(params);

  useEffect(() => {
    const controller = new AbortController();
    fetcher(JSON.parse(key), { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'success', data, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || error.code === 'CANCELED') return;
        setState((current) => ({ ...current, status: 'error', error }));
      });
    return () => controller.abort();
  }, [fetcher, key, reloadKey]);

  const reload = useCallback(() => setReloadKey((n) => n + 1), []);

  return { ...state, reload };
}
