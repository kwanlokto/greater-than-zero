-- A Set remembers the planned Set it was logged from, so the current Exercise
-- says its plan is done only once a planned Set was logged, not just skipped.
-- An older Backup file goes through this same migration as it's imported.
ALTER TABLE `sets` ADD `planned_set_id` text REFERENCES planned_sets(id);--> statement-breakpoint
CREATE INDEX `sets_planned_set_id` ON `sets` (`planned_set_id`);--> statement-breakpoint
-- Sets confirmed before this get their link: confirming a planned Set takes
-- it off the plan at the very time it logs the Set, which skipping doesn't.
-- Written by hand, so it stamps updated_at itself.
UPDATE `sets` SET `planned_set_id` = (
    SELECT `planned_sets`.`id` FROM `planned_sets`
    WHERE `planned_sets`.`exercise_entry_id` = `sets`.`exercise_entry_id`
      AND `planned_sets`.`deleted_at` = `sets`.`logged_at`
    LIMIT 1),
  `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE EXISTS (
    SELECT 1 FROM `planned_sets`
    WHERE `planned_sets`.`exercise_entry_id` = `sets`.`exercise_entry_id`
      AND `planned_sets`.`deleted_at` = `sets`.`logged_at`);
