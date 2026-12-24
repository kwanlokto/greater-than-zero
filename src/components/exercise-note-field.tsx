import { useCallback, useEffect, useRef, useState } from 'react';
import type { TextInput } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { Input } from '@/components/input';
import { Section } from '@/components/section';
import { exerciseNoteLimit, type Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';

type Props = {
  exercise: Exercise;
  // Opened to write the note, from the Exercise's ⋮ sheet: the box is
  // focused, with the keyboard up, once the screen is in.
  focus: boolean;
};

// How long after the screen is made to focus the box. Focused sooner, while
// the screen is still coming in and the ⋮ sheet it was opened from is still
// fading, the box loses its focus to the closing sheet.
const focusAfterMs = 500;

// Where an Exercise's note is written. Like the rest and rep range beside it,
// it's saved with no Save to press: once typing pauses, when the box is left,
// and when the screen closes.
export function ExerciseNoteField({ exercise, focus }: Props) {
  const box = useRef<TextInput>(null);
  const [note, setNote] = useState(exercise.note ?? '');
  const latest = useRef(note);
  const saved = useRef(note);

  const save = useCallback(() => {
    if (latest.current === saved.current) return;
    // Not tried again until the note changes, so a refusal is told once.
    saved.current = latest.current;
    void runOrAlert("Couldn't save the note", () =>
      tracker.setExerciseNote(exercise.id, latest.current),
    );
  }, [exercise.id]);

  useEffect(() => {
    const timer = setTimeout(save, 600);
    return () => clearTimeout(timer);
  }, [note, save]);
  // Whatever is still unsaved as the screen closes.
  useEffect(() => save, [save]);

  useEffect(() => {
    if (!focus) return;
    const timer = setTimeout(() => box.current?.focus(), focusAfterMs);
    return () => clearTimeout(timer);
  }, [focus]);

  return (
    <Section title="Note">
      <Card>
        <Input
          ref={box}
          value={note}
          onChangeText={text => {
            latest.current = text;
            setNote(text);
          }}
          onBlur={save}
          multiline
          maxLength={exerciseNoteLimit}
          placeholder="Seat on 4, elbows tucked"
          autoCapitalize="sentences"
          accessibilityLabel={`Note for ${exercise.name}`}
        />
        <AppText variant="bodySmall" tone="muted">
          Saved as you type, and shown under its name while you do it.
        </AppText>
      </Card>
    </Section>
  );
}
