import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';

const SECRET = 's'.repeat(40);
const viaProxy = (req, ip, secret = SECRET) =>
  req.set('X-Origin-Secret', secret).set('X-Vercel-Forwarded-For', ip);

describe('trusted proxy', () => {
  it('refuses requests that bypass the website, except health checks', async () => {
    const app = createApp({ ...env, ORIGIN_SECRET: SECRET });
    const direct = await request(app).get('/api/v1/lessons');
    expect([direct.status, direct.body.error.code]).toEqual([403, 'DIRECT_ACCESS_REFUSED']);
    const forged = await viaProxy(request(app).get('/api/v1/lessons'), '1.1.1.1', 'wrong');
    expect(forged.status).toBe(403);
    expect((await request(app).get('/api/v1/health/live')).status).toBe(200);
    expect((await viaProxy(request(app).get('/api/v1/lessons'), '1.1.1.1')).status).toBe(401);
  });

  it('gives each visitor behind the proxy their own rate limit', async () => {
    const app = createApp({ ...env, ORIGIN_SECRET: SECRET, RATE_LIMIT_MAX: 1 });
    const get = async (ip) => (await viaProxy(request(app).get('/api/v1/lessons'), ip)).status;
    expect(await get('1.1.1.1')).toBe(401);
    expect(await get('1.1.1.1')).toBe(429);
    expect(await get('2.2.2.2')).toBe(401);
  });

  it('ignores the visitor header when no secret is configured', async () => {
    const app = createApp({ ...env, RATE_LIMIT_MAX: 1 });
    const get = (ip) => request(app).get('/api/v1/lessons').set('X-Vercel-Forwarded-For', ip);
    expect((await get('1.1.1.1')).status).toBe(401);
    expect((await get('2.2.2.2')).status).toBe(429);
  });
});
