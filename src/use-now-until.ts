import { useEffect, useState } from 'react';

// The current time, updated a few times a second until `until` has passed,
// for a countdown to draw. Read afresh whenever `until` changes.
export function useNowUntil(until: Date | null): number {
  const [now, setNow] = useState(() => Date.now());
  const untilTime = until?.getTime();

  useEffect(() => {
    setNow(Date.now());
    if (untilTime === undefined) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= untilTime) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [untilTime]);

  return now;
}
