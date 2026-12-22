import { useCallback, useSyncExternalStore } from 'react';

/** Whether a CSS media query matches now. False where matchMedia doesn't exist. */
export function useMediaQuery(query) {
  const subscribe = useCallback(
    (onChange) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false);
}

/** Below Tailwind's `md` breakpoint. Use only where CSS can't change the layout. */
export const useIsPhone = () => useMediaQuery('(width < 48rem)');
