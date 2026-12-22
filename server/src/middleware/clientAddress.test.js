import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env, parseEnv } from '../config/env.js';

const HEADER = 'cf-connecting-ip';

/** Status codes for one request per set of headers, with one request allowed each. */
async function statuses(config, requests) {
  const app = createApp({ ...env, RATE_LIMIT_MAX: 1, ...config });
  const result = [];
  for (const headers of requests) {
    result.push((await request(app).get('/api/v1/lessons').set(headers)).status);
  }
  return result;
}
const from = (address) => ({ [HEADER]: address });

describe('client address', () => {
  it('gives each visitor behind the proxies their own rate limit', async () => {
    const seen = await statuses({ CLIENT_IP_HEADER: HEADER }, [
      from('1.1.1.1'),
      from('1.1.1.1'),
      from('2.2.2.2'),
      from('2001:db8::1'),
    ]);
    expect(seen).toEqual([401, 429, 401, 401]);
  });

  it('does not let a forged X-Forwarded-For escape the limit', async () => {
    const seen = await statuses({ CLIENT_IP_HEADER: HEADER, TRUST_PROXY: 1 }, [
      { ...from('1.1.1.1'), 'X-Forwarded-For': '198.51.100.1' },
      { ...from('1.1.1.1'), 'X-Forwarded-For': '198.51.100.2' },
    ]);
    expect(seen).toEqual([401, 429]);
  });

  it('falls back to the connection address when the header is not a valid address', async () => {
    const seen = await statuses({ CLIENT_IP_HEADER: HEADER }, [
      from('nonsense'),
      from('1.1.1.1, 2.2.2.2'),
    ]);
    expect(seen).toEqual([401, 429]);
  });

  it('ignores the header when it is not configured', async () => {
    expect(await statuses({}, [from('1.1.1.1'), from('2.2.2.2')])).toEqual([401, 429]);
  });

  it('accepts only a header name as the setting', () => {
    const source = { MONGODB_URI: 'mongodb://localhost/x', JWT_ACCESS_SECRET: 's'.repeat(40) };
    const parse = (value) => parseEnv({ ...source, CLIENT_IP_HEADER: value });
    expect(parse('CF-Connecting-IP').CLIENT_IP_HEADER).toBe(HEADER);
    expect(() => parse('not a header')).toThrow('CLIENT_IP_HEADER');
  });
});
