import { useRouter } from 'expo-router';

import { NameForm } from '@/components/name-form';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';

// Names a new Split, then opens it to add Categories.
export default function NewSplitScreen() {
  const router = useRouter();

  async function create(name: string) {
    const created = await runOrAlert("Couldn't create the split", () =>
      tracker.createSplit(name),
    );
    if (created) router.replace({ pathname: '/splits/[id]', params: { id: created.result.id } });
  }

  return <NameForm placeholder="e.g. PPL" submitLabel="Create split" onSubmit={create} />;
}
