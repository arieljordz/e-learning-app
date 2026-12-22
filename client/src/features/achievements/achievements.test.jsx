import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { ApiError } from '../../services/apiClient.js';
import { getAchievements, getLeaderboard } from '../../services/achievementsService.js';
import { updateProfile } from '../../services/authService.js';
// Routes load these lazily; load them before the tests start waiting for pages.
import './AchievementsPage.jsx';
import './LeaderboardPage.jsx';

vi.mock('../../services/achievementsService.js', () => ({
  getAchievements: vi.fn(),
  getLeaderboard: vi.fn(),
}));
vi.mock('../../services/authService.js', () => ({ updateProfile: vi.fn() }));

const student = makeUser({ showOnLeaderboards: false });
const teacher = makeUser({ role: 'teacher' });
const item = { id: 'c'.repeat(24), name: 'Grade 7', section: 'Rizal' };
const achievements = {
  points: 183,
  quizCount: 2,
  badges: [
    { id: 'a', name: 'Explorer', description: 'Do 10.', target: 10, progress: 2, earnedAt: null },
    {
      id: 'b',
      name: 'First steps',
      description: 'Do 1.',
      target: 1,
      progress: 1,
      earnedAt: '2026-12-22T00:00:00.000Z',
    },
  ],
  leaderboards: [item],
  showOnLeaderboards: false,
};
const hidden = {
  class: item,
  hasLeaderboard: true,
  isShown: false,
  shownCount: null,
  entries: [],
  ownPoints: 90,
};
const shown = {
  ...hidden,
  isShown: true,
  shownCount: 12,
  entries: [
    { rank: 1, name: 'Ben Diaz', points: 100, isMe: false },
    { rank: 2, name: 'Ana Cruz', points: 90, isMe: true },
  ],
};
const boardUrl = `/classes/${item.id}/leaderboard`;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getAchievements).mockResolvedValue(achievements);
  vi.mocked(getLeaderboard).mockResolvedValue(hidden);
});

describe('achievements', () => {
  it('shows points, earned badges first, progress, and leaderboards', async () => {
    renderRoute('/student/achievements', { user: student });
    expect(await screen.findByText('183')).toBeInTheDocument();
    const badges = within(screen.getByRole('list', { name: /Badges/ })).getAllByRole('listitem');
    expect(badges[0]).toHaveTextContent(/First steps.*Earned/);
    expect(badges[1]).toHaveTextContent(/Explorer.*2 of 10/);
    expect(screen.getByRole('link', { name: 'Grade 7, Rizal' })).toHaveAttribute(
      'href',
      `/student${boardUrl}`,
    );
  });

  it('does not ask about leaderboards when no class has one', async () => {
    vi.mocked(getAchievements).mockResolvedValue({ ...achievements, leaderboards: [] });
    renderRoute('/student/achievements', { user: student });
    await screen.findByText('183');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('shows an error', async () => {
    vi.mocked(getAchievements).mockRejectedValueOnce(new Error('No connection.'));
    renderRoute('/student/achievements', { user: student });
    expect(await screen.findByText("Couldn't load your achievements")).toBeInTheDocument();
  });
});

describe('leaderboard', () => {
  it('shows the others only after the student chose to be shown', async () => {
    const user = userEvent.setup();
    vi.mocked(updateProfile).mockResolvedValue({ ...student, showOnLeaderboards: true });
    renderRoute(`/student${boardUrl}`, { user: student });
    const choice = await screen.findByRole('checkbox');
    expect(choice).not.toBeChecked();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText(/Nobody else on/)).toHaveTextContent('You have 90 points');

    vi.mocked(getLeaderboard).mockResolvedValue(shown);
    await user.click(choice);
    expect(updateProfile).toHaveBeenCalledWith({ showOnLeaderboards: true });
    expect(await screen.findByRole('row', { name: /2 Ana Cruz \(you\) 90/ })).toBeInTheDocument();
    expect(screen.getByText('12 students are on this leaderboard.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked());
  });

  it('keeps the choice when saving fails', async () => {
    const user = userEvent.setup();
    vi.mocked(updateProfile).mockRejectedValueOnce(new Error('Try later.'));
    renderRoute(`/student${boardUrl}`, { user: student });
    await user.click(await screen.findByRole('checkbox'));
    expect(await screen.findByText('Try later.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('tells teachers when students cannot see it, without a choice', async () => {
    vi.mocked(getLeaderboard).mockResolvedValue({
      ...shown,
      hasLeaderboard: false,
      ownPoints: null,
    });
    renderRoute(`/teacher${boardUrl}`, { user: teacher });
    expect(await screen.findByText(/Students can’t see this leaderboard/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('says when there is no leaderboard', async () => {
    vi.mocked(getLeaderboard).mockRejectedValueOnce(
      new ApiError({ message: 'Leaderboard not found.', status: 404, code: 'NOT_FOUND' }),
    );
    renderRoute(`/student${boardUrl}`, { user: student });
    expect(await screen.findByText('Leaderboard not found')).toBeInTheDocument();
  });
});
