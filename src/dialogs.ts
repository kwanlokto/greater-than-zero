import { doubleTapMs } from '@/double-tap';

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

// The dialog on screen.
export type ShownDialog = OpenDialog & {
  // Its own among the dialogs.
  id: number;
  // Answers it and moves on to the next one waiting: true for the accept
  // button, false for declining or dismissing it. Ignored while it's too new
  // to have been read (see doubleTapMs), and once it has been answered.
  answer: (accepted: boolean) => void;
};

type Host = (dialog: ShownDialog | undefined) => void;

type Waiting = { id: number; dialog: OpenDialog; resolve: (accepted: boolean) => void };

export function createDialogQueue() {
  const waiting: Waiting[] = [];
  let host: Host | undefined;
  let lastId = 0;
  let settling: ReturnType<typeof setTimeout> | undefined;

  // Tells the host the dialog to show now: the one waiting longest.
  function show() {
    clearTimeout(settling);
    const first = waiting[0];
    if (!host || !first) {
      host?.(undefined);
      return;
    }
    let readable = false;
    settling = setTimeout(() => {
      readable = true;
    }, doubleTapMs);
    host({
      ...first.dialog,
      id: first.id,
      answer(accepted) {
        // A second tap, or a tap as it closes, has nothing left to answer.
        if (!readable || waiting[0] !== first) return;
        waiting.shift();
        first.resolve(accepted);
        show();
      },
    });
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
        waiting.push({ id: (lastId += 1), dialog, resolve });
        if (waiting.length === 1) show();
      });
    },

    // Takes over drawing the dialogs: `draw` is told the one to show now, and
    // again whenever that changes, with undefined once none is left. Returns
    // how to stop.
    attach(draw: Host): () => void {
      host = draw;
      show();
      return () => {
        if (host !== draw) return;
        host = undefined;
        clearTimeout(settling);
      };
    },
  };
}
