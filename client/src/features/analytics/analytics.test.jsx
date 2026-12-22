import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { getClassAnalytics, getQuizAnalytics } from '../../services/analyticsService.js';
import { listClasses } from '../../services/classesService.js';
// Routes load these lazily; load them before the tests start waiting for pages.
import './ClassAnalyticsPage.jsx';
import './QuizAnalyticsPage.jsx';

vi.mock('../../services/analyticsService.js', () => ({
  getClassAnalytics: vi.fn(),
  getQuizAnalytics: vi.fn(),
}));
vi.mock('../../services/classesService.js', () => ({ listClasses: vi.fn() }));

const teacher = makeUser({ role: 'teacher' });
const item = { id: 'c'.repeat(24), name: 'Grade 7', section: '' };
const quizId = 'd'.repeat(24);
const quizData = {
  quiz: { id: quizId, title: 'Cells quiz' },
  studentCount: 4,
  scoredCount: 3,
  averagePercentage: 55.5,
  medianPercentage: 60,
  medianSeconds: 90,
  distribution: [0, 20, 40, 60, 80].map((from) => ({ from, to: from + 20, count: from / 20 })),
  questions: [
    {
      id: '1',
      type: 'fill_blank',
      prompt: 'Two?',
      askedCount: 4,
      answeredCount: 3,
      correctCount: 1,
      averageScore: 25,
      options: [],
      wrongAnswers: [{ text: 'three', count: 2 }],
    },
    {
      id: '2',
      type: 'multiple_choice',
      prompt: 'Pick A',
      askedCount: 4,
      answeredCount: 4,
      correctCount: 3,
      averageScore: 75,
      options: [
        { id: 'a', text: 'A', isCorrect: true, count: 3 },
        { id: 'b', text: 'B', isCorrect: false, count: 1 },
      ],
      wrongAnswers: [],
    },
    {
      id: '3',
      type: 'essay',
      prompt: 'Why?',
      askedCount: 4,
      answeredCount: 4,
      correctCount: 0,
      averageScore: null,
      options: [],
      wrongAnswers: [],
    },
  ],
};
const person = (id, name, fields) => ({
  id,
  name,
  takenCount: 1,
  passedCount: 1,
  averagePercentage: 90,
  lastActivityAt: null,
  attention: null,
  ...fields,
});
const classData = {
  class: item,
  quizCount: 2,
  averagePercentage: 71,
  students: [
    person('a1', 'Ana Cruz'),
    person('b1', 'Ben Diaz', {
      takenCount: 0,
      passedCount: 0,
      averagePercentage: null,
      attention: 'not_started',
    }),
  ],
  quizzes: [
    { id: quizId, title: 'Cells quiz', takenCount: 1, passedCount: 1, averagePercentage: 90 },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listClasses).mockResolvedValue({ items: [item], pagination: {} });
  vi.mocked(getQuizAnalytics).mockResolvedValue(quizData);
  vi.mocked(getClassAnalytics).mockResolvedValue(classData);
});

describe('question analysis', () => {
  const url = `/teacher/quizzes/${quizId}/analytics`;

  it('writes out every value, not only as bars', async () => {
    renderRoute(url, { user: teacher });
    expect(await screen.findByRole('heading', { name: 'Cells quiz' })).toBeInTheDocument();
    expect(screen.getByText('1 min 30 s')).toBeInTheDocument();
    const scores = within(screen.getByRole('list', { name: 'Students by score' }));
    expect(scores.getAllByRole('listitem')[4]).toHaveTextContent('80% to 100%4');
    expect(screen.getByText('1 of 4 got full points, 1 left it empty')).toBeInTheDocument();
    expect(screen.getByText('three').closest('li')).toHaveTextContent('three2');
    const options = within(screen.getByRole('list', { name: 'Chosen options' }));
    expect(options.getAllByRole('listitem')[0]).toHaveTextContent('A (correct answer)3');
    expect(screen.getByText('Waiting for grades')).toBeInTheDocument();
  });

  it('can be limited to a class, also from a link', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`${url}?classId=${item.id}`, { user: teacher });
    const lastClass = () => vi.mocked(getQuizAnalytics).mock.lastCall[0].classId;
    const select = await screen.findByLabelText('Class');
    await waitFor(() => expect(select).toHaveDisplayValue('Grade 7'));
    expect(lastClass()).toBe(item.id);
    await user.selectOptions(select, '');
    await waitFor(() => expect(lastClass()).toBe(''));
    expect(router.state.location.search).toBe('');
  });

  it('shows empty and error states', async () => {
    vi.mocked(getQuizAnalytics).mockResolvedValueOnce({ ...quizData, studentCount: 0 });
    const { unmount } = renderRoute(url, { user: teacher });
    expect(await screen.findByText('Nothing to analyze yet')).toBeInTheDocument();
    unmount();
    vi.mocked(getQuizAnalytics).mockRejectedValueOnce(new Error('No connection.'));
    renderRoute(url, { user: teacher });
    expect(await screen.findByText("Couldn't load the analysis")).toBeInTheDocument();
  });
});

describe('class progress', () => {
  const url = `/teacher/classes/${item.id}/analytics`;

  it('lists students who may need help first, and links to details', async () => {
    renderRoute(url, { user: teacher });
    const table = within(await screen.findByRole('table', { name: 'Students' }));
    const rows = table.getAllByRole('row');
    expect(rows[1]).toHaveTextContent(/Ben Diaz.*0 of 2.*No quiz yet/);
    expect(rows[2]).toHaveTextContent(/Ana Cruz.*1 of 2.*90%/);
    expect(table.getByRole('link', { name: 'Ana Cruz' })).toHaveAttribute(
      'href',
      '/teacher/results?studentId=a1',
    );
    expect(screen.getByRole('link', { name: 'Cells quiz' })).toHaveAttribute(
      'href',
      `/teacher/quizzes/${quizId}/analytics?classId=${item.id}`,
    );
  });

  it('is clear for a new class', async () => {
    vi.mocked(getClassAnalytics).mockResolvedValue({
      ...classData,
      averagePercentage: null,
      students: [],
      quizzes: [],
    });
    renderRoute(url, { user: teacher });
    expect(await screen.findByText('No students yet')).toBeInTheDocument();
    expect(screen.getByText('No published quizzes')).toBeInTheDocument();
  });
});
