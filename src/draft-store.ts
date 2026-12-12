// Drafts a form keeps while its screen is open, by a key, saved only when the
// lifter says so. Screens it opens add to them, so they're kept here rather
// than in one screen, and whoever watches is told of each change.
export type DraftStore<Draft> = {
  get(key: string): Draft | undefined;
  open(key: string, draft: Draft): void;
  close(key: string): void;
  change(key: string, change: (draft: Draft) => Draft): void;
  watch(watcher: () => void): () => void;
};

export function createDraftStore<Draft>(closedRefusal: string): DraftStore<Draft> {
  const drafts = new Map<string, Draft>();
  const watchers = new Set<() => void>();

  const store: DraftStore<Draft> = {
    get(key: string): Draft | undefined {
      return drafts.get(key);
    },
    open(key: string, draft: Draft): void {
      drafts.set(key, draft);
      watchers.forEach(watcher => watcher());
    },
    close(key: string): void {
      if (drafts.delete(key)) watchers.forEach(watcher => watcher());
    },
    // Changes the open draft. Refused once it's closed, as when its screen
    // has gone.
    change(key: string, change: (draft: Draft) => Draft): void {
      const draft = drafts.get(key);
      if (!draft) throw new Error(closedRefusal);
      store.open(key, change(draft));
    },
    watch(watcher: () => void): () => void {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
  };
  return store;
}
