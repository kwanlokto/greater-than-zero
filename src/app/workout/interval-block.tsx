import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { Field } from '@/components/field';
import { Input } from '@/components/input';
import { MoveAndRemoveButtons } from '@/components/move-and-remove-buttons';
import { ProblemLine } from '@/components/problem-line';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { intervalFormats, takesTargets, type Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import {
  blockDraftKey,
  blockDrafts,
  draftOf,
  fieldsOf,
  newDraft,
  readDraft,
  stillToFill,
  withExerciseBox,
  withExerciseMoved,
  withExerciseRemoved,
  withFormat,
  withNumber,
  type DraftExercise,
  type IntervalBlockDraft,
} from '@/interval-block-draft';
import { blockTitle, formatAbout, formatNames } from '@/interval-block-labels';
import { runOrAlert } from '@/run-or-alert';
import { space } from '@/theme';
import { useDraft } from '@/use-draft';
import { useTrackerQuery } from '@/use-tracker-query';

// What New interval block was opened for: a block to add to the Workout in
// progress (workoutId), from Choose exercise; or one of its blocks to change
// before it's started (blockId, and workoutId), from the block's page.
type Params = { workoutId: string; blockId?: string };

// New interval block (S46): a format, its numbers from a common one of each,
// and the block's Exercises in order, each with its weight when it's weighted
// and its target reps for EMOM and AMRAP. Add block puts it in the Workout at
// the place reached, as an added Exercise goes in; Save changes the block.
// The form is kept in a draft (see interval-block-draft) while Choose exercise
// adds to it.
export default function IntervalBlockScreen() {
  const { workoutId, blockId } = useLocalSearchParams<Params>();
  const router = useRouter();
  const key = blockDraftKey({ workoutId, blockId });
  const draft = useDraft(blockDrafts, key);
  // The block as it's set up, with its Exercises from the library, to change
  // it; null once there's no such block. Nothing to read for a new one.
  const opened = useTrackerQuery(async () => {
    if (blockId === undefined) return null;
    const setup = await tracker.getIntervalBlockSetup(blockId);
    if (!setup) return null;
    const found = await Promise.all(
      setup.exercises.map(each => tracker.getExercise(each.exerciseId)),
    );
    return found.every((each): each is Exercise => each !== undefined)
      ? { setup, exercises: found }
      : null;
  }, [blockId]);
  // One tap adds one block, even if the lifter taps again while leaving.
  const saving = useRef(false);

  // The draft starts at HIIT, or as the block is set up, and goes with the
  // screen.
  useEffect(() => {
    if (blockDrafts.get(key)) return;
    if (blockId === undefined) blockDrafts.open(key, newDraft());
    else if (opened) blockDrafts.open(key, draftOf(opened.setup, opened.exercises));
  }, [key, blockId, opened]);
  useEffect(() => () => blockDrafts.close(key), [key]);

  const title = blockId === undefined ? 'New interval block' : 'Change interval block';
  if (blockId !== undefined && opened === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <EmptyState icon="delete" title="This block was removed." />
      </Screen>
    );
  }
  if (!draft) return null;

  const change = (edit: (editing: IntervalBlockDraft) => IntervalBlockDraft) =>
    blockDrafts.change(key, edit);
  const reading = readDraft(draft);
  const setup = reading.values;
  const toFill = stillToFill(draft);

  async function save() {
    if (!setup || saving.current) return;
    saving.current = true;
    const saved = await runOrAlert("Couldn't save the block", async () => {
      if (blockId === undefined) await tracker.addIntervalBlock(workoutId, setup);
      else await tracker.changeIntervalBlock(blockId, setup);
    });
    if (!saved) {
      saving.current = false;
      return;
    }
    // A new block closes Choose exercise too, onto the Workout.
    router.dismiss(blockId === undefined ? 2 : 1);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <Field label="Format" hint={formatAbout[draft.format]}>
        <View style={styles.chips}>
          {intervalFormats.map(format => (
            <Chip
              key={format}
              label={formatNames[format]}
              selected={format === draft.format}
              onPress={() => change(editing => withFormat(editing, format))}
            />
          ))}
        </View>
      </Field>
      {fieldsOf(draft.format).map(field => (
        <Input
          key={`${draft.format} ${field.key}`}
          label={field.label}
          // The unit in words, as Length (minutes) and Every (seconds) sit
          // side by side.
          accessibilityLabel={
            field.unit ? `${field.label}, in ${unitWords[field.unit]}` : undefined
          }
          value={draft.numbers[draft.format][field.key] ?? ''}
          onChangeText={typed => change(editing => withNumber(editing, field.key, typed))}
          suffix={field.unit || undefined}
          keyboardType="number-pad"
          returnKeyType="done"
        />
      ))}
      <Section title="Exercises, in turn">
        {draft.exercises.length === 0 ? (
          <Card>
            <EmptyState
              icon="fitness_center"
              title="No exercises yet"
              message="Add them in the order you do them."
            />
          </Card>
        ) : (
          draft.exercises.map((exercise, index) => (
            <DraftExerciseCard
              key={`${exercise.id} ${index}`}
              exercise={exercise}
              index={index}
              isLast={index === draft.exercises.length - 1}
              targeted={takesTargets(draft.format)}
              onBox={(box, typed) => change(editing => withExerciseBox(editing, index, box, typed))}
              onMove={toIndex => change(editing => withExerciseMoved(editing, index, toIndex))}
              onRemove={() => change(editing => withExerciseRemoved(editing, index))}
            />
          ))
        )}
      </Section>
      <Button
        variant="outlined"
        size="large"
        icon="add"
        label="Add exercise"
        onPress={() =>
          router.navigate({
            pathname: '/workout/choose-exercise',
            params: { blockDraft: key, workoutId },
          })
        }
      />
      <Button
        size="large"
        label={blockId === undefined ? 'Add block' : 'Save block'}
        disabled={!setup}
        // Why it can't be pressed yet, for TalkBack, which reads the line
        // under it only after.
        accessibilityHint={reading.problem ?? toFill}
        onPress={save}
      />
      {/* Under the button, which stays put: how long the block runs once it
          can be added; until then what's wrong, or what's still to fill in,
          which isn't. */}
      {reading.problem ? (
        <ProblemLine problem={reading.problem} inset />
      ) : (
        <AppText variant="bodyMedium" tone="muted" style={styles.length}>
          {setup ? blockTitle(setup.settings, setup.exercises.length) : toFill}
        </AppText>
      )}
    </Screen>
  );
}

const unitWords = { s: 'seconds', min: 'minutes' } as const;

type DraftExerciseCardProps = {
  exercise: DraftExercise;
  index: number;
  isLast: boolean;
  // Whether it takes target reps, as in an EMOM or AMRAP.
  targeted: boolean;
  onBox: (box: 'weight' | 'targetReps', typed: string) => void;
  onMove: (toIndex: number) => void;
  onRemove: () => void;
};

// One of the block's Exercises: its name, buttons to move it and to take it
// out, and its boxes: the one weight it's done at, when it's weighted, and
// the reps it aims at each period or round, in an EMOM or AMRAP. As a Set's
// boxes, they have no label in their outline, being in a card (see Input):
// each says what it is by its unit, and by a word while it's blank.
function DraftExerciseCard({
  exercise,
  index,
  isLast,
  targeted,
  onBox,
  onMove,
  onRemove,
}: DraftExerciseCardProps) {
  const weighted = exercise.trackingType === 'weighted';

  return (
    <Card>
      <View style={styles.heading}>
        <AppText variant="titleMedium" style={styles.name}>
          {exercise.name}
        </AppText>
        <MoveAndRemoveButtons
          name={exercise.name}
          index={index}
          isLast={isLast}
          onMove={onMove}
          onRemove={onRemove}
        />
      </View>
      {(weighted || targeted) && (
        <View style={styles.boxes}>
          {weighted && (
            <Input
              accessibilityLabel={`Weight in ${exercise.weightUnit}, ${exercise.name}`}
              placeholder="weight"
              value={exercise.weight}
              onChangeText={typed => onBox('weight', typed)}
              suffix={exercise.weightUnit}
              keyboardType="decimal-pad"
              returnKeyType="done"
              compact
              style={styles.box}
            />
          )}
          {targeted && (
            <Input
              accessibilityLabel={`Target reps, ${exercise.name}`}
              placeholder="target"
              value={exercise.targetReps}
              onChangeText={typed => onBox('targetReps', typed)}
              suffix="reps"
              keyboardType="number-pad"
              returnKeyType="done"
              compact
              style={styles.box}
            />
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  name: {
    flex: 1,
  },
  boxes: {
    flexDirection: 'row',
    gap: space.md,
  },
  box: {
    flex: 1,
  },
  // Centred under the button, as its label is.
  length: {
    textAlign: 'center',
  },
});
