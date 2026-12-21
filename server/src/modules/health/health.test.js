import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../app.js';
import { connectDatabase, disconnectDatabase } from '../../config/db.js';

describe('GET /api/v1/health', () => {
  let mongo;
  const app = createApp();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongo?.stop();
  });

  it('returns 503 "degraded" when the database is not connected', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.database).toEqual({ state: 'disconnected', reachable: false });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns 200 "ok" once MongoDB is connected and answers a ping', async () => {
    await connectDatabase(mongo.getUri(), { retries: 1 });

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      data: { status: 'ok', database: { state: 'connected', reachable: true } },
    });
    expect(new Date(res.body.data.timestamp).toISOString()).toBe(res.body.data.timestamp);
    expect(res.body.data.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('liveness endpoint returns 200 regardless of database state', async () => {
    await disconnectDatabase();

    const res = await request(app).get('/api/v1/health/live');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: 'alive' }, message: 'OK' });
  });

  it('connectDatabase rejects after exhausting retries on an unreachable server', async () => {
    await expect(
      connectDatabase('mongodb://127.0.0.1:1/unreachable', { retries: 1 }),
    ).rejects.toThrow();
  });
});
