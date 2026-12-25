import { createDialogQueue, type ShownDialog } from '@/dialogs';
import { doubleTapMs } from '@/double-tap';

// The dialogs, drawn by a host that remembers what it was last told to show.
function dialogsOnScreen() {
  const dialogs = createDialogQueue();
  return { dialogs, host: attachHost(dialogs) };
}

function attachHost(dialogs: ReturnType<typeof createDialogQueue>) {
  const host = {
    showing: undefined as ShownDialog | undefined,
    detach: () => {},
    // The lifter's answer to what's showing, once they've had time to read it.
    answer(accepted: boolean) {
      jest.advanceTimersByTime(doubleTapMs);
      host.showing?.answer(accepted);
    },
  };
  host.detach = dialogs.attach(dialog => {
    host.showing = dialog;
  });
  return host;
}

const question = { title: 'Finish workout?', decline: 'Cancel', accept: 'Finish' };
const refusal = { title: "Couldn't log the Set", accept: 'OK' };

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 24, 18, 0) }));
afterEach(() => jest.useRealTimers());

describe('The dialogs waiting to be shown', () => {
  it('show one to the host, and resolve with its answer', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const answered = dialogs.open(question);
    expect(host.showing).toMatchObject(question);
    host.answer(true);

    await expect(answered).resolves.toBe(true);
    expect(host.showing).toBeUndefined();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('resolve false when one is declined or dismissed', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const answered = dialogs.open(question);
    host.answer(false);

    await expect(answered).resolves.toBe(false);
  });

  it('show one at a time, in the order they were opened, each with an ID of its own', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const first = dialogs.open(refusal);
    const second = dialogs.open(question);
    const shownFirst = host.showing;
    expect(shownFirst?.title).toBe("Couldn't log the Set");
    host.answer(true);
    await first;

    expect(host.showing?.title).toBe('Finish workout?');
    expect(host.showing?.id).not.toBe(shownFirst?.id);
    host.answer(false);
    await expect(second).resolves.toBe(false);
  });

  it('count only the first answer to a dialog, so a double tap answers one', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const first = dialogs.open(question);
    const second = dialogs.open({ ...question, title: 'Discard this workout?' });
    const shownFirst = host.showing;
    host.answer(true);
    shownFirst?.answer(true);

    await expect(first).resolves.toBe(true);
    expect(host.showing?.title).toBe('Discard this workout?');
    host.answer(false);
    await expect(second).resolves.toBe(false);
  });

  it('take no answer too soon to have read one, whatever it came up over', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const first = dialogs.open(refusal);
    const second = dialogs.open(question);
    host.showing?.answer(true);
    expect(host.showing?.title).toBe("Couldn't log the Set");
    host.answer(true);
    await expect(first).resolves.toBe(true);

    // The second of a double tap on OK.
    jest.advanceTimersByTime(doubleTapMs - 1);
    host.showing?.answer(true);
    expect(host.showing?.title).toBe('Finish workout?');
    jest.advanceTimersByTime(1);
    host.showing?.answer(false);
    await expect(second).resolves.toBe(false);
  });

  it('keep what was opened before a host is there, and show it once one is', async () => {
    const dialogs = createDialogQueue();
    expect(dialogs.hosted).toBe(false);

    const answered = dialogs.open(question);
    const host = attachHost(dialogs);

    expect(dialogs.hosted).toBe(true);
    expect(host.showing).toMatchObject(question);
    host.answer(true);
    await expect(answered).resolves.toBe(true);
  });

  it('take one back once its signal says, declining it, whether shown or waiting', async () => {
    const { dialogs, host } = dialogsOnScreen();
    const [shown, waiting] = [new AbortController(), new AbortController()];

    const first = dialogs.open({ ...question, title: 'Stay on Squat?', signal: shown.signal });
    const second = dialogs.open({ ...question, title: 'Stay on Dip?', signal: waiting.signal });
    const third = dialogs.open(question);
    waiting.abort();
    await expect(second).resolves.toBe(false);
    expect(host.showing?.title).toBe('Stay on Squat?');

    shown.abort();
    await expect(first).resolves.toBe(false);
    expect(host.showing?.title).toBe('Finish workout?');

    host.answer(true);
    await expect(third).resolves.toBe(true);
  });

  it('never show one already taken back', async () => {
    const { dialogs, host } = dialogsOnScreen();

    await expect(dialogs.open({ ...question, signal: AbortSignal.abort() })).resolves.toBe(false);
    expect(host.showing).toBeUndefined();
  });

  it('decline one that gives way as another is opened, or with another open', async () => {
    const { dialogs, host } = dialogsOnScreen();
    const staying = { ...question, title: 'Stay on Squat?', givesWay: true };

    const before = dialogs.open(staying);
    expect(host.showing?.title).toBe('Stay on Squat?');
    const finishing = dialogs.open(question);
    await expect(before).resolves.toBe(false);
    expect(host.showing?.title).toBe('Finish workout?');

    await expect(dialogs.open(staying)).resolves.toBe(false);
    host.answer(true);
    await expect(finishing).resolves.toBe(true);
    expect(host.showing).toBeUndefined();
  });

  it('tell a host nothing more once it has stopped', () => {
    const { dialogs, host } = dialogsOnScreen();

    host.detach();
    void dialogs.open(question);

    expect(dialogs.hosted).toBe(false);
    expect(host.showing).toBeUndefined();
  });
});

describe('A dialog that counts down', () => {
  const staying = {
    title: 'Stay on Squat?',
    message: 'Next exercise: Dip',
    decline: 'Stay',
    accept: 'Next exercise',
    countdown: { seconds: 10, message: 'Next exercise: Dip in' },
  };

  it('says how long is left, second by second, and is accepted once it runs out', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const answered = dialogs.open(staying);
    const shown = host.showing;
    expect(shown?.secondsLeft).toBe(10);
    jest.advanceTimersByTime(1000);
    expect(host.showing).toMatchObject({ id: shown?.id, secondsLeft: 9 });
    jest.advanceTimersByTime(8000);
    expect(host.showing?.secondsLeft).toBe(1);
    jest.advanceTimersByTime(1000);

    await expect(answered).resolves.toBe(true);
    expect(host.showing).toBeUndefined();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("is the lifter's to answer first, and counts no further", async () => {
    const { dialogs, host } = dialogsOnScreen();

    const answered = dialogs.open(staying);
    jest.advanceTimersByTime(4000);
    host.showing?.answer(false);

    await expect(answered).resolves.toBe(false);
    expect(host.showing).toBeUndefined();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('waits for a finger on it to lift, so a press on Stay as it runs out stays', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const answered = dialogs.open(staying);
    jest.advanceTimersByTime(9500);
    host.showing?.hold(true);
    jest.advanceTimersByTime(1000);
    expect(host.showing?.secondsLeft).toBe(1);
    host.showing?.hold(false);
    host.showing?.answer(false);

    await expect(answered).resolves.toBe(false);
  });

  it('is accepted once a finger that answered nothing lifts, after it ran out', async () => {
    const { dialogs, host } = dialogsOnScreen();

    const answered = dialogs.open(staying);
    host.showing?.hold(true);
    jest.advanceTimersByTime(12_000);
    expect(host.showing?.title).toBe('Stay on Squat?');
    host.showing?.hold(false);
    jest.advanceTimersByTime(250);

    await expect(answered).resolves.toBe(true);
  });

  it("runs on the clock's time, so it has run out after a while with the phone locked", async () => {
    const { dialogs, host } = dialogsOnScreen();

    const answered = dialogs.open(staying);
    jest.advanceTimersByTime(2000);
    // Android stops an app's timers while it's out of sight.
    jest.setSystemTime(new Date(2026, 11, 24, 18, 0, 5));
    jest.advanceTimersByTime(250);
    expect(host.showing?.secondsLeft).toBe(5);
    jest.setSystemTime(new Date(2026, 11, 24, 18, 3));
    jest.advanceTimersByTime(250);

    await expect(answered).resolves.toBe(true);
  });

  it('counts from when it is shown, not while it waits its turn', () => {
    const { dialogs, host } = dialogsOnScreen();

    void dialogs.open(refusal);
    void dialogs.open(staying);
    jest.advanceTimersByTime(30_000);
    host.answer(true);

    expect(host.showing?.secondsLeft).toBe(10);
  });

  it("doesn't start again for another host", () => {
    const { dialogs, host } = dialogsOnScreen();

    void dialogs.open(staying);
    jest.advanceTimersByTime(3000);
    host.detach();
    expect(jest.getTimerCount()).toBe(0);
    jest.advanceTimersByTime(2000);

    expect(attachHost(dialogs).showing?.secondsLeft).toBe(5);
  });
});
