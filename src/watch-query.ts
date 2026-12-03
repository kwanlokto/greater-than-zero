// Where database changes come from: expo-sqlite's change events on the phone,
// a hand-driven source in tests.
export type ChangeSource = (listener: () => void) => { remove(): void };

// Something that times the reads a change sets off (see refresh-timings.ts).
export type ReadTimer = { now(): number; record(startedAt: number): void };

// A query being watched.
export type Watch = {
  // Says whether what shows the result is on screen. While it isn't, a change
  // is only noted; once it is again, one run catches up on any there were.
  setShown(shown: boolean): void;
  // Nothing arrives after this.
  stop(): void;
};

type WatchOptions = {
  // Times each run a change sets off, the catching-up ones too; the first run
  // isn't timed.
  timer?: ReadTimer;
  // Whether it starts on screen. It does unless told otherwise.
  shown?: boolean;
};

// Runs a tracker query, then runs it again whenever the database changes
// while it's shown, handing each result to `onResult`. Only the latest run
// hands over its result, so a slow earlier run can't overwrite a newer one.
export function watchQuery<T>(
  query: () => Promise<T>,
  onResult: (value: T) => void,
  onChange: ChangeSource,
  { timer, shown: startsShown = true }: WatchOptions = {},
): Watch {
  let latestRun = 0;
  let active = true;
  let shown = startsShown;
  // Whether there's been a change since the last run started.
  let behind = false;
  const run = (timed = false) => {
    const thisRun = ++latestRun;
    behind = false;
    const startedAt = timed ? timer?.now() : undefined;
    query().then(value => {
      if (startedAt !== undefined) timer?.record(startedAt);
      if (active && thisRun === latestRun) onResult(value);
    });
  };
  // The first run happens shown or not, so there's something to show.
  run();
  // A change comes as one event per row, so a big one, like importing a
  // Backup file, is a burst of thousands: they're gathered into one run.
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  const subscription = onChange(() => {
    behind = true;
    if (!shown) return;
    scheduled ??= setTimeout(() => {
      scheduled = undefined;
      // Hidden in the meantime: it waits to be shown again.
      if (shown) run(true);
    }, 0);
  });
  return {
    setShown(next) {
      const cameBack = next && !shown;
      shown = next;
      if (cameBack && behind && active && scheduled === undefined) run(true);
    },
    stop() {
      active = false;
      clearTimeout(scheduled);
      subscription.remove();
    },
  };
}
