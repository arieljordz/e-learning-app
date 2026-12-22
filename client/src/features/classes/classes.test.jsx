import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute, renderWithStore } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import {
  addStudents,
  archiveClass,
  createClass,
  getClass,
  listCandidates,
  listClasses,
  removeStudent,
  restoreClass,
  updateClass,
} from '../../services/classesService.js';
import MyClasses from './MyClasses.jsx';
// Routes load these lazily; load them before the tests start waiting for pages.
import './ClassesPage.jsx';
import './ClassPage.jsx';

vi.mock('../../services/classesService.js', () => ({
  listClasses: vi.fn(),
  getClass: vi.fn(),
  createClass: vi.fn(),
  updateClass: vi.fn(),
  archiveClass: vi.fn(),
  restoreClass: vi.fn(),
  listCandidates: vi.fn(),
  addStudents: vi.fn(),
  removeStudent: vi.fn(),
}));

const teacher = makeUser({ role: 'teacher' });
const admin = makeUser({ role: 'admin' });
const ana = { id: 'a'.repeat(24), name: 'Ana Cruz', isActive: true };
const ben = { id: 'b'.repeat(24), name: 'Ben Diaz', isActive: false };
const item = {
  id: 'c'.repeat(24),
  name: 'Grade 7',
  section: 'Rizal',
  teacher: { id: teacher.id, name: 'Tom Teach' },
  studentCount: 2,
  isArchived: false,
  students: [ana, ben],
};
const page = (items, total = items.length) => ({
  items,
  pagination: { page: 1, limit: 20, total, totalPages: 1 },
});
const classUrl = `/teacher/classes/${item.id}`;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listClasses).mockResolvedValue(page([item]));
  vi.mocked(getClass).mockResolvedValue(item);
  vi.mocked(listCandidates).mockResolvedValue(page([]));
});

describe('leaderboard setting', () => {
  it('is sent only when changed, and links to the leaderboard', async () => {
    const user = userEvent.setup();
    vi.mocked(getClass).mockResolvedValue({ ...item, hasLeaderboard: true });
    vi.mocked(updateClass).mockResolvedValue(item);
    renderRoute(classUrl, { user: teacher });
    expect(await screen.findByRole('link', { name: 'Leaderboard' })).toHaveAttribute(
      'href',
      `${classUrl}/leaderboard`,
    );
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByLabelText('Class leaderboard'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateClass).toHaveBeenCalledWith(item.id, {
        name: 'Grade 7',
        section: 'Rizal',
        hasLeaderboard: false,
      }),
    );
  });
});

describe('class list', () => {
  it('lists classes linked to their page, and filters by status', async () => {
    const user = userEvent.setup();
    renderRoute('/teacher/classes', { user: teacher });
    expect(await screen.findByRole('link', { name: 'Grade 7, Rizal' })).toHaveAttribute(
      'href',
      classUrl,
    );
    expect(screen.queryByText('Tom Teach')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Status'), 'archived');
    await waitFor(() =>
      expect(listClasses).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'archived', page: 1 }),
        expect.anything(),
      ),
    );
  });

  it('shows admins the teacher, but no way to create a class', async () => {
    renderRoute('/admin/classes', { user: admin });
    expect(await screen.findByText('Tom Teach')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New class' })).not.toBeInTheDocument();
  });

  it('creates a class and opens it', async () => {
    const user = userEvent.setup();
    vi.mocked(createClass)
      .mockRejectedValueOnce(
        new ApiError({ status: 409, code: 'CLASS_NAME_TAKEN', message: 'Already exists.' }),
      )
      .mockResolvedValueOnce(item);
    const { router } = renderRoute('/teacher/classes', { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'New class' }));
    const dialog = screen.getByRole('dialog', { name: 'New class' });
    const submit = within(dialog).getByRole('button', { name: 'Create class' });
    await user.click(submit);
    expect(within(dialog).getByText('Required.')).toBeInTheDocument();
    expect(createClass).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Name'), 'Grade 7');
    await user.type(within(dialog).getByLabelText('Section (optional)'), 'Rizal');
    await user.click(submit);
    expect(await within(dialog).findByText('Already exists.')).toBeInTheDocument();
    await user.click(submit);
    await waitFor(() => expect(router.state.location.pathname).toBe(classUrl));
    expect(createClass).toHaveBeenLastCalledWith({ name: 'Grade 7', section: 'Rizal' });
  });

  it('shows empty and error states', async () => {
    vi.mocked(listClasses).mockResolvedValueOnce(page([]));
    const { unmount } = renderRoute('/teacher/classes', { user: teacher });
    expect(await screen.findByText('No classes yet')).toBeInTheDocument();
    unmount();

    vi.mocked(listClasses).mockRejectedValueOnce(new ApiError({ message: 'Server down' }));
    renderRoute('/teacher/classes', { user: teacher });
    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
  });

  it('is not available to students', async () => {
    const { router } = renderRoute('/teacher/classes', { user: makeUser({ role: 'student' }) });
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/teacher/classes'));
    expect(screen.queryByRole('heading', { name: 'Classes' })).not.toBeInTheDocument();
  });
});

describe('class page', () => {
  it('lists the students and marks deactivated accounts', async () => {
    renderRoute(classUrl, { user: teacher });
    expect(await screen.findByRole('heading', { name: 'Grade 7, Rizal' })).toBeInTheDocument();
    expect(screen.getByText('2 students')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Ben Diaz/ })).toHaveTextContent('Deactivated');
  });

  it('adds several students, keeping choices between searches', async () => {
    const user = userEvent.setup();
    const cy = { id: '1'.repeat(24), name: 'Cy Go' };
    const di = { id: '2'.repeat(24), name: 'Di Lim' };
    vi.mocked(listCandidates).mockImplementation(async ({ q }) =>
      q ? page([di]) : page([cy, di], 60),
    );
    vi.mocked(addStudents).mockResolvedValue(item);
    renderRoute(classUrl, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Add students' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add students' }));
    expect(dialog.getByRole('button', { name: 'Add to class' })).toBeDisabled();
    await user.click(await dialog.findByLabelText('Cy Go'));
    expect(dialog.getByText('Showing 2 of 60. Search to find others.')).toBeInTheDocument();

    await user.type(dialog.getByLabelText('Search'), 'di');
    await waitFor(() => expect(dialog.queryByLabelText('Cy Go')).not.toBeInTheDocument());
    await user.click(dialog.getByLabelText('Di Lim'));
    expect(dialog.getByText('2 students selected')).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Add to class' }));
    expect(await screen.findByText('2 students added.')).toBeInTheDocument();
    expect(addStudents).toHaveBeenCalledExactlyOnceWith(item.id, [cy.id, di.id]);
    expect(getClass).toHaveBeenCalledTimes(2);
  });

  it('keeps the dialog open when adding fails', async () => {
    const user = userEvent.setup();
    vi.mocked(listCandidates).mockResolvedValue(page([{ id: '1'.repeat(24), name: 'Cy Go' }]));
    vi.mocked(addStudents).mockRejectedValueOnce(new ApiError({ message: 'Class is full.' }));
    renderRoute(classUrl, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Add students' }));
    await user.click(await screen.findByLabelText('Cy Go'));
    await user.click(screen.getByRole('button', { name: 'Add to class' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Class is full.');
    expect(screen.getByLabelText('Cy Go')).toBeChecked();
  });

  it('confirms before removing a student', async () => {
    const user = userEvent.setup();
    vi.mocked(removeStudent).mockResolvedValue(item);
    renderRoute(classUrl, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Remove Ana Cruz' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove student?' });
    expect(dialog).toHaveTextContent('Their quiz results are kept.');
    expect(removeStudent).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Ana Cruz was removed.')).toBeInTheDocument();
    expect(removeStudent).toHaveBeenCalledWith(item.id, ana.id);
  });

  it('edits and archives the class', async () => {
    const user = userEvent.setup();
    vi.mocked(updateClass).mockResolvedValue(item);
    vi.mocked(archiveClass).mockResolvedValue(item);
    renderRoute(classUrl, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.clear(screen.getByLabelText('Section (optional)'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Class saved.')).toBeInTheDocument();
    expect(updateClass).toHaveBeenCalledWith(item.id, { name: 'Grade 7', section: '' });

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    const dialog = screen.getByRole('dialog', { name: 'Archive class?' });
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText('Class archived.')).toBeInTheDocument();
  });

  it('offers only restoring for an archived class', async () => {
    const user = userEvent.setup();
    vi.mocked(getClass).mockResolvedValueOnce({ ...item, isArchived: true });
    vi.mocked(restoreClass).mockResolvedValue(item);
    renderRoute(classUrl, { user: teacher });
    const restore = await screen.findByRole('button', { name: 'Restore class' });
    for (const name of ['Add students', 'Edit', 'Archive', 'Remove Ana Cruz']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    await user.click(restore);
    expect(await screen.findByText('Class restored.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Add students' })).toBeInTheDocument();
  });

  it('shows a not-found state', async () => {
    vi.mocked(getClass).mockRejectedValueOnce(new ApiError({ status: 404, message: 'x' }));
    renderRoute(classUrl, { user: teacher });
    expect(await screen.findByText('Class not found')).toBeInTheDocument();
  });
});

describe('student classes', () => {
  it('shows the classes with their teacher', async () => {
    renderWithStore(<MyClasses />);
    const list = await screen.findByRole('list', { name: 'My classes' });
    expect(list).toHaveTextContent('Grade 7, Rizal');
    expect(list).toHaveTextContent('Tom Teach');
  });

  it('shows nothing without classes', async () => {
    vi.mocked(listClasses).mockResolvedValueOnce(page([]));
    renderWithStore(<MyClasses />);
    await waitFor(() => expect(listClasses).toHaveBeenCalled());
    expect(screen.queryByText('My classes')).not.toBeInTheDocument();
  });
});
