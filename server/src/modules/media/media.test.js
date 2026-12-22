import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { signParams } from './cloudinary.js';

const URL = '/api/v1/media/image-uploads';
const withCloudinary = {
  ...env,
  CLOUDINARY_CLOUD_NAME: 'demo-school',
  CLOUDINARY_API_KEY: '123456',
  CLOUDINARY_API_SECRET: 'TOP-SECRET',
};

describe('signParams', () => {
  // Examples from Cloudinary's documentation.
  it.each([
    [{ timestamp: 1315060510 }, 'a21ad0f63beb4de2e5575204b79ab90bffb02c10'],
    [
      {
        timestamp: 1315060510,
        public_id: 'sample_image',
        eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
      },
      'bfd09f95f331f558cbd1320e67aa8d488770583e',
    ],
  ])('signs %j', (params, signature) => {
    expect(signParams(params, 'abcd')).toBe(signature);
  });
});

describe('image uploads', () => {
  useTestDatabase();

  it('gives staff a signed upload without the secret', async () => {
    const app = createApp(withCloudinary);
    for (const role of ['teacher', 'admin']) {
      const { agent } = await signInAs(app, { role });
      const res = await agent.post(URL);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const { url, fields } = res.body.data.upload;
      expect(url).toBe('https://api.cloudinary.com/v1_1/demo-school/image/upload');
      const { api_key: key, signature, ...signed } = fields;
      expect(key).toBe('123456');
      expect(signature).toBe(signParams(signed, 'TOP-SECRET'));
      expect(signed).toMatchObject({ allowed_formats: 'jpg,png,webp,gif', overwrite: 'false' });
      expect(signed.public_id).toMatch(/^lessons\/[0-9a-f-]{36}$/);
      expect(Math.abs(Number(signed.timestamp) - Date.now() / 1000)).toBeLessThan(60);
      expect(res.text).not.toContain('TOP-SECRET');
    }
  });

  it('is refused to students and signed-out visitors', async () => {
    const app = createApp(withCloudinary);
    expect((await request(app).post(URL)).status).toBe(401);
    const { agent } = await signInAs(app, { role: 'student' });
    expect((await agent.post(URL)).status).toBe(403);
  });

  it('puts images in the chosen folder', async () => {
    const app = createApp({ ...withCloudinary, CLOUDINARY_FOLDER: 'school/images' });
    const { agent } = await signInAs(app, { role: 'teacher' });
    const { fields } = (await agent.post(URL)).body.data.upload;
    const { api_key: key, signature, ...signed } = fields;
    expect(key).toBe('123456');
    expect(signed.public_id).toMatch(/^school\/images\/[0-9a-f-]{36}$/);
    expect(signature).toBe(signParams(signed, 'TOP-SECRET'));
  });

  it.each([
    ['Cloudinary is not set up', { CLOUDINARY_CLOUD_NAME: undefined }],
    ['uploading is turned off', { STORAGE_PROVIDER: 'none' }],
  ])('says so when %s', async (_reason, settings) => {
    const app = createApp({ ...withCloudinary, ...settings });
    const { agent } = await signInAs(app, { role: 'teacher' });
    const res = await agent.post(URL);
    expect([res.status, res.body.error.code]).toEqual([409, 'UPLOADS_NOT_CONFIGURED']);
  });
});
