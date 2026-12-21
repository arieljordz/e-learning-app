import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
    // env.js validates at import time; give tests a deterministic config.
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/elearning_test_placeholder',
      CORS_ORIGINS: 'http://localhost:5173',
      // Pin the in-memory MongoDB to the 8.0 series. Newer default binaries
      // require a recent Visual C++ runtime on Windows. Override via env if needed.
      MONGOMS_VERSION: process.env.MONGOMS_VERSION ?? '8.0.40',
    },
    // mongodb-memory-server may download a MongoDB binary on first run.
    hookTimeout: 120_000,
    testTimeout: 20_000,
    fileParallelism: false,
  },
});
