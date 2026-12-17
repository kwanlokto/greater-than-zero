import { createTestDatabase } from '@/core/test-database';
import { findBuiltInSplit } from '@/core/test-helpers';
import { createTracker, type BuiltInSplit, type Tracker } from '@/core/tracker';
import { mayLeaveBuiltInSwitch, saveBuiltInSwitch } from '@/built-in-split-switch';
import { scriptedPrompter } from '@/scripted-prompter';

async function readArnold(tracker: Tracker): Promise<BuiltInSplit> {
  const { id } = await findBuiltInSplit(tracker, 'Arnold');
  const split = await tracker.getBuiltInSplit(id);
  if (!split) throw new Error('No such built-in Split');
  return split;
}

describe("Save on a built-in Split's screen", () => {
  it('switches it on, as the switch was set, and leaves', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await readArnold(tracker);
    const { prompter, told } = scriptedPrompter();
    const leave = jest.fn();

    expect(await saveBuiltInSwitch(tracker, prompter, split, true, leave)).toBe(true);

    expect(leave).toHaveBeenCalled();
    expect(told).toEqual([]);
    expect(await tracker.getActiveSplit()).toMatchObject({ name: 'Arnold', builtIn: true });
  });

  it('switches it off, leaving none active', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.switchOnBuiltInSplit((await readArnold(tracker)).id);
    const split = await readArnold(tracker);

    await saveBuiltInSwitch(tracker, scriptedPrompter().prompter, split, false, jest.fn());

    expect(await tracker.getActiveSplit()).toBeNull();
  });

  it('only leaves when the switch is as saved', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await readArnold(tracker);
    const switchOn = jest.spyOn(tracker, 'switchOnBuiltInSplit');
    const leave = jest.fn();

    await saveBuiltInSwitch(tracker, scriptedPrompter().prompter, split, false, leave);

    expect(switchOn).not.toHaveBeenCalled();
    expect(leave).toHaveBeenCalled();
  });

  it('stays when refused, telling the lifter why', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = { ...(await readArnold(tracker)), id: 'no-such-split' };
    const { prompter, told } = scriptedPrompter();
    const leave = jest.fn();

    expect(await saveBuiltInSwitch(tracker, prompter, split, true, leave)).toBe(false);

    expect(leave).not.toHaveBeenCalled();
    expect(told).toEqual([
      { title: "Couldn't save the split", message: 'No such built-in Split' },
    ]);
  });
});

describe("Leaving a built-in Split's screen without Save", () => {
  it('goes without asking when the switch is as saved', async () => {
    const split = await readArnold(createTracker(createTestDatabase()));
    const { prompter, asked } = scriptedPrompter();

    expect(await mayLeaveBuiltInSwitch(prompter, split, false)).toBe(true);
    expect(asked).toEqual([]);
  });

  it('asks first whether to discard the change, and goes only if so', async () => {
    const split = await readArnold(createTracker(createTestDatabase()));
    const { prompter, asked } = scriptedPrompter([false, true]);

    expect(await mayLeaveBuiltInSwitch(prompter, split, true)).toBe(false);
    expect(await mayLeaveBuiltInSwitch(prompter, split, true)).toBe(true);
    expect(asked[0]).toEqual({
      title: 'Discard changes?',
      message: "Your changes to Arnold haven't been saved.",
      decline: 'Keep editing',
      accept: 'Discard',
      destructive: true,
    });
  });
});
