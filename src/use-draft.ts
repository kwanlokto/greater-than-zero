import { useSyncExternalStore } from 'react';

import type { DraftStore } from '@/draft-store';

// A draft while its screen is open, redrawn as it changes. Undefined while
// none is open by that key.
export function useDraft<Draft>(store: DraftStore<Draft>, key: string): Draft | undefined {
  return useSyncExternalStore(store.watch, () => store.get(key));
}
