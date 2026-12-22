import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getAttempt } from '../../services/attemptsService.js';
import { getCertificate, listCertificates } from '../../services/certificatesService.js';
import { getAttemptResult } from '../../services/reportsService.js';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';

vi.mock('../../services/attemptsService.js');
vi.mock('../../services/certificatesService.js');
vi.mock('../../services/reportsService.js');

const certificate = {
  id: 'a1',
  studentName: 'Ana Cruz',
  quizTitle: 'Plants quiz',
  lessonTitle: 'Plants',
  teacherName: 'Tess Reyes',
  percentage: 90,
  earnedAt: '2026-12-20T08:00:00.000Z',
};
const attempt = (fields = {}) => ({
  id: 'a1',
  quiz: { id: 'q1', title: 'Plants quiz' },
  attemptNumber: 1,
  status: 'submitted',
  startedAt: '2026-12-20T07:55:00.000Z',
  expiresAt: '2026-12-20T08:05:00.000Z',
  submittedAt: '2026-12-20T08:00:00.000Z',
  serverTime: '2026-12-20T08:00:01.000Z',
  questions: [],
  answers: [],
  hasCertificate: true,
  result: {
    earnedPoints: 9,
    totalPoints: 10,
    percentage: 90,
    passed: true,
    needsGrading: false,
    correctCount: 9,
    answeredCount: 10,
    questionCount: 10,
  },
  ...fields,
});

const student = () => ({ user: makeUser({ role: 'student' }) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getAttemptResult).mockResolvedValue({ review: null, essays: [] });
});

describe('certificates', () => {
  it('shows a certificate and prints it', async () => {
    vi.mocked(getCertificate).mockResolvedValue(certificate);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const user = userEvent.setup();
    renderRoute('/student/certificates/a1', student());

    const article = await screen.findByRole('article', { name: 'Certificate of achievement' });
    for (const text of ['Ana Cruz', 'Plants quiz', 'in the lesson Plants', '90%', 'Tess Reyes']) {
      expect(article).toHaveTextContent(text);
    }
    await user.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });

  it('links staff back to the result', async () => {
    vi.mocked(getCertificate).mockResolvedValue(certificate);
    renderRoute('/teacher/certificates/a1', { user: makeUser({ role: 'teacher' }) });
    expect(await screen.findByText('Ana Cruz')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Result' })).toHaveAttribute(
      'href',
      '/teacher/results/a1',
    );
  });

  it('says when there is no such certificate', async () => {
    vi.mocked(getCertificate).mockRejectedValueOnce(
      Object.assign(new Error('Certificate not found.'), { status: 404 }),
    );
    renderRoute('/student/certificates/a1', student());
    expect(await screen.findByText('Certificate not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /print/i })).not.toBeInTheDocument();
  });

  it('lists the certificates of a student', async () => {
    const pagination = { page: 1, limit: 20, total: 1, totalPages: 1 };
    vi.mocked(listCertificates).mockResolvedValue({ items: [certificate], pagination });
    renderRoute('/student/certificates', student());
    expect(await screen.findByRole('link', { name: 'Plants quiz' })).toHaveAttribute(
      'href',
      '/student/certificates/a1',
    );
  });

  it('explains an empty list', async () => {
    const pagination = { page: 1, limit: 20, total: 0, totalPages: 1 };
    vi.mocked(listCertificates).mockResolvedValue({ items: [], pagination });
    renderRoute('/student/certificates', student());
    expect(await screen.findByText('No certificates yet')).toBeInTheDocument();
  });

  it('offers the certificate after passing', async () => {
    vi.mocked(getAttempt).mockResolvedValue(attempt());
    renderRoute('/student/attempts/a1', student());
    expect(await screen.findByText('You earned a certificate.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View certificate' })).toHaveAttribute(
      'href',
      '/student/certificates/a1',
    );
  });

  it.each([false, undefined])('offers none when hasCertificate is %s', async (hasCertificate) => {
    vi.mocked(getAttempt).mockResolvedValue(attempt({ hasCertificate }));
    renderRoute('/student/attempts/a1', student());
    expect(await screen.findByText('Nice work, you passed')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View certificate' })).not.toBeInTheDocument();
  });
});
