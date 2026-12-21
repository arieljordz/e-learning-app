import axios from 'axios';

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
 * Vercel rewrite in production), so HTTP-only auth cookies work without
 * third-party cookie issues. Never put secrets in VITE_* variables.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(toApiError(error)),
);
