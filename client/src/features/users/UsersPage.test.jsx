import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderWithStore } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { createUser, listUsers, setUserStatus } from '../../services/usersService.js';
import UsersPage from './UsersPage.jsx';

vi.mock('../../services/usersService.js', () => ({
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  setUserStatus: vi.fn(),
  resetUserPassword: vi.fn(),
}));

const admin = makeUser({ role: 'admin', firstName: 'Ada', lastName: 'Admin' });
const teacher = makeUser({ role: 'teacher', firstName: 'Tom', lastName: 'Teach' });

const page = (items) => ({
  items,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 },
});

describe('UsersPage', () => {
  beforeEach(() => {
    vi.mocked(listUsers)
      .mockReset()
      .mockResolvedValue(page([admin, teacher]));
    vi.mocked(createUser).mockReset();
    vi.mocked(setUserStatus).mockReset();
  });

  it('lists users and hides self-destructive actions on your own row', async () => {
    renderWithStore(<UsersPage />, { user: admin });

    const adminRow = (await screen.findByText(/Ada Admin/)).closest('tr');
    const teacherRow = screen.getByText('Tom Teach').closest('tr');

    expect(within(adminRow).getByText('(you)')).toBeInTheDocument();
    expect(within(adminRow).queryByRole('button', { name: /deactivate/i })).toBeNull();
    expect(within(adminRow).queryByRole('button', { name: /more actions/i })).toBeNull();
    await userEvent.click(
      within(teacherRow).getByRole('button', { name: 'More actions for Tom Teach' }),
    );
    expect(within(teacherRow).getByRole('button', { name: 'Deactivate Tom Teach' })).toBeVisible();
  });

  it('shows an empty state', async () => {
    vi.mocked(listUsers).mockResolvedValue(page([]));
    renderWithStore(<UsersPage />, { user: admin });
    expect(await screen.findByText('No users found')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    const user = userEvent.setup();
    vi.mocked(listUsers)
      .mockRejectedValueOnce(new ApiError({ message: 'Unable to reach the server.' }))
      .mockResolvedValueOnce(page([teacher]));
    renderWithStore(<UsersPage />, { user: admin });

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Tom Teach')).toBeInTheDocument();
  });

  it('filters by role and resets to page 1', async () => {
    const user = userEvent.setup();
    renderWithStore(<UsersPage />, { user: admin });
    await screen.findByText('Tom Teach');

    await user.selectOptions(screen.getByLabelText('Role'), 'teacher');

    await waitFor(() =>
      expect(listUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ role: 'teacher', page: 1 }),
        expect.anything(),
      ),
    );
  });

  it('validates and creates a user', async () => {
    const user = userEvent.setup();
    vi.mocked(createUser).mockResolvedValue(makeUser({ email: 'new@example.test' }));
    renderWithStore(<UsersPage />, { user: admin });
    await screen.findByText('Tom Teach');

    await user.click(screen.getByRole('button', { name: 'New user' }));
    const dialog = screen.getByRole('dialog', { name: 'New user' });
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));
    expect(within(dialog).getAllByText('Required.')).toHaveLength(2);
    expect(createUser).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('First name'), 'Nia');
    await user.type(within(dialog).getByLabelText('Last name'), 'New');
    await user.type(within(dialog).getByLabelText('Email'), 'new@example.test');
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'teacher');
    await user.type(within(dialog).getByLabelText('Temporary password'), 'temporary-pass-1');
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));

    expect(createUser).toHaveBeenCalledWith({
      firstName: 'Nia',
      lastName: 'New',
      email: 'new@example.test',
      role: 'teacher',
      password: 'temporary-pass-1',
    });
    expect(await screen.findByText(/Created new@example.test/)).toBeInTheDocument();
  });

  it('shows EMAIL_TAKEN on the email field', async () => {
    const user = userEvent.setup();
    vi.mocked(createUser).mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: 'EMAIL_TAKEN',
        message: 'An account with this email already exists.',
      }),
    );
    renderWithStore(<UsersPage />, { user: admin });
    await screen.findByText('Tom Teach');

    await user.click(screen.getByRole('button', { name: 'New user' }));
    const dialog = screen.getByRole('dialog', { name: 'New user' });
    await user.type(within(dialog).getByLabelText('First name'), 'Dup');
    await user.type(within(dialog).getByLabelText('Last name'), 'User');
    await user.type(within(dialog).getByLabelText('Email'), 'dup@example.test');
    await user.type(within(dialog).getByLabelText('Temporary password'), 'temporary-pass-1');
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));

    expect(
      await within(dialog).findByText('An account with this email already exists.'),
    ).toBeVisible();
    expect(within(dialog).getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('confirms before deactivating and reloads the list', async () => {
    const user = userEvent.setup();
    vi.mocked(setUserStatus).mockResolvedValue({ ...teacher, isActive: false });
    renderWithStore(<UsersPage />, { user: admin });
    await screen.findByText('Tom Teach');

    await user.click(screen.getByRole('button', { name: 'More actions for Tom Teach' }));
    await user.click(screen.getByRole('button', { name: 'Deactivate Tom Teach' }));
    const dialog = screen.getByRole('dialog', { name: 'Deactivate account?' });
    expect(setUserStatus).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(setUserStatus).toHaveBeenCalledWith(teacher.id, false);
    expect(await screen.findByText(`${teacher.email} is now inactive.`)).toBeInTheDocument();
    expect(listUsers).toHaveBeenCalledTimes(2);
  });
});
