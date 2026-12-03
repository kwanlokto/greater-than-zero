import { sql } from 'drizzle-orm';

import type { TrackerDatabase } from './tracker';

// How many migrations the database has had, from the record Drizzle's
// migrator keeps in both the app and the tests.
export function schemaVersionOf(db: TrackerDatabase): number {
  const [{ count }] = db.all<{ count: number }>(
    sql`SELECT count(*) AS count FROM __drizzle_migrations`,
  );
  return count;
}

// Why the app can't open this database, or undefined when it can: it's had
// more migrations than the `migrationCount` this app has, so a newer version
// of the app shaped its tables, and this one's reads and writes may not fit
// them. Asked at launch once the migrations have run, as Drizzle's migrator
// applies nothing to such a database and reports success.
export function problemOpeningData(db: TrackerDatabase, migrationCount: number) {
  if (schemaVersionOf(db) <= migrationCount) return undefined;
  return 'This data is from a newer version of Notch. Update the app, then open it again.';
}
