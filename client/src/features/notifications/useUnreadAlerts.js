import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { getUnreadCount } from '../../services/notificationsService.js';

const MAX_AGE_MS = 5 * 60_000;

/**
 * How many alerts are unread. Checked again when the user changes page or comes
 * back to the tab, at most every 5 minutes: a whole school can share one address,
 * which the API rate-limits.
 * @returns {[number, (count: number) => void]}
 */
export function useUnreadAlerts() {
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(0);
  const checkedAt = useRef(-Infinity);

  const check = useCallback(() => {
    if (document.hidden || performance.now() - checkedAt.current < MAX_AGE_MS) return;
    checkedAt.current = performance.now();
    // Only a hint in the navigation; the Alerts page shows errors.
    getUnreadCount().then(setUnread, () => {});
  }, []);

  useEffect(check, [check, pathname]);
  useEffect(() => {
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [check]);

  return [unread, setUnread];
}
