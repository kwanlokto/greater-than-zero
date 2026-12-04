import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { addMonths, calendarWeeks, monthOf, partsOf, relativeToToday } from '@/core/tracker';
import { formatLocalDateWithWeekday, formatMonth, weekdayInitials } from '@/dates';
import { alpha, space, useAppTheme } from '@/theme';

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
  const trained = new Set(trainingDays);
  // Only the month's own days: it's said under the month's name.
  const count = trainingDays.filter(localDate => monthOf(localDate) === month).length;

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
      <View style={styles.legend}>
        <View style={styles.key}>
          <DayMark trained inMonth isToday={false} small />
          <AppText variant="bodyMedium" tone="muted">
            Trained
          </AppText>
        </View>
        <View style={styles.key}>
          <DayMark trained={false} inMonth isToday small />
          <AppText variant="bodyMedium" tone="muted">
            Today
          </AppText>
        </View>
      </View>
    </View>
  );
}

type CalendarDayProps = {
  localDate: string;
  // Whether it's one of the month's own days, or one from the month before
  // or after.
  inMonth: boolean;
  trained: boolean;
  isToday: boolean;
  isAhead: boolean;
  onPress: () => void;
};

// A trained day is filled in, in the colour of what's done; today is ringed
// in the accent; days still to come are muted. A day of the month before or
// after is fainter still: its number faint, and its fill pale when it was
// trained.
function CalendarDay({
  localDate,
  inMonth,
  trained,
  isToday,
  isAhead,
  onPress,
}: CalendarDayProps) {
  const { colors } = useAppTheme();
  const numberColor = trained
    ? inMonth
      ? colors.onTertiary
      : colors.onTertiaryContainer
    : !inMonth
      ? colors.outline
      : isToday
        ? colors.primary
        : isAhead
          ? colors.onSurfaceVariant
          : colors.onSurface;
  const label = [formatLocalDateWithWeekday(localDate), isToday && 'today', trained && 'trained']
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
      <DayMark trained={trained} inMonth={inMonth} isToday={isToday}>
        <AppText
          variant={isToday || trained ? 'titleMedium' : 'bodyLarge'}
          style={{ color: numberColor }}
        >
          {partsOf(localDate).day}
        </AppText>
      </DayMark>
    </Pressable>
  );
}

type DayMarkProps = {
  trained: boolean;
  inMonth: boolean;
  isToday: boolean;
  // For the legend.
  small?: boolean;
  children?: React.ReactNode;
};

// The ring around today, and inside it the fill of a trained day, so a day
// that's both shows both, a sliver apart. The fill is pale for a day of
// another month.
function DayMark({ trained, inMonth, isToday, small = false, children }: DayMarkProps) {
  const { colors } = useAppTheme();
  const size = small ? 16 : 40;
  const ring = 2;
  const inner = isToday ? size - ring * 4 : size;

  return (
    <View
      style={[
        styles.mark,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: ring,
          borderColor: isToday ? colors.primary : 'transparent',
        },
      ]}
    >
      <View
        style={[
          styles.mark,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: !trained
              ? 'transparent'
              : inMonth
                ? colors.tertiary
                : colors.tertiaryContainer,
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
  week: {
    flexDirection: 'row',
  },
  place: {
    flex: 1,
    height: 48,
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
