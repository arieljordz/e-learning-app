import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderWithStore } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { changePassword } from '../../services/authService.js';
import ChangePasswordForm from './ChangePasswordForm.jsx';

vi.mock('../../services/authService.js', () => ({ changePassword: vi.fn() }));

async function submit(
  user,
  { current = 'old-password', next = 'new-password-1', confirm = next } = {},
) {
  await user.type(screen.getByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('ChangePasswordForm', () => {
  beforeEach(() => vi.mocked(changePassword).mockReset());

  it('checks length and confirmation locally', async () => {
    const user = userEvent.setup();
    renderWithStore(<ChangePasswordForm />, { user: makeUser() });

    await submit(user, { next: 'short', confirm: 'other' });

    expect(screen.getByText('Password must be at least 8 characters.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('shows a wrong current password on its field', async () => {
    const user = userEvent.setup();
    vi.mocked(changePassword).mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Current password is incorrect.',
      }),
    );
    renderWithStore(<ChangePasswordForm />, { user: makeUser() });

    await submit(user);

    expect(await screen.findByText('Current password is incorrect.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
  });

  it('updates the session user and clears the form on success', async () => {
    const user = userEvent.setup();
    const updated = makeUser({ mustChangePassword: false });
    vi.mocked(changePassword).mockResolvedValue(updated);
    const onSuccess = vi.fn();
    const { store } = renderWithStore(<ChangePasswordForm onSuccess={onSuccess} />, {
      user: makeUser({ mustChangePassword: true }),
    });

    await submit(user);

    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(store.getState().auth.user).toEqual(updated);
    expect(screen.getByLabelText('New password')).toHaveValue('');
    expect(onSuccess).toHaveBeenCalledWith(updated);
  });
});
