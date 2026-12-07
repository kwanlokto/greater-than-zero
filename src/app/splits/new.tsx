import { useRouter } from 'expo-router';

import { ListGroup, ListRow } from '@/components/list-row';
import { NameForm } from '@/components/name-form';
import { Section } from '@/components/section';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { describeBuiltInOrder } from '@/split-labels';
import { useTrackerQuery } from '@/use-tracker-query';

// Names a new Split, then opens it to add Categories. Under the name, the
// built-in Splits, each opening a preview to use it from.
export default function NewSplitScreen() {
  const router = useRouter();
  const builtIn = useTrackerQuery(() => tracker.getBuiltInSplits(), []);

  async function create(name: string) {
    const created = await runOrAlert("Couldn't create the split", () =>
      tracker.createSplit(name),
    );
    if (created) router.replace({ pathname: '/splits/[id]', params: { id: created.result.id } });
  }

  if (!builtIn) return null;

  return (
    <NameForm placeholder="e.g. Upper / Lower" submitLabel="Create split" onSubmit={create}>
      <Section title="Or start from one of these">
        <ListGroup>
          {builtIn.map(split => (
            <ListRow
              key={split.id}
              title={split.name}
              subtitle={describeBuiltInOrder(split)}
              // navigate, not push, so a double tap opens it once.
              onPress={() =>
                router.navigate({ pathname: '/splits/built-in', params: { id: split.id } })
              }
            />
          ))}
        </ListGroup>
      </Section>
    </NameForm>
  );
}
