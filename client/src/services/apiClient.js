import axios from 'axios';
import { noteDataVersion } from './dataVersion.js';
import { withWakeUp } from './serverWakeUp.js';

/**
 * Normalized API error. Components read `code` and `message`; they never
 * parse raw Axios errors.
 */
export class ApiError extends Error {
  constructor({ status = 0, code = 'NETWORK_ERROR', message, details = [] }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Convert an Axios error into an ApiError using the API's error envelope. */
export function toApiError(error) {
  if (error instanceof ApiError) return error;
  if (axios.isCancel(error)) {
    return new ApiError({ code: 'CANCELED', message: 'Request canceled.' });
  }

  const response = error?.response;
  if (!response) {
    return new ApiError({
      code: error?.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your connection and try again.',
    });
  }

  const body = response.data?.error;
  return new ApiError({
    status: response.status,
    code: body?.code ?? 'HTTP_ERROR',
    message: body?.message ?? 'Something went wrong. Please try again.',
    details: body?.details ?? [],
  });
}

/**
 * Shared Axios instance. Same-origin `/api/v1` by default (Vite proxy in dev,
 * the same server in production), so HTTP-only auth cookies work without
 * third-party cookie issues. Never put secrets in VITE_* variables.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  timeout: 15_000,
  adapter: withWakeUp(axios.getAdapter(axios.defaults.adapter)),
  headers: { Accept: 'application/json' },
});

// Auth endpoints never trigger a refresh-and-retry.
const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout'];

let refreshPromise = null;
let onSessionEnded = () => {};

/** Called when the session can't be refreshed (or the account was deactivated). */
export function setSessionEndedHandler(handler) {
  onSessionEnded = handler;
}

/** One refresh at a time: concurrent 401s share the same request. */
function refreshSession() {
  refreshPromise ??= apiClient.post('/auth/refresh').finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

async function handleResponseError(error) {
  noteDataVersion(error?.response?.headers?.['x-data-version']);
  // A file was requested, so the error arrives as a file too.
  if (error?.response?.data instanceof Blob) {
    const text = await error.response.data.text();
    try {
      error.response.data = JSON.parse(text);
    } catch {
      error.response.data = null;
    }
  }
  const apiError = toApiError(error);
  const original = error?.config;

  if (apiError.code === 'ACCOUNT_INACTIVE') {
    onSessionEnded('inactive');
    throw apiError;
  }

  const canRefresh =
    apiError.status === 401 &&
    original &&
    !original._retried &&
    !NO_REFRESH_PATHS.some((path) => original.url?.endsWith(path));

  if (!canRefresh) throw apiError;

  original._retried = true;
  try {
    await refreshSession();
  } catch (refreshError) {
    // A backup is being restored. Should that fail, this session goes on.
    if (refreshError?.code === 'CHANGES_PAUSED') throw refreshError;
    // Another tab or request already rotated the token and set new cookies: just retry.
    if (refreshError?.code !== 'REFRESH_SUPERSEDED') {
      onSessionEnded('expired');
      throw apiError;
    }
  }
  return apiClient(original);
}

apiClient.interceptors.response.use((response) => {
  noteDataVersion(response.headers?.['x-data-version']);
  return response;
}, handleResponseError);
