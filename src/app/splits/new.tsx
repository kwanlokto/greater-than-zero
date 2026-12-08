import { useRouter } from 'expo-router';

import { ListGroup, ListRow } from '@/components/list-row';
import { NameForm } from '@/components/name-form';
import { Section } from '@/components/section';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { describeBuiltInOrder } from '@/split-labels';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';

// Names a new Split, then opens it to add Categories. Under the name, the
// built-in Splits the lifter doesn't have, each opening a preview to use it
// from; none once they have them all.
export default function NewSplitScreen() {
  const router = useRouter();
  const builtIn = useTrackerQuery(() => tracker.getBuiltInSplitsToPick(), []);
  // Drawn once the built-in Splits are there, so their list doesn't arrive
  // under the form late. Should the read fail, the form still shows.
  const ready = useAllLoaded([builtIn]);

  async function create(name: string) {
    const created = await runOrAlert("Couldn't create the split", () =>
      tracker.createSplit(name),
    );
    if (created) router.replace({ pathname: '/splits/[id]', params: { id: created.result.id } });
  }

  if (!ready) return null;

  return (
    <NameForm placeholder="e.g. Upper / Lower" submitLabel="Create split" onSubmit={create}>
      {builtIn && builtIn.length > 0 && (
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
      )}
    </NameForm>
  );
}
