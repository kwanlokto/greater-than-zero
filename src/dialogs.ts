// The app's own alert dialogs, waiting their turn: a question or a message is
// opened here, and whatever is on screen to draw dialogs (DialogHost) is told
// which one to show. One shows at a time, in the order they were opened.

export type OpenDialog = {
  title: string;
  // Under the title; none for one that says it all.
  message?: string;
  // The buttons. A question has both; a message only has `accept`.
  decline?: string;
  accept: string;
  // Shown as a warning, for accepting what can't be undone.
  destructive?: boolean;
};

export type ShownDialog = OpenDialog & {
  // Answers it and moves on to the next one waiting: true for the accept
  // button, false for declining or dismissing it. Only the first answer counts.
  answer: (accepted: boolean) => void;
};

type Host = (dialog: ShownDialog | undefined) => void;

export function createDialogQueue() {
  const waiting: { dialog: OpenDialog; resolve: (accepted: boolean) => void }[] = [];
  let host: Host | undefined;

  // The dialog to show now: the one waiting longest.
  function front(): ShownDialog | undefined {
    const first = waiting[0];
    if (!first) return undefined;
    return {
      ...first.dialog,
      answer(accepted) {
        // A second tap, or a tap as it closes, has nothing left to answer.
        if (waiting[0] !== first) return;
        waiting.shift();
        first.resolve(accepted);
        host?.(front());
      },
    };
  }

  return {
    // Whether anything is on screen to draw a dialog.
    get hosted(): boolean {
      return host !== undefined;
    },

    // Shows a dialog once those opened before it are answered. Resolves true
    // when it's accepted.
    open(dialog: OpenDialog): Promise<boolean> {
      return new Promise(resolve => {
        waiting.push({ dialog, resolve });
        if (waiting.length === 1) host?.(front());
      });
    },

    // Takes over drawing the dialogs: `show` is told the one to show now, and
    // again whenever that changes, with undefined once none is left. Returns
    // how to stop.
    attach(show: Host): () => void {
      host = show;
      show(front());
      return () => {
        if (host === show) host = undefined;
      };
    },
  };
}
