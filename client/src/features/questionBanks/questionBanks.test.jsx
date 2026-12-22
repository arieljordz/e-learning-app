import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { listLessons } from '../../services/lessonsService.js';
import {
  archiveQuestionBank,
  createQuestionBank,
  getQuestionBank,
  listQuestionBanks,
  restoreQuestionBank,
  updateQuestionBank,
} from '../../services/questionBanksService.js';
import { getQuiz, listQuizzes, updateQuiz } from '../../services/quizzesService.js';
import { downloadCsv } from '../../utils/csv.js';
// Routes load these lazily; load them before the tests start waiting for pages.
import '../quizzes/QuizEditorPage.jsx';
import '../quizzes/QuizPreviewPage.jsx';
import './QuestionBankPage.jsx';
import './QuestionBanksPage.jsx';

vi.mock('../../services/questionBanksService.js', () => ({
  archiveQuestionBank: vi.fn(),
  createQuestionBank: vi.fn(),
  getQuestionBank: vi.fn(),
  listQuestionBanks: vi.fn(),
  restoreQuestionBank: vi.fn(),
  updateQuestionBank: vi.fn(),
}));
vi.mock('../../services/quizzesService.js', () => ({
  changeQuizStatus: vi.fn(),
  createQuiz: vi.fn(),
  getQuiz: vi.fn(),
  listQuizzes: vi.fn(),
  updateQuiz: vi.fn(),
}));
vi.mock('../../services/lessonsService.js', () => ({ listLessons: vi.fn() }));
vi.mock('../../utils/csv.js', async (load) => ({ ...(await load()), downloadCsv: vi.fn() }));

const teacher = makeUser({ role: 'teacher' });
const question = (digit, prompt, points = 1) => ({
  id: digit.repeat(24),
  type: 'true_false',
  prompt,
  options: [
    { id: 'true', text: 'True' },
    { id: 'false', text: 'False' },
  ],
  correctOptionId: 'true',
  points,
  explanation: '',
});
const bank = {
  id: 'b'.repeat(24),
  title: 'Plants bank',
  description: 'Grade 7',
  questionCount: 2,
  teacher: { id: teacher.id, name: 'Tom Teach' },
  isArchived: false,
  updatedAt: '2026-12-22T00:00:00.000Z',
  questions: [question('1', 'Plants are alive.'), question('2', 'Leaves are green.')],
};
const quiz = {
  id: 'c'.repeat(24),
  title: 'Cells quiz',
  instructions: '',
  durationSeconds: 300,
  passingScorePercent: 60,
  maxAttempts: 1,
  showAnswersAfterSubmit: false,
  questionCount: 1,
  totalPoints: 1,
  lesson: { id: 'd'.repeat(24), title: 'Cells', status: 'published' },
  status: 'draft',
  questions: [question('3', 'Cells are alive.')],
};
const page = (items) => ({
  items,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 },
});
const URL = '/teacher/question-banks';
const editQuiz = `/teacher/quizzes/${quiz.id}/edit`;
const csvFile = (text, name = 'questions.csv') => {
  const file = new File([text], name, { type: 'text/csv' });
  // jsdom files can't be read this way.
  file.arrayBuffer = async () => new TextEncoder().encode(text).buffer;
  return file;
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listQuestionBanks).mockResolvedValue(page([bank]));
  vi.mocked(getQuestionBank).mockResolvedValue(bank);
  vi.mocked(listQuizzes).mockResolvedValue(page([quiz]));
  vi.mocked(getQuiz).mockResolvedValue(quiz);
  vi.mocked(listLessons).mockResolvedValue(page([]));
});

describe('question banks', () => {
  it('lists banks and filters by status', async () => {
    const user = userEvent.setup();
    renderRoute(URL, { user: teacher });
    expect(await screen.findByRole('link', { name: 'Plants bank' })).toHaveAttribute(
      'href',
      `${URL}/${bank.id}`,
    );
    await user.selectOptions(screen.getByLabelText('Status'), 'archived');
    await waitFor(() =>
      expect(listQuestionBanks).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'archived' }),
        expect.anything(),
      ),
    );
  });

  it('shows an empty state and an error', async () => {
    vi.mocked(listQuestionBanks).mockResolvedValueOnce(page([]));
    const { unmount } = renderRoute(URL, { user: teacher });
    expect(await screen.findByText('No question banks yet')).toBeInTheDocument();
    unmount();
    vi.mocked(listQuestionBanks).mockRejectedValueOnce(new Error('No connection.'));
    renderRoute(URL, { user: teacher });
    expect(await screen.findByText("Couldn't load question banks")).toBeInTheDocument();
  });

  it('creates a bank after checking it', async () => {
    const user = userEvent.setup();
    vi.mocked(createQuestionBank).mockResolvedValue(bank);
    renderRoute(`${URL}/new`, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Add essay' }));
    await user.click(screen.getByRole('button', { name: 'Save question bank' }));
    expect(screen.getAllByText('Required.')).toHaveLength(2);
    expect(createQuestionBank).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Title'), 'New bank');
    await user.type(screen.getByLabelText('Question'), 'Why?');
    await user.click(screen.getByRole('button', { name: 'Save question bank' }));
    await waitFor(() =>
      expect(createQuestionBank).toHaveBeenCalledWith({
        title: 'New bank',
        description: '',
        questions: [{ type: 'essay', prompt: 'Why?', points: 1, explanation: '' }],
      }),
    );
    expect(await screen.findByText('Question bank saved.')).toBeInTheDocument();
  });

  it('sends only what changed and shows errors from the API at the question', async () => {
    const user = userEvent.setup();
    vi.mocked(updateQuestionBank).mockRejectedValueOnce(
      new ApiError({
        message: 'Please check the submitted fields.',
        code: 'VALIDATION_ERROR',
        status: 400,
        details: [{ path: 'questions.1.prompt', message: 'Too long.' }],
      }),
    );
    renderRoute(`${URL}/${bank.id}`, { user: teacher });
    await user.type(await screen.findByLabelText('Title'), '!');
    await user.click(screen.getByRole('button', { name: 'Save question bank' }));
    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    expect(updateQuestionBank).toHaveBeenCalledWith(bank.id, { title: 'Plants bank!' });
  });

  it('archives, restores, and exports', async () => {
    const user = userEvent.setup();
    const { unmount } = renderRoute(`${URL}/${bank.id}`, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Export questions' }));
    const [name, text] = vi.mocked(downloadCsv).mock.calls[0];
    expect(name).toBe('Plants bank');
    expect(text).toContain('True/false,Plants are alive.,1,True');

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    const dialog = screen.getByRole('dialog', { name: 'Archive question bank?' });
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText('Question bank archived.')).toBeInTheDocument();
    expect(archiveQuestionBank).toHaveBeenCalledWith(bank.id);
    unmount();

    vi.mocked(getQuestionBank).mockResolvedValueOnce({ ...bank, isArchived: true });
    renderRoute(`${URL}/${bank.id}`, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Restore question bank' }));
    expect(restoreQuestionBank).toHaveBeenCalledWith(bank.id);
    expect(await screen.findByLabelText('Title')).toHaveValue('Plants bank');
  });
});

describe('questions in the quiz editor', () => {
  it('copies chosen questions from a bank without their ids', async () => {
    const user = userEvent.setup();
    vi.mocked(updateQuiz).mockResolvedValue(quiz);
    renderRoute(editQuiz, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Add from a question bank' }));
    const dialog = screen.getByRole('dialog', { name: 'Add from a question bank' });
    await user.selectOptions(await within(dialog).findByLabelText('Question bank'), bank.id);
    await user.click(await within(dialog).findByLabelText(/Leaves are green/));
    await user.click(within(dialog).getByRole('button', { name: 'Add 1 question' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/1 question added\. 2 of 100 questions/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save quiz' }));
    await waitFor(() => expect(updateQuiz).toHaveBeenCalledOnce());
    const { questions } = vi.mocked(updateQuiz).mock.calls[0][1];
    expect(questions[0].id).toBe('3'.repeat(24));
    expect(questions[1]).toEqual({
      type: 'true_false',
      prompt: 'Leaves are green.',
      correctOptionId: 'true',
      points: 1,
      explanation: '',
    });
  });

  it('imports a file, or says what is wrong with it', async () => {
    const user = userEvent.setup();
    renderRoute(editQuiz, { user: teacher });
    await user.click(await screen.findByRole('button', { name: 'Import from a file' }));
    const input = () => screen.getByLabelText('CSV file');
    await user.click(screen.getByRole('button', { name: 'Download example' }));
    const example = vi.mocked(downloadCsv).mock.calls[0][1];

    await user.upload(input(), csvFile('Type,Question,Answer\nEssay,,'));
    expect(await screen.findByText('Row 2: Write a question.')).toBeInTheDocument();
    await user.upload(input(), csvFile(example));
    expect(await screen.findByText(/4 questions added\. 5 of 100/)).toBeInTheDocument();
    expect(screen.getByText('Which planet is closest to the Sun?')).toBeInTheDocument();
  });

  it('asks a random selection only when that is fair', async () => {
    const user = userEvent.setup();
    vi.mocked(getQuiz).mockResolvedValue({
      ...quiz,
      questions: [question('3', 'One'), question('4', 'Two', 5), question('5', 'Three')],
    });
    vi.mocked(updateQuiz).mockResolvedValue(quiz);
    renderRoute(editQuiz, { user: teacher });
    const field = await screen.findByLabelText('Questions per attempt (optional)');
    const save = screen.getByRole('button', { name: 'Save quiz' });
    await user.type(field, '4');
    await user.click(save);
    expect(screen.getByText(/whole number from 1 to 3/)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '2');
    await user.click(save);
    expect(screen.getByText(/Give every question the same points/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove question 2' }));
    await user.click(save);
    await waitFor(() =>
      expect(updateQuiz).toHaveBeenCalledWith(
        quiz.id,
        expect.objectContaining({ questionsPerAttempt: 2 }),
      ),
    );
  });

  it('explains the selection in the preview and exports the questions', async () => {
    const user = userEvent.setup();
    vi.mocked(getQuiz).mockResolvedValue({ ...quiz, questionsPerAttempt: 1 });
    renderRoute(`/teacher/quizzes/${quiz.id}`, { user: teacher });
    expect(await screen.findByText(/asks 1 of the 1 questions/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Export questions' }));
    expect(downloadCsv).toHaveBeenCalledWith('Cells quiz', expect.stringContaining('Cells are'));
  });
});
