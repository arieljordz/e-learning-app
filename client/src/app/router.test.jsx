import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../test/renderWithProviders.jsx';
import { fetchHealth } from '../services/healthService.js';

vi.mock('../services/healthService.js', () => ({ fetchHealth: vi.fn() }));

describe('routing and layouts', () => {
  beforeEach(() => {
    vi.mocked(fetchHealth).mockResolvedValue({
      status: 'ok',
      version: '0.1.0',
      uptimeSeconds: 1,
      timestamp: new Date().toISOString(),
      database: { state: 'connected', reachable: true },
    });
  });

  it('renders the home page with links to each role workspace', async () => {
    renderRoute('/');

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    for (const name of ['Admin', 'Teacher', 'Student']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
    expect(await screen.findByText('Connected')).toBeInTheDocument();
  });

  it.each([
    ['admin', 'Admin dashboard', 'Users'],
    ['teacher', 'Teacher dashboard', 'Quizzes'],
    ['student', 'Student dashboard', 'My results'],
  ])('renders the %s layout with role-specific navigation', (role, heading, navItem) => {
    renderRoute(`/${role}`);

    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    const [desktopNav] = screen.getAllByRole('navigation');
    expect(within(desktopNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(desktopNav).getByText(navItem)).toBeInTheDocument();
  });

  it('keeps teacher navigation out of the student layout', () => {
    renderRoute('/student');
    expect(screen.queryByText('Quizzes')).not.toBeInTheDocument();
  });

  it('toggles the mobile menu accessibly and closes it with Escape', async () => {
    const user = userEvent.setup();
    renderRoute('/teacher');

    const toggle = screen.getByRole('button', { name: /open menu/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    expect(screen.getByRole('button', { name: /close menu/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(document.getElementById('mobile-nav')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(document.getElementById('mobile-nav')).not.toBeInTheDocument();
  });

  it('provides a skip link to the main content', () => {
    renderRoute('/admin');
    expect(screen.getByRole('link', { name: /skip to content/i })).toHaveAttribute(
      'href',
      '#main-content',
    );
  });

  it('renders a 404 page for unknown routes', () => {
    renderRoute('/no/such/page');
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to home/i })).toHaveAttribute('href', '/');
  });
});
