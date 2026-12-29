import { defineConfig, devices } from '@playwright/test';
import { BASE_URL } from './support/environment.js';

const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  // Every test makes its own content, so they can run in any order and at once.
  fullyParallel: true,
  workers: CI ? 2 : 3,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    // The service worker would answer requests that tests want to see.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // Students often use phones, so the quiz is tested there too.
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: 'take-quiz.spec.js' },
  ],
  webServer: {
    command: 'npm run build -w client && node e2e/support/start-server.js',
    cwd: '..',
    // The website and the API share one address, as they do when deployed.
    env: { VITE_API_BASE_URL: '/api/v1' },
    url: `${BASE_URL}/api/v1/health`,
    // Never test a server that something else started: it could use live data.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
