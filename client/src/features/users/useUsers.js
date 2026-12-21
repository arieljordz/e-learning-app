import { useCallback, useEffect, useState } from 'react';
import { listUsers } from '../../services/usersService.js';

/**
 * Load a page of users for the given filters. Aborts stale requests so a
 * slow response can never overwrite newer results.
 */
export function useUsers(params) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const key = JSON.stringify(params);

  useEffect(() => {
    const controller = new AbortController();
    listUsers(JSON.parse(key), { signal: controller.signal })
      .then((data) => setState({ status: 'success', data, error: null }))
      .catch((error) => {
        if (controller.signal.aborted || error.code === 'CANCELED') return;
        setState((current) => ({ ...current, status: 'error', error }));
      });
    return () => controller.abort();
  }, [key, reloadKey]);

  const reload = useCallback(() => setReloadKey((n) => n + 1), []);

  return { ...state, reload };
}
