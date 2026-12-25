// Asking the lifter something and telling them something: the seam between an
// app flow and how it's shown. On the phone it's the app's alert dialog
// (alert-prompter.ts); tests script the answers (scripted-prompter.ts).

export type Question = {
  title: string;
  // Under the title; none for a question that says it all.
  message?: string;
  // The button labels.
  decline: string;
  accept: string;
  // Shown as a warning, for accepting what can't be undone.
  destructive?: boolean;
  // Accepts by itself once this runs out. A question with none waits for the
  // lifter, however long they take.
  countdown?: Countdown;
  // Takes the question back unanswered, which declines it, once what it asks
  // about has changed.
  signal?: AbortSignal;
  // Comes up by itself, not from a button the lifter pressed, so it gives way
  // to any question or message that does: it's declined with one open, or as
  // one is opened.
  givesWay?: boolean;
};

export type Countdown = {
  seconds: number;
  // Said in the message's place, before the seconds left: "Moving on in", for
  // "Moving on in 10 s".
  message: string;
};

// A question's countdown for the lifter it's asked of: as long as their phone
// is set to give them to respond, where that's longer, and none with a screen
// reader on, as hearing the question and finding a button takes its own time.
export function countdownFor(
  countdown: Countdown,
  phone: { screenReaderOn: boolean; timeToRespondMs: number },
): Countdown | undefined {
  if (phone.screenReaderOn) return undefined;
  const seconds = Math.max(countdown.seconds, Math.ceil(phone.timeToRespondMs / 1000));
  return { ...countdown, seconds };
}

export type Prompter = {
  // True when the lifter accepts, or its countdown runs out. Dismissing it
  // declines.
  ask(question: Question): Promise<boolean>;
  // Resolves once the lifter has dismissed it.
  tell(title: string, message: string): Promise<void>;
};

// What a refused command says, for telling the lifter.
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// What running a command came to: what it returned, or undefined when it
// didn't run. Truthy whenever it ran, even for a command that returns nothing,
// so `if (await runOrTell(…))` asks whether it ran.
export type Ran<T> = { result: T } | undefined;

// Runs a core command, telling the lifter why if it's refused. Every command a
// screen or flow runs goes through here or confirmAndRun, so a refusal always
// reaches the lifter.
export async function runOrTell<T>(
  prompter: Prompter,
  failureTitle: string,
  command: () => Promise<T>,
): Promise<Ran<T>> {
  try {
    return { result: await command() };
  } catch (error) {
    // Not waited for: the screen carries on underneath it.
    void prompter.tell(failureTitle, messageOf(error));
    return undefined;
  }
}

// Asks first, then runs the command only if the lifter accepts, telling them
// why if it's refused. Undefined when they decline, as when it's refused.
export async function confirmAndRun<T>(
  prompter: Prompter,
  question: Question,
  failureTitle: string,
  command: () => Promise<T>,
): Promise<Ran<T>> {
  if (!(await prompter.ask(question))) return undefined;
  return runOrTell(prompter, failureTitle, command);
}
