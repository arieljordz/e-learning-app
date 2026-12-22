import { onTestFinished, vi } from 'vitest';

/** Make media queries match for the rest of the test, as on a phone. */
export function emulatePhone() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  onTestFinished(() => vi.unstubAllGlobals());
}
