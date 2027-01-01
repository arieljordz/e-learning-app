import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

const START_SERVER = fileURLToPath(new URL('./start-server.js', import.meta.url));

/**
 * A server with a database of its own, for tests that would break the others on
 * the shared one. Each test file needs its own port.
 */
export function ownServer(port) {
  const url = `http://localhost:${port}`;
  let server = null;

  async function isHealthy() {
    try {
      return (await fetch(`${url}/api/v1/health`)).ok;
    } catch {
      return false;
    }
  }

  return {
    url,
    async start() {
      server = spawn(process.execPath, [START_SERVER], {
        env: { ...process.env, E2E_PORT: String(port) },
        stdio: 'ignore',
      });
      await expect.poll(isHealthy, { timeout: 60_000 }).toBe(true);
    },
    async stop() {
      if (!server || server.exitCode !== null || server.signalCode !== null) return;
      const stopped = new Promise((resolve) => server.once('exit', resolve));
      server.kill();
      await stopped;
    },
  };
}
