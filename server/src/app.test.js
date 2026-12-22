import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { z } from 'zod';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { validate } from './middleware/validate.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/AppError.js';
import express from 'express';

const ERROR_SHAPE = {
  success: false,
  error: { code: expect.any(String), message: expect.any(String), details: expect.any(Array) },
};

describe('application foundation', () => {
  const app = createApp();

  it('returns the shared error envelope for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject(ERROR_SHAPE);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects malformed JSON with 400 MALFORMED_JSON and no stack trace', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.js/);
  });

  it('rejects oversized bodies with 413', async () => {
    const small = createApp({ ...env, JSON_BODY_LIMIT: '1kb' });
    const res = await request(small)
      .post('/api/v1/health')
      .send({ blob: 'x'.repeat(5000) });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('allows configured CORS origins with credentials', async () => {
    const res = await request(app)
      .get('/api/v1/health/live')
      .set('Origin', 'http://localhost:5173');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects unknown CORS origins with 403', async () => {
    const res = await request(app).get('/api/v1/health/live').set('Origin', 'https://evil.example');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CORS_REJECTED');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get('/api/v1/health/live');

    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });

  it('assigns a request id, reusing a well-formed upstream id', async () => {
    const generated = await request(app).get('/api/v1/health/live');
    expect(generated.headers['x-request-id']).toMatch(/^[\w-]+$/);

    const reused = await request(app).get('/api/v1/health/live').set('X-Request-Id', 'abc-123');
    expect(reused.headers['x-request-id']).toBe('abc-123');

    const rejected = await request(app)
      .get('/api/v1/health/live')
      .set('X-Request-Id', '<script>alert(1)</script>');
    expect(rejected.headers['x-request-id']).not.toContain('<');
  });

  it('rate-limits /api/v1 with 429 in the error envelope', async () => {
    const limited = createApp({ ...env, RATE_LIMIT_MAX: 2 });
    await request(limited).get('/api/v1/health/live');
    await request(limited).get('/api/v1/health/live');
    const res = await request(limited).get('/api/v1/health/live');

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it('serves the OpenAPI document and Swagger UI', async () => {
    const spec = await request(app).get('/api/v1/openapi.json');
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe('3.1.0');
    for (const path of [
      '/health',
      '/health/live',
      '/auth/login',
      '/auth/refresh',
      '/auth/logout',
      '/auth/me',
      '/users',
      '/users/me',
      '/users/me/password',
      '/users/{id}',
      '/users/{id}/status',
      '/users/{id}/password',
      '/classes',
      '/classes/{id}',
      '/classes/{id}/restore',
      '/classes/{id}/candidates',
      '/classes/{id}/students',
      '/classes/{id}/students/{studentId}',
      '/subjects',
      '/subjects/{id}',
      '/subjects/{id}/restore',
      '/media/image-uploads',
      '/lessons',
      '/lessons/{id}',
      '/lessons/{id}/publish',
      '/lessons/{id}/unpublish',
      '/lessons/{id}/restore',
      '/lessons/{lessonId}/quizzes',
      '/quizzes',
      '/quizzes/{id}',
      '/quizzes/{id}/publish',
      '/quizzes/{id}/unpublish',
      '/quizzes/{id}/restore',
      '/quizzes/{quizId}/attempts',
      '/attempts',
      '/attempts/{id}',
      '/attempts/{id}/answers',
      '/attempts/{id}/submit',
      '/attempts/{id}/result',
      '/teacher/results',
      '/teacher/results/{id}/grades',
      '/teacher/quizzes/{id}/summary',
      '/teacher/quizzes/{quizId}/students/{studentId}/attempts',
      '/teacher/quizzes/{id}/analytics',
      '/teacher/classes/{id}/analytics',
      '/achievements',
      '/classes/{id}/leaderboard',
      '/question-banks',
      '/question-banks/{id}',
      '/question-banks/{id}/restore',
      '/certificates',
      '/certificates/{id}',
      '/notifications',
      '/notifications/unread-count',
      '/notifications/read',
      '/notifications/{id}/read',
      '/audit-logs',
    ]) {
      expect(spec.body.paths[path], path).toBeDefined();
    }

    const ui = await request(app).get('/api/v1/docs/');
    expect(ui.status).toBe(200);
    expect(ui.text).toContain('swagger-ui');
  });
});

describe('validate middleware and error handler', () => {
  const testApp = express();
  testApp.use(express.json());
  testApp.post(
    '/items/:id',
    validate({
      params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
      body: z.object({ points: z.coerce.number().positive() }),
    }),
    (req, res) => res.json({ validated: req.validated }),
  );
  testApp.get('/boom', () => {
    throw new Error('secret database detail');
  });
  testApp.get('/conflict', () => {
    throw new AppError('Attempt already submitted.', { statusCode: 409, code: 'CONFLICT' });
  });
  testApp.use(errorHandler);

  it('passes parsed values to the handler', async () => {
    const res = await request(testApp)
      .post('/items/507f1f77bcf86cd799439011')
      .send({ points: '5' });

    expect(res.status).toBe(200);
    expect(res.body.validated.body.points).toBe(5);
  });

  it('returns 400 VALIDATION_ERROR with field details', async () => {
    const res = await request(testApp).post('/items/not-an-id').send({ points: -1 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d) => d.path);
    expect(paths).toContain('id');
  });

  it('hides internal error messages behind a generic 500', async () => {
    const res = await request(testApp).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      details: [],
    });
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });

  it('maps AppError to its status and code', async () => {
    const res = await request(testApp).get('/conflict');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });
});
