import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderWithStore } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { archiveSubject, createSubject, listSubjects } from '../../services/subjectsService.js';
import SubjectsPage from './SubjectsPage.jsx';

vi.mock('../../services/subjectsService.js', () => ({
  listSubjects: vi.fn(),
  createSubject: vi.fn(),
  updateSubject: vi.fn(),
  archiveSubject: vi.fn(),
  restoreSubject: vi.fn(),
}));

const teacher = makeUser({ role: 'teacher' });
const subject = (name, ownerId) => ({
  id: name,
  name,
  description: '',
  isArchived: false,
  createdBy: { id: ownerId, name: 'Someone' },
});

describe('SubjectsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(listSubjects).mockResolvedValue({
      items: [subject('Mine', teacher.id), subject('Theirs', 'other')],
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });
  });

  it('offers actions only on subjects the teacher created', async () => {
    renderWithStore(<SubjectsPage />, { user: teacher });
    expect(await screen.findByRole('button', { name: 'Edit Mine' })).toBeInTheDocument();
    expect(screen.getByText('Theirs')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Theirs' })).not.toBeInTheDocument();
  });

  it('offers actions on every subject to an admin', async () => {
    renderWithStore(<SubjectsPage />, { user: makeUser({ role: 'admin' }) });
    expect(await screen.findByRole('button', { name: 'Edit Theirs' })).toBeInTheDocument();
  });

  it('shows a duplicate name on the field, then creates the subject', async () => {
    const user = userEvent.setup();
    vi.mocked(createSubject)
      .mockRejectedValueOnce(
        new ApiError({ status: 409, code: 'SUBJECT_NAME_TAKEN', message: 'Already exists.' }),
      )
      .mockResolvedValueOnce(subject('Art', teacher.id));
    renderWithStore(<SubjectsPage />, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'New subject' }));
    const dialog = screen.getByRole('dialog', { name: 'New subject' });
    const submit = within(dialog).getByRole('button', { name: 'Create subject' });
    await user.click(submit);
    expect(within(dialog).getByText('Required.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Name'), 'Art');
    await user.click(submit);
    expect(await within(dialog).findByText('Already exists.')).toBeInTheDocument();
    await user.click(submit);
    expect(createSubject).toHaveBeenLastCalledWith({ name: 'Art', description: '' });
    expect(await screen.findByText('Saved Art.')).toBeInTheDocument();
  });

  it('confirms before archiving', async () => {
    const user = userEvent.setup();
    vi.mocked(archiveSubject).mockResolvedValue(subject('Mine', teacher.id));
    renderWithStore(<SubjectsPage />, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'More actions for Mine' }));
    await user.click(screen.getByRole('button', { name: 'Archive Mine' }));
    const dialog = screen.getByRole('dialog', { name: 'Archive subject?' });
    expect(archiveSubject).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText('Mine was archived.')).toBeInTheDocument();
  });
});
