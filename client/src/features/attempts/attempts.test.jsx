import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import {
  getAttempt,
  listAttempts,
  saveAnswers,
  startAttempt,
  submitAttempt,
} from '../../services/attemptsService.js';
import { listClasses } from '../../services/classesService.js';
import { getAttemptResult } from '../../services/reportsService.js';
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
  saveAnswers: vi.fn(),
  submitAttempt: vi.fn(),
}));
vi.mock('../../services/classesService.js', () => ({ listClasses: vi.fn() }));
vi.mock('../../services/reportsService.js', () => ({ getAttemptResult: vi.fn() }));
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
  result: null,
  answers: [],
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
const finished = {
  ...attempt,
  status: 'submitted',
  submittedAt: '2026-12-22T00:03:00.000Z',
  questions: [],
  result: {
    earnedPoints: 2,
    totalPoints: 3,
    percentage: 66.67,
    passed: true,
    correctCount: 1,
    answeredCount: 2,
    questionCount: 2,
  },
};
/** The student's attempts, filtered by status as the server does. */
function mockAttempts(items) {
  vi.mocked(listAttempts).mockImplementation(async ({ status }) =>
    page(
      items.filter(
        ({ result }) => !status || (status === 'finished' ? Boolean(result) : result === null),
      ),
    ),
  );
}
const attemptPath = `/student/attempts/${attempt.id}`;

beforeEach(() => {
  vi.resetAllMocks();
  mockAttempts([]);
  vi.mocked(listClasses).mockResolvedValue(page([]));
  vi.mocked(listLessons).mockResolvedValue(page([lesson]));
  vi.mocked(getLesson).mockResolvedValue(lesson);
  vi.mocked(listLessonQuizzes).mockResolvedValue(page([quiz]));
  vi.mocked(getQuiz).mockResolvedValue(quiz);
  vi.mocked(getAttempt).mockResolvedValue(attempt);
  vi.mocked(getAttemptResult).mockResolvedValue({ ...finished, review: null });
  vi.mocked(saveAnswers).mockImplementation(async (id, answers) => answers);
});
afterEach(() => vi.useRealTimers());

describe('student dashboard', () => {
  it('shows quizzes in progress, recent results, and the newest lessons', async () => {
    mockAttempts([attempt, { ...finished, id: 'f'.repeat(24) }]);
    renderRoute('/student', { user: student });

    const results = await screen.findByRole('list', { name: 'Recent results' });
    expect(within(results).getByRole('link', { name: 'Cells quiz' })).toHaveAttribute(
      'href',
      `/student/attempts/${'f'.repeat(24)}`,
    );
    expect(within(results).getByText('66.67%')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Continue quiz: Cells quiz' })).toHaveAttribute(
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
    mockAttempts([attempt]);
    renderRoute(introPath, { user: student });
    expect(await screen.findByRole('link', { name: 'Continue quiz' })).toHaveAttribute(
      'href',
      attemptPath,
    );
    expect(screen.queryByRole('button', { name: 'Start quiz' })).not.toBeInTheDocument();
  });

  it('counts extra attempts from the teacher', async () => {
    vi.mocked(getQuiz).mockResolvedValue({ ...quiz, maxAttempts: 1, extraAttempts: 1 });
    mockAttempts([finished]);
    renderRoute(`/student/quizzes/${quiz.id}`, { user: student });
    expect(await screen.findByText('1 of 2 attempts left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start quiz' })).toBeInTheDocument();
  });

  it('shows a past attempt that waits for a grade', async () => {
    const result = { ...finished.result, percentage: null, passed: null, needsGrading: true };
    vi.mocked(listAttempts).mockResolvedValue(page([{ ...finished, result }]));
    renderRoute(`/student/quizzes/${quiz.id}`, { user: student });
    expect(await screen.findByText('Waiting for grade')).toBeInTheDocument();
    expect(screen.queryByText(/null|Not passed/)).not.toBeInTheDocument();
  });

  it('says when no attempts are left', async () => {
    const ended = { ...finished, status: 'expired', submittedAt: null };
    mockAttempts([ended, { ...ended, id: 'f'.repeat(24) }]);
    renderRoute(introPath, { user: student });
    expect(await screen.findByText('No attempts left')).toBeInTheDocument();
    expect(screen.getAllByText('66.67%, Passed')).toHaveLength(2);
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
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Question 2, not answered' })).toHaveAttribute(
      'aria-current',
      'step',
    );

    await user.click(screen.getByRole('button', { name: 'Question 1, answered' }));
    expect(screen.getByRole('radio', { name: 'Table' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Nucleus' })).not.toBeChecked();
  });

  const lastSave = () => vi.mocked(saveAnswers).mock.lastCall[1];

  it('saves each choice, with a later choice numbered higher', async () => {
    const user = userEvent.setup();
    renderRoute(attemptPath, { user: student });
    await user.click(await screen.findByRole('radio', { name: 'Table' }));
    const [first] = lastSave();
    expect(first).toMatchObject({ questionId: attempt.questions[0].id, selectedOptionId: 'b' });

    await user.click(screen.getByRole('radio', { name: 'Nucleus' }));
    await waitFor(() => expect(lastSave()[0].selectedOptionId).toBe('a'));
    expect(lastSave()[0].clientSeq).toBeGreaterThan(first.clientSeq);
    expect(await screen.findByText('All answers saved')).toBeInTheDocument();
  });

  it('restores saved answers and shows the time left by the server clock', async () => {
    vi.mocked(getAttempt).mockResolvedValue({
      ...attempt,
      serverTime: '2026-12-22T00:03:55.000Z',
      answers: [{ questionId: attempt.questions[0].id, selectedOptionId: 'b', clientSeq: 7 }],
    });
    renderRoute(attemptPath, { user: student });
    expect(await screen.findByRole('radio', { name: 'Table' })).toBeChecked();
    expect(screen.getByRole('timer')).toHaveTextContent(/^1:0[45]$/);
    expect(saveAnswers).not.toHaveBeenCalled();
  });

  it('keeps a failed save, retries it, and warns before leaving', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(saveAnswers).mockRejectedValueOnce(new ApiError({ message: 'Offline' }));
    renderRoute(attemptPath, { user: student });

    await user.click(await screen.findByRole('radio', { name: 'Table' }));
    expect(await screen.findByText('Not saved. Trying again…')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Table' })).toBeChecked();
    await user.click(screen.getByRole('link', { name: /^Leave quiz/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await act(() => vi.advanceTimersByTimeAsync(3_100));
    expect(await screen.findByText('All answers saved')).toBeInTheDocument();
    expect(lastSave()[0].selectedOptionId).toBe('b');
  });

  it('sends choices made during a save in the next request', async () => {
    const user = userEvent.setup();
    let finishFirst;
    vi.mocked(saveAnswers).mockImplementationOnce(
      (id, answers) =>
        new Promise((resolve) => {
          finishFirst = () => resolve(answers);
        }),
    );
    renderRoute(attemptPath, { user: student });
    await user.click(await screen.findByRole('radio', { name: 'Table' }));
    await user.click(screen.getByRole('radio', { name: 'Nucleus' }));
    expect(saveAnswers).toHaveBeenCalledOnce();
    expect(screen.getByText('Saving…')).toBeInTheDocument();

    await act(async () => finishFirst());
    await waitFor(() => expect(saveAnswers).toHaveBeenCalledTimes(2));
    expect(lastSave()[0].selectedOptionId).toBe('a');
    expect(screen.getByRole('radio', { name: 'Nucleus' })).toBeChecked();
  });

  it('uses the whole screen while the quiz runs, and brings the navigation back after', async () => {
    renderRoute(attemptPath, { user: student });
    await screen.findByRole('timer');
    expect(screen.queryByRole('navigation', { name: /^Student/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Leave quiz/ })).toHaveAttribute(
      'href',
      `/student/quizzes/${quiz.id}`,
    );
  });

  it('opens every question from a panel on small screens', async () => {
    const user = userEvent.setup();
    renderRoute(attemptPath, { user: student });
    await user.click(await screen.findByRole('button', { name: 'All questions' }));
    const panel = screen.getByRole('dialog', { name: 'All questions' });
    expect(panel).toHaveTextContent('0 of 2 answered');

    await user.click(within(panel).getByRole('button', { name: 'Question 2, not answered' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Cells are alive.').closest('legend')).toHaveFocus();
  });

  it('goes from the review back to an unanswered question', async () => {
    const user = userEvent.setup();
    renderRoute(attemptPath, { user: student });
    await user.click(await screen.findByRole('button', { name: 'Review and submit' }));
    expect(screen.getByRole('heading', { name: 'Review your answers' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: /Cells are alive.*Not answered/ }));
    expect(screen.getByRole('radio', { name: 'True' })).toBeInTheDocument();
  });

  it('submits after the review and shows the score', async () => {
    const user = userEvent.setup();
    vi.mocked(submitAttempt).mockResolvedValue(finished);
    renderRoute(attemptPath, { user: student });

    await user.click(await screen.findByRole('radio', { name: 'Table' }));
    expect(screen.queryByRole('button', { name: 'Submit quiz' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review and submit' }));
    const review = screen.getByRole('region', { name: 'Review your answers' });
    expect(review).toHaveTextContent('1 of 2 questions unanswered');
    expect(review).toHaveTextContent("can't change your answers after submitting");
    expect(submitAttempt).not.toHaveBeenCalled();

    vi.mocked(getAttempt).mockResolvedValue(finished);
    await user.click(screen.getByRole('button', { name: 'Submit quiz' }));
    expect(await screen.findByText('66.67%')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nice work, you passed' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Student navigation' })).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.queryByText('Time is up')).not.toBeInTheDocument();
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(submitAttempt).toHaveBeenCalledExactlyOnceWith(attempt.id);
  });

  it('does not submit while answers are unsaved', async () => {
    const user = userEvent.setup();
    vi.mocked(saveAnswers)
      .mockRejectedValueOnce(new ApiError({ message: 'Offline' }))
      .mockRejectedValueOnce(new ApiError({ message: 'Offline' }));
    renderRoute(attemptPath, { user: student });
    await user.click(await screen.findByRole('radio', { name: 'Table' }));
    await screen.findByText('Not saved. Trying again…');

    await user.click(screen.getByRole('button', { name: 'Review and submit' }));
    await user.click(screen.getByRole('button', { name: 'Submit quiz' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("aren't saved yet");
    expect(screen.getByRole('button', { name: 'Submit quiz' })).toBeEnabled();
    expect(submitAttempt).not.toHaveBeenCalled();
  });

  it('submits by itself when time runs out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(submitAttempt).mockResolvedValue(finished);
    renderRoute(attemptPath, { user: student });
    await screen.findByText('Which is an organelle?');

    vi.mocked(getAttempt).mockResolvedValue({
      ...finished,
      submittedAt: '2026-12-22T00:05:00.200Z',
    });
    await act(() => vi.advanceTimersByTimeAsync(301_000));

    expect(submitAttempt).toHaveBeenCalledExactlyOnceWith(attempt.id);
    expect(await screen.findByText('Time is up')).toBeInTheDocument();
    expect(screen.queryByText('Which is an organelle?')).not.toBeInTheDocument();
  });

  it('shows the result when the attempt was closed elsewhere', async () => {
    const user = userEvent.setup();
    vi.mocked(saveAnswers).mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'ATTEMPT_CLOSED', message: 'This attempt has ended.' }),
    );
    renderRoute(attemptPath, { user: student });
    const option = await screen.findByRole('radio', { name: 'Table' });
    vi.mocked(getAttempt).mockResolvedValue(finished);
    await user.click(option);
    expect(await screen.findByText('66.67%')).toBeInTheDocument();
  });

  describe('with a typed answer', () => {
    const blank = {
      id: '3'.repeat(24),
      type: 'fill_blank',
      prompt: 'Plants make food from ____.',
      options: [],
      points: 1,
    };
    const withBlank = { ...attempt, questions: [blank, attempt.questions[0]] };
    let user;

    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      vi.mocked(getAttempt).mockResolvedValue(withBlank);
    });

    it('saves while typing, but not on every key', async () => {
      renderRoute(attemptPath, { user: student });
      await user.type(await screen.findByLabelText('Your answer'), 'sun');
      expect(saveAnswers).not.toHaveBeenCalled();
      expect(screen.getByText('Saving…')).toBeInTheDocument();
      expect(screen.getByText('1 of 2 answered')).toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(1_000));
      expect(saveAnswers).toHaveBeenCalledOnce();
      expect(lastSave()).toEqual([
        { questionId: blank.id, text: 'sun', clientSeq: expect.any(Number) },
      ]);
      expect(await screen.findByText('All answers saved')).toBeInTheDocument();
    });

    it('keeps saving during steady typing', async () => {
      renderRoute(attemptPath, { user: student });
      const field = await screen.findByLabelText('Your answer');
      for (const key of 'abcd') {
        await user.type(field, key);
        await act(() => vi.advanceTimersByTimeAsync(400));
      }
      expect(saveAnswers).toHaveBeenCalled();
    });

    it('saves at once when moving on, and restores the text', async () => {
      renderRoute(attemptPath, { user: student });
      await user.type(await screen.findByLabelText('Your answer'), 'sunlight');
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(lastSave()[0].text).toBe('sunlight');
      await user.click(screen.getByRole('button', { name: 'Previous' }));
      expect(screen.getByLabelText('Your answer')).toHaveValue('sunlight');
    });

    it('saves what was typed when the page is left', async () => {
      const { unmount } = renderRoute(attemptPath, { user: student });
      await user.type(await screen.findByLabelText('Your answer'), 'sun');
      expect(saveAnswers).not.toHaveBeenCalled();
      unmount();
      expect(lastSave()[0].text).toBe('sun');
    });

    it('writes an essay over several lines', async () => {
      const essay = { ...blank, type: 'essay', prompt: 'Why?' };
      vi.mocked(getAttempt).mockResolvedValue({ ...withBlank, questions: [essay] });
      renderRoute(attemptPath, { user: student });
      const field = await screen.findByLabelText('Your answer');
      expect(field).toHaveAttribute('maxlength', '5000');
      await user.type(field, 'One{Enter}Two');
      expect(screen.getByText(/^7 of 5000 characters/)).toBeInTheDocument();
      await user.tab();
      expect(lastSave()).toEqual([
        { questionId: essay.id, text: 'One\nTwo', clientSeq: expect.any(Number) },
      ]);
    });

    it('counts a cleared answer as unanswered', async () => {
      vi.mocked(getAttempt).mockResolvedValue({
        ...withBlank,
        answers: [{ questionId: blank.id, text: 'sun', clientSeq: 7 }],
      });
      renderRoute(attemptPath, { user: student });
      const field = await screen.findByLabelText('Your answer');
      expect(field).toHaveValue('sun');
      await user.clear(field);
      expect(screen.getByText('0 of 2 answered')).toBeInTheDocument();
      await user.tab();
      expect(lastSave()[0].text).toBe('');
    });
  });

  it('shows a not-found state', async () => {
    vi.mocked(getAttempt).mockRejectedValueOnce(new ApiError({ status: 404, message: 'x' }));
    renderRoute(attemptPath, { user: student });
    expect(await screen.findByText('Attempt not found')).toBeInTheDocument();
  });
});
