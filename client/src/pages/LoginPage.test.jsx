import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../test/renderWithProviders.jsx';
import { login } from '../services/authService.js';
import { ApiError } from '../services/apiClient.js';
import { DEMO_ACCOUNTS } from '../config.js';

vi.mock('../services/authService.js', () => ({ login: vi.fn(), logout: vi.fn() }));
// Its own list, so these tests still pass once the real one is emptied.
vi.mock('../config.js', () => ({ DEMO_ACCOUNTS: [] }));

const TEST_ACCOUNTS = [
  { role: 'Member', email: 'member@example.test', password: 'member-pass' },
  { role: 'Staff', email: 'staff@example.test', password: 'staff-pass' },
  { role: 'Admin', email: 'admin@example.test', password: 'admin-pass' },
];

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

  it('shows a spinner while signing in, then restores the button on failure', async () => {
    const user = userEvent.setup();
    let fail;
    vi.mocked(login).mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
    );
    renderRoute('/login');
    const button = screen.getByRole('button', { name: 'Sign in' });
    const originalContent = button.innerHTML;
    expect(button.querySelector('.animate-spin')).toBeNull();

    await fillAndSubmit(user);

    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleName('Signing in…');
    expect(button.querySelectorAll('svg')).toHaveLength(1);
    const spinner = button.querySelector('.animate-spin');
    expect(spinner).toHaveAttribute('aria-hidden', 'true');
    expect(spinner).toHaveClass('motion-reduce:animate-none');
    await user.click(button);
    expect(login).toHaveBeenCalledOnce();

    fail(new ApiError({ status: 401, message: 'Invalid email or password.' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(button).toBeEnabled();
    expect(button.innerHTML).toBe(originalContent);
  });
});

describe('Test accounts on the login page', () => {
  const summary = () => screen.getByText('Just exploring? Use a test account');

  beforeEach(() => {
    vi.mocked(login).mockReset();
    DEMO_ACCOUNTS.splice(0, Infinity, ...TEST_ACCOUNTS);
    // Not in jsdom.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('is hidden when the list is empty', () => {
    DEMO_ACCOUNTS.length = 0;
    renderRoute('/login');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText(/just exploring/i)).not.toBeInTheDocument();
  });

  it('starts closed, opens, and lists every account in order', async () => {
    const user = userEvent.setup();
    renderRoute('/login');
    const panel = summary().closest('details');
    expect(panel).not.toHaveAttribute('open');

    await user.click(summary());

    expect(panel).toHaveAttribute('open');
    expect(panel).toHaveTextContent("Everyone shares these accounts, so don't enter personal");
    const items = within(panel).getAllByRole('listitem');
    expect(items).toHaveLength(TEST_ACCOUNTS.length);
    TEST_ACCOUNTS.forEach(({ role, email, password }, index) => {
      expect(items[index]).toHaveTextContent(role);
      expect(items[index]).toHaveTextContent(email);
      expect(items[index]).toHaveTextContent(password);
    });
  });

  it.each([
    ['Member', 'student'],
    ['Staff', 'teacher'],
    ['Admin', 'admin'],
  ])('signs in as %s and goes to the %s dashboard', async (label, role) => {
    const user = userEvent.setup();
    vi.mocked(login).mockResolvedValue(makeUser({ role }));
    const { router } = renderRoute('/login');

    await user.click(summary());
    await user.click(screen.getByRole('button', { name: `Sign in as ${label}` }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/${role}`));
    const { email, password } = TEST_ACCOUNTS.find((account) => account.role === label);
    expect(login).toHaveBeenCalledExactlyOnceWith({ email, password });
  });

  it('disables the buttons while signing in, then shows the error and allows a retry', async () => {
    const user = userEvent.setup();
    let fail;
    vi.mocked(login).mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
    );
    renderRoute('/login');
    await user.click(summary());
    const staff = screen.getByRole('button', { name: 'Sign in as Staff' });

    await user.click(staff);
    screen
      .getAllByRole('button', { name: /^sign in as/i })
      .forEach((button) => expect(button).toBeDisabled());
    const main = screen.getByRole('button', { name: 'Signing in…' });
    expect(main).toBeDisabled();
    expect(main.querySelector('.animate-spin')).toBeInTheDocument();
    expect(document.querySelectorAll('.animate-spin')).toHaveLength(1);

    fail(
      new ApiError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(staff).toBeEnabled();
    await waitFor(() => expect(staff).toHaveFocus());

    vi.mocked(login).mockResolvedValue(makeUser({ role: 'teacher' }));
    await fillAndSubmit(user);
    await waitFor(() =>
      expect(login).toHaveBeenLastCalledWith({
        email: 'kim@example.test',
        password: 'secret-pass',
      }),
    );
  });
});
