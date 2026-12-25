import { confirmAndRun, countdownFor, runOrTell } from './prompter';
import { scriptedPrompter } from './scripted-prompter';

const deletePpl = {
  title: 'Delete PPL?',
  decline: 'Cancel',
  accept: 'Delete',
  destructive: true,
};

function refused(message: string) {
  return async () => {
    throw new Error(message);
  };
}

describe('Running a command', () => {
  it('runs it and tells the lifter nothing when it works', async () => {
    const { prompter, told } = scriptedPrompter();
    const command = jest.fn(async () => {});

    expect(await runOrTell(prompter, "Couldn't delete the split", command)).toEqual({
      result: undefined,
    });
    expect(command).toHaveBeenCalledTimes(1);
    expect(told).toEqual([]);
  });

  it('hands back what the command returned', async () => {
    const { prompter } = scriptedPrompter();

    expect(
      await runOrTell(prompter, "Couldn't create the category", async () => ({ id: 'push' })),
    ).toEqual({ result: { id: 'push' } });
  });

  it("tells the lifter why when it's refused", async () => {
    const { prompter, told } = scriptedPrompter();

    expect(
      await runOrTell(prompter, "Couldn't delete the split", refused('No such Split')),
    ).toBeUndefined();
    expect(told).toEqual([{ title: "Couldn't delete the split", message: 'No such Split' }]);
  });
});

describe('Confirming a command', () => {
  it('runs nothing when the lifter declines', async () => {
    const { prompter, asked } = scriptedPrompter([false]);
    const command = jest.fn(async () => {});

    expect(
      await confirmAndRun(prompter, deletePpl, "Couldn't delete the split", command),
    ).toBeUndefined();
    expect(asked).toEqual([deletePpl]);
    expect(command).not.toHaveBeenCalled();
  });

  it('runs it once the lifter accepts', async () => {
    const { prompter } = scriptedPrompter([true]);
    const command = jest.fn(async () => {});

    expect(
      await confirmAndRun(prompter, deletePpl, "Couldn't delete the split", command),
    ).toEqual({ result: undefined });
    expect(command).toHaveBeenCalledTimes(1);
  });

  it('tells the lifter why an accepted command was refused', async () => {
    const { prompter, told } = scriptedPrompter([true]);

    expect(
      await confirmAndRun(
        prompter,
        deletePpl,
        "Couldn't delete the split",
        refused('No such Split'),
      ),
    ).toBeUndefined();
    expect(told).toEqual([{ title: "Couldn't delete the split", message: 'No such Split' }]);
  });
});

describe("A question's countdown", () => {
  const countdown = { seconds: 10, message: 'Moving on in' };

  it('lasts as long as it asks for on most phones', () => {
    const phone = { screenReaderOn: false, timeToRespondMs: 10_000 };

    expect(countdownFor(countdown, phone)).toEqual(countdown);
  });

  it('lasts as long as the phone is set to give the lifter, when that is longer', () => {
    const phone = { screenReaderOn: false, timeToRespondMs: 120_000 };

    expect(countdownFor(countdown, phone)).toEqual({ ...countdown, seconds: 120 });
  });

  it('is left out with a screen reader on, so the question waits', () => {
    const phone = { screenReaderOn: true, timeToRespondMs: 10_000 };

    expect(countdownFor(countdown, phone)).toBeUndefined();
  });
});
