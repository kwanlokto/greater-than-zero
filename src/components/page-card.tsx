import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { buttonHeight, minTouch, space, type } from '@/theme';

type Props = {
  // What the page is of, and at its end what opens its ⋯ sheet: one line of
  // `titleLarge`.
  header: ReactNode;
  // Last time, one line of `bodyMedium`.
  line: ReactNode;
  // What to do: a PageToDo.
  children: ReactNode;
};

type ToDoProps = {
  // What the row under it is: one line of `titleSmall`, or as tall.
  heading: ReactNode;
  // What the page is for: a Set's boxes and Log, or a block's Start.
  main: ReactNode;
  // Chips and small buttons. With none, what's in `main` has their room too.
  row?: ReactNode;
};

// The card a page of the Workout screen leads with, laid out the same on every
// page (ADR 0004, "a screen holds still"): five parts of one line each, there
// whatever the page has to say, so what's in them and the button under the
// card are in one place whichever page is on screen. What only some pages have
// goes under the button (see PageDetails).
export function PageCard({ header, line, children }: Props) {
  return (
    <Card prominent style={styles.card}>
      <View style={styles.header}>{header}</View>
      {line}
      {children}
    </Card>
  );
}

// The card's last three parts, apart from the rest so they can be made afresh
// for each Set without the name and its sheet being.
export function PageToDo({ heading, main, row }: ToDoProps) {
  return (
    <View style={styles.toDo}>
      {heading}
      <View style={row ? styles.main : styles.mainAlone}>{main}</View>
      {row && <View style={styles.row}>{row}</View>}
    </View>
  );
}

type RoomProps = {
  children: ReactNode;
  // As tall as the card and the button under it, for what takes the place of
  // both.
  withButton?: boolean;
};

// The card's room, for a page that has something else there: as tall as the
// card at any text size, so what's under it is where it is on the others. An
// unseen card holds it, and what's in it is laid over that, making it taller
// only when it wouldn't fit.
export function PageCardRoom({ children, withButton = false }: RoomProps) {
  return (
    <View style={styles.room}>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={styles.unseen}
      >
        <PageCard header={null} line={<AppText variant="bodyMedium"> </AppText>}>
          <PageToDo heading={<AppText variant="titleSmall"> </AppText>} main={null} />
        </PageCard>
        {withButton && <View style={styles.button} />}
      </View>
      <View style={styles.over}>{children}</View>
    </View>
  );
}

// How wide the unseen card is, which what's laid over it is moved back by.
const unseenWidth = 100;

// As tall as a chip.
const rowHeight = 32;

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  // A title's line. What's pressed in it is taller, and reaches past it.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: type.titleLarge.lineHeight,
  },
  toDo: {
    gap: space.sm,
  },
  main: {
    minHeight: minTouch,
  },
  mainAlone: {
    minHeight: minTouch + space.sm + rowHeight,
  },
  // A small button is taller, and reaches past it alike above and below.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: rowHeight,
  },
  room: {
    flexDirection: 'row',
  },
  unseen: {
    width: unseenWidth,
    opacity: 0,
  },
  over: {
    flex: 1,
    justifyContent: 'center',
    marginLeft: -unseenWidth,
  },
  // The Screen's gap, then the button (see Screen and Button).
  button: {
    height: buttonHeight.large,
    marginTop: space.lg,
  },
});
