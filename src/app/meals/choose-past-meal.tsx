import { useRouter } from 'expo-router';
import { useRef } from 'react';

import { EmptyState } from '@/components/empty-state';
import { MealCard } from '@/components/meal-card';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import type { Meal } from '@/core/tracker';
import { tracker } from '@/database';
import { formatLocalDateWithWeekday } from '@/dates';
import { runOrAlert } from '@/run-or-alert';
import { useToday } from '@/use-today';
import { useTrackerQuery } from '@/use-tracker-query';

// How many past Meals to offer: about a week's worth.
const pastMealsShown = 30;

// Picks a Meal to copy into today: the latest from before today, by day, the
// most recent first. Tapping one copies it, eaten now, and goes back to
// today's Meals.
export default function ChoosePastMealScreen() {
  const router = useRouter();
  const today = useToday();
  const meals = useTrackerQuery(() => tracker.getMealsBefore(today, pastMealsShown), [today]);
  // One tap copies one Meal, even if the lifter taps again while leaving.
  const copying = useRef(false);

  async function copy(meal: Meal) {
    if (copying.current) return;
    copying.current = true;
    if (await runOrAlert("Couldn't copy the meal", () => tracker.copyMeal(meal.id))) router.back();
    else copying.current = false;
  }

  // The Meals by day, each day under its name, the most recent first.
  const days: { localDate: string; meals: Meal[] }[] = [];
  for (const meal of meals ?? []) {
    const last = days[days.length - 1];
    if (last?.localDate === meal.localDate) last.meals.push(meal);
    else days.push({ localDate: meal.localDate, meals: [meal] });
  }

  return (
    <Screen>
      {meals?.length === 0 && <EmptyState icon="restaurant" title="No meals before today yet." />}
      {meals && meals.length > 0 && <Note>Tap a meal to copy it into today, eaten now.</Note>}
      {days.map(day => (
        <Section key={day.localDate} title={formatLocalDateWithWeekday(day.localDate)}>
          {day.meals.map(meal => (
            <MealCard
              key={meal.id}
              meal={meal}
              action={{ label: 'Copy', icon: 'content_copy' }}
              hint="Copies this meal into today"
              onPress={() => copy(meal)}
            />
          ))}
        </Section>
      ))}
    </Screen>
  );
}
