import { useEffect, useRef, useState } from 'react';

const secondsUntil = (time) => Math.max(0, Math.ceil((time - Date.now()) / 1000));

/**
 * Seconds left until the server's deadline, for display only. Based on the time
 * left when the server answered, so a wrong device clock doesn't matter.
 * Calls `onTimeUp` once at zero.
 */
export function useCountdown({ expiresAt, serverTime }, onTimeUp) {
  const [endsAt] = useState(
    () => Date.now() + Math.max(0, Date.parse(expiresAt) - Date.parse(serverTime)),
  );
  const [seconds, setSeconds] = useState(() => secondsUntil(endsAt));
  const callback = useRef(onTimeUp);

  useEffect(() => {
    callback.current = onTimeUp;
  }, [onTimeUp]);

  useEffect(() => {
    const tick = () => {
      const left = secondsUntil(endsAt);
      setSeconds(left);
      if (left === 0) {
        clearInterval(timer);
        callback.current();
      }
    };
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  return seconds;
}
