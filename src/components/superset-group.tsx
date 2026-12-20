import { Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { groupsOf } from '@/core/tracker';
import { space, textInset, useAppTheme } from '@/theme';

type Props = {
  children: ReactNode;
  // Its heading: "Superset", or an Interval block's.
  title?: string;
  // The room between its Exercises: what the list it stands in has between
  // its own.
  gap: number;
  // At the heading's end: buttons for the Superset as a whole.
  trailing?: ReactNode;
  // Inside a card, whose text it lines up with; otherwise straight on the
  // screen, its heading set in as such text is (ADR 0004).
  inCard?: boolean;
};

// A Superset's Exercises together, as they were done in turn: under a
// "Superset" heading, set in behind a rule that runs down beside them. An
// Interval block's stand the same way under its own.
export function SupersetGroup({
  children,
  title = 'Superset',
  gap,
  trailing,
  inCard = false,
}: Props) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.group}>
      <View style={[styles.heading, !inCard && styles.onScreen]}>
        <AppText variant="titleSmall" tone="muted" style={styles.title}>
          {title}
        </AppText>
        {trailing}
      </View>
      <View style={[styles.members, { gap, borderLeftColor: colors.outlineVariant }]}>
        {children}
      </View>
    </View>
  );
}

type ListProps<E> = {
  // In the Workout's order.
  entries: E[];
  // The room between the Exercises of a Superset, as between the list's own.
  gap: number;
  // Inside a card (see SupersetGroup).
  inCard?: boolean;
  // A line between groups, for a list read as one, such as a Workout looked
  // back at: then `gap` is the room either side of each line.
  divided?: boolean;
  // How one Exercise is drawn.
  renderEntry: (entry: E) => ReactNode;
  // How an Interval block is drawn, given its Exercises in order.
  renderBlock: (entries: E[]) => ReactNode;
};

// A Workout's Exercises in their groups (see groupsOf): each Superset's
// together under its heading, each Interval block as the list draws one, and
// each other Exercise as it is, among the list's own.
export function ExercisesInGroups<
  E extends { id: string; supersetId: string | null; intervalBlockId: string | null },
>({ entries, gap, inCard, divided = false, renderEntry, renderBlock }: ListProps<E>) {
  const { colors } = useAppTheme();

  return (
    <>
      {groupsOf(entries).map((group, index) => {
        const line = divided && index > 0 && (
          <View style={[styles.divider, { marginVertical: gap, backgroundColor: colors.outlineVariant }]} />
        );
        if (group[0].intervalBlockId !== null) {
          return (
            <Fragment key={group[0].id}>
              {line}
              {renderBlock(group)}
            </Fragment>
          );
        }
        const drawn = group.map(entry => <Fragment key={entry.id}>{renderEntry(entry)}</Fragment>);
        return (
          <Fragment key={group[0].id}>
            {line}
            {group.length > 1 ? (
              <SupersetGroup gap={gap} inCard={inCard}>
                {drawn}
              </SupersetGroup>
            ) : (
              drawn
            )}
          </Fragment>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: space.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  onScreen: {
    paddingLeft: textInset,
  },
  title: {
    flex: 1,
  },
  divider: {
    height: 1,
  },
  members: {
    borderLeftWidth: 2,
    paddingLeft: space.md,
  },
});
