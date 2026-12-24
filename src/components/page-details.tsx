import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { LoggedSets } from '@/components/logged-sets';
import { setPresentationFor } from '@/components/set-fields';
import { rippleRoom } from '@/components/set-to-log';
import type { EntryToLog } from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { minTouch, ripple, space, type, useAppTheme } from '@/theme';
import { loggedSetCount } from '@/workout-labels';

type Props = {
  // The page's Exercises: one, or a Superset's.
  entries: EntryToLog[];
  // The one due.
  due: EntryToLog;
};

// Under the button of a page of Exercises (S09), what only some pages have, so
// that it moves nothing above it as the pages turn (see PageCard): the Sets
// logged, behind their count, a Superset's Exercises, and the note and how to
// fill in the boxes of the one due.
export function PageDetails({ entries, due }: Props) {
  const { hint } = setPresentationFor[due.exercise.trackingType];

  return (
    <Card style={styles.card}>
      <PageSets entries={entries} />
      {entries.length > 1 && <SupersetChips entries={entries} dueId={due.id} />}
      {due.exercise.note !== null && <NoteLine key={due.id} note={due.exercise.note} />}
      {hint && (
        <AppText variant="bodySmall" tone="muted">
          {hint}
        </AppText>
      )}
    </Card>
  );
}

// How many Sets the page has logged, which opens to them for correcting: in a
// Superset every one of its Exercises', a list for each under its name.
// They're folded again each time the page is drawn afresh.
function PageSets({ entries }: { entries: EntryToLog[] }) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [editingSetId, setEditingSetId] = useState<string>();
  const count = entries.reduce((sets, entry) => sets + entry.sets.length, 0);

  // The line is there before the first Set too, so logging it moves nothing.
  if (count === 0) {
    return (
      <View style={styles.count}>
        <AppText variant="labelLarge" tone="muted">
          {loggedSetCount(0)}
        </AppText>
      </View>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? 'Hides its sets' : 'Shows its sets, to correct them'}
        onPress={() => setOpen(!open)}
        android_ripple={ripple(colors.onSurface)}
        style={styles.count}
      >
        <AppText variant="labelLarge" tone="muted">
          {loggedSetCount(count)}
        </AppText>
        <Icon
          name={open ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
          size={20}
          color={colors.onSurfaceVariant}
        />
      </Pressable>
      {open &&
        entries.map(
          entry =>
            entry.sets.length > 0 && (
              <View key={entry.id} style={styles.sets}>
                {entries.length > 1 && (
                  <AppText variant="titleSmall" tone="muted">
                    {entry.exercise.name}
                  </AppText>
                )}
                <LoggedSets entry={entry} editingSetId={editingSetId} onEdit={setEditingSetId} />
              </View>
            ),
        )}
    </>
  );
}

type SupersetChipsProps = { entries: EntryToLog[]; dueId: string };

// A chip for each of a Superset's Exercises, the one due chosen. Tapping
// another makes it due, to go out of turn.
function SupersetChips({ entries, dueId }: SupersetChipsProps) {
  return (
    <View>
      <AppText variant="titleSmall" tone="muted">
        Superset
      </AppText>
      <View style={styles.chips}>
        {entries.map(entry => (
          <Chip
            key={entry.id}
            label={entry.exercise.name}
            selected={entry.id === dueId}
            onPress={() =>
              void runOrAlert("Couldn't move to that exercise", () =>
                tracker.goToExercise(entry.id),
              )
            }
          />
        ))}
      </View>
    </View>
  );
}

// The Exercise's note while it's being logged: two lines at most, ending in
// "…" when there's more, which a tap shows and another hides. It starts with
// two lines for each Exercise that comes up. Whether there's more is measured
// from an unseen copy laid out in full, against the two lines shown: a note
// that fits takes no tap.
function NoteLine({ note }: { note: string }) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [fullHeight, setFullHeight] = useState(0);
  // Measured only while two lines show, so it's still known once opened.
  const [twoLinesHeight, setTwoLinesHeight] = useState(0);
  const runsOver = fullHeight > twoLinesHeight + 1;

  const line = (
    <>
      <View style={styles.noteIcon}>
        <Icon name="sticky_note_2" size={18} color={colors.onSurfaceVariant} />
      </View>
      <View style={styles.noteText}>
        <AppText
          variant="bodyMedium"
          tone="muted"
          numberOfLines={open ? undefined : 2}
          onLayout={event => {
            if (!open) setTwoLinesHeight(event.nativeEvent.layout.height);
          }}
        >
          {note}
        </AppText>
        <AppText
          variant="bodyMedium"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          onLayout={event => setFullHeight(event.nativeEvent.layout.height)}
          style={styles.unseenCopy}
        >
          {note}
        </AppText>
      </View>
    </>
  );

  // A note that fits is read as text, not as a button that does nothing.
  if (!runsOver) {
    return (
      <View accessible accessibilityLabel={`Note: ${note}`} style={styles.note}>
        {line}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Note: ${note}`}
      accessibilityState={{ expanded: open }}
      accessibilityHint={open ? 'Shows two lines of it' : 'Shows all of it'}
      onPress={() => setOpen(!open)}
      android_ripple={ripple(colors.onSurface)}
      style={styles.note}
    >
      {line}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    minHeight: minTouch,
    marginVertical: -space.md,
    ...rippleRoom,
  },
  sets: {
    gap: space.sm,
  },
  // Each chip brings its own room above and below it; the card's gap is
  // enough under the last.
  chips: {
    marginBottom: -space.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.sm,
  },
  // Laid out as Last time is. A note running past two lines is at least two
  // lines high, which the padding makes a touch 48 high, without moving it.
  note: {
    flexDirection: 'row',
    gap: space.sm,
    paddingVertical: space.xs,
    marginVertical: -space.xs,
    ...rippleRoom,
  },
  // Level with the first line of the note: an 18 icon in its line.
  noteIcon: {
    paddingTop: (type.bodyMedium.lineHeight - 18) / 2,
  },
  noteText: {
    flex: 1,
  },
  // The note in full, laid out at the width of the one shown, to measure.
  unseenCopy: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: 0,
    pointerEvents: 'none',
  },
});
