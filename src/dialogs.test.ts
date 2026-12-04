import { createDialogQueue, type ShownDialog } from '@/dialogs';

// A host that remembers what it was last told to show.
function attachHost(dialogs: ReturnType<typeof createDialogQueue>) {
  const host: { showing: ShownDialog | undefined; detach: () => void } = {
    showing: undefined,
    detach: () => {},
  };
  host.detach = dialogs.attach(dialog => {
    host.showing = dialog;
  });
  return host;
}

const question = { title: 'Finish workout?', decline: 'Cancel', accept: 'Finish' };

describe('The dialogs waiting to be shown', () => {
  it('show one to the host, and resolve with its answer', async () => {
    const dialogs = createDialogQueue();
    const host = attachHost(dialogs);

    const answered = dialogs.open(question);
    expect(host.showing).toMatchObject(question);
    host.showing?.answer(true);

    await expect(answered).resolves.toBe(true);
    expect(host.showing).toBeUndefined();
  });

  it('resolve false when one is declined or dismissed', async () => {
    const dialogs = createDialogQueue();
    const host = attachHost(dialogs);

    const answered = dialogs.open(question);
    host.showing?.answer(false);

    await expect(answered).resolves.toBe(false);
  });

  it('show one at a time, in the order they were opened', async () => {
    const dialogs = createDialogQueue();
    const host = attachHost(dialogs);

    const first = dialogs.open({ title: "Couldn't log the Set", accept: 'OK' });
    const second = dialogs.open(question);
    expect(host.showing?.title).toBe("Couldn't log the Set");
    host.showing?.answer(true);
    await first;

    expect(host.showing?.title).toBe('Finish workout?');
    host.showing?.answer(false);
    await expect(second).resolves.toBe(false);
  });

  it('count only the first answer to a dialog, so a double tap answers one', async () => {
    const dialogs = createDialogQueue();
    const host = attachHost(dialogs);

    const first = dialogs.open(question);
    const second = dialogs.open({
      title: 'Discard this workout?',
      decline: 'Keep it',
      accept: 'Discard',
    });
    const shownFirst = host.showing;
    shownFirst?.answer(true);
    shownFirst?.answer(true);

    await expect(first).resolves.toBe(true);
    expect(host.showing?.title).toBe('Discard this workout?');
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
    host.showing?.answer(true);
    await expect(answered).resolves.toBe(true);
  });

  it('tell a host nothing more once it has stopped', () => {
    const dialogs = createDialogQueue();
    const host = attachHost(dialogs);

    host.detach();
    void dialogs.open(question);

    expect(dialogs.hosted).toBe(false);
    expect(host.showing).toBeUndefined();
  });
});
