import { alpha, type Palette } from '@/palette';

// Where a day on the calendar stands.
export type DayFacts = {
  // One of the month's own days, or one of the month before or after that
  // fills its first or last week.
  inMonth: boolean;
  trained: boolean;
  isToday: boolean;
  // Still to come.
  isAhead: boolean;
};

export type DayColors = {
  number: string;
  // What a trained day is filled with: nothing on a day that wasn't.
  fill?: string;
  // The ring around today: nothing on any other day.
  ring?: string;
};

// How much of itself a day of another month is drawn at. It's still read, and
// pressed to open its Day, so it's only faint enough to keep its number at 4.5
// to 1 and today's ring at 3 to 1. A number on a trained day's pale fill takes
// a little more.
const faded = 0.65;
const fadedOnFill = 0.72;

// The colours a day on the calendar is drawn in. A trained day is filled in
// the colour of what's done; today is ringed, and numbered, in the accent; a
// day still to come is muted. A day of the month before or after is fainter
// than any of those, so it's plainly not one of this month's: its number and
// its ring seen through, and its fill the pale container when it was trained.
export function dayColors(colors: Palette, day: DayFacts): DayColors {
  if (!day.inMonth) {
    return {
      number: day.trained
        ? alpha(colors.onTertiaryContainer, fadedOnFill)
        : alpha(colors.onSurface, faded),
      fill: day.trained ? colors.tertiaryContainer : undefined,
      ring: day.isToday ? alpha(colors.primary, faded) : undefined,
    };
  }

  return {
    number: day.trained
      ? colors.onTertiary
      : day.isToday
        ? colors.primary
        : day.isAhead
          ? colors.onSurfaceVariant
          : colors.onSurface,
    fill: day.trained ? colors.tertiary : undefined,
    ring: day.isToday ? colors.primary : undefined,
  };
}
