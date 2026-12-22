import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { getAttempt, listAttempts, startAttempt } from '../../services/attemptsService.js';
import { getLesson, listLessons } from '../../services/lessonsService.js';
import { getQuiz, listLessonQuizzes } from '../../services/quizzesService.js';
// Routes load these lazily; load them before the tests start waiting for pages.
import '../lessons/StudentLessonPage.jsx';
import './AttemptPage.jsx';
import './QuizIntroPage.jsx';

vi.mock('../../services/attemptsService.js', () => ({
  listAttempts: vi.fn(),
  startAttempt: vi.fn(),
  getAttempt: vi.fn(),
}));
vi.mock('../../services/lessonsService.js', () => ({ listLessons: vi.fn(), getLesson: vi.fn() }));
vi.mock('../../services/quizzesService.js', () => ({
  getQuiz: vi.fn(),
  listLessonQuizzes: vi.fn(),
}));

const student = makeUser({ role: 'student' });
const lesson = {
  id: 'b'.repeat(24),
  title: 'Cells',
  description: 'The basics',
  content: '<p>Cells are small.</p>',
  type: 'lesson',
  category: '',
  subject: { id: 'a'.repeat(24), name: 'Science' },
  teacher: { id: 'd'.repeat(24), name: 'Tom Teach' },
};
const quiz = {
  id: 'c'.repeat(24),
  title: 'Cells quiz',
  instructions: 'Read carefully.',
  durationSeconds: 300,
  passingScorePercent: 60,
  maxAttempts: 2,
  showAnswersAfterSubmit: false,
  questionCount: 2,
  totalPoints: 3,
  lesson: { id: lesson.id, title: 'Cells' },
};
const attempt = {
  id: 'e'.repeat(24),
  quiz: { id: quiz.id, title: quiz.title },
  attemptNumber: 1,
  status: 'in_progress',
  startedAt: '2026-12-22T00:00:00.000Z',
  serverTime: '2026-12-22T00:00:00.000Z',
  expiresAt: '2026-12-22T00:05:00.000Z',
  submittedAt: null,
  questions: [
    {
      id: '1'.repeat(24),
      type: 'multiple_choice',
      prompt: 'Which is an organelle?',
      options: [
        { id: 'a', text: 'Nucleus' },
        { id: 'b', text: 'Table' },
      ],
      points: 2,
    },
    {
      id: '2'.repeat(24),
      type: 'true_false',
      prompt: 'Cells are alive.',
      options: [
        { id: 'true', text: 'True' },
        { id: 'false', text: 'False' },
      ],
      points: 1,
    },
  ],
};
const page = (items) => ({
  items,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 },
});
const attemptPath = `/student/attempts/${attempt.id}`;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listAttempts).mockResolvedValue(page([]));
  vi.mocked(listLessons).mockResolvedValue(page([lesson]));
  vi.mocked(getLesson).mockResolvedValue(lesson);
  vi.mocked(listLessonQuizzes).mockResolvedValue(page([quiz]));
  vi.mocked(getQuiz).mockResolvedValue(quiz);
  vi.mocked(getAttempt).mockResolvedValue(attempt);
});
afterEach(() => vi.useRealTimers());

describe('student dashboard', () => {
  it('shows quizzes in progress and the newest lessons', async () => {
    vi.mocked(listAttempts).mockResolvedValue(page([attempt]));
    renderRoute('/student', { user: student });

    expect(await screen.findByRole('link', { name: 'Continue Cells quiz' })).toHaveAttribute(
      'href',
      attemptPath,
    );
    expect(await screen.findByRole('link', { name: 'Cells' })).toHaveAttribute(
      'href',
      `/student/lessons/${lesson.id}`,
    );
  });

  it('handles no lessons and failed requests', async () => {
    vi.mocked(listLessons).mockResolvedValueOnce(page([]));
    vi.mocked(listAttempts).mockRejectedValueOnce(new ApiError({ message: 'Server down' }));
    renderRoute('/student', { user: student });
    expect(await screen.findByText('No lessons yet')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
    expect(screen.queryByText('Quizzes in progress')).not.toBeInTheDocument();
  });
});

it('goes from a lesson to its quiz without starting it', async () => {
  const user = userEvent.setup();
  renderRoute(`/student/lessons/${lesson.id}`, { user: student });

  await user.click(await screen.findByRole('link', { name: 'View quiz: Cells quiz' }));
  expect(await screen.findByText('Read carefully.')).toBeInTheDocument();
  expect(await screen.findByText('2 of 2 attempts left')).toBeInTheDocument();
  expect(startAttempt).not.toHaveBeenCalled();
});

describe('quiz instructions', () => {
  const introPath = `/student/quizzes/${quiz.id}`;

  it('starts only after confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(startAttempt).mockResolvedValue(attempt);
    const { router } = renderRoute(introPath, { user: student });

    await user.click(await screen.findByRole('button', { name: 'Start quiz' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start the quiz now?' });
    expect(dialog).toHaveTextContent('You will have 5 min');
    expect(startAttempt).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Start quiz' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(attemptPath));
    expect(startAttempt).toHaveBeenCalledExactlyOnceWith(quiz.id);
  });

  it('shows why starting failed', async () => {
    const user = userEvent.setup();
    vi.mocked(startAttempt).mockRejectedValueOnce(new ApiError({ message: 'Not available.' }));
    renderRoute(introPath, { user: student });

    await user.click(await screen.findByRole('button', { name: 'Start quiz' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Start quiz' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Not available.');
  });

  it('offers to continue an active attempt', async () => {
    vi.mocked(listAttempts).mockResolvedValue(page([attempt]));
    renderRoute(introPath, { user: student });
    expect(await screen.findByRole('link', { name: 'Continue quiz' })).toHaveAttribute(
      'href',
      attemptPath,
    );
    expect(screen.queryByRole('button', { name: 'Start quiz' })).not.toBeInTheDocument();
  });

  it('says when no attempts are left', async () => {
    const ended = { ...attempt, status: 'expired' };
    vi.mocked(listAttempts).mockResolvedValue(page([ended, { ...ended, id: 'f'.repeat(24) }]));
    renderRoute(introPath, { user: student });
    expect(await screen.findByText('No attempts left')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start quiz' })).not.toBeInTheDocument();
  });
});

describe('taking a quiz', () => {
  it('moves between questions, keeps selections, and shows what is answered', async () => {
    const user = userEvent.setup();
    renderRoute(attemptPath, { user: student });

    expect(await screen.findByText('0 of 2 answered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Table' }));
    expect(screen.getByText('1 of 2 answered')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Cells are alive.').closest('legend')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Question 2, not answered' })).toHaveAttribute(
      'aria-current',
      'step',
    );

    await user.click(screen.getByRole('button', { name: 'Question 1, answered' }));
    expect(screen.getByRole('radio', { name: 'Table' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Nucleus' })).not.toBeChecked();
  });

  it('checks with the server at the deadline and closes the quiz', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderRoute(attemptPath, { user: student });
    await screen.findByText('Which is an organelle?');

    vi.mocked(getAttempt).mockResolvedValue({ ...attempt, status: 'expired', questions: [] });
    await act(() => vi.advanceTimersByTimeAsync(301_000));

    expect(await screen.findByText('Time is up')).toBeInTheDocument();
    expect(screen.queryByText('Which is an organelle?')).not.toBeInTheDocument();
  });

  it('shows a not-found state', async () => {
    vi.mocked(getAttempt).mockRejectedValueOnce(new ApiError({ status: 404, message: 'x' }));
    renderRoute(attemptPath, { user: student });
    expect(await screen.findByText('Attempt not found')).toBeInTheDocument();
  });
});
