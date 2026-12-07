import { useState, type ReactNode } from 'react';

import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { Screen } from '@/components/screen';
import { useGuardedPress } from '@/use-guarded-press';

type Props = {
  // An example name, e.g. "e.g. Push".
  placeholder: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
  // More of the screen, under the form: another way to get the new thing.
  children?: ReactNode;
};

// Asks for the name of something new, such as a Split. The box isn't focused
// at first, so the keyboard doesn't cover what's under the form.
export function NameForm({ placeholder, submitLabel, onSubmit, children }: Props) {
  const [name, setName] = useState('');
  const canSubmit = name.trim() !== '';
  // Shared by the button and the keyboard's Done key, so a tap on each, or a
  // double tap, creates one.
  const { press: submit } = useGuardedPress(async () => {
    if (canSubmit) await onSubmit(name);
  });

  return (
    <Screen>
      <Input
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder={placeholder}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={submit}
        strong
      />
      <Button size="large" label={submitLabel} disabled={!canSubmit} onPress={submit} />
      {children}
    </Screen>
  );
}
