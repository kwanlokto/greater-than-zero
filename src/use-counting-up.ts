import { useEffect, useState } from 'react';

// The current time, for a clock that counts up from `from`, updated as each
// whole second since then passes, and so drawn again once a second. Nothing
// ticks while `from` is null. The time is read afresh on each tick, so it's
// right after the app has been in the background.
export function useCountingUp(from: Date | null): Date {
  const [now, setNow] = useState(() => new Date());
  const fromTime = from?.getTime();

  useEffect(() => {
    setNow(new Date());
    if (fromTime === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = Date.now();
      setNow(new Date(current));
      // To just past the next whole second since `from`.
      const intoSecond = (((current - fromTime) % 1000) + 1000) % 1000;
      timer = setTimeout(tick, 1000 - intoSecond + 5);
    };
    tick();
    return () => clearTimeout(timer);
  }, [fromTime]);

  return now;
}
