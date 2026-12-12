# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The rules every agent follows here are in AGENTS.md, imported whole. Keep the import: Claude Code reads AGENTS.md by itself only while there is no CLAUDE.md.

@AGENTS.md

## Commands

- `npm test` runs every suite, in about ten seconds. One file: `npx jest src/core/splits.test.ts`. One test: add `-t "part of its name"`.
- `npm run typecheck` type-checks the app and the core.

These two are the only checks. The repo has no linter, and `npx expo lint` installs one, rewriting `package.json`.

A session that changes code ends with `/code-review` over everything it changed, run once both checks pass and before the work is committed or called done. It's done when every finding is fixed or answered with why it stands.

The app runs only on an Android phone, through Notch Dev: `npm start`, with the setup and EAS builds in `README.md` and publishing in `docs/releasing-on-google-play.md`. Jest draws nothing, so how a screen looks stays unchecked until someone opens it there. Finish such work by naming the screens to look at, by ID.

## Architecture

Notch is an Expo React Native app for Android. All of a lifter's data is one SQLite database on the phone, and there is no server. `CONTEXT.md` defines the words the code, tests and messages use, and whoever uses the app is "the lifter". `docs/adr/` says why things are as they are: read an ADR to its end, as its amendments reverse earlier parts (0003, 0005).

### The tracker core: `src/core/`

Every command and query the app has, behind `createTracker(db, options)` in `tracker.ts`. Each area (Workouts, Categories, Splits, food, …) is a module whose `createX({ db, now, … })` returns its `commands` and the helpers other areas need. `tracker.ts` makes the areas, each after the ones it reads from, and spreads their commands into one object. Everything outside the core imports from `@/core/tracker` alone, which re-exports the types and pure helpers screens use.

- The core imports nothing from React Native or Expo. It talks to Drizzle's synchronous SQLite, so the same code runs over expo-sqlite on the phone and better-sqlite3 in tests.
- A command returns a promise but does its work synchronously, in one `db.transaction`. Helpers that take `tx` stay synchronous so they can join it.
- A command refuses by throwing an `Error`, and the lifter is shown its message as written. `problemWith…` and `can…` functions let a form apply the same rule before it submits.
- Rows are soft-deleted. `records.ts` decides what's still there (`notDeleted`, `stillThere`) and what is deleted with what (`deletedWith`, where a new child table is added).
- A day is the phone's local calendar date, `YYYY-MM-DD` (`local-dates.ts`). The time comes from `now`.

### App logic: `src/*.ts`

Whatever decides something outside the core, kept out of React so a test can reach it: flows, the text a screen shows (`*-labels.ts`), what a form's boxes mean (`form-values.ts`), the Next set (`next-set.ts`).

What touches the phone sits behind a seam, with the phone's side in a file of its own:

| Seam | On the phone | In tests |
| --- | --- | --- |
| Database | expo-sqlite, `src/database.ts` | `createTestDatabase()`: in memory, every migration applied |
| Clock, `now` | `new Date()` | `clockAt()` in `src/core/test-helpers.ts` |
| Prompter, `src/prompter.ts`: asking and telling the lifter | `alert-prompter.ts`, drawn by `DialogHost` | `scriptedPrompter()` |
| Change source, `src/watch-query.ts` | expo-sqlite's change events | driven by hand |
| Notifier, `src/rest-end-notification.ts` | `phone-notifier.ts` | a fake |
| Scratch database, where an older Backup file is brought up to date | expo-sqlite in memory | better-sqlite3 |

### Screens: `src/app/`

expo-router routes, kept thin. There is no store: the database is the state, and a screen reads it again when it changes.

- **Reading.** `useTrackerQuery(() => tracker.getX(id), [id])` runs the query, then again after every database change while its screen is focused. `undefined` means still loading, so a screen turns "no such record" into `null`. `useAllLoaded` holds a screen back until all its reads are in. A read that several mounted screens share is made once with `sharedTrackerQuery`, as `useWorkoutInProgress` is.
- **Writing.** Every command goes through `runOrAlert` or `confirmThenRun` (`src/run-or-alert.ts`), so a refusal always reaches the lifter.
- **Launch.** `src/app/_layout.tsx` applies the migrations and refuses data from a newer app before any screen mounts. It also gives every route its title and presentation: a new route gets a `Stack.Screen` there, inside the onboarding guard.

## Tests

Jest runs in Node with no React Native, so a test can only import modules that don't load it at run time. That's why logic lives in `.ts` modules and not in screens or components.

Core tests go through the tracker as a screen would: `createTracker(createTestDatabase())`, with the helpers in `src/core/test-helpers.ts`. The time zone is pinned to America/Toronto.

Some tests guard the whole repo, and fail on a change made elsewhere:

- `src/user-flows.test.ts` holds `docs/user-flows.md` to the route files and to every place a screen navigates.
- `src/core/read-plans.test.ts` covers the reads on the tabs and the Workout screen, which run again after every change. Each is written `useTrackerQuery(() => tracker.getX(` with its command named there, and listed in the test's `reads`. One that scans a table that grows with use fails, and the fix is an index in `schema.ts`.
- `src/palette.test.ts` holds the colours to WCAG AA.
- `src/core/old-backups.test.ts` imports a Backup file from every schema version since the first that could export one, and compares the result with a phone migrated straight to today.

## Database changes

Edit `src/core/schema.ts`, then `npm run db:generate` writes the migration into `drizzle/`: its SQL, a snapshot, a journal entry and an import in `drizzle/migrations.js`, which the app bundles and applies at launch. A change to rows alone starts from `npx drizzle-kit generate --custom --name <name>`. Metro picks up a new `.sql` file after `npx expo start --clear`.

- A migration on main is permanent. Phones have run it, and an older Backup file is brought up to date by running it again (ADR 0002), so a correction is a new migration. The number of migrations is the schema version: a Backup file carries it, and the app won't open data from a higher one.
- Backup files need nothing more. Their tables are found from the schema, and `backupFormatVersion` changes only with the file's own layout.
- Rows a migration inserted with fixed IDs (the built-in Exercises, the built-in Split tables) are updated in place by later ones, as the lifter's rows refer to them.
- A hand-written `UPDATE` sets `updated_at` itself. Only Drizzle does it for you.
- A migration that changes rows already there gets a test in `src/core/migrations.test.ts`: a database from before it (`createTestDatabaseBefore`), the old rows as SQL, then `migrateToLatest` and a read through the tracker.
- `drizzle-kit generate` stops to ask about a rename, and drops a referenced column by rebuilding its table under `PRAGMA foreign_keys=OFF`, which can't run in the migrator's transaction. Write those by hand, with `RENAME` or `DROP COLUMN` as `0018` and `0021` do, and add the journal entry and the import in `migrations.js`. Build the snapshot with `generateSQLiteDrizzleJson` from `drizzle-kit/api`: `npx drizzle-kit generate` answering "No schema changes" confirms it.

## Kept as they are

- **The old name.** Notch was called Greater Than Zero. The repo, npm package, slug, scheme, Android package and database file keep that name, and renaming the last two would cut an installed app off from its data.
- **Expo SDK 56.** `npx expo-doctor` fails one check over it, a Hermes regression fixed in SDK 57. An upgrade waits to be asked for.
