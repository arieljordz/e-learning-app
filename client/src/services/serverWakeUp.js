import axios from 'axios';

/*
 * The hosting stops the server after a quiet period, and starting it again takes
 * about a minute. While the app opens, GET requests wait for the server and are
 * retried here, below the rest of the API client, so pages just see a slow answer.
 * What the visitor is told comes from getServerNotice().
 */

/** Long enough for the server to start. */
export const WAKE_TIMEOUT_MS = 120_000;
const SLOW_MS = 4_000;
const RETRY_DELAYS_MS = [1_000, 2_000, 4_000, 8_000];
const MAX_RETRIES = 12;
/** The app has opened when it has asked for nothing more for this long. */
const OPENED_AFTER_MS = 5_000;

const listeners = new Set();
/** Requests without an answer: { status: 'quiet' | 'slow' | 'failed' | 'stopped', resume } */
const waiting = new Set();
let opening = false;
let openedTimer = null;

/** Call when the app opens, before its first request. */
export function watchOpening() {
  clearTimeout(openedTimer);
  opening = true;
}

const notify = () => listeners.forEach((listener) => listener());

export function subscribeToServerNotice(listener) {
  listeners.add(listener);
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/**
 * One notice for all waiting requests, or null.
 * @returns {'offline' | 'failed' | 'slow' | 'stopped' | null}
 */
export function getServerNotice() {
  const statuses = new Set([...waiting].map(({ status }) => status));
  // "Stopped" comes last: it is only true once nothing else is being tried.
  const notice = ['failed', 'slow', 'stopped'].find((status) => statuses.has(status)) ?? null;
  return notice && !navigator.onLine ? 'offline' : notice;
}

/** Start over with every request that is not being sent right now. */
export function tryAgain() {
  for (const { resume } of waiting) resume?.(true);
}

function setStatus(request, status) {
  request.status = status;
  notify();
}

/** The API always answers in JSON, so anything else comes from the hosting. */
function isFromHosting({ headers }) {
  const type = headers?.['content-type'];
  return Boolean(type) && !/json/i.test(type);
}

function isUnreachable(error) {
  if (axios.isCancel(error) || !axios.isAxiosError(error)) return false;
  const { response } = error;
  return !response || [502, 503, 504].includes(response.status) || isFromHosting(response);
}

/** Send once. Resolves to null when the server could not be reached. */
async function attempt(send, config, request) {
  const slowTimer = setTimeout(() => setStatus(request, 'slow'), SLOW_MS);
  try {
    const response = await send({ ...config, timeout: WAKE_TIMEOUT_MS });
    return isFromHosting(response) ? null : response;
  } catch (error) {
    if (isUnreachable(error)) return null;
    throw error;
  } finally {
    clearTimeout(slowTimer);
  }
}

/**
 * Wait `delay` ms, or without a delay until resumed. Ends early when the
 * connection returns. Resolves to whether to count retries from zero again.
 */
function pause(request, signal, delay) {
  return new Promise((resolve, reject) => {
    let timer;
    const end = (settle, value) => {
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      signal?.removeEventListener('abort', onAbort);
      request.resume = null;
      settle(value);
    };
    const onOnline = () => end(resolve, true);
    const onAbort = () => end(reject, new axios.CanceledError());

    if (signal?.aborted) {
      onAbort();
      return;
    }
    window.addEventListener('online', onOnline);
    signal?.addEventListener('abort', onAbort);
    request.resume = (startOver) => end(resolve, startOver);
    if (delay !== undefined) timer = setTimeout(() => end(resolve, false), delay);
  });
}

async function sendUntilAnswered(send, config, request) {
  let failures = 0;
  let retries = 0;
  for (;;) {
    const response = await attempt(send, config, request);
    if (response) return response;

    const stop = navigator.onLine && retries >= MAX_RETRIES;
    setStatus(request, stop ? 'stopped' : 'failed');
    const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)];
    failures += 1;
    // Being offline says nothing about the server, so it doesn't use up retries.
    if (navigator.onLine && !stop) retries += 1;

    const startOver = await pause(request, config.signal, stop ? undefined : delay);
    if (startOver) {
      failures = 0;
      retries = 0;
    }
    if (stop) setStatus(request, 'failed');
  }
}

async function sendWatched(send, config) {
  const request = { status: 'quiet', resume: null };
  waiting.add(request);
  clearTimeout(openedTimer);

  let answered = true;
  try {
    return await sendUntilAnswered(send, config, request);
  } catch (error) {
    // Any other error is an answer from the API, for the caller to handle.
    answered = !axios.isCancel(error);
    throw error;
  } finally {
    waiting.delete(request);
    notify();
    if (answered) {
      // The server is awake: the others needn't sit out their delay.
      for (const { resume } of waiting) resume?.(false);
      if (waiting.size === 0) {
        openedTimer = setTimeout(() => {
          opening = false;
        }, OPENED_AFTER_MS);
      }
    }
  }
}

/**
 * Wrap an Axios adapter. Only GET requests made while the app opens are watched:
 * repeating any other method could change data twice.
 */
export const withWakeUp = (send) => (config) =>
  opening && config.method?.toLowerCase() === 'get' ? sendWatched(send, config) : send(config);
