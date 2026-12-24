import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { AppText } from '@/components/app-text';
import { AssistChip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { rippleRoom } from '@/components/set-to-log';
import type { ExerciseEntry } from '@/core/tracker';
import { tracker } from '@/database';
import {
  actionsFor,
  removeExercise,
  takeOutOfSuperset,
  type CardPlace,
  type ExerciseAction,
} from '@/exercise-actions';
import { minTouch, ripple, space, useAppTheme } from '@/theme';

type Props = {
  entry: ExerciseEntry;
  workoutId: string;
  // Where the card is, for what its ⋯ sheet offers (see actionsFor).
  place: CardPlace;
  // On the Workout screen the name is cut short rather than taking a second
  // line, so nothing under it is moved by a long one.
  oneLine?: boolean;
};

// What an Exercise's card starts with: its name, which opens the Exercise,
// and its ⋯ sheet.
export function ExerciseHeading({ entry, workoutId, place, oneLine = false }: Props) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const openExercise = useOpenExercise(entry.exercise.id);
  // The same screen, with its note's box focused to type in.
  const openNote = () =>
    router.navigate({
      pathname: '/exercises/[id]',
      params: { id: entry.exercise.id, focus: 'note' },
    });
  const openProgress = () =>
    router.navigate({
      pathname: '/progress/[exerciseId]',
      params: { exerciseId: entry.exercise.id },
    });

  // Choose exercise, for one to do in turn with this one: one still to do
  // in the Workout, or from the library.
  const openSupersetWith = () =>
    router.navigate({
      pathname: '/workout/choose-exercise',
      params: { supersetWith: entry.id, workoutId },
    });

  // The ⋯ sheet. Which actions it offers, and removing the Exercise, are
  // decided in exercise-actions.ts; how each looks and where it goes is here.
  const sheet: Record<ExerciseAction, Omit<SheetAction, 'label'>> = {
    'Add note': { icon: 'edit_note', onPress: openNote },
    'Edit note': { icon: 'edit_note', onPress: openNote },
    'Superset with…': { icon: 'link', onPress: openSupersetWith },
    'Take out of superset': {
      icon: 'link_off',
      onPress: () => void takeOutOfSuperset(tracker, alertPrompter, entry),
    },
    Progress: { icon: 'monitoring', onPress: openProgress },
    'Remove exercise': {
      icon: 'delete',
      destructive: true,
      onPress: () => void removeExercise(tracker, alertPrompter, entry),
    },
  };
  const actions: SheetAction[] = actionsFor(entry, place).map(label => ({
    label,
    ...sheet[label],
  }));

  return (
    <>
      {/* Opens the Exercise, where its rest length and rep range are kept,
          as the Workout's title opens its Category. */}
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens this exercise's rest length and rep range"
        onPress={openExercise}
        android_ripple={ripple(colors.onSurface)}
        style={styles.name}
      >
        <AppText
          variant="titleLarge"
          numberOfLines={oneLine ? 1 : undefined}
          style={styles.nameText}
        >
          {entry.exercise.name}
        </AppText>
        <Icon name="tune" size={20} color={colors.primary} />
      </Pressable>
      <IconButton
        icon="more_vert"
        label={`More for ${entry.exercise.name}`}
        tone="muted"
        onPress={() => setMenuOpen(true)}
        style={styles.more}
      />
      <ActionSheet
        visible={menuOpen}
        title={entry.exercise.name}
        actions={actions}
        onClose={() => setMenuOpen(false)}
      />
    </>
  );
}

// Shown when every working Set of the Exercise's last session reached the top
// of its rep range. Tapping it opens the Exercise, where that range is kept
// and the rule is spelled out, so the hint explains itself.
export function ReadyToGoHeavierChip({
  exerciseId,
  tight = false,
}: {
  exerciseId: string;
  // Beside another chip (see AssistChip).
  tight?: boolean;
}) {
  return (
    <AssistChip
      label="Ready to go heavier"
      icon="trending_up"
      done
      tight={tight}
      accessibilityHint="Opens this exercise's rep range, which the hint goes by"
      onPress={useOpenExercise(exerciseId)}
      style={styles.ready}
    />
  );
}

// The Exercise's own screen, a tap from its card: where its rest length and
// rep range are kept. Back returns here. navigate, not push, so a double tap
// opens one.
function useOpenExercise(id: string): () => void {
  const router = useRouter();
  return () => router.navigate({ pathname: '/exercises/[id]', params: { id } });
}

const styles = StyleSheet.create({
  // Its own width, up to what the ⋯ button leaves, so its ripple fits it.
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    flexShrink: 1,
    marginRight: 'auto',
    minHeight: minTouch,
    marginVertical: -space.sm,
    ...rippleRoom,
  },
  nameText: {
    flexShrink: 1,
  },
  // Its icon lines up with the card's edge; the touch area runs past it.
  more: {
    marginRight: -space.md,
    marginVertical: -space.sm,
  },
  ready: {
    alignSelf: 'flex-start',
    flexShrink: 1,
  },
});
