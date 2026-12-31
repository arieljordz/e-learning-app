import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { promptInstall, watchInstall } from './installApp.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const installButton = () => screen.queryByRole('button', { name: 'Install app' });

function offerInstall(prompt = vi.fn(async () => ({ outcome: 'accepted' }))) {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  act(() => window.dispatchEvent(event));
  return event;
}

function stubDevice({ userAgent, maxTouchPoints = 0, standalone = false }) {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints, standalone });
}

describe('install button', () => {
  beforeAll(watchInstall);
  beforeEach(() => {
    // Forget the event a previous test left behind.
    window.dispatchEvent(new Event('appinstalled'));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows only once the browser can install the app, and opens its dialog', async () => {
    const user = userEvent.setup();
    renderRoute('/login');
    expect(installButton()).not.toBeInTheDocument();

    const event = offerInstall();
    expect(event.defaultPrevented).toBe(true);
    await user.click(installButton());
    expect(event.prompt).toHaveBeenCalledOnce();
    // The event can't be used twice.
    expect(installButton()).not.toBeInTheDocument();

    // The browser sends another if the person said no.
    offerInstall();
    expect(installButton()).toBeInTheDocument();
  });

  it('goes away when the app is installed another way', () => {
    renderRoute('/');
    offerInstall();
    expect(installButton()).toBeInTheDocument();
    act(() => window.dispatchEvent(new Event('appinstalled')));
    expect(installButton()).not.toBeInTheDocument();
  });

  it('survives a dialog that cannot open', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const user = userEvent.setup();
    renderRoute('/');
    offerInstall(() => Promise.reject(new Error('not allowed')));
    await user.click(installButton());
    await waitFor(() => expect(warn).toHaveBeenCalled());
  });

  it('is in the sidebar and, for students on phones, on the profile page', () => {
    renderRoute('/student/profile', { user: makeUser({ role: 'student' }) });
    offerInstall();
    const inside = (role) => within(screen.getByRole(role));
    expect(inside('complementary').getByRole('button', { name: 'Install app' })).toBeVisible();
    expect(inside('main').getByRole('button', { name: 'Install app' })).toBeVisible();
  });

  it('is in the phone menu of teachers', async () => {
    const user = userEvent.setup();
    renderRoute('/teacher/profile', { user: makeUser({ role: 'teacher' }) });
    offerInstall();
    await user.click(screen.getByRole('button', { name: 'More' }));
    const menu = screen.getByRole('dialog', { name: 'More' });
    expect(within(menu).getByRole('button', { name: 'Install app' })).toBeInTheDocument();
  });

  describe('on Apple devices', () => {
    // No install event there. The installed state from beforeEach is cleared by an offer.
    beforeEach(async () => {
      const event = offerInstall();
      await promptInstall();
      expect(event.prompt).toHaveBeenCalled();
    });

    it.each([
      ['iPhone', { userAgent: IPHONE, maxTouchPoints: 5 }],
      ['iPad', { userAgent: MAC, maxTouchPoints: 5 }],
    ])('explains the steps on an %s', async (_, device) => {
      const user = userEvent.setup();
      stubDevice(device);
      renderRoute('/login');
      await user.click(installButton());
      const dialog = screen.getByRole('dialog', { name: 'Install LearnHub' });
      expect(dialog).toHaveTextContent('Add to Home Screen');
      await user.click(within(dialog).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it.each([
      ['a Mac', { userAgent: MAC }],
      ['the installed app', { userAgent: IPHONE, maxTouchPoints: 5, standalone: true }],
    ])('is hidden in %s', (_, device) => {
      stubDevice(device);
      renderRoute('/login');
      expect(installButton()).not.toBeInTheDocument();
    });
  });
});
