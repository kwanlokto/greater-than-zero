-- A Workout in progress keeps its latest Exercise, the furthest the lifter
-- has reached, in place of the Exercise left to go back to (#78). An older
-- Backup file goes through this same migration as it's imported.
ALTER TABLE `workouts` RENAME COLUMN `came_from_entry_id` TO `latest_entry_id`;--> statement-breakpoint
-- A Workout already in progress has reached its current Exercise, or its end
-- when none is current. Written by hand, so it stamps updated_at itself.
UPDATE `workouts` SET `latest_entry_id` = `current_entry_id`,
  `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `latest_entry_id` IS NOT `current_entry_id`;
