import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_UPLOAD_BYTES,
  cancelUpload,
  fetchRestore,
  fetchUpload,
  startRestore,
  uploadBackup,
} from '../../services/backupService.js';

const POLL_MS = 2_000;
const START = { step: 'choose', percent: null, upload: null, error: null };

const wait = (ms, signal) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** Ask until `isDone`. The server may be unreachable for a moment; it goes on working. */
async function poll(fetcher, id, { signal, isDone, onUpdate }) {
  for (;;) {
    await wait(POLL_MS, signal);
    if (signal.aborted) return null;
    try {
      const current = await fetcher(id, { signal });
      if (isDone(current)) return current;
      onUpdate(current);
    } catch (error) {
      if (signal.aborted) return null;
      // Signed out, or the server no longer knows it: asking again won't help.
      if (error.status >= 400 && error.status < 500 && error.status !== 429) throw error;
    }
  }
}

/**
 * The steps of restoring a backup:
 * choose → uploading → checking → compare → safety → confirm → running → done | failed
 */
export function useRestore() {
  const [state, setState] = useState(START);
  const controller = useRef(null);
  const patch = useCallback((changes) => setState((now) => ({ ...now, ...changes })), []);

  useEffect(() => () => controller.current?.abort(), []);

  const check = useCallback(
    async (file) => {
      if (file.size > MAX_UPLOAD_BYTES) {
        patch({ error: 'This file is larger than 50 MB. Restore it with the server command.' });
        return;
      }
      controller.current = new AbortController();
      const { signal } = controller.current;
      setState({ ...START, step: 'uploading', percent: 0 });
      try {
        const { id } = await uploadBackup(file, {
          signal,
          onProgress: (percent) => patch({ percent }),
        });
        patch({ step: 'checking', percent: 0 });
        const upload = await poll(fetchUpload, id, {
          signal,
          isDone: ({ state: result }) => result !== 'checking',
          onUpdate: ({ percent }) => patch({ percent }),
        });
        if (!upload) return;
        if (upload.state === 'valid') patch({ step: 'compare', upload });
        else setState({ ...START, error: upload.error });
      } catch (error) {
        if (!signal.aborted) setState({ ...START, error: error.message });
      }
    },
    [patch],
  );

  /** Rejects when the restore did not start, for the form to show. */
  const run = useCallback(
    async ({ password, confirmation }) => {
      const { id } = await startRestore({ uploadId: state.upload.id, password, confirmation });
      controller.current = new AbortController();
      const { signal } = controller.current;
      patch({ step: 'running', percent: 0, error: null });
      try {
        const restore = await poll(fetchRestore, id, {
          signal,
          isDone: ({ state: result }) => result === 'done' || result === 'failed',
          onUpdate: ({ state: phase, percent }) =>
            patch({ percent: phase === 'loading' ? percent : 100 }),
        });
        if (!restore) return;
        patch({ step: restore.state, error: restore.error });
      } catch (error) {
        patch({ step: 'failed', error: error.message });
      }
    },
    [patch, state.upload],
  );

  /** Stop before anything was changed, and remove the file from the server. */
  const cancel = useCallback(() => {
    controller.current?.abort();
    // The server also removes it by itself after a while.
    if (state.upload && state.step !== 'failed') cancelUpload(state.upload.id).catch(() => {});
    setState(START);
  }, [state]);

  const goTo = useCallback((step) => patch({ step }), [patch]);

  return { ...state, check, run, cancel, goTo };
}
