import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '../support/test.js';

const PORT = 5101;
const URL_ = `http://localhost:${PORT}`;
const START_SERVER = fileURLToPath(new URL('../support/start-server.js', import.meta.url));

const signInLink = (page) => page.getByRole('main').getByRole('link', { name: 'Sign in' });

/** A server of its own: stopping the shared one would break the other tests. */
let server = null;

async function startServer() {
  server = spawn(process.execPath, [START_SERVER], {
    env: { ...process.env, E2E_PORT: String(PORT) },
    stdio: 'ignore',
  });
  await expect
    .poll(
      () =>
        fetch(`${URL_}/api/v1/health`).then(
          ({ ok }) => ok,
          () => false,
        ),
      {
        timeout: 60_000,
      },
    )
    .toBe(true);
}

async function stopServer() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const stopped = new Promise((resolve) => server.once('exit', resolve));
  server.kill();
  await stopped;
}

test.use({ baseURL: URL_, serviceWorkers: 'allow' });
test.afterEach(stopServer);

test('the app opens while the server is stopped, and continues when it starts', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await startServer();
  await page.goto('/');
  await expect(signInLink(page)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await stopServer();

  await page.goto('/');
  const notice = page.getByText('Cannot reach the server. Trying again…');
  await expect(notice).toBeVisible();
  await expect(signInLink(page)).toBeHidden();

  await startServer();
  await expect(signInLink(page)).toBeVisible({ timeout: 15_000 });
  await expect(notice).toBeHidden();
  // Only the app itself is stored, never an answer from the API.
  const stored = await page.evaluate(async () => {
    const names = await globalThis.caches.keys();
    const requests = await Promise.all(
      names.map(async (name) => (await globalThis.caches.open(name)).keys()),
    );
    return requests.flat().map(({ url }) => new URL(url).pathname);
  });
  expect(stored).toContain('/index.html');
  expect(stored.filter((path) => path.startsWith('/api'))).toEqual([]);
});
