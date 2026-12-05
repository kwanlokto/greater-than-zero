import { useIsFocused } from 'expo-router';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useRef, useState, useSyncExternalStore, type DependencyList } from 'react';

import { createRefreshTimings, type Refresh } from '@/refresh-timings';
import { watchQuery, type Watch } from '@/watch-query';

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
// screen stays current when data changes elsewhere. Only while its screen is
// the one showing: under another screen, or on a tab that isn't open, it
// waits, and catches up with one run when its screen shows again. Undefined
// until it loads.
export function useTrackerQuery<T>(query: () => Promise<T>, deps: DependencyList): T | undefined {
  const [result, setResult] = useState<T>();
  const shown = useIsFocused();
  const watching = useRef<Watch>(undefined);

  useEffect(() => {
    const watch = watchQuery(query, value => setResult(() => value), addDatabaseChangeListener, {
      timer,
      shown,
    });
    watching.current = watch;
    return watch.stop;
  }, deps);

  useEffect(() => watching.current?.setShown(shown), [shown]);

  return result;
}

// How long a screen waits for the last of its queries before drawing what
// it has: longer than reads take, so it's only met when one has failed or
// stalled.
const loadingPatience = 400;

// Whether a screen can draw: once every one of `results` has loaded, so it
// draws at once rather than part by part, each part pushing the next down as
// it arrives. Should one still be missing after loadingPatience, e.g. because
// it failed, the screen draws the parts it has, each shown only once its own
// result is there, rather than nothing at all.
export function useAllLoaded(results: unknown[]): boolean {
  const loaded = results.every(result => result !== undefined);
  const [waitedLongEnough, setWaitedLongEnough] = useState(false);
  useEffect(() => {
    if (loaded) return;
    const timer = setTimeout(() => setWaitedLongEnough(true), loadingPatience);
    return () => clearTimeout(timer);
  }, [loaded]);
  return loaded || waitedLongEnough;
}

// A tracker query every screen showing it shares, as a hook: it runs once per
// database change however many screens are mounted, rather than once for each.
// It never waits to be shown, as what it feeds isn't all on screen: the
// Workout in progress also keeps the rest-end notification in step. Undefined
// until it loads.
export function sharedTrackerQuery<T>(query: () => Promise<T>): () => T | undefined {
  let current: T | undefined;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      ({ stop } = watchQuery(
        query,
        value => {
          current = value;
          listeners.forEach(notify => notify());
        },
        addDatabaseChangeListener,
        { timer },
      ));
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
