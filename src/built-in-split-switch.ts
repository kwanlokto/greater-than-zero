import type { BuiltInSplit, Tracker } from '@/core/tracker';
import { runOrTell, type Prompter } from '@/prompter';
import { discardChanges } from '@/split-draft';

// The Active switch on a built-in Split's screen (S42), the one thing there
// the lifter can change. Where it's set waits for Save, as a Split's changes
// do on S33, since switching on changes what's next up on Today.

// Save: switches the built-in Split on or off, as the switch is set, then
// leaves. Refused, says why and stays. Says whether it left.
export async function saveBuiltInSwitch(
  tracker: Tracker,
  prompter: Prompter,
  split: Pick<BuiltInSplit, 'id' | 'isActive'>,
  switchedOn: boolean,
  leave: () => void,
): Promise<boolean> {
  if (switchedOn !== split.isActive) {
    const saved = await runOrTell(prompter, "Couldn't save the split", () =>
      switchedOn ? tracker.switchOnBuiltInSplit(split.id) : tracker.switchOffBuiltInSplit(split.id),
    );
    if (!saved) return false;
  }
  leave();
  return true;
}

// Leaving without Save, by the bar's arrow or the phone's back: with the
// switch changed, asks first whether to lose it (D23). Says whether to go.
export async function mayLeaveBuiltInSwitch(
  prompter: Prompter,
  split: Pick<BuiltInSplit, 'name' | 'isActive'>,
  switchedOn: boolean,
): Promise<boolean> {
  if (switchedOn === split.isActive) return true;
  return prompter.ask(discardChanges(split.name));
}
