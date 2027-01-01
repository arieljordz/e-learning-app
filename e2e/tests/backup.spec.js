import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { ACCOUNTS } from '../support/environment.js';
import { ownServer } from '../support/ownServer.js';
import { expect, signIn, test } from '../support/test.js';

// A restore replaces all data, so this test has a server and database of its own.
const server = ownServer(5102);
test.beforeEach(server.start);
test.afterEach(server.stop);

test('an admin can undo changes with a backup', async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ baseURL: server.url, acceptDownloads: true });
  const page = await context.newPage();
  const { admin, student } = ACCOUNTS;
  await signIn(page.request, admin);
  const subjects = async () => {
    const { data } = await (await page.request.get('/api/v1/subjects')).json();
    return data.items.map(({ name }) => name);
  };
  const kept = `Kept ${randomBytes(4).toString('hex')}`;
  await page.request.post('/api/v1/subjects', { data: { name: kept } });

  await page.goto('/admin/backup');
  await page.getByLabel('Your password').fill(admin.password);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a backup' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^e-learning-app-[\d-]{15}\.jsonl\.gz$/);
  const file = await download.path();
  expect(gunzipSync(await readFile(file)).toString()).toContain(kept);

  await page.request.post('/api/v1/subjects', { data: { name: 'Added later' } });
  const studentContext = await browser.newContext({ baseURL: server.url });
  const studentPage = await studentContext.newPage();
  await signIn(studentPage.request, student);
  await studentPage.goto('/student');

  await page.getByRole('button', { name: 'Choose a backup…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Backup file')
    .setInputFiles({ name: 'backup.jsonl.gz', mimeType: '', buffer: await readFile(file) });
  const row = dialog.getByRole('row', { name: /^Subjects/ });
  await expect(row.getByRole('cell')).toHaveText(['2', '1']);
  await dialog.getByRole('button', { name: 'Continue' }).click();

  await dialog.getByLabel('Your password').fill(admin.password);
  await dialog.getByRole('button', { name: 'Download current data' }).click();
  await expect(dialog.getByText('Backup saved')).toBeVisible();
  await dialog.getByRole('button', { name: 'Continue' }).click();

  await dialog.getByLabel('Type RESTORE to confirm').fill('RESTORE');
  await dialog.getByLabel('Your password').fill(admin.password);
  await dialog.getByRole('button', { name: 'Replace all data' }).click();
  await expect(dialog.getByText(/Loading the backup|Putting the data/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('All data was replaced')).toBeVisible();
  await dialog.getByRole('button', { name: 'Reload the app' }).click();

  // Still signed in, with the old data. The student has to sign in again.
  await expect(page.getByRole('heading', { name: 'Backup', exact: true })).toBeVisible();
  expect(await subjects()).toEqual([kept]);
  await studentPage.getByRole('link', { name: 'Lessons' }).first().click();
  await expect(studentPage).toHaveURL(/\/login/);
  await expect(studentPage.getByText('A backup was restored')).toBeVisible();
  await signIn(studentPage.request, student);
  await studentContext.close();
  await context.close();
});
