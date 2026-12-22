import { useLayoutEffect } from 'react';
import { useOutletContext } from 'react-router';

/** Hide the navigation and page padding while the calling component is shown. */
export function useFocusedLayout() {
  const { setFocused } = useOutletContext();
  useLayoutEffect(() => {
    setFocused(true);
    return () => setFocused(false);
  }, [setFocused]);
}
