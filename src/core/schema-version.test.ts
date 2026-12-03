import journal from '../../drizzle/meta/_journal.json';
import { problemOpeningData } from './schema-version';
import { createTestDatabase, createTestDatabaseAt, migrateTo } from './test-database';

// How many migrations this version of the app has.
const latest = journal.entries.length;

describe('Opening the data at launch', () => {
  it('goes ahead once the migrations have brought it up to date', () => {
    const db = createTestDatabaseAt(latest - 1);
    migrateTo(db, latest);

    expect(problemOpeningData(db, latest)).toBeUndefined();
  });

  it("stops for data from a newer version of the app, which migrating doesn't notice", () => {
    const db = createTestDatabase();

    // The version before this one launches on it: its migrations run without
    // complaint, and change nothing.
    migrateTo(db, latest - 1);

    expect(problemOpeningData(db, latest - 1)).toBe(
      'This data is from a newer version of Notch. Update the app, then open it again.',
    );
  });
});
