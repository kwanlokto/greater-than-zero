-- A finished Workout keeps only the Exercises with a Set logged (ADR 0003's
-- amendment): until now finishing kept those with none, skipped, and the
-- next repeat brought them back. Those already in finished Workouts are
-- deleted, as removing an Exercise from a Workout does, at the time this
-- runs. A finished Workout always has a Set, so none is left empty.
UPDATE `exercise_entries`
SET `deleted_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER),
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `deleted_at` IS NULL
	AND `workout_id` IN (
		SELECT `id` FROM `workouts`
		WHERE `deleted_at` IS NULL AND `finished_at` IS NOT NULL
	)
	AND NOT EXISTS (
		SELECT 1 FROM `sets`
		WHERE `sets`.`exercise_entry_id` = `exercise_entries`.`id`
			AND `sets`.`deleted_at` IS NULL
	);
--> statement-breakpoint
-- Their planned Sets, at the same moment, should any be left. Removing an
-- Exercise always takes its planned Sets with it, so those still there under
-- a deleted Exercise are under one just deleted.
UPDATE `planned_sets`
SET `deleted_at` = (
		SELECT `deleted_at` FROM `exercise_entries`
		WHERE `exercise_entries`.`id` = `exercise_entry_id`
	),
	`updated_at` = (
		SELECT `deleted_at` FROM `exercise_entries`
		WHERE `exercise_entries`.`id` = `exercise_entry_id`
	)
WHERE `deleted_at` IS NULL
	AND `exercise_entry_id` IN (SELECT `id` FROM `exercise_entries` WHERE `deleted_at` IS NOT NULL);
