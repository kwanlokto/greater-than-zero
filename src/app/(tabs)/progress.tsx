import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { describeChart } from '@/chart-labels';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { LineChart } from '@/components/line-chart';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { formatWeight, type Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import { space, useAppTheme } from '@/theme';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';

// How many Exercises the tab shows: the most recently done, two to a row, by
// name. The rest are a tap away, so the tab fits on one screen.
const exercisesShown = 6;

// The items two at a time, the last on its own if there's an odd one out.
function pairs<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (let start = 0; start < items.length; start += 2) rows.push(items.slice(start, start + 2));
  return rows;
}

// The body-weight trend, then the Exercises most recently done, to chart.
export default function ProgressScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const trend = useTrackerQuery(() => tracker.getBodyWeightTrend(), []);
  const exercises = useTrackerQuery(() => tracker.getProgressExercises(), []);
  // Drawn once both have loaded, so neither section pushes the other down as
  // it arrives.
  const ready = useAllLoaded([trend, exercises]);
  const trendPoints = trend
    ? trend.points.map(point => ({
        ...point,
        label: formatWeight({ value: point.displayValue, unit: trend.unit }),
      }))
    : [];

  const openChart = (exercise: Exercise) =>
    // navigate, not push, so a double tap can't open it twice.
    router.navigate({ pathname: '/progress/[exerciseId]', params: { exerciseId: exercise.id } });

  if (!ready) return null;

  return (
    <Screen onTab>
      {trend && (
        <Section
          title="Body weight"
          action={
            trendPoints.length > 0
              ? { label: 'All weigh-ins', onPress: () => router.navigate('/weigh-ins') }
              : undefined
          }
        >
          <Card>
            {trendPoints.length === 0 ? (
              <EmptyState
                icon="monitor_weight"
                title="No weigh-ins yet"
                message="Record one on Today to see your body-weight trend."
                action={{ label: 'Go to Today', onPress: () => router.navigate('/') }}
              />
            ) : (
              <LineChart
                points={trendPoints}
                height={150}
                description={describeChart(
                  'Body weight',
                  { one: 'weigh-in', many: 'weigh-ins' },
                  trendPoints,
                )}
              />
            )}
          </Card>
        </Section>
      )}
      {exercises && (
        <Section
          title="Exercises"
          action={
            exercises.length > exercisesShown
              ? {
                  label: `All ${exercises.length}`,
                  onPress: () => router.navigate('/progress/all'),
                }
              : undefined
          }
        >
          {exercises.length === 0 ? (
            <Card>
              <EmptyState
                icon="fitness_center"
                title="Nothing to chart yet"
                message="Finish a workout to see how each exercise progresses."
              />
            </Card>
          ) : (
            <View style={styles.grid}>
              {pairs(exercises.slice(0, exercisesShown)).map(pair => (
                <View key={pair[0].id} style={styles.gridRow}>
                  {pair.map(exercise => (
                    <Card
                      key={exercise.id}
                      onPress={() => openChart(exercise)}
                      accessibilityHint="Opens its progress chart"
                      style={styles.tile}
                    >
                      <Icon name="show_chart" size={20} color={colors.primary} />
                      <AppText variant="titleMedium" numberOfLines={2}>
                        {exercise.name}
                      </AppText>
                    </Card>
                  ))}
                  {/* A last one on its own keeps a tile's width, not the row's. */}
                  {pair.length === 1 && <View style={styles.tile} />}
                </View>
              ))}
            </View>
          )}
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: space.sm,
  },
  gridRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  // Two to a row, each half of it: a chart mark, then the name, on two lines
  // if it needs them.
  tile: {
    flex: 1,
    minHeight: 88,
    justifyContent: 'space-between',
  },
});
