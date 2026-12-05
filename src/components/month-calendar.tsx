import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { addMonths, calendarWeeks, monthOf, partsOf, relativeToToday } from '@/core/tracker';
import { formatLocalDateWithWeekday, formatMonth, weekdayInitials } from '@/dates';
import { dayColors, type DayFacts } from '@/day-colors';
import { alpha, space, useAppTheme } from '@/theme';

// How tall a week's row is: a day's mark, and room to touch it.
const dayHeight = 48;

type Props = {
  // YYYY-MM.
  month: string;
  // The local dates on the month's calendar to mark as trained: its own, and
  // those of the days either side that fill its first and last weeks.
  trainingDays: string[];
  today: string;
  onChangeMonth: (month: string) => void;
  onPressDay: (localDate: string) => void;
};

// A month of days, Sunday first, with the days trained marked, and buttons to
// move a month either way. Its first and last weeks are filled with the days
// of the months either side, fainter, so a week is seen whole.
export function MonthCalendar({ month, trainingDays, today, onChangeMonth, onPressDay }: Props) {
  const { colors } = useAppTheme();
  const trained = new Set(trainingDays);
  // Only the month's own days: it's said under the month's name.
  const count = trainingDays.filter(localDate => monthOf(localDate) === month).length;
  // The legend shows the marks as the month's own days wear them.
  const ownDay: DayFacts = { inMonth: true, trained: false, isToday: false, isAhead: false };

  return (
    <View>
      <View style={styles.header}>
        <View style={styles.title}>
          <AppText accessibilityRole="header" variant="titleMedium">
            {formatMonth(month)}
          </AppText>
          <AppText variant="bodyMedium" tone="muted">
            {count === 1 ? '1 day trained' : `${count} days trained`}
          </AppText>
        </View>
        <IconButton
          icon="chevron_left"
          label="Previous month"
          tone="muted"
          onPress={() => onChangeMonth(addMonths(month, -1))}
        />
        <IconButton
          icon="chevron_right"
          label="Next month"
          tone="muted"
          onPress={() => onChangeMonth(addMonths(month, 1))}
        />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {weekdayInitials.map((initial, place) => (
          <AppText key={place} variant="labelMedium" tone="muted" style={styles.weekday}>
            {initial}
          </AppText>
        ))}
      </View>
      {/* Room for six weeks whatever the month, so the legend and what's
          under it stay put as the months go by. */}
      <View style={styles.weeks}>
        {calendarWeeks(month).map((week, row) => (
          <View key={row} style={styles.week}>
            {week.map(localDate => (
              <CalendarDay
                key={localDate}
                localDate={localDate}
                inMonth={monthOf(localDate) === month}
                trained={trained.has(localDate)}
                isToday={relativeToToday(localDate, today) === 'today'}
                isAhead={relativeToToday(localDate, today) === 'ahead'}
                onPress={() => onPressDay(localDate)}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <View style={styles.key}>
          <DayMark fill={dayColors(colors, { ...ownDay, trained: true }).fill} small />
          <AppText variant="bodyMedium" tone="muted">
            Trained
          </AppText>
        </View>
        <View style={styles.key}>
          <DayMark ring={dayColors(colors, { ...ownDay, isToday: true }).ring} small />
          <AppText variant="bodyMedium" tone="muted">
            Today
          </AppText>
        </View>
      </View>
    </View>
  );
}

type CalendarDayProps = DayFacts & {
  localDate: string;
  onPress: () => void;
};

// A trained day is filled in, in the colour of what's done; today is ringed
// in the accent; days still to come are muted. A day of the month before or
// after is fainter than any of them. day-colors.ts has the colour of each.
function CalendarDay({ localDate, onPress, ...day }: CalendarDayProps) {
  const { colors } = useAppTheme();
  const look = dayColors(colors, day);
  const label = [
    formatLocalDateWithWeekday(localDate),
    day.isToday && 'today',
    day.trained && 'trained',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: alpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
      style={styles.place}
    >
      <DayMark fill={look.fill} ring={look.ring}>
        <AppText
          variant={day.isToday || day.trained ? 'titleMedium' : 'bodyLarge'}
          style={{ color: look.number }}
        >
          {partsOf(localDate).day}
        </AppText>
      </DayMark>
    </Pressable>
  );
}

type DayMarkProps = {
  // Each only on a day that has it: a trained day's fill, and today's ring.
  fill?: string;
  ring?: string;
  // For the legend.
  small?: boolean;
  children?: React.ReactNode;
};

// The ring around today, and inside it the fill of a trained day, so a day
// that's both shows both, a sliver apart.
function DayMark({ fill, ring, small = false, children }: DayMarkProps) {
  const size = small ? 16 : 40;
  const ringWidth = 2;
  const inner = ring ? size - ringWidth * 4 : size;

  // Both are views of their own from the first render, though most days draw
  // neither: the ring always has its border, see-through, and the fill is
  // told not to collapse. Android builds a view that only starts drawing on a
  // later render from that render's changes alone, so a day found to be
  // trained once the calendar is up got its colour without its rounded
  // corners: a square.
  return (
    <View
      style={[
        styles.mark,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: ringWidth,
          borderColor: ring ?? 'transparent',
        },
      ]}
    >
      <View
        collapsable={false}
        style={[
          styles.mark,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: fill ?? 'transparent',
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The month's name lines up with the screen's titles; the arrows' touch
  // areas run to its edge.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.xs,
    marginRight: -space.sm,
    paddingBottom: space.sm,
  },
  title: {
    flex: 1,
  },
  weeks: {
    minHeight: 6 * dayHeight,
  },
  week: {
    flexDirection: 'row',
  },
  place: {
    flex: 1,
    height: dayHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: space.sm,
  },
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xl,
    paddingTop: space.lg,
  },
  key: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
});
