import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  getUnreadCount,
  listNotifications,
  markAllRead,
  markRead,
} from '../../services/notificationsService.js';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { describeAlert } from './describeAlert.js';

vi.mock('../../services/notificationsService.js');
vi.mock('../../services/lessonsService.js');

const alert = (fields = {}) => ({
  id: 'n1',
  type: 'lesson_published',
  targetId: 'l1',
  title: 'Plants',
  isRead: false,
  createdAt: '2026-12-20T08:00:00.000Z',
  ...fields,
});
const pageOf = (items, unreadCount = items.filter((item) => !item.isRead).length) => ({
  items,
  unreadCount,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 },
});
const open = (role = 'student') => renderRoute(`/${role}/alerts`, { user: makeUser({ role }) });
const sideLink = (name) =>
  within(screen.getByRole('navigation', { name: 'Student navigation' })).getByRole('link', {
    name,
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getUnreadCount).mockResolvedValue(0);
});

describe('alerts', () => {
  it('shows the unread count in both navigation bars', async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(12);
    renderRoute('/student/profile', { user: makeUser() });
    expect(await screen.findAllByRole('link', { name: 'Alerts, 12 unread' })).toHaveLength(2);
    expect(screen.getAllByText('9+')).toHaveLength(2);
  });

  it('shows the count on More where Alerts is not in the phone bar', async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(2);
    const user = userEvent.setup();
    renderRoute('/teacher/profile', { user: makeUser({ role: 'teacher' }) });
    await user.click(await screen.findByRole('button', { name: 'More, 2 unread' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });
    expect(within(sheet).getByRole('link', { name: 'Alerts, 2 unread' })).toBeInTheDocument();
  });

  it('keeps the page working when the count fails, and does not ask on every page', async () => {
    vi.mocked(getUnreadCount).mockRejectedValueOnce(new Error('offline'));
    vi.mocked(listNotifications).mockResolvedValue(pageOf([]));
    const user = userEvent.setup();
    renderRoute('/student/profile', { user: makeUser() });
    await user.click(sideLink('Alerts'));
    expect(await screen.findByText('No alerts yet')).toBeInTheDocument();
    expect(getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('marks an alert as read when it is opened, and goes to its page', async () => {
    vi.mocked(listNotifications).mockResolvedValue(
      pageOf([
        alert({ type: 'quiz_graded', targetId: 'a1' }),
        alert({ id: 'n2', title: 'Rocks', isRead: true }),
      ]),
    );
    vi.mocked(markRead).mockResolvedValue(0);
    const user = userEvent.setup();
    const { router } = open();

    const list = await screen.findByRole('list', { name: 'Alerts' });
    expect(within(list).getAllByText('New')).toHaveLength(1);
    await waitFor(() => expect(sideLink('Alerts, 1 unread')).toBeInTheDocument());
    await user.click(within(list).getByRole('link', { name: 'Your quiz was graded: Plants' }));
    expect(router.state.location.pathname).toBe('/student/attempts/a1');
    expect(markRead).toHaveBeenCalledExactlyOnceWith('n1');
  });

  it('marks everything as read', async () => {
    vi.mocked(listNotifications)
      .mockResolvedValueOnce(pageOf([alert()]))
      .mockResolvedValueOnce(pageOf([alert({ isRead: true })]));
    vi.mocked(markAllRead).mockResolvedValue(0);
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(screen.queryByText('New')).not.toBeInTheDocument());
    await waitFor(() => expect(sideLink('Alerts')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });

  it('says so when marking or loading fails', async () => {
    vi.mocked(listNotifications)
      .mockRejectedValueOnce(new Error('No connection.'))
      .mockResolvedValueOnce(pageOf([alert()]));
    vi.mocked(markAllRead).mockRejectedValueOnce(new Error('Try later.'));
    const user = userEvent.setup();
    open();
    expect(await screen.findByText("Couldn't load your alerts")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }));
    expect(await screen.findByText('Try later.')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
  });

  it.each([
    ['student', 'lesson_published', '/student/lessons/x1'],
    ['student', 'quiz_published', '/student/quizzes/x1'],
    ['student', 'extra_attempts', '/student/quizzes/x1'],
    ['student', 'certificate_earned', '/student/certificates/x1'],
    ['student', 'badge_earned', '/student/achievements'],
    ['teacher', 'grading_needed', '/teacher/results?quizId=x1&needsGrading=true'],
    ['student', 'from_a_newer_api', '/student'],
  ])('links a %s %s alert to %s', (role, type, to) => {
    expect(describeAlert({ type, targetId: 'x1' }, role).to).toBe(to);
  });
});
