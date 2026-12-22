import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../test/renderWithProviders.jsx';
import { login } from '../services/authService.js';
import { ApiError } from '../services/apiClient.js';

vi.mock('../services/authService.js', () => ({ login: vi.fn(), logout: vi.fn() }));

async function fillAndSubmit(user, { email = 'kim@example.test', password = 'secret-pass' } = {}) {
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  beforeEach(() => vi.mocked(login).mockReset());

  it('validates fields before calling the API', async () => {
    const user = userEvent.setup();
    renderRoute('/login');

    await fillAndSubmit(user, { email: 'not-an-email', password: '' });

    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(login).not.toHaveBeenCalled();
  });

  it('has no site header and says where to get help', () => {
    renderRoute('/login');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByText(/forgot your password/i)).toHaveTextContent('administrator');
  });

  it('signs in and goes to the role dashboard', async () => {
    const user = userEvent.setup();
    vi.mocked(login).mockResolvedValue(makeUser({ role: 'teacher', firstName: 'Kim' }));
    const { router } = renderRoute('/login');

    await fillAndSubmit(user);

    await waitFor(() => expect(router.state.location.pathname).toBe('/teacher'));
    expect(login).toHaveBeenCalledWith({ email: 'kim@example.test', password: 'secret-pass' });
  });

  it('returns to the originally requested page after sign-in', async () => {
    const user = userEvent.setup();
    vi.mocked(login).mockResolvedValue(makeUser({ role: 'admin' }));
    const { router } = renderRoute('/admin/users');
    expect(router.state.location.pathname).toBe('/login');

    await fillAndSubmit(user);

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/users'));
  });

  it('shows the API error and clears the password on failure', async () => {
    const user = userEvent.setup();
    vi.mocked(login).mockRejectedValueOnce(
      new ApiError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      }),
    );
    renderRoute('/login');

    await fillAndSubmit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });
});
