import { doubleTapMs } from '@/double-tap';
import type { Countdown } from '@/prompter';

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
  // Accepts it once this runs out, from when it's shown. Its time is the
  // clock's, so it runs out with the phone locked too.
  countdown?: Countdown;
  // Takes it back, shown or still waiting its turn, which declines it.
  signal?: AbortSignal;
  // Declined with another open, or as another is opened, rather than wait or
  // keep it waiting (see Question.givesWay).
  givesWay?: boolean;
};

// The dialog on screen.
export type ShownDialog = OpenDialog & {
  // Its own among the dialogs, the same for as long as it's shown.
  id: number;
  // How long its countdown has left, if it has one.
  secondsLeft?: number;
  // Answers it and moves on to the next one waiting: true for the accept
  // button, false for declining or dismissing it. Ignored while it's too new
  // to have been read (see doubleTapMs), and once it has been answered.
  answer: (accepted: boolean) => void;
  // Whether a finger is on it: its countdown waits for that to lift before
  // accepting, so a press on the other button isn't overtaken.
  hold: (held: boolean) => void;
};

type Host = (dialog: ShownDialog | undefined) => void;

type Waiting = {
  id: number;
  dialog: OpenDialog;
  resolve: (accepted: boolean) => void;
  // When it was first shown, which its countdown runs from.
  shownAt?: number;
};

// How often a countdown looks at the clock.
const tickMs = 250;

export function createDialogQueue() {
  const waiting: Waiting[] = [];
  let host: Host | undefined;
  let lastId = 0;
  let settling: ReturnType<typeof setTimeout> | undefined;
  let ticking: ReturnType<typeof setInterval> | undefined;

  // Tells the host the dialog to show now, the one waiting longest, and again
  // as each second of its countdown passes.
  function show() {
    stopTimers();
    const first = waiting[0];
    if (!host || !first) {
      host?.(undefined);
      return;
    }
    const { id, dialog } = first;
    const { countdown } = dialog;
    let readable = false;
    let held = false;
    settling = setTimeout(() => {
      readable = true;
    }, doubleTapMs);
    const draw = (secondsLeft?: number) =>
      host?.({
        ...dialog,
        id,
        secondsLeft,
        answer(accepted) {
          if (readable) settle(first, accepted);
        },
        hold(isHeld) {
          held = isHeld;
        },
      });
    if (!countdown) {
      draw();
      return;
    }

    const shownAt = (first.shownAt ??= Date.now());
    let drawn: number | undefined;
    const count = () => {
      const secondsLeft = Math.ceil(countdown.seconds - (Date.now() - shownAt) / 1000);
      if (secondsLeft <= 0) {
        if (!held) settle(first, true);
      } else if (secondsLeft !== drawn) {
        drawn = secondsLeft;
        draw(secondsLeft);
      }
    };
    ticking = setInterval(count, tickMs);
    count();
  }

  function stopTimers() {
    clearTimeout(settling);
    clearInterval(ticking);
  }

  // Answers a dialog and shows the next one waiting. A second tap, or a tap as
  // it closes, has nothing left to answer.
  function settle(dialog: Waiting, accepted: boolean) {
    const at = waiting.indexOf(dialog);
    if (at === -1) return;
    waiting.splice(at, 1);
    dialog.resolve(accepted);
    if (at === 0) show();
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
        const { signal, givesWay } = dialog;
        if (signal?.aborted || (givesWay && waiting.length > 0)) {
          resolve(false);
          return;
        }
        const opened: Waiting = { id: (lastId += 1), dialog, resolve };
        signal?.addEventListener('abort', () => settle(opened, false));
        waiting.push(opened);
        if (waiting.length === 1) show();
        // The only one it can be: any other was waited for.
        else if (waiting[0].dialog.givesWay) settle(waiting[0], false);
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
        stopTimers();
      };
    },
  };
}
