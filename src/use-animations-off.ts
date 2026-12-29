import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

// Whether the phone's own setting has turned animations off ("Remove
// animations", on Android). Asked for once, at the first use, and followed from
// then on, as it can change while the app is open.
let off = false;
let following = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  off = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!following) {
    following = true;
    AccessibilityInfo.addEventListener('reduceMotionChanged', set);
    void AccessibilityInfo.isReduceMotionEnabled().then(set);
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useAnimationsOff(): boolean {
  return useSyncExternalStore(subscribe, () => off);
}
