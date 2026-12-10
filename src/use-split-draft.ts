import { useSyncExternalStore } from 'react';

import { splitDrafts, type SplitDraft } from '@/split-draft';

// The Split's draft while its screen is open, redrawn as it changes.
// Undefined while none is open.
export function useSplitDraft(splitId: string): SplitDraft | undefined {
  return useSyncExternalStore(splitDrafts.watch, () => splitDrafts.get(splitId));
}
