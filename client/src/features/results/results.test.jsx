import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { getAttempt, listAttempts } from '../../services/attemptsService.js';
import { listLessons } from '../../services/lessonsService.js';
import { listQuizzes } from '../../services/quizzesService.js';
import {
  getAttemptLimit,
  getAttemptResult,
  getQuizSummary,
  gradeEssays,
  listResults,
  setExtraAttempts,
} from '../../services/reportsService.js';
// Routes load these lazily; load them before the tests start waiting for pages.
import '../attempts/AttemptPage.jsx';
import './MyResultsPage.jsx';
import './ResultDetailPage.jsx';
import './ResultsPage.jsx';

vi.mock('../../services/attemptsService.js', () => ({
  getAttempt: vi.fn(),
  listAttempts: vi.fn(),
  saveAnswers: vi.fn(),
  submitAttempt: vi.fn(),
}));
vi.mock('../../services/lessonsService.js', () => ({ listLessons: vi.fn() }));
vi.mock('../../services/quizzesService.js', () => ({ listQuizzes: vi.fn() }));
vi.mock('../../services/reportsService.js', () => ({
  getAttemptLimit: vi.fn(),
  getAttemptResult: vi.fn(),
  getQuizSummary: vi.fn(),
  gradeEssays: vi.fn(),
  listResults: vi.fn(),
  setExtraAttempts: vi.fn(),
}));

const student = makeUser({ role: 'student' });
const teacher = makeUser({ role: 'teacher' });
const quiz = { id: 'c'.repeat(24), title: 'Cells quiz' };
const attempt = {
  id: 'e'.repeat(24),
  quiz,
  attemptNumber: 1,
  status: 'submitted',
  startedAt: '2026-12-22T00:00:00.000Z',
  expiresAt: '2026-12-22T00:05:00.000Z',
  submittedAt: '2026-12-22T00:03:00.000Z',
  result: {
    earnedPoints: 1,
    totalPoints: 4,
    percentage: 25,
    passed: false,
    correctCount: 1,
    answeredCount: 2,
    questionCount: 3,
  },
};
const ana = { id: 'a'.repeat(24), name: 'Ana Cruz' };
const options = [
  { id: 'a', text: 'Nucleus' },
  { id: 'b', text: 'Table' },
];
const question = { type: 'multiple_choice', options, correctOptionId: 'a', explanation: '' };
const review = [
  {
    ...question,
    id: '1',
    prompt: 'First?',
    points: 1,
    earnedPoints: 1,
    selectedOptionId: 'a',
    isCorrect: true,
  },
  {
    ...question,
    id: '2',
    prompt: 'Second?',
    points: 2,
    earnedPoints: 0,
    selectedOptionId: 'b',
    isCorrect: false,
    explanation: 'Tables are furniture.',
  },
  {
    ...question,
    id: '3',
    prompt: 'Third?',
    points: 1,
    earnedPoints: 0,
    selectedOptionId: null,
    isCorrect: false,
  },
];
const usedUp = { maxAttempts: 1, extraAttempts: 0, used: 1, left: 0 };
const page = (items, pagination = {}) => ({
  items,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1, ...pagination },
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listAttempts).mockResolvedValue(page([attempt]));
  vi.mocked(getAttempt).mockResolvedValue({ ...attempt, questions: [], answers: [] });
  vi.mocked(listQuizzes).mockResolvedValue(page([quiz]));
  vi.mocked(listLessons).mockImplementation(async ({ status }) => ({
    items: [],
    pagination: { page: 1, limit: 1, total: status === 'draft' ? 12 : 34, totalPages: 1 },
  }));
  vi.mocked(listResults).mockResolvedValue(page([{ ...attempt, student: ana }]));
  vi.mocked(getAttemptResult).mockResolvedValue({ ...attempt, student: ana, review });
  vi.mocked(getAttemptLimit).mockResolvedValue(usedUp);
  vi.mocked(getQuizSummary).mockResolvedValue({
    quiz,
    studentCount: 4,
    passedStudentCount: 3,
    finishedCount: 6,
    inProgressCount: 1,
    averagePercentage: 71.5,
    highestPercentage: 100,
    lowestPercentage: 25,
  });
});

describe('student results', () => {
  it('lists finished quizzes, linked to their result', async () => {
    renderRoute('/student/results', { user: student });
    expect(await screen.findByRole('link', { name: 'Cells quiz' })).toHaveAttribute(
      'href',
      `/student/attempts/${attempt.id}`,
    );
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByText('Not passed')).toBeInTheDocument();
    expect(vi.mocked(listAttempts).mock.lastCall[0]).toMatchObject({ status: 'finished' });
  });

  it('shows empty and error states', async () => {
    const user = userEvent.setup();
    vi.mocked(listAttempts).mockRejectedValueOnce(new ApiError({ message: 'Offline' }));
    renderRoute('/student/results', { user: student });
    expect(await screen.findByText("Couldn't load your results")).toBeInTheDocument();
    vi.mocked(listAttempts).mockResolvedValue(page([]));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No results yet')).toBeInTheDocument();
  });

  it('reviews the answers when the quiz allows it', async () => {
    renderRoute(`/student/attempts/${attempt.id}`, { user: student });
    const section = await screen.findByRole('region', { name: 'Answers' });
    expect(within(section).getByText('Your answer, Correct')).toBeInTheDocument();
    expect(within(section).getByText('Your answer, Incorrect')).toBeInTheDocument();
    expect(within(section).getAllByText('Correct answer')).toHaveLength(2);
    expect(within(section).getByText(/Not answered/)).toBeInTheDocument();
    expect(within(section).getByText('Tables are furniture.')).toBeInTheDocument();
  });

  it('says so when the quiz does not show the answers', async () => {
    vi.mocked(getAttemptResult).mockResolvedValue({ ...attempt, student: ana, review: null });
    renderRoute(`/student/attempts/${attempt.id}`, { user: student });
    expect(await screen.findByText(/doesn't show the correct answers/)).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
  });
});

describe('teacher results', () => {
  const lastQuery = () => vi.mocked(listResults).mock.lastCall[0];

  it('shows content counts and the latest results on the dashboard', async () => {
    renderRoute('/teacher', { user: teacher });
    expect(await screen.findByRole('link', { name: 'Ana Cruz' })).toHaveAttribute(
      'href',
      `/teacher/results/${attempt.id}`,
    );
    expect(await screen.findByText('34')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New quiz' })).toHaveAttribute(
      'href',
      '/teacher/quizzes/new',
    );
  });

  it('filters by quiz with a summary, by outcome, and by name', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/teacher/results?page=2', { user: teacher });
    await screen.findByRole('link', { name: 'Ana Cruz' });
    expect(lastQuery()).toMatchObject({ page: 2, quizId: '' });
    expect(getQuizSummary).not.toHaveBeenCalled();

    await screen.findByRole('option', { name: 'Cells quiz' });
    await user.selectOptions(screen.getByLabelText('Quiz'), 'Cells quiz');
    expect(await screen.findByText('71.5%')).toBeInTheDocument();
    expect(screen.getByText('3 of 4')).toBeInTheDocument();
    expect(screen.getByText('1 in progress')).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?quizId=${quiz.id}`);

    await user.selectOptions(screen.getByLabelText('Result'), 'Not passed');
    await user.type(screen.getByLabelText('Search'), 'ana');
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ quizId: quiz.id, passed: 'false', q: 'ana', page: 1 }),
    );
    expect(router.state.location.search).not.toContain('ana');
  });

  it('shows one student until the filter is removed', async () => {
    const user = userEvent.setup();
    renderRoute(`/teacher/results?studentId=${ana.id}`, { user: teacher });
    expect(await screen.findByText(/Showing only Ana Cruz/)).toBeInTheDocument();
    expect(lastQuery().studentId).toBe(ana.id);
    await user.click(screen.getByRole('button', { name: 'Show all students' }));
    await waitFor(() => expect(lastQuery().studentId).toBe(''));
  });

  it('pages through results and reports when none match', async () => {
    const user = userEvent.setup();
    vi.mocked(listResults).mockResolvedValue(
      page([{ ...attempt, student: ana }], { total: 21, totalPages: 2 }),
    );
    renderRoute('/teacher/results', { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(lastQuery().page).toBe(2));

    vi.mocked(listResults).mockResolvedValue(page([]));
    await user.selectOptions(screen.getByLabelText('Result'), 'Passed');
    expect(await screen.findByText('No results found')).toBeInTheDocument();
  });

  it("shows one student's answers", async () => {
    renderRoute(`/teacher/results/${attempt.id}`, { user: teacher });
    expect(await screen.findByRole('heading', { name: 'Ana Cruz' })).toBeInTheDocument();
    expect(screen.getByText("Student's answer, Incorrect")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Results for this student' })).toHaveAttribute(
      'href',
      `/teacher/results?studentId=${ana.id}`,
    );
  });

  it("shows not found for another teacher's result", async () => {
    vi.mocked(getAttemptResult).mockRejectedValueOnce(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Result not found.' }),
    );
    renderRoute(`/teacher/results/${attempt.id}`, { user: teacher });
    expect(await screen.findByText('Result not found')).toBeInTheDocument();
  });
});

describe('review of typed answers', () => {
  const typed = (fields) => ({
    id: '4',
    type: 'fill_blank',
    prompt: 'Plants make food from ____.',
    options: [],
    acceptedAnswers: ['sunlight', 'light'],
    points: 1,
    earnedPoints: 0,
    text: '',
    isCorrect: false,
    explanation: '',
    ...fields,
  });
  const openReview = async (question) => {
    vi.mocked(getAttemptResult).mockResolvedValue({ ...attempt, student: ana, review: [question] });
    renderRoute(`/student/attempts/${attempt.id}`, { user: student });
    return screen.findByRole('region', { name: 'Answers' });
  };

  it('shows a wrong answer with the accepted ones', async () => {
    const region = await openReview(typed({ text: 'moon' }));
    expect(within(region).getByText('moon').closest('li')).toHaveTextContent(
      'Your answer, Incorrect',
    );
    expect(within(region).getAllByText('Accepted answer')).toHaveLength(2);
  });

  it('shows a right answer by itself', async () => {
    const region = await openReview(typed({ text: 'Light', isCorrect: true, earnedPoints: 1 }));
    expect(region).toHaveTextContent('Your answer, Correct');
    expect(within(region).queryByText('Accepted answer')).not.toBeInTheDocument();
  });

  it('marks an empty answer as not answered', async () => {
    const region = await openReview(typed());
    expect(region).toHaveTextContent('Not answered');
    expect(region).not.toHaveTextContent('Your answer');
  });
});

describe('essays', () => {
  const waitingResult = { ...attempt.result, percentage: null, passed: null, needsGrading: true };
  const essay = {
    id: '9'.repeat(24),
    type: 'essay',
    prompt: 'Why do cells divide?',
    points: 4,
    earnedPoints: null,
    text: 'To grow.\nTo heal.',
    comment: '',
  };
  const waiting = {
    ...attempt,
    student: ana,
    result: waitingResult,
    review: [review[0], { ...essay, explanation: 'Growth and repair.' }],
  };
  const url = `/teacher/results/${attempt.id}`;

  it('shows a student that the grade is still to come, without a score', async () => {
    vi.mocked(getAttempt).mockResolvedValue({ ...attempt, result: waitingResult });
    vi.mocked(getAttemptResult).mockResolvedValue({ ...waiting, review: null, essays: [essay] });
    renderRoute(`/student/attempts/${attempt.id}`, { user: student });
    expect(await screen.findByRole('heading', { name: 'Your quiz is submitted' })).toBeVisible();
    expect(screen.getByText('Points so far')).toBeInTheDocument();
    const region = await screen.findByRole('region', { name: 'Your written answers' });
    expect(region).toHaveTextContent('Waiting for grade, 4 points');
    expect(region).toHaveTextContent('To grow.');
    expect(document.body).not.toHaveTextContent(/null|Not passed/);
  });

  it("shows a student the points and the teacher's comment", async () => {
    vi.mocked(getAttemptResult).mockResolvedValue({
      ...attempt,
      review: null,
      essays: [{ ...essay, earnedPoints: 3, comment: 'Good start.' }],
    });
    renderRoute(`/student/attempts/${attempt.id}`, { user: student });
    const region = await screen.findByRole('region', { name: 'Your written answers' });
    expect(region).toHaveTextContent('3 of 4 points');
    expect(region).toHaveTextContent("Teacher's comment: Good start.");
  });

  it('grades every essay after a confirmation and shows the final score', async () => {
    const user = userEvent.setup();
    vi.mocked(getAttemptResult).mockResolvedValue(waiting);
    vi.mocked(gradeEssays)
      .mockRejectedValueOnce(new ApiError({ message: 'Offline' }))
      .mockResolvedValueOnce({
        ...waiting,
        result: { ...attempt.result, percentage: 80, passed: true, needsGrading: false },
        review: [review[0], { ...essay, earnedPoints: 3, comment: 'Good.', explanation: '' }],
      });
    renderRoute(url, { user: teacher });

    const form = await screen.findByRole('form', { name: 'Grade written answers' });
    expect(form).toHaveTextContent('Question 2');
    expect(form).toHaveTextContent('Growth and repair.');
    // The essay is not repeated in the list of answers.
    expect(screen.getAllByText(essay.prompt)).toHaveLength(1);

    const points = screen.getByLabelText('Points (0 to 4)');
    const save = screen.getByRole('button', { name: 'Save grades' });
    await user.click(save);
    expect(screen.getByText('Use a whole number from 0 to 4.')).toBeInTheDocument();
    expect(points).toHaveFocus();
    await user.type(points, '5');
    await user.click(save);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.clear(points);
    await user.type(points, '3');
    await user.type(screen.getByLabelText(/Comment for the student/), 'Good.');
    await user.click(save);
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Save grades' });
    await user.click(confirm);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Offline');
    await user.click(confirm);

    expect(gradeEssays).toHaveBeenLastCalledWith(attempt.id, [
      { questionId: essay.id, points: 3, comment: 'Good.' },
    ]);
    expect(await screen.findByText('80%')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Grade written answers' })).not.toBeInTheDocument();
    expect(screen.getByText('Grades saved.')).toBeInTheDocument();
  });

  it('leads from the dashboard to the attempts that need a grade', async () => {
    const user = userEvent.setup();
    vi.mocked(listResults).mockImplementation(async ({ needsGrading }) =>
      page([waiting], { total: needsGrading ? 2 : 1 }),
    );
    renderRoute('/teacher', { user: teacher });
    expect(await screen.findByText('2 submissions are waiting for your grade')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Grade essays' }));

    const filter = await screen.findByLabelText('Result');
    expect(filter).toHaveDisplayValue('Waiting for grade');
    expect(vi.mocked(listResults).mock.lastCall[0]).toMatchObject({ needsGrading: 'true' });
    await user.selectOptions(filter, 'Passed');
    await waitFor(() =>
      expect(vi.mocked(listResults).mock.lastCall[0]).toMatchObject({
        needsGrading: '',
        passed: 'true',
      }),
    );
  });

  it('counts what waits for a grade in the quiz summary', async () => {
    vi.mocked(getQuizSummary).mockResolvedValue({
      quiz,
      studentCount: 1,
      passedStudentCount: 0,
      finishedCount: 1,
      needsGradingCount: 1,
      inProgressCount: 0,
      averagePercentage: null,
      highestPercentage: null,
      lowestPercentage: null,
    });
    renderRoute(`/teacher/results?quizId=${quiz.id}`, { user: teacher });
    expect(await screen.findByText('1 waiting for a grade')).toBeInTheDocument();
    expect(screen.queryByText(/Lowest/)).not.toBeInTheDocument();
  });
});

describe('extra attempts', () => {
  const url = `/teacher/results/${attempt.id}`;
  const ids = { quizId: quiz.id, studentId: ana.id };

  it('gives a student another attempt and takes it back', async () => {
    const user = userEvent.setup();
    vi.mocked(setExtraAttempts)
      .mockResolvedValueOnce({ ...usedUp, extraAttempts: 1, left: 1 })
      .mockResolvedValueOnce(usedUp);
    renderRoute(url, { user: teacher });

    expect(await screen.findByText('1 used, 1 allowed, 0 left')).toBeInTheDocument();
    expect(getAttemptLimit).toHaveBeenCalledWith(ids, expect.anything());
    expect(screen.queryByRole('button', { name: 'Take one back' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Give an extra attempt' }));
    expect(setExtraAttempts).toHaveBeenLastCalledWith(ids, 1);
    expect(await screen.findByText('1 used, 2 allowed (1 extra), 1 left')).toBeInTheDocument();
    expect(screen.getByText('Ana Cruz has 1 attempt left.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Take one back' }));
    expect(setExtraAttempts).toHaveBeenLastCalledWith(ids, 0);
    expect(await screen.findByText('1 used, 1 allowed, 0 left')).toBeInTheDocument();
  });

  it('makes up for a limit lowered below what was used', async () => {
    const user = userEvent.setup();
    vi.mocked(getAttemptLimit).mockResolvedValue({ ...usedUp, used: 3 });
    vi.mocked(setExtraAttempts).mockResolvedValue({
      ...usedUp,
      extraAttempts: 3,
      used: 3,
      left: 1,
    });
    renderRoute(url, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Give an extra attempt' }));
    expect(setExtraAttempts).toHaveBeenCalledWith(ids, 3);
  });

  it('stops at the most the server accepts', async () => {
    vi.mocked(getAttemptLimit).mockResolvedValue({ ...usedUp, extraAttempts: 20, left: 20 });
    renderRoute(url, { user: teacher });
    expect(await screen.findByRole('button', { name: 'Give an extra attempt' })).toBeDisabled();
    expect(screen.getByText(/at most 20 extra attempts/)).toBeInTheDocument();
  });

  it('shows why saving failed and changes nothing', async () => {
    const user = userEvent.setup();
    vi.mocked(setExtraAttempts).mockRejectedValueOnce(new ApiError({ message: 'Server down' }));
    renderRoute(url, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Give an extra attempt' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
    expect(screen.getByText('1 used, 1 allowed, 0 left')).toBeInTheDocument();
  });
});
