import { describe, expect, it } from 'vitest';
import { ApiError, apiClient, toApiError } from './apiClient.js';

describe('apiClient', () => {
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
      details: [{ path: 'x' }],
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
