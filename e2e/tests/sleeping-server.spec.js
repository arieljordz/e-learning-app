import { ownServer } from '../support/ownServer.js';
import { expect, test } from '../support/test.js';

const server = ownServer(5101);

const signInLink = (page) => page.getByRole('main').getByRole('link', { name: 'Sign in' });

test.use({ baseURL: server.url, serviceWorkers: 'allow' });
test.afterEach(server.stop);

test('the app opens while the server is stopped, and continues when it starts', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await server.start();
  await page.goto('/');
  await expect(signInLink(page)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await server.stop();

  await page.goto('/');
  const notice = page.getByText('Cannot reach the server. Trying again…');
  await expect(notice).toBeVisible();
  await expect(signInLink(page)).toBeHidden();

  await server.start();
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
