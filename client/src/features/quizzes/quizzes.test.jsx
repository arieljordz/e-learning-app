import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { getLesson, listLessons } from '../../services/lessonsService.js';
import {
  changeQuizStatus,
  createQuiz,
  getQuiz,
  listLessonQuizzes,
  listQuizzes,
  updateQuiz,
} from '../../services/quizzesService.js';
// Routes load these lazily. Loading them up front keeps a slow first import
// from using up the time a test waits for the page.
import '../lessons/LessonPreviewPage.jsx';
import './QuizEditorPage.jsx';
import './QuizPreviewPage.jsx';
import './QuizzesPage.jsx';

vi.mock('../../services/lessonsService.js', () => ({
  listLessons: vi.fn(),
  getLesson: vi.fn(),
  createLesson: vi.fn(),
  updateLesson: vi.fn(),
  changeLessonStatus: vi.fn(),
}));
vi.mock('../../services/quizzesService.js', () => ({
  listQuizzes: vi.fn(),
  listLessonQuizzes: vi.fn(),
  getQuiz: vi.fn(),
  createQuiz: vi.fn(),
  updateQuiz: vi.fn(),
  changeQuizStatus: vi.fn(),
}));

const teacher = makeUser({ role: 'teacher' });
const lesson = {
  id: 'b'.repeat(24),
  title: 'Cells',
  description: '',
  content: '<p>Text</p>',
  type: 'lesson',
  category: '',
  subject: { id: 'a'.repeat(24), name: 'Science', isArchived: false },
  teacher: { id: teacher.id, name: 'Tom Teach' },
  status: 'published',
  publishedAt: null,
  updatedAt: '2026-12-22T00:00:00.000Z',
};
const quiz = {
  id: 'c'.repeat(24),
  title: 'Cells quiz',
  instructions: 'Read carefully.',
  durationSeconds: 300,
  passingScorePercent: 60,
  maxAttempts: 1,
  showAnswersAfterSubmit: false,
  questionCount: 2,
  totalPoints: 3,
  lesson: { id: lesson.id, title: 'Cells', status: 'published' },
  teacher: { id: teacher.id, name: 'Tom Teach' },
  status: 'draft',
  publishedAt: null,
  questions: [
    {
      id: '1'.repeat(24),
      type: 'multiple_choice',
      prompt: 'Which is an organelle?',
      options: [
        { id: 'a', text: 'Nucleus' },
        { id: 'b', text: 'Table' },
      ],
      correctOptionId: 'a',
      points: 2,
      explanation: 'It holds DNA.',
    },
    {
      id: '2'.repeat(24),
      type: 'true_false',
      prompt: 'Cells are alive.',
      options: [
        { id: 'true', text: 'True' },
        { id: 'false', text: 'False' },
      ],
      correctOptionId: 'true',
      points: 1,
      explanation: '',
    },
  ],
};
const page = (items) => ({
  items,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 },
});
const quizUrl = `/teacher/quizzes/${quiz.id}`;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listLessons).mockResolvedValue(page([lesson]));
  vi.mocked(getLesson).mockResolvedValue(lesson);
  vi.mocked(listQuizzes).mockResolvedValue(page([quiz]));
  vi.mocked(listLessonQuizzes).mockResolvedValue(page([quiz]));
  vi.mocked(getQuiz).mockResolvedValue(quiz);
});

describe('quiz list', () => {
  it('lists quizzes with a summary and filters by status', async () => {
    const user = userEvent.setup();
    renderRoute('/teacher/quizzes', { user: teacher });

    expect(await screen.findByRole('link', { name: 'Cells quiz' })).toHaveAttribute(
      'href',
      quizUrl,
    );
    expect(screen.getByText('2 questions, 3 points, 5 min')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Status'), 'archived');
    await waitFor(() =>
      expect(listQuizzes).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'archived', page: 1 }),
        expect.anything(),
      ),
    );
  });

  it('shows empty and error states', async () => {
    vi.mocked(listQuizzes).mockResolvedValueOnce(page([]));
    const { unmount } = renderRoute('/teacher/quizzes', { user: teacher });
    expect(await screen.findByText('No quizzes yet')).toBeInTheDocument();
    unmount();

    vi.mocked(listQuizzes).mockRejectedValueOnce(
      new ApiError({ message: 'Server down', status: 500 }),
    );
    renderRoute('/teacher/quizzes', { user: teacher });
    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
  });

  it('is not available to students', async () => {
    renderRoute('/teacher/quizzes', { user: makeUser({ role: 'student' }) });
    await waitFor(() => expect(listQuizzes).not.toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Quizzes' })).not.toBeInTheDocument();
  });
});

it('shows quizzes under the lesson preview with a link to add one', async () => {
  renderRoute(`/teacher/lessons/${lesson.id}`, { user: teacher });
  expect(await screen.findByRole('link', { name: 'Cells quiz' })).toHaveAttribute('href', quizUrl);
  expect(screen.getByRole('link', { name: 'Add quiz' })).toHaveAttribute(
    'href',
    `/teacher/quizzes/new?lesson=${lesson.id}`,
  );
});

describe('quiz editor', () => {
  it('creates a quiz with both question types', async () => {
    const user = userEvent.setup();
    vi.mocked(createQuiz).mockResolvedValue(quiz);
    renderRoute(`/teacher/quizzes/new?lesson=${lesson.id}`, { user: teacher });

    await screen.findByRole('option', { name: 'Cells' });
    await user.type(screen.getByLabelText('Title'), 'New quiz');
    await user.clear(screen.getByLabelText('Time limit (minutes)'));
    await user.type(screen.getByLabelText('Time limit (minutes)'), '1.5');

    await user.click(screen.getByRole('button', { name: 'Add multiple choice' }));
    const first = within(screen.getByRole('region', { name: /Question 1/ }));
    await user.type(first.getByLabelText('Question'), 'Pick one');
    await user.type(first.getByLabelText('Option 1'), 'Yes');
    await user.type(first.getByLabelText('Option 2'), 'No');
    await user.click(first.getByLabelText('Option 2 is correct'));

    await user.click(screen.getByRole('button', { name: 'Add true/false' }));
    const second = within(screen.getByRole('region', { name: /Question 2/ }));
    await user.type(second.getByLabelText('Question'), 'Is it so?');
    await user.click(second.getByLabelText('False'));

    await user.click(screen.getByRole('button', { name: 'Save quiz' }));

    await waitFor(() => expect(createQuiz).toHaveBeenCalledOnce());
    const [lessonId, payload] = vi.mocked(createQuiz).mock.calls[0];
    expect(lessonId).toBe(lesson.id);
    expect(payload).toMatchObject({
      title: 'New quiz',
      durationSeconds: 90,
      passingScorePercent: 60,
      maxAttempts: 1,
      questions: [
        { type: 'multiple_choice', prompt: 'Pick one', points: 1 },
        { type: 'true_false', prompt: 'Is it so?', correctOptionId: 'false', points: 1 },
      ],
    });
    const [choice, trueFalse] = payload.questions;
    expect(choice.options.map((option) => option.text)).toEqual(['Yes', 'No']);
    expect(choice.correctOptionId).toBe(choice.options[1].id);
    expect(trueFalse).not.toHaveProperty('options');
    expect(await screen.findByText('Quiz saved.')).toBeInTheDocument();
  });

  it('saves the shuffle settings, warning about options that depend on their place', async () => {
    const user = userEvent.setup();
    vi.mocked(updateQuiz).mockResolvedValue(quiz);
    renderRoute(`${quizUrl}/edit`, { user: teacher });

    // The API may be older than the settings, so they can be missing.
    const questions = await screen.findByLabelText('Shuffle the questions for each attempt');
    const options = screen.getByLabelText('Shuffle multiple-choice options for each attempt');
    expect(questions).not.toBeChecked();
    expect(options).not.toBeChecked();
    expect(screen.queryByText(/All of the above/)).not.toBeInTheDocument();

    await user.click(questions);
    await user.click(options);
    expect(screen.getByText(/All of the above/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));
    await waitFor(() =>
      expect(updateQuiz).toHaveBeenCalledWith(quiz.id, {
        shuffleQuestions: true,
        shuffleOptions: true,
      }),
    );
  });

  it('turns on certificates, and says so in the preview', async () => {
    vi.mocked(getQuiz).mockResolvedValue(quiz);
    vi.mocked(updateQuiz).mockResolvedValue({ ...quiz, awardsCertificate: true });
    const user = userEvent.setup();
    renderRoute(`${quizUrl}/edit`, { user: teacher });
    const box = await screen.findByLabelText('Give students who pass a certificate');
    expect(box).not.toBeChecked();
    vi.mocked(getQuiz).mockResolvedValue({ ...quiz, awardsCertificate: true });
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));
    await waitFor(() =>
      expect(updateQuiz).toHaveBeenCalledWith(quiz.id, { awardsCertificate: true }),
    );
    expect(await screen.findByText('Students who pass get a certificate.')).toBeInTheDocument();
  });

  it.each([
    [{ shuffleQuestions: true, shuffleOptions: true }, /^Questions and options are shuffled/],
    [{ shuffleQuestions: true, shuffleOptions: false }, /^Questions are shuffled/],
    [{ shuffleQuestions: false, shuffleOptions: true }, /^Options are shuffled/],
  ])('says in the preview what is shuffled: %o', async (settings, text) => {
    vi.mocked(getQuiz).mockResolvedValue({ ...quiz, ...settings });
    renderRoute(quizUrl, { user: teacher });
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('does not mention shuffling when it is off', async () => {
    renderRoute(quizUrl, { user: teacher });
    expect(await screen.findByRole('heading', { name: 'Cells quiz' })).toBeInTheDocument();
    expect(screen.queryByText(/shuffled/)).not.toBeInTheDocument();
  });

  it('explains what is missing and does not submit', async () => {
    const user = userEvent.setup();
    renderRoute('/teacher/quizzes/new', { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Add multiple choice' }));
    await user.type(screen.getByLabelText('Option 1'), 'Same');
    await user.type(screen.getByLabelText('Option 2'), 'same');
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Some fields need attention');
    expect(screen.getByText('Choose a lesson.')).toBeInTheDocument();
    expect(screen.getByText('Choose the correct answer.')).toBeInTheDocument();
    expect(screen.getByText('Each option must be different.')).toBeInTheDocument();
    expect(createQuiz).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Lesson')).toHaveFocus();
  });

  it('creates a fill-in-the-blank question with several accepted answers', async () => {
    const user = userEvent.setup();
    vi.mocked(createQuiz).mockResolvedValue(quiz);
    renderRoute(`/teacher/quizzes/new?lesson=${lesson.id}`, { user: teacher });

    await screen.findByRole('option', { name: 'Cells' });
    await user.type(screen.getByLabelText('Title'), 'New quiz');
    await user.click(screen.getByRole('button', { name: 'Add fill in the blank' }));
    await user.type(screen.getByLabelText('Question'), 'Plants make food from ____.');
    expect(screen.getByRole('button', { name: 'Remove accepted answer 1' })).toBeDisabled();
    await user.type(screen.getByLabelText('Accepted answer 1'), 'sunlight');
    await user.click(screen.getByRole('button', { name: 'Add accepted answer' }));
    await user.type(screen.getByLabelText('Accepted answer 2'), 'Sunlight ');
    await user.click(screen.getByRole('button', { name: 'Add accepted answer' }));

    await user.click(screen.getByRole('button', { name: 'Save quiz' }));
    expect(screen.getByText('Each accepted answer must be different.')).toBeInTheDocument();
    expect(screen.getByText('Required.')).toBeInTheDocument();
    expect(screen.getByLabelText('Accepted answer 2')).toHaveFocus();
    expect(createQuiz).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Remove accepted answer 3' }));
    await user.clear(screen.getByLabelText('Accepted answer 2'));
    await user.type(screen.getByLabelText('Accepted answer 2'), 'light');
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));

    await waitFor(() => expect(createQuiz).toHaveBeenCalledOnce());
    // The API refuses fields that don't belong to the type, so compare the whole question.
    expect(vi.mocked(createQuiz).mock.calls[0][1].questions).toEqual([
      {
        type: 'fill_blank',
        prompt: 'Plants make food from ____.',
        acceptedAnswers: ['sunlight', 'light'],
        points: 1,
        explanation: '',
      },
    ]);
  });

  it('creates an essay without an answer key', async () => {
    const user = userEvent.setup();
    vi.mocked(createQuiz).mockResolvedValue(quiz);
    renderRoute(`/teacher/quizzes/new?lesson=${lesson.id}`, { user: teacher });

    await screen.findByRole('option', { name: 'Cells' });
    await user.type(screen.getByLabelText('Title'), 'New quiz');
    await user.click(screen.getByRole('button', { name: 'Add essay' }));
    expect(screen.queryByText('Correct answer')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Question'), 'Why?');
    await user.type(screen.getByLabelText(/Model answer/), 'Energy.');
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));

    await waitFor(() => expect(createQuiz).toHaveBeenCalledOnce());
    expect(vi.mocked(createQuiz).mock.calls[0][1].questions).toEqual([
      { type: 'essay', prompt: 'Why?', points: 1, explanation: 'Energy.' },
    ]);
  });

  it('starts with saved questions collapsed, and expands them one by one or all at once', async () => {
    const user = userEvent.setup();
    renderRoute(`${quizUrl}/edit`, { user: teacher });

    const first = await screen.findByRole('button', { name: /^Question 1/ });
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Which is an organelle?')).toBeInTheDocument();
    expect(screen.queryByLabelText('Question')).not.toBeInTheDocument();

    await user.click(first);
    expect(screen.getByLabelText('Question')).toHaveValue('Which is an organelle?');
    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getAllByLabelText('Question')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.queryByLabelText('Question')).not.toBeInTheDocument();
  });

  it('reorders and removes questions, sending only what changed', async () => {
    const user = userEvent.setup();
    vi.mocked(updateQuiz).mockResolvedValue(quiz);
    renderRoute(`${quizUrl}/edit`, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Move question 2 up' }));
    await user.click(screen.getByRole('button', { name: 'Add true/false' }));
    await user.click(screen.getByRole('button', { name: 'Remove question 3' }));
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));

    await waitFor(() => expect(updateQuiz).toHaveBeenCalledOnce());
    const [id, changes] = vi.mocked(updateQuiz).mock.calls[0];
    expect(id).toBe(quiz.id);
    expect(Object.keys(changes)).toEqual(['questions']);
    expect(changes.questions.map((question) => question.id)).toEqual([
      quiz.questions[1].id,
      quiz.questions[0].id,
    ]);
  });

  it('shows server field errors next to the question', async () => {
    const user = userEvent.setup();
    vi.mocked(updateQuiz).mockRejectedValueOnce(
      new ApiError({
        message: 'Please check the submitted fields.',
        status: 400,
        code: 'VALIDATION_ERROR',
        details: [{ path: 'questions.1.prompt', message: 'Server says no.' }],
      }),
    );
    renderRoute(`${quizUrl}/edit`, { user: teacher });

    await user.type(await screen.findByLabelText('Title'), '!');
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));

    const second = within(await screen.findByRole('region', { name: /Question 2/ }));
    expect(await second.findByText('Server says no.')).toBeInTheDocument();
    expect(second.getByLabelText('Question')).toHaveFocus();
  });

  it('warns before leaving with unsaved changes', async () => {
    const user = userEvent.setup();
    renderRoute(`${quizUrl}/edit`, { user: teacher });

    await user.type(await screen.findByLabelText('Title'), '!');
    await user.click(screen.getByRole('link', { name: 'Cancel' }));
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
  });
});

describe('quiz preview', () => {
  it('reveals correct answers only on request', async () => {
    const user = userEvent.setup();
    renderRoute(quizUrl, { user: teacher });

    expect(await screen.findByText('Which is an organelle?')).toBeInTheDocument();
    expect(screen.queryByText('Correct answer')).not.toBeInTheDocument();
    expect(screen.queryByText('It holds DNA.')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Show correct answers'));
    expect(screen.getAllByText('Correct answer')).toHaveLength(2);
    expect(screen.getByText('It holds DNA.')).toBeInTheDocument();
  });

  it('shows the accepted answers of a typed question only on request', async () => {
    const user = userEvent.setup();
    vi.mocked(getQuiz).mockResolvedValue({
      ...quiz,
      questions: [
        {
          id: '3'.repeat(24),
          type: 'fill_blank',
          prompt: 'Plants make food from ____.',
          options: [],
          acceptedAnswers: ['sunlight', 'light'],
          points: 1,
          explanation: '',
        },
      ],
    });
    renderRoute(quizUrl, { user: teacher });

    expect(await screen.findByText('Students type their answer.')).toBeInTheDocument();
    expect(screen.queryByText('sunlight')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Show correct answers'));
    expect(screen.getByText('sunlight')).toBeInTheDocument();
    expect(screen.getAllByText('Accepted answer')).toHaveLength(2);
  });

  it('says that essays are graded by hand', async () => {
    const essay = { id: '4'.repeat(24), type: 'essay', prompt: 'Why?', options: [], points: 5 };
    vi.mocked(getQuiz).mockResolvedValue({ ...quiz, questions: [essay] });
    renderRoute(quizUrl, { user: teacher });
    expect(await screen.findByText(/graded by hand/)).toBeInTheDocument();
  });

  it('publishes, and shows why publishing failed', async () => {
    const user = userEvent.setup();
    vi.mocked(changeQuizStatus)
      .mockRejectedValueOnce(
        new ApiError({ message: 'A published quiz needs at least one question.', status: 409 }),
      )
      .mockResolvedValueOnce({ ...quiz, status: 'published' });
    renderRoute(quizUrl, { user: teacher });

    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('at least one question');

    vi.mocked(getQuiz).mockResolvedValue({ ...quiz, status: 'published' });
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Quiz published.')).toBeInTheDocument();
    expect(changeQuizStatus).toHaveBeenLastCalledWith(quiz.id, 'publish');
    expect(await screen.findByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
  });

  it('shows a not-found state', async () => {
    vi.mocked(getQuiz).mockRejectedValueOnce(
      new ApiError({ message: 'Quiz not found.', status: 404 }),
    );
    renderRoute(quizUrl, { user: teacher });
    expect(await screen.findByText('Quiz not found')).toBeInTheDocument();
  });
});
