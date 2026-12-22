import { describe, expect, it } from 'vitest';
import { parseEnv as parse } from './env.js';

const SECRET = 'x'.repeat(32);
const parseEnv = (source) => parse({ JWT_ACCESS_SECRET: SECRET, ...source });

describe('parseEnv', () => {
  it('applies defaults and splits CORS origins', () => {
    const env = parseEnv({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/app',
      CORS_ORIGINS: 'http://a.test, http://b.test ,',
    });

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(5000);
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
    expect(Object.isFrozen(env)).toBe(true);
    expect(env.COOKIE_SECURE).toBe(false);
    const production = {
      MONGODB_URI: 'mongodb://x',
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://a.test',
    };
    expect(parseEnv(production).COOKIE_SECURE).toBe(true);
    expect(parseEnv({ ...production, COOKIE_SECURE: 'false' }).COOKIE_SECURE).toBe(false);
  });

  it('accepts Atlas SRV connection strings', () => {
    const env = parseEnv({ MONGODB_URI: 'mongodb+srv://u:p@cluster0.example.net/app' });
    expect(env.MONGODB_URI).toMatch(/^mongodb\+srv:/);
  });

  it('refuses example or missing settings in production', () => {
    const production = { MONGODB_URI: 'mongodb://x', NODE_ENV: 'production' };
    expect(() => parseEnv(production)).toThrow(/CORS_ORIGINS/);
    expect(() =>
      parseEnv({
        ...production,
        CORS_ORIGINS: 'https://a.test',
        JWT_ACCESS_SECRET: 'replace-with-a-long-random-secret-at-least-32-chars',
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('takes all Cloudinary values or none', () => {
    const base = { MONGODB_URI: 'mongodb://x' };
    const values = {
      CLOUDINARY_CLOUD_NAME: 'school',
      CLOUDINARY_API_KEY: '1',
      CLOUDINARY_API_SECRET: 's',
    };
    expect(parseEnv({ ...base, ...values })).toMatchObject(values);
    expect(parseEnv({ ...base, CLOUDINARY_CLOUD_NAME: '' }).CLOUDINARY_CLOUD_NAME).toBeUndefined();
    expect(() => parseEnv({ ...base, ...values, CLOUDINARY_API_SECRET: ' ' })).toThrow(
      /CLOUDINARY_API_SECRET: Set all three/,
    );
  });

  it('fails fast with a readable message when required values are missing or invalid', () => {
    expect(() => parseEnv({})).toThrow(/MONGODB_URI/);
    expect(() => parse({ MONGODB_URI: 'mongodb://x' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => parseEnv({ MONGODB_URI: 'mongodb://x', JWT_ACCESS_SECRET: 'short' })).toThrow(
      /32/,
    );
    expect(() => parseEnv({ MONGODB_URI: 'http://nope' })).toThrow(/mongodb:\/\//);
    expect(() => parseEnv({ MONGODB_URI: 'mongodb://x', PORT: '99999' })).toThrow(/PORT/);
    expect(() => parseEnv({ MONGODB_URI: 'mongodb://x', NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});
