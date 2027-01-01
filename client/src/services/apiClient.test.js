import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient, setSessionEndedHandler, toApiError } from './apiClient.js';

/** Build an axios-style HTTP error the adapter can reject with. */
function httpError(config, status, code) {
  const error = new Error(`HTTP ${status}`);
  error.config = config;
  error.response = {
    status,
    data: { success: false, error: { code, message: code, details: [] } },
    config,
    headers: {},
  };
  return error;
}

const ok = (config, data = {}) => ({
  data: { success: true, data },
  status: 200,
  config,
  headers: {},
});

describe('apiClient defaults', () => {
  it('uses same-origin /api/v1 with credentials', () => {
    expect(apiClient.defaults.baseURL).toBe('/api/v1');
    expect(apiClient.defaults.withCredentials).toBe(true);
  });
});

describe('toApiError', () => {
  it('reads the API error envelope', () => {
    const error = toApiError({
      response: {
        status: 400,
        data: {
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Check fields.', details: [{ path: 'x' }] },
        },
      },
    });
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Check fields.',
    });
  });

  it('falls back to a generic message for non-envelope responses', () => {
    const error = toApiError({ response: { status: 502, data: '<html>Bad gateway</html>' } });
    expect(error).toMatchObject({ status: 502, code: 'HTTP_ERROR' });
    expect(error.message).not.toContain('<html>');
  });

  it('maps network failures and timeouts', () => {
    expect(toApiError({ code: 'ERR_NETWORK' }).code).toBe('NETWORK_ERROR');
    expect(toApiError({ code: 'ECONNABORTED' }).code).toBe('TIMEOUT');
  });
});

describe('silent session refresh', () => {
  let originalAdapter;
  let sessionEnded;
  let calls;

  /** Route requests by URL to handler functions returning a response or throwing. */
  function useRoutes(routes) {
    apiClient.defaults.adapter = async (config) => {
      calls.push(config.url);
      const handler = routes[config.url];
      if (!handler) throw new Error(`Unexpected request ${config.url}`);
      return handler(config);
    };
  }

  beforeEach(() => {
    originalAdapter = apiClient.defaults.adapter;
    sessionEnded = vi.fn();
    setSessionEndedHandler(sessionEnded);
    calls = [];
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    setSessionEndedHandler(() => {});
  });

  it('refreshes once on 401 and retries the original request', async () => {
    let meCalls = 0;
    useRoutes({
      '/auth/me': (config) => {
        meCalls += 1;
        if (meCalls === 1) throw httpError(config, 401, 'TOKEN_EXPIRED');
        return ok(config, { user: { id: '1' } });
      },
      '/auth/refresh': (config) => ok(config),
    });

    const res = await apiClient.get('/auth/me');

    expect(res.data.data.user.id).toBe('1');
    expect(calls).toEqual(['/auth/me', '/auth/refresh', '/auth/me']);
    expect(sessionEnded).not.toHaveBeenCalled();
  });

  it('shares one refresh between concurrent 401s', async () => {
    const seen = { a: 0, b: 0 };
    let resolveRefresh;
    useRoutes({
      '/a': (config) =>
        seen.a++ === 0 ? Promise.reject(httpError(config, 401, 'TOKEN_EXPIRED')) : ok(config),
      '/b': (config) =>
        seen.b++ === 0 ? Promise.reject(httpError(config, 401, 'TOKEN_EXPIRED')) : ok(config),
      '/auth/refresh': (config) =>
        new Promise((resolve) => {
          resolveRefresh = () => resolve(ok(config));
        }),
    });

    const both = Promise.all([apiClient.get('/a'), apiClient.get('/b')]);
    await vi.waitFor(() => expect(resolveRefresh).toBeTypeOf('function'));
    resolveRefresh();
    await both;

    expect(calls.filter((url) => url === '/auth/refresh')).toHaveLength(1);
  });

  it('ends the session when the refresh fails', async () => {
    useRoutes({
      '/users': (config) => Promise.reject(httpError(config, 401, 'AUTH_REQUIRED')),
      '/auth/refresh': (config) => Promise.reject(httpError(config, 401, 'INVALID_REFRESH_TOKEN')),
    });

    await expect(apiClient.get('/users')).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(sessionEnded).toHaveBeenCalledWith('expired');
  });

  it('retries without ending the session when another request already refreshed', async () => {
    let usersCalls = 0;
    useRoutes({
      '/users': (config) =>
        usersCalls++ === 0 ? Promise.reject(httpError(config, 401, 'TOKEN_EXPIRED')) : ok(config),
      '/auth/refresh': (config) => Promise.reject(httpError(config, 401, 'REFRESH_SUPERSEDED')),
    });

    await apiClient.get('/users');

    expect(sessionEnded).not.toHaveBeenCalled();
    expect(calls).toEqual(['/users', '/auth/refresh', '/users']);
  });

  it('keeps the session when it cannot be refreshed during a restore', async () => {
    useRoutes({
      '/users': (config) => Promise.reject(httpError(config, 401, 'TOKEN_EXPIRED')),
      '/auth/refresh': (config) => Promise.reject(httpError(config, 503, 'CHANGES_PAUSED')),
    });

    await expect(apiClient.get('/users')).rejects.toMatchObject({ code: 'CHANGES_PAUSED' });
    expect(sessionEnded).not.toHaveBeenCalled();
  });

  it('reads the error of a request for a file', async () => {
    useRoutes({
      '/backup/download': (config) => {
        const error = httpError(config, 400, 'INVALID_CURRENT_PASSWORD');
        error.response.data = new Blob([JSON.stringify(error.response.data)]);
        return Promise.reject(error);
      },
    });

    await expect(apiClient.post('/backup/download', {})).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_CURRENT_PASSWORD',
    });
  });

  it('never refreshes for auth endpoints (no loops) or non-401 errors', async () => {
    useRoutes({
      '/auth/login': (config) => Promise.reject(httpError(config, 401, 'INVALID_CREDENTIALS')),
      '/users': (config) => Promise.reject(httpError(config, 403, 'FORBIDDEN')),
    });

    await expect(apiClient.post('/auth/login', {})).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    await expect(apiClient.get('/users')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(calls).toEqual(['/auth/login', '/users']);
  });

  it('ends the session immediately for a deactivated account', async () => {
    useRoutes({
      '/auth/me': (config) => Promise.reject(httpError(config, 403, 'ACCOUNT_INACTIVE')),
    });

    await expect(apiClient.get('/auth/me')).rejects.toMatchObject({ code: 'ACCOUNT_INACTIVE' });
    expect(sessionEnded).toHaveBeenCalledWith('inactive');
  });
});
