import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../services/apiClient.js';
import * as service from '../../services/backupService.js';
import { makeUser, renderRoute, renderWithStore } from '../../test/renderWithProviders.jsx';
import { saveFile } from '../../utils/saveFile.js';
import { backupFileName } from './backupFile.js';
import BackupPage from './BackupPage.jsx';

vi.mock('../../services/backupService.js', async (original) => ({
  ...(await original()),
  downloadBackup: vi.fn(),
  uploadBackup: vi.fn(),
  fetchUpload: vi.fn(),
  cancelUpload: vi.fn(),
  startRestore: vi.fn(),
  fetchRestore: vi.fn(),
}));
vi.mock('../../utils/saveFile.js', () => ({ saveFile: vi.fn() }));

const admin = makeUser({ role: 'admin' });
const blob = new Blob(['backup']);
const file = new File(['backup'], 'backup.jsonl.gz', { type: 'application/gzip' });
const checked = {
  id: 'u1',
  state: 'valid',
  error: null,
  backup: {
    createdAt: '2026-12-31T10:00:00.000Z',
    tables: [{ name: 'users', label: 'Teachers and students', now: 12, backup: 9 }],
  },
};

let user;
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  vi.resetAllMocks();
  service.downloadBackup.mockResolvedValue(blob);
  service.uploadBackup.mockResolvedValue({ id: 'u1', state: 'checking' });
  service.fetchUpload.mockResolvedValue(checked);
  service.cancelUpload.mockResolvedValue();
  service.startRestore.mockResolvedValue({ id: 'r1', state: 'loading' });
});
afterEach(() => vi.useRealTimers());

const nextPoll = () => act(() => vi.advanceTimersByTimeAsync(2_000));
const button = (name) => screen.getByRole('button', { name });

async function chooseFile() {
  await user.click(button('Choose a backup…'));
  await user.upload(screen.getByLabelText('Backup file'), file);
  await nextPoll();
}

async function goToConfirm() {
  await chooseFile();
  await user.click(button('Continue'));
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByLabelText('Your password'), 'secret-password');
  await user.click(button('Download current data'));
  await dialog.findByText('Backup saved');
  await user.click(button('Continue'));
}

async function confirm() {
  await user.type(screen.getByLabelText('Type RESTORE to confirm'), 'RESTORE');
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByLabelText('Your password'), 'secret-password');
  await user.click(button('Replace all data'));
}

describe('BackupPage', () => {
  it('is for admins only', async () => {
    const { router } = renderRoute('/admin/backup', { user: makeUser({ role: 'teacher' }) });
    await waitFor(() => expect(router.state.location.pathname).toBe('/teacher'));
  });

  it('asks for the password and saves the file under the local time', async () => {
    renderWithStore(<BackupPage />, { user: admin });
    expect(screen.getByText('Keep backup files safe')).toBeVisible();
    await user.click(button('Download a backup'));
    expect(screen.getByText('Enter your password.')).toBeVisible();
    expect(service.downloadBackup).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Your password'), 'secret-password');
    await user.click(button('Download a backup'));
    expect(await screen.findByText('Backup saved')).toBeVisible();
    expect(saveFile).toHaveBeenCalledWith(
      expect.stringMatching(/^e-learning-app-\d{4}-\d\d-\d\d-\d{4}\.jsonl\.gz$/),
      blob,
    );
    expect(screen.getByLabelText('Your password')).toHaveValue('');
    expect(backupFileName(new Date(2027, 0, 5, 9, 7))).toBe(
      'e-learning-app-2027-01-05-0907.jsonl.gz',
    );
  });

  it.each([
    [
      new ApiError({
        status: 400,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Password is incorrect.',
      }),
      'Password is incorrect.',
    ],
    [
      new ApiError({ code: 'NETWORK_ERROR', message: 'x' }),
      'The download broke off, so nothing was saved. Please try again.',
    ],
  ])('saves nothing when the download fails', async (error, message) => {
    service.downloadBackup.mockRejectedValueOnce(error);
    renderWithStore(<BackupPage />, { user: admin });
    await user.type(screen.getByLabelText('Your password'), 'secret-password');
    await user.click(button('Download a backup'));
    expect(await screen.findByText(message)).toBeVisible();
    expect(saveFile).not.toHaveBeenCalled();
  });
});

describe('restoring', () => {
  it('explains what is wrong with a file', async () => {
    service.fetchUpload.mockResolvedValue({
      id: 'u1',
      state: 'invalid',
      error: 'This is a backup of a different app.',
    });
    renderWithStore(<BackupPage />, { user: admin });
    await chooseFile();
    expect(screen.getByRole('alert')).toHaveTextContent('This is a backup of a different app.');
    expect(screen.getByLabelText('Backup file')).toBeVisible();
  });

  it('compares, requires a backup and the word RESTORE, and then replaces the data', async () => {
    renderWithStore(<BackupPage />, { user: admin });
    await chooseFile();
    const row = screen.getByRole('row', { name: /Teachers and students/ });
    expect(row).toHaveTextContent('129');
    await user.click(button('Continue'));
    expect(button('Continue')).toBeDisabled();
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('Your password'), 'secret-password');
    await user.click(button('Download current data'));
    await dialog.findByText('Backup saved');
    expect(service.downloadBackup).toHaveBeenCalledWith({
      password: 'secret-password',
      uploadId: 'u1',
    });
    await user.click(button('Continue'));

    await user.type(screen.getByLabelText('Type RESTORE to confirm'), 'restore');
    await user.type(dialog.getByLabelText('Your password'), 'secret-password');
    expect(button('Replace all data')).toBeDisabled();
    await user.clear(screen.getByLabelText('Type RESTORE to confirm'));
    await user.type(screen.getByLabelText('Type RESTORE to confirm'), 'RESTORE');
    service.fetchRestore
      .mockResolvedValueOnce({ id: 'r1', state: 'loading', percent: 40 })
      // The server can be out of reach for a moment.
      .mockRejectedValueOnce(new ApiError({ message: 'x' }))
      .mockResolvedValueOnce({ id: 'r1', state: 'done', error: null });
    await user.click(button('Replace all data'));
    await nextPoll();
    expect(screen.getByText('40%')).toBeVisible();
    await nextPoll();
    await nextPoll();
    expect(screen.getByText('All data was replaced')).toBeVisible();
    expect(button('Reload the app')).toBeVisible();
  });

  it('cannot be closed while it runs, and shows a failure', async () => {
    service.fetchRestore.mockResolvedValue({ id: 'r1', state: 'loading', percent: 10 });
    renderWithStore(<BackupPage />, { user: admin });
    await goToConfirm();
    await confirm();
    await nextPoll();
    const dialog = screen.getByRole('dialog');
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    fireEvent.click(dialog);
    expect(fireEvent.keyDown(dialog, { key: 'Escape' })).toBe(false);
    expect(within(dialog).queryByRole('button')).toBeNull();
    expect(within(dialog).getByText('Loading the backup…')).toBeVisible();

    service.fetchRestore.mockResolvedValue({
      id: 'r1',
      state: 'failed',
      error: 'The restore failed. Nothing was changed.',
    });
    await nextPoll();
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing was changed.');
    await user.click(button('Close'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('removes the file from the server when cancelled', async () => {
    renderWithStore(<BackupPage />, { user: admin });
    await chooseFile();
    await user.click(button('Cancel'));
    expect(service.cancelUpload).toHaveBeenCalledWith('u1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
