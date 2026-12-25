import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Field } from '@/components/field';
import { IconButton } from '@/components/icon-button';
import { Input } from '@/components/input';
import { OptionPicker } from '@/components/option-picker';
import { ProblemLine } from '@/components/problem-line';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { intervalFormats, takesTargets, type Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import {
  blockDraftKey,
  blockDrafts,
  draftOf,
  fieldName,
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
        <OptionPicker
          options={intervalFormats}
          labels={formatNames}
          value={draft.format}
          accessibilityLabel="Format"
          onChange={format => change(editing => withFormat(editing, format))}
        />
      </Field>
      {/* The format's numbers two to a row: each is a few figures, and a box
          the screen's width for each pushed the Exercises off it. */}
      {pairs(fieldsOf(draft.format)).map(pair => (
        <View key={`${draft.format} ${pair[0].key}`} style={styles.numbers}>
          {pair.map(field => (
            <Input
              key={field.key}
              label={field.label}
              // Its name in full, and the unit in words, as Length (minutes)
              // and Every (seconds) sit side by side.
              accessibilityLabel={
                field.unit ? `${fieldName(field)}, in ${unitWords[field.unit]}` : fieldName(field)
              }
              value={draft.numbers[draft.format][field.key] ?? ''}
              onChangeText={typed => change(editing => withNumber(editing, field.key, typed))}
              suffix={field.unit || undefined}
              keypad="whole"
              style={styles.number}
            />
          ))}
          {/* A box on its own keeps half the width, in line with those above. */}
          {pair.length === 1 && <View style={styles.number} />}
        </View>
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
          // One card for the block's Exercises, a line or two each.
          <Card style={styles.exercises}>
            {draft.exercises.map((exercise, index) => (
              <DraftExerciseLine
                key={`${exercise.id} ${index}`}
                exercise={exercise}
                index={index}
                isLast={index === draft.exercises.length - 1}
                targeted={takesTargets(draft.format)}
                onBox={(box, typed) =>
                  change(editing => withExerciseBox(editing, index, box, typed))
                }
                onMove={toIndex => change(editing => withExerciseMoved(editing, index, toIndex))}
                onRemove={() => change(editing => withExerciseRemoved(editing, index))}
              />
            ))}
          </Card>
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

// The boxes two by two, in order.
function pairs<T>(items: T[]): T[][] {
  return items.flatMap((item, index) => (index % 2 === 0 ? [items.slice(index, index + 2)] : []));
}

type DraftExerciseLineProps = {
  exercise: DraftExercise;
  index: number;
  isLast: boolean;
  // Whether it takes target reps, as in an EMOM or AMRAP.
  targeted: boolean;
  onBox: (box: 'weight' | 'targetReps', typed: string) => void;
  onMove: (toIndex: number) => void;
  onRemove: () => void;
};

// One of the block's Exercises: its name, its boxes, and a menu to move it or
// take it out. The boxes are the one weight it's done at, when it's weighted,
// and the reps it aims at each period or round, in an EMOM or AMRAP. Without
// a target, the weight shares the name's line, half of it; with one, weight
// and target go on a line of their own under the name, half each. As a Set's
// boxes, they have no label in their outline, being in a card (see Input):
// each says what it is by its unit, and on a line of two by a word while
// it's blank.
function DraftExerciseLine({
  exercise,
  index,
  isLast,
  targeted,
  onBox,
  onMove,
  onRemove,
}: DraftExerciseLineProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const weighted = exercise.trackingType === 'weighted';
  const weightBox = weighted && (
    <Input
      accessibilityLabel={`Weight in ${exercise.weightUnit}, ${exercise.name}`}
      // Beside the name, its unit says what it is, with no room for a word
      // as well at a large font size.
      placeholder={targeted ? 'weight' : undefined}
      value={exercise.weight}
      onChangeText={typed => onBox('weight', typed)}
      suffix={exercise.weightUnit}
      keypad="decimal"
      compact
      style={styles.half}
    />
  );
  const actions: SheetAction[] = [
    ...(index > 0
      ? [{ label: 'Move up', icon: 'arrow_upward' as const, onPress: () => onMove(index - 1) }]
      : []),
    ...(!isLast
      ? [{ label: 'Move down', icon: 'arrow_downward' as const, onPress: () => onMove(index + 1) }]
      : []),
    { label: 'Remove', icon: 'delete', destructive: true, onPress: onRemove },
  ];

  return (
    <View style={styles.exercise}>
      <View style={styles.line}>
        <AppText variant="titleMedium" style={styles.half}>
          {exercise.name}
        </AppText>
        {!targeted && weightBox}
        <IconButton
          icon="more_vert"
          label={`More for ${exercise.name}`}
          tone="muted"
          onPress={() => setMenuOpen(true)}
          style={styles.more}
        />
      </View>
      {/* With a target, the boxes take a line of their own, weight then
          target, so each target lines up with the others even where
          there's no weight. */}
      {targeted && (
        <View style={styles.line}>
          {weightBox || <View style={styles.half} />}
          <Input
            accessibilityLabel={`Target reps, ${exercise.name}`}
            placeholder="target"
            value={exercise.targetReps}
            onChangeText={typed => onBox('targetReps', typed)}
            suffix="reps"
            keypad="whole"
            compact
            style={styles.half}
          />
        </View>
      )}
      <ActionSheet
        visible={menuOpen}
        title={exercise.name}
        actions={actions}
        onClose={() => setMenuOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  numbers: {
    flexDirection: 'row',
    gap: space.md,
  },
  number: {
    flex: 1,
  },
  // Each Exercise a group of its own: 16 between them, 8 within.
  exercises: {
    gap: space.lg,
  },
  exercise: {
    gap: space.sm,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  // The name and the weight, or the weight and the target, share a line
  // half and half.
  half: {
    flex: 1,
  },
  // Its touch area to the card's edge, as the end of a row's is.
  more: {
    marginRight: -space.md,
  },
  // Centred under the button, as its label is.
  length: {
    textAlign: 'center',
  },
});
