-- A Workout in progress shows one Exercise at a time, the current one, and an
-- Exercise ended for today with no Set stays in it, skipped (#56). An older
-- Backup file goes through this same migration as it's imported.
ALTER TABLE `exercise_entries` ADD `is_skipped` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `workouts` ADD `current_entry_id` text REFERENCES exercise_entries(id);--> statement-breakpoint
ALTER TABLE `workouts` ADD `came_from_entry_id` text REFERENCES exercise_entries(id);--> statement-breakpoint
-- A Workout already in progress carries on from the Exercise with its latest
-- Set, or opens on its first Exercise with nothing logged. Written by hand,
-- so it stamps updated_at itself.
UPDATE `workouts` SET `current_entry_id` = coalesce(
  (SELECT `exercise_entries`.`id` FROM `sets`
     JOIN `exercise_entries` ON `sets`.`exercise_entry_id` = `exercise_entries`.`id`
   WHERE `exercise_entries`.`workout_id` = `workouts`.`id`
     AND `exercise_entries`.`deleted_at` IS NULL AND `sets`.`deleted_at` IS NULL
   ORDER BY `sets`.`logged_at` DESC, `sets`.`rowid` DESC LIMIT 1),
  (SELECT `id` FROM `exercise_entries`
   WHERE `workout_id` = `workouts`.`id` AND `deleted_at` IS NULL
   ORDER BY `position` LIMIT 1)),
  `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `finished_at` IS NULL AND `deleted_at` IS NULL;
