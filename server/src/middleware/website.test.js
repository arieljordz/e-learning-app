import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { findWebsiteBuild } from './website.js';

const SITE = 'https://site.example';
const PAGE = '<!doctype html><div id="root"></div>';
const FILES = {
  'index.html': PAGE,
  'sw.js': '// worker',
  'icons/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  'assets/index-abc123.js': '// bundle',
};

const config = { ...env, NODE_ENV: 'production', CORS_ORIGINS: [SITE] };

describe('website', () => {
  let dir;
  let app;

  // A small stand-in for client/dist, so these tests don't need a build.
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'website-test-'));
    for (const [name, text] of Object.entries(FILES)) {
      const file = path.join(dir, name);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, text);
    }
    app = createApp(config, { websiteDir: findWebsiteBuild(config, dir) });
  });

  afterAll(() => rm(dir, { recursive: true, force: true }));

  const expectNotFound = (res) => {
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.text).not.toContain('id="root"');
  };

  describe('pages', () => {
    it.each(['/', '/login', '/student/lessons/507f1f77bcf86cd799439011', '/student/', '/none'])(
      'returns the app page for %s, always rechecked',
      async (url) => {
        const res = await request(app).get(url);

        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/^text\/html/);
        expect(res.headers['cache-control']).toBe('no-cache');
        expect(res.text).toBe(PAGE);
      },
    );

    it('answers 304 when the page has not changed', async () => {
      const { headers } = await request(app).get('/login');
      const res = await request(app).get('/login').set('If-None-Match', headers.etag);

      expect(res.status).toBe(304);
    });

    it('answers HEAD, but no other method', async () => {
      expect((await request(app).head('/login')).status).toBe(200);
      expectNotFound(await request(app).post('/login'));
    });
  });

  describe('files', () => {
    it('caches hashed assets for a year', async () => {
      const res = await request(app).get('/assets/index-abc123.js');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/javascript/);
      expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    });

    it.each(['/index.html', '/sw.js', '/icons/icon.svg'])('always rechecks %s', async (url) => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-cache');
    });

    it.each([
      '/assets/index-old.js',
      '/assets/none',
      '/assets',
      '/none.png',
      '/none%2epng',
      '/.env',
      '/.git/config',
      '/..%2f..%2fpackage.json',
    ])('returns an uncached 404 for %s', async (url) => {
      const res = await request(app).get(url);

      expectNotFound(res);
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('returns 404 for a malformed address', async () => {
      expectNotFound(await request(app).get('/%E0%A4%A'));
    });
  });

  describe('security headers', () => {
    it('allows only the outside services the pages use', async () => {
      const { headers } = await request(app).get('/login');
      const policy = Object.fromEntries(
        headers['content-security-policy'].split(';').map((directive) => {
          const [name, ...sources] = directive.trim().split(' ');
          return [name, sources.join(' ')];
        }),
      );

      expect(policy).toEqual({
        'default-src': "'self'",
        'script-src': "'self'",
        'style-src': "'self' 'unsafe-inline'",
        'img-src': "'self' data: https://res.cloudinary.com",
        'connect-src': "'self' https://api.cloudinary.com",
        'frame-src': 'https://www.youtube-nocookie.com',
        'object-src': "'none'",
        'base-uri': "'self'",
        'form-action': "'self'",
        'frame-ancestors': "'none'",
      });
    });

    it('sends the other security headers and hides the framework', async () => {
      const { headers } = await request(app).get('/login');

      expect(headers).toMatchObject({
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'strict-origin-when-cross-origin',
        'strict-transport-security': expect.stringContaining('max-age='),
        'x-request-id': expect.any(String),
      });
      expect(headers['x-powered-by']).toBeUndefined();
    });

    it("keeps the API's own, stricter policy", async () => {
      const { headers } = await request(app).get('/api/v1/health/live');

      expect(headers['content-security-policy']).not.toMatch(/cloudinary|youtube/);
      expect(headers['referrer-policy']).toBe('no-referrer');
    });
  });

  describe('API next to the website', () => {
    it('still answers, uncached', async () => {
      const res = await request(app).get('/api/v1/health/live');

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('alive');
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it.each(['/api', '/api/none', '/API/none', '/%61pi/none', '/api/v1/none', '/api/v1/none.js'])(
      'returns the JSON 404 for %s',
      async (url) => expectNotFound(await request(app).get(url)),
    );

    it('accepts sign-in requests from the website and refuses other sites', async () => {
      const signIn = (origin) =>
        request(app).post('/api/v1/auth/login').set('Origin', origin).send({});

      const own = await signIn(SITE);
      expect(own.status).toBe(400);
      expect(own.body.error.code).toBe('VALIDATION_ERROR');

      const other = await signIn('https://evil.example');
      expect(other.status).toBe(403);
      expect(other.body.error.code).toBe('CORS_REJECTED');
    });

    it("doesn't count page loads toward the API's request limit", async () => {
      const limited = createApp({ ...config, RATE_LIMIT_MAX: 1 }, { websiteDir: dir });
      await request(limited).get('/login');
      await request(limited).get('/sw.js');

      expect((await request(limited).get('/api/v1/health/live')).status).toBe(200);
      expect((await request(limited).get('/api/v1/health/live')).status).toBe(429);
      expect((await request(limited).get('/login')).status).toBe(200);
    });
  });

  describe('without a build', () => {
    it('finds a build only in production, and only when there is one', () => {
      expect(findWebsiteBuild(config, dir)).toBe(dir);
      expect(findWebsiteBuild(config, path.join(dir, 'none'))).toBeNull();
      expect(findWebsiteBuild({ ...config, NODE_ENV: 'development' }, dir)).toBeNull();
    });

    it('serves the API only', async () => {
      const apiOnly = createApp(config);

      expectNotFound(await request(apiOnly).get('/'));
      expectNotFound(await request(apiOnly).get('/login'));
      expect((await request(apiOnly).get('/api/v1/health/live')).status).toBe(200);
    });
  });
});
