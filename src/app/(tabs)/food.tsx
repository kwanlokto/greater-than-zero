import { useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { ButtonGroup } from '@/components/button-group';
import { Card } from '@/components/card';
import { DailyTotalsCard } from '@/components/daily-totals-card';
import { EmptyState } from '@/components/empty-state';
import { Fab } from '@/components/fab';
import { ListGroup, ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import type { Meal } from '@/core/tracker';
import { tracker } from '@/database';
import { formatTimeOfDay } from '@/dates';
import { formatCalories } from '@/food-labels';
import { runOrAlert } from '@/run-or-alert';
import { useToday } from '@/use-today';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';

// "8:10 AM · 3 foods", under a Meal's name.
function mealDetails(meal: Meal): string {
  const count = meal.items.length;
  const foods = count === 0 ? 'no food yet' : count === 1 ? '1 food' : `${count} foods`;
  return `${formatTimeOfDay(meal.eatenAt)} · ${foods}`;
}

// Today's totals, then today's Meals: other ways to add one, and those eaten,
// in order, one line each. A Meal's food is on its own screen.
export default function FoodScreen() {
  const router = useRouter();
  const today = useToday();
  const meals = useTrackerQuery(() => tracker.getMeals(today), [today]);
  const dailyTotals = useTrackerQuery(() => tracker.getDailyTotals(today), [today]);
  // Drawn once both have loaded, so the totals don't push the rest down as
  // they arrive.
  const ready = useAllLoaded([meals, dailyTotals]);

  // A new Meal, eaten now and named for the time of day, opened to add food.
  async function addMeal() {
    const added = await runOrAlert("Couldn't add a meal", () => tracker.createMeal());
    if (added) router.push({ pathname: '/meals/[id]', params: { id: added.result.id } });
  }

  if (!ready) return null;

  return (
    <Screen onTab fab={<Fab label="Add meal" onTab onPress={addMeal} />}>
      {dailyTotals && <DailyTotalsCard totals={dailyTotals} />}
      <Section title="Today's meals">
        <ButtonGroup>
          <Button
            variant="outlined"
            icon="content_copy"
            label="Copy a meal"
            onPress={() => router.navigate('/meals/choose-past-meal')}
          />
          <Button
            variant="outlined"
            icon="bookmark"
            label="Saved foods"
            onPress={() => router.navigate('/saved-foods')}
          />
        </ButtonGroup>
        {/* Only these wait for the Meals: the ways to add one don't need them. */}
        {meals &&
          (meals.length === 0 ? (
            <Card>
              <EmptyState
                icon="restaurant"
                title="No meals yet today"
                message="Add one with the button below, or copy one you've had before."
              />
            </Card>
          ) : (
            <ListGroup>
              {meals.map(meal => (
                <ListRow
                  key={meal.id}
                  title={meal.name}
                  subtitle={mealDetails(meal)}
                  value={`${formatCalories(meal.totals.calories)} kcal`}
                  accessibilityHint="Opens this meal for editing"
                  // navigate, not push, so a double tap can't open it twice.
                  onPress={() =>
                    router.navigate({ pathname: '/meals/[id]', params: { id: meal.id } })
                  }
                />
              ))}
            </ListGroup>
          ))}
      </Section>
    </Screen>
  );
}
