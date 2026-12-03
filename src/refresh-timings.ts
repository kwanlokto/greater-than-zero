// How long the reads that follow a database change take, for the line that
// development builds show in Settings. A change sets off every read on show,
// one after another; reads that close together count as one refresh.

// One refresh: how many reads a change set off, and how long they took in all.
export type Refresh = { reads: number; ms: number };

// Reads further apart than this belong to different refreshes.
const gapMs = 100;
// How many refreshes are kept, the latest first.
const kept = 5;

export type RefreshTimings = ReturnType<typeof createRefreshTimings>;

export function createRefreshTimings(now: () => number = () => performance.now()) {
  let refreshes: Refresh[] = [];
  let lastEndedAt = -Infinity;
  const listeners = new Set<() => void>();

  return {
    now,

    // Counts a read a change set off, which ran from `startedAt` until now.
    record(startedAt: number) {
      const endedAt = now();
      const ms = endedAt - startedAt;
      const [latest, ...earlier] = refreshes;
      refreshes =
        latest && startedAt - lastEndedAt <= gapMs
          ? [{ reads: latest.reads + 1, ms: latest.ms + ms }, ...earlier]
          : [{ reads: 1, ms }, ...refreshes].slice(0, kept);
      lastEndedAt = endedAt;
      listeners.forEach(notify => notify());
    },

    // The latest refreshes, the most recent first. The same list until the
    // next read is recorded.
    recent(): Refresh[] {
      return refreshes;
    },

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

// "13 reads 142 ms · 2 reads 31 ms", the most recent first.
export function describeRefreshes(refreshes: Refresh[]): string {
  return refreshes
    .map(({ reads, ms }) => `${reads} ${reads === 1 ? 'read' : 'reads'} ${Math.round(ms)} ms`)
    .join(' · ');
}
