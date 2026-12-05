import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { MonthCalendar } from '@/components/month-calendar';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { monthOf } from '@/core/tracker';
import { tracker } from '@/database';
import { useToday } from '@/use-today';
import { useTrackerQuery } from '@/use-tracker-query';

// A calendar of the days trained, opening on this month. Tapping a day opens
// what was recorded on it.
export default function HistoryScreen() {
  const router = useRouter();
  const today = useToday();
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);
  const trainingDays = useTrackerQuery(() => tracker.getTrainingDays(month), [month]);

  return (
    <Screen onTab>
      <MonthCalendar
        month={month}
        trainingDays={trainingDays ?? []}
        today={today}
        onChangeMonth={setMonth}
        // navigate, not push, so a double tap can't open the day twice.
        onPressDay={date => router.navigate({ pathname: '/day/[date]', params: { date } })}
      />
      <Note centred>Tap a day to see its workouts, meals and weigh-in.</Note>
      {/* The way back after browsing other months. */}
      {month !== thisMonth && (
        <Button
          variant="tonal"
          icon="today"
          label="Back to this month"
          onPress={() => setMonth(thisMonth)}
          style={styles.back}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: {
    alignSelf: 'center',
  },
});
