import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../test/renderWithProviders.jsx';
import { fetchHealth } from '../services/healthService.js';
import { listAuditLogs, listUsers } from '../services/usersService.js';
import { listAttempts } from '../services/attemptsService.js';
import { listClasses } from '../services/classesService.js';
import { listLessons } from '../services/lessonsService.js';
import '../features/subjects/SubjectsPage.jsx';
import { listSubjects } from '../services/subjectsService.js';
import { listQuizzes } from '../services/quizzesService.js';
import { listResults } from '../services/reportsService.js';
import { logout } from '../services/authService.js';

vi.mock('../services/healthService.js', () => ({ fetchHealth: vi.fn() }));
vi.mock('../services/usersService.js', () => ({ listUsers: vi.fn(), listAuditLogs: vi.fn() }));
vi.mock('../services/attemptsService.js', () => ({ listAttempts: vi.fn() }));
vi.mock('../services/classesService.js', () => ({ listClasses: vi.fn() }));
vi.mock('../services/lessonsService.js', () => ({ listLessons: vi.fn() }));
vi.mock('../services/subjectsService.js', () => ({ listSubjects: vi.fn() }));
vi.mock('../services/quizzesService.js', () => ({ listQuizzes: vi.fn() }));
vi.mock('../services/reportsService.js', () => ({ listResults: vi.fn() }));
vi.mock('../services/authService.js', () => ({ logout: vi.fn(), login: vi.fn() }));

describe('routing, guards, and layouts', () => {
  beforeEach(() => {
    vi.mocked(fetchHealth).mockResolvedValue({
      status: 'ok',
      version: '0.1.0',
      uptimeSeconds: 1,
      timestamp: new Date().toISOString(),
      database: { state: 'connected', reachable: true },
    });
    vi.mocked(listUsers).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 1, total: 3, totalPages: 3 },
    });
    const emptyPage = {
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
    vi.mocked(listAttempts).mockResolvedValue(emptyPage);
    vi.mocked(listClasses).mockResolvedValue(emptyPage);
    vi.mocked(listLessons).mockResolvedValue(emptyPage);
    vi.mocked(listResults).mockResolvedValue(emptyPage);
    vi.mocked(listSubjects).mockResolvedValue(emptyPage);
    vi.mocked(listQuizzes).mockResolvedValue(emptyPage);
    vi.mocked(listAuditLogs).mockResolvedValue(emptyPage);
    vi.mocked(logout).mockResolvedValue();
  });

  it('shows the public landing page with a sign-in link when signed out', () => {
    renderRoute('/');
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('redirects signed-in users from the landing page to their dashboard', () => {
    const { router } = renderRoute('/', { user: makeUser({ role: 'teacher' }) });
    expect(router.state.location.pathname).toBe('/teacher');
  });

  it.each(['/admin', '/teacher', '/student', '/admin/users', '/student/profile'])(
    'sends signed-out visitors from %s to /login',
    (path) => {
      const { router } = renderRoute(path);
      expect(router.state.location.pathname).toBe('/login');
      expect(router.state.location.state.from.pathname).toBe(path);
    },
  );

  it('keeps users out of other role areas', () => {
    const { router } = renderRoute('/admin/users', { user: makeUser({ role: 'student' }) });
    expect(router.state.location.pathname).toBe('/student');
    expect(screen.queryByText('Users')).not.toBeInTheDocument();
  });

  it('forces a password change for temporary passwords', () => {
    const { router } = renderRoute('/teacher', {
      user: makeUser({ role: 'teacher', mustChangePassword: true }),
    });
    expect(router.state.location.pathname).toBe('/change-password');
    expect(screen.getByRole('heading', { name: /choose a new password/i })).toBeInTheDocument();
  });

  it.each([
    ['admin', 'Users'],
    ['teacher', 'Quizzes'],
    ['student', 'Results'],
  ])('renders the %s layout with role-specific navigation', (role, navItem) => {
    renderRoute(`/${role}`, { user: makeUser({ role, firstName: 'Kim' }) });

    expect(screen.getByRole('heading', { level: 1, name: 'Hi, Kim' })).toBeInTheDocument();
    const [desktopNav] = screen.getAllByRole('navigation');
    expect(within(desktopNav).getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(desktopNav).getByText(navItem)).toBeInTheDocument();
  });

  it('shows account counts, activity, and system status on the admin dashboard', async () => {
    vi.mocked(listAuditLogs).mockResolvedValue({
      items: [{ id: '1', action: 'auth.login', createdAt: '2026-12-22T00:00:00.000Z', meta: {} }],
      pagination: { page: 1, limit: 5, total: 1, totalPages: 1 },
    });
    renderRoute('/admin', { user: makeUser({ role: 'admin' }) });
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('3')).toHaveLength(3));
    expect(await screen.findByText('Signed in')).toBeInTheDocument();
  });

  it('signs out and returns to the login page with a notice', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/student', { user: makeUser({ role: 'student' }) });

    await user.click(screen.getAllByRole('button', { name: 'Sign out' })[0]);

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(logout).toHaveBeenCalled();
    expect(await screen.findByText('You have been signed out.')).toBeInTheDocument();
  });

  it('keeps the pages that do not fit the phone bar under More', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/teacher', { user: makeUser({ role: 'teacher' }) });
    const phoneNav = screen.getByRole('navigation', { name: 'Teacher quick navigation' });
    const barLinks = within(phoneNav).getAllByRole('link');
    expect(barLinks.map((link) => link.textContent)).toEqual([
      'Home',
      'Lessons',
      'Quizzes',
      'Results',
    ]);

    const more = within(phoneNav).getByRole('button', { name: 'More' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    const sheet = screen.getByRole('dialog', { name: 'More' });
    expect(within(sheet).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();

    await user.click(within(sheet).getByRole('link', { name: 'Subjects' }));
    expect(router.state.location.pathname).toBe('/teacher/subjects');
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();
  });

  it('fits every student page in the phone bar', () => {
    renderRoute('/student', { user: makeUser({ role: 'student' }) });
    const phoneNav = screen.getByRole('navigation', { name: 'Student quick navigation' });
    expect(within(phoneNav).getAllByRole('link')).toHaveLength(5);
    expect(within(phoneNav).queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  });

  it('lets students sign out from their profile', () => {
    renderRoute('/student/profile', { user: makeUser({ role: 'student' }) });
    const main = screen.getByRole('main');
    expect(within(main).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('provides a skip link to the main content', () => {
    renderRoute('/admin', { user: makeUser({ role: 'admin' }) });
    expect(screen.getByRole('link', { name: /skip to content/i })).toHaveAttribute(
      'href',
      '#main-content',
    );
  });

  it('renders a 404 page for unknown routes', () => {
    renderRoute('/no/such/page');
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
  });
});
