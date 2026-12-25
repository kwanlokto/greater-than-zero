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

beforeEach(() => jest.useFakeTimers());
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

  it('tell a host nothing more once it has stopped', () => {
    const { dialogs, host } = dialogsOnScreen();

    host.detach();
    void dialogs.open(question);

    expect(dialogs.hosted).toBe(false);
    expect(host.showing).toBeUndefined();
    expect(jest.getTimerCount()).toBe(0);
  });
});
