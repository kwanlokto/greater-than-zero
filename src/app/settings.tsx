import { useRouter } from 'expo-router';

import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Toggle } from '@/components/toggle';
import { UnitPicker } from '@/components/unit-picker';
import { tracker } from '@/database';
import { formatCalories, formatGrams } from '@/food-labels';
import { importBackupFromFile } from '@/import-backup-file';
import { describeRefreshes } from '@/refresh-timings';
import { runOrAlert } from '@/run-or-alert';
import { shareBackup } from '@/share-backup';
import { unbroken } from '@/text';
import { useAllLoaded, useRecentRefreshes, useTrackerQuery } from '@/use-tracker-query';

export default function SettingsScreen() {
  const router = useRouter();
  const displayUnit = useTrackerQuery(() => tracker.getDisplayUnit(), []);
  const restTimerOn = useTrackerQuery(() => tracker.getRestTimerOn(), []);
  const targets = useTrackerQuery(() => tracker.getMacroTargets(), []);
  const splits = useTrackerQuery(() => tracker.getSplits(), []);
  // Drawn once all of it has loaded, so no row grows a line, pushing the rows
  // under it down, as it arrives. Should a read fail, the rest still shows:
  // Backup is the way out when the data has a problem.
  const ready = useAllLoaded([displayUnit, restTimerOn, targets, splits]);
  const activeSplit = splits?.find(split => split.isActive);

  const targetSummary =
    targets &&
    [
      targets.calories !== null && `${formatCalories(targets.calories)} kcal`,
      targets.protein !== null && `P ${formatGrams(targets.protein)} g`,
      targets.carbs !== null && `C ${formatGrams(targets.carbs)} g`,
      targets.fat !== null && `F ${formatGrams(targets.fat)} g`,
    ]
      // Wrapped, if at all, between targets: never inside one.
      .map(part => part && unbroken(part))
      .filter(Boolean)
      .join(' · ');

  if (!ready) return null;

  return (
    <Screen>
      <ListGroup>
        <ListRow
          icon="weight"
          title="Weight unit"
          trailing={
            <UnitPicker
              compact
              value={displayUnit}
              onChange={unit =>
                runOrAlert("Couldn't change the weight unit", () => tracker.setDisplayUnit(unit))
              }
            />
          }
        />
      </ListGroup>
      <Section title="Training">
        <ListGroup>
          <ListRow
            icon="repeat"
            title="Splits"
            subtitle={
              splits && (activeSplit ? `${activeSplit.name} is active` : 'None active')
            }
            onPress={() => router.navigate('/splits')}
          />
          {restTimerOn !== undefined && (
            <ListRow
              icon="timer"
              title="Rest timer"
              subtitle="Counts down after each set, and tells you when rest is over"
              trailing={
                <Toggle
                  accessibilityLabel="Rest timer"
                  value={restTimerOn}
                  onValueChange={on =>
                    runOrAlert(
                      on ? "Couldn't turn the rest timer on" : "Couldn't turn the rest timer off",
                      () => tracker.setRestTimerOn(on),
                    )
                  }
                />
              }
            />
          )}
          <ListRow
            icon="fitness_center"
            title="Exercise library"
            subtitle="Rest times and your own exercises"
            onPress={() => router.navigate('/exercises')}
          />
        </ListGroup>
      </Section>
      <Section title="Food">
        <ListGroup>
          <ListRow
            icon="nutrition"
            title="Macro targets"
            subtitle={targets && (targetSummary || 'Not set')}
            onPress={() => router.navigate('/macro-targets')}
          />
          <ListRow
            icon="bookmark"
            title="Saved foods"
            subtitle="Foods you eat often"
            onPress={() => router.navigate('/saved-foods')}
          />
        </ListGroup>
      </Section>
      {/* All of the lifter's data as one file. Neither row opens a screen:
          Export hands the file to Android's share sheet, Import asks for one. */}
      <Section title="Backup">
        <ListGroup>
          <ListRow
            icon="upload"
            title="Export"
            subtitle="All your data in one file, to keep in Drive or email"
            accessibilityLabel="Export backup"
            opens={false}
            onPress={async () => {
              await runOrAlert("Couldn't export the backup", shareBackup);
            }}
          />
          <ListRow
            icon="download"
            title="Import"
            subtitle="Restore a backup file on this phone"
            accessibilityLabel="Import backup"
            opens={false}
            onPress={async () => {
              await runOrAlert("Couldn't import the backup", importBackupFromFile);
            }}
          />
        </ListGroup>
      </Section>
      {__DEV__ && <RefreshTimings />}
    </Screen>
  );
}

// Development builds only: how many reads each of the last few changes set
// off and how long they took, the most recent first. Log a Set, come here,
// and it says what that cost on this phone.
function RefreshTimings() {
  const refreshes = useRecentRefreshes();

  return (
    <Note small>
      {refreshes.length === 0
        ? 'Development build · no refreshes timed yet'
        : `Development build · last refreshes: ${describeRefreshes(refreshes)}`}
    </Note>
  );
}
