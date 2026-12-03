import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useState, useSyncExternalStore, type DependencyList } from 'react';

import { createRefreshTimings, type Refresh } from '@/refresh-timings';
import { watchQuery } from '@/watch-query';

// Development builds time the reads each change sets off, for the line in
// Settings; other builds don't.
const refreshTimings = createRefreshTimings();
const timer = __DEV__ ? refreshTimings : undefined;

// The latest refreshes, the most recent first, kept current. Empty outside
// development builds.
export function useRecentRefreshes(): Refresh[] {
  return useSyncExternalStore(refreshTimings.subscribe, refreshTimings.recent);
}

// Runs a tracker query, then runs it again whenever the database changes, so a
// screen stays current when data changes elsewhere. Undefined until it loads.
export function useTrackerQuery<T>(query: () => Promise<T>, deps: DependencyList): T | undefined {
  const [result, setResult] = useState<T>();

  useEffect(
    () => watchQuery(query, value => setResult(() => value), addDatabaseChangeListener, timer),
    deps,
  );

  return result;
}

// A tracker query every screen showing it shares, as a hook: it runs once per
// database change however many screens are mounted, rather than once for each.
// Undefined until it loads.
export function sharedTrackerQuery<T>(query: () => Promise<T>): () => T | undefined {
  let current: T | undefined;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      stop = watchQuery(
        query,
        value => {
          current = value;
          listeners.forEach(notify => notify());
        },
        addDatabaseChangeListener,
        timer,
      );
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      stop?.();
      stop = undefined;
      // The next screen to show it loads it afresh.
      current = undefined;
    };
  }

  return function useSharedTrackerQuery() {
    return useSyncExternalStore(subscribe, () => current);
  };
}
