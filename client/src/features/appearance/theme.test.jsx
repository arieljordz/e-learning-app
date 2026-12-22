import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeUser, renderRoute } from '../../test/renderWithProviders.jsx';
import { setThemePreference, startTheme } from './theme.js';

const theme = () => document.documentElement.dataset.theme;

describe('appearance', () => {
  let device;

  beforeEach(() => {
    device = new EventTarget();
    device.matches = false;
    vi.stubGlobal('matchMedia', (query) =>
      query.includes('prefers-color-scheme')
        ? device
        : Object.assign(new EventTarget(), { matches: false }),
    );
    setThemePreference('system');
  });
  afterEach(() => {
    act(() => setThemePreference('system'));
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('is chosen on the profile page and remembered on the device', async () => {
    const user = userEvent.setup();
    renderRoute('/student/profile', { user: makeUser({ role: 'student' }) });
    const group = screen.getByRole('radiogroup', { name: 'Appearance' });
    expect(within(group).getByRole('radio', { name: 'Same as device' })).toBeChecked();

    await user.click(within(group).getByRole('radio', { name: 'Dark' }));
    expect(theme()).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    await user.click(within(group).getByRole('radio', { name: 'Same as device' }));
    expect(theme()).toBe('light');
    expect(localStorage.getItem('theme')).toBeNull();
  });

  it('switches from the sign-in page', async () => {
    const user = userEvent.setup();
    renderRoute('/login');
    await user.click(screen.getByRole('button', { name: 'Dark mode' }));
    expect(theme()).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Light mode' }));
    expect(theme()).toBe('light');
  });

  it('follows the device until a choice is made, and other tabs', () => {
    startTheme();
    device.matches = true;
    device.dispatchEvent(new Event('change'));
    expect(theme()).toBe('dark');

    setThemePreference('light');
    device.dispatchEvent(new Event('change'));
    expect(theme()).toBe('light');

    localStorage.setItem('theme', 'dark');
    window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }));
    expect(theme()).toBe('dark');
  });

  it('still switches when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setThemePreference('dark');
    expect(theme()).toBe('dark');
  });
});
