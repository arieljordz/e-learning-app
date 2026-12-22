import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import {
  changeLessonStatus,
  createLesson,
  getLesson,
  listLessons,
  updateLesson,
} from '../../services/lessonsService.js';
import { listLessonQuizzes } from '../../services/quizzesService.js';
import { listSubjects } from '../../services/subjectsService.js';
// Routes load these lazily; load them before the tests start waiting for pages.
import './LessonEditorPage.jsx';
import './LessonPreviewPage.jsx';
import './LessonsPage.jsx';
import './StudentLessonPage.jsx';
import './StudentLessonsPage.jsx';

vi.mock('../../services/lessonsService.js', () => ({
  listLessons: vi.fn(),
  getLesson: vi.fn(),
  createLesson: vi.fn(),
  updateLesson: vi.fn(),
  changeLessonStatus: vi.fn(),
}));
vi.mock('../../services/quizzesService.js', () => ({ listLessonQuizzes: vi.fn() }));
vi.mock('../../services/subjectsService.js', () => ({ listSubjects: vi.fn() }));
// The real editor is covered in RichTextEditor.test.jsx; jsdom can't type into it.
vi.mock('./RichTextEditor.jsx', () => ({
  default: ({ label, initialHtml, onChange }) => (
    <textarea
      aria-label={label}
      defaultValue={initialHtml}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const teacher = makeUser({ role: 'teacher' });
const student = makeUser({ role: 'student' });
const science = { id: 'a'.repeat(24), name: 'Science', isArchived: false };
const lesson = {
  id: 'b'.repeat(24),
  title: 'Cells',
  description: 'The basics',
  content: '<h2>Intro</h2><p>Cells are small.</p>',
  type: 'lesson',
  category: '',
  subject: science,
  teacher: { id: teacher.id, name: 'Tom Teach' },
  status: 'draft',
  publishedAt: null,
  updatedAt: '2026-12-22T00:00:00.000Z',
};
const page = (items) => ({
  items,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 },
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listLessons).mockResolvedValue(page([lesson]));
  vi.mocked(getLesson).mockResolvedValue(lesson);
  vi.mocked(listSubjects).mockResolvedValue(page([science]));
  vi.mocked(listLessonQuizzes).mockResolvedValue(page([]));
});

describe('teacher lesson list', () => {
  it('lists lessons with status and links, and filters by status', async () => {
    const user = userEvent.setup();
    renderRoute('/teacher/lessons', { user: teacher });

    expect(await screen.findByRole('link', { name: 'Cells' })).toHaveAttribute(
      'href',
      `/teacher/lessons/${lesson.id}`,
    );
    expect(within(screen.getByRole('table')).getByText('Draft')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Status'), 'archived');
    await waitFor(() =>
      expect(listLessons).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'archived', page: 1 }),
        expect.anything(),
      ),
    );
  });

  it('shows an empty state and a retryable error', async () => {
    const user = userEvent.setup();
    vi.mocked(listLessons)
      .mockRejectedValueOnce(new ApiError({ message: 'Unable to reach the server.' }))
      .mockResolvedValueOnce(page([]));
    renderRoute('/teacher/lessons', { user: teacher });

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No lessons yet')).toBeInTheDocument();
  });
});

describe('lesson editor', () => {
  it('validates, creates a draft, and opens its preview', async () => {
    const user = userEvent.setup();
    vi.mocked(createLesson).mockResolvedValue(lesson);
    const { router } = renderRoute('/teacher/lessons/new', { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Save lesson' }));
    expect(screen.getByText('Required.')).toBeInTheDocument();
    expect(screen.getByText('Choose a subject.')).toBeInTheDocument();
    expect(createLesson).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Title'), 'Cells');
    await user.selectOptions(screen.getByLabelText('Subject'), science.id);
    await user.type(screen.getByLabelText('Content'), 'Text');
    await user.click(screen.getByRole('button', { name: 'Save lesson' }));

    expect(createLesson).toHaveBeenCalledWith({
      title: 'Cells',
      description: '',
      type: 'lesson',
      category: '',
      subjectId: science.id,
      content: 'Text',
    });
    expect(await screen.findByText('Lesson saved.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/teacher/lessons/${lesson.id}`);
  });

  it('sends only changed fields when editing', async () => {
    const user = userEvent.setup();
    vi.mocked(updateLesson).mockResolvedValue(lesson);
    renderRoute(`/teacher/lessons/${lesson.id}/edit`, { user: teacher });

    const title = await screen.findByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Cell biology');
    await user.click(screen.getByRole('button', { name: 'Save lesson' }));

    expect(updateLesson).toHaveBeenCalledWith(lesson.id, { title: 'Cell biology' });
  });

  it('keeps the form and shows the message when saving fails', async () => {
    const user = userEvent.setup();
    vi.mocked(updateLesson).mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'EDIT_CONFLICT', message: 'Reload and try again.' }),
    );
    renderRoute(`/teacher/lessons/${lesson.id}/edit`, { user: teacher });

    await user.type(await screen.findByLabelText('Title'), '!');
    await user.click(screen.getByRole('button', { name: 'Save lesson' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Reload and try again.');
    expect(screen.getByLabelText('Title')).toHaveValue('Cells!');
  });

  it('asks before discarding unsaved changes', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`/teacher/lessons/${lesson.id}/edit`, { user: teacher });
    const editPath = router.state.location.pathname;

    await user.type(await screen.findByLabelText('Title'), '!');
    await user.click(screen.getByRole('link', { name: 'Cancel' }));
    let dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(router.state.location.pathname).toBe(editPath);
    expect(screen.getByLabelText('Title')).toHaveValue('Cells!');

    await user.click(screen.getByRole('link', { name: 'Cancel' }));
    dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Leave' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/teacher/lessons/${lesson.id}`),
    );
  });

  it('previews unsaved changes', async () => {
    const user = userEvent.setup();
    renderRoute(`/teacher/lessons/${lesson.id}/edit`, { user: teacher });

    await user.type(await screen.findByLabelText('Title'), ' v2');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByRole('heading', { name: 'Cells v2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Intro' })).toBeInTheDocument();
  });
});

describe('lesson preview', () => {
  it('publishes a draft', async () => {
    const user = userEvent.setup();
    vi.mocked(getLesson)
      .mockResolvedValueOnce(lesson)
      .mockResolvedValue({ ...lesson, status: 'published' });
    renderRoute(`/teacher/lessons/${lesson.id}`, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(changeLessonStatus).toHaveBeenCalledWith(lesson.id, 'publish');
    expect(await screen.findByText(/Students can read it now/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
  });

  it('shows why a lesson cannot be published', async () => {
    const user = userEvent.setup();
    vi.mocked(changeLessonStatus).mockRejectedValueOnce(
      new ApiError({ status: 409, message: 'A published lesson needs some content.' }),
    );
    renderRoute(`/teacher/lessons/${lesson.id}`, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('needs some content');
  });

  it('confirms before archiving', async () => {
    const user = userEvent.setup();
    renderRoute(`/teacher/lessons/${lesson.id}`, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Archive' }));
    expect(changeLessonStatus).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Archive lesson?' });
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }));
    expect(changeLessonStatus).toHaveBeenCalledWith(lesson.id, 'archive');
  });
});

describe('student lessons', () => {
  it('lists lessons newest first and has no management controls', async () => {
    renderRoute('/student/lessons', { user: student });

    expect(await screen.findByRole('link', { name: 'Cells' })).toHaveAttribute(
      'href',
      `/student/lessons/${lesson.id}`,
    );
    expect(listLessons).toHaveBeenCalledWith(
      expect.objectContaining({ sort: '-publishedAt' }),
      expect.anything(),
    );
    expect(screen.queryByText('New lesson')).not.toBeInTheDocument();
  });

  it('renders content without anything executable', async () => {
    vi.mocked(getLesson).mockResolvedValue({
      ...lesson,
      content:
        '<p>Safe</p><script>window.hacked=1</script><img src="x" onerror="window.hacked=1">' +
        '<a href="javascript:window.hacked=1">bad</a>',
    });
    const { container } = renderRoute(`/student/lessons/${lesson.id}`, { user: student });

    expect(await screen.findByText('Safe')).toBeInTheDocument();
    const content = container.querySelector('.rich-text');
    expect(content.querySelector('script, img')).toBeNull();
    expect(screen.getByText('bad')).not.toHaveAttribute('href');
    expect(window.hacked).toBeUndefined();
  });

  it('explains a lesson that is missing or unpublished', async () => {
    vi.mocked(getLesson)
      .mockReset()
      .mockRejectedValueOnce(new ApiError({ status: 404, message: 'Lesson not found.' }));
    renderRoute(`/student/lessons/${lesson.id}`, { user: student });
    expect(await screen.findByText('Lesson not found')).toBeInTheDocument();
  });

  it('keeps students out of the editor', () => {
    const { router } = renderRoute('/teacher/lessons/new', { user: student });
    expect(router.state.location.pathname).toBe('/student');
  });
});
