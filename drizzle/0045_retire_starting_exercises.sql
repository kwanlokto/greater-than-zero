-- A Category's Starting Exercises are retired (#93): "Start new workout" on a
-- Category's list starts an empty Workout in it, and S43, where the lifter
-- set them, is gone. A Category's next Workout now starts as a repeat of its
-- latest finished one, or empty.
--
-- The Interval blocks that only the lifter's lists held go with them: once
-- the lists are gone, those are the blocks no Workout's Exercise entry points
-- at, deleted or not, as starting a Category copied its blocks.
DROP TABLE `category_exercises`;--> statement-breakpoint
DELETE FROM `interval_block_periods`
WHERE `interval_block_id` NOT IN (
  SELECT `interval_block_id` FROM `exercise_entries` WHERE `interval_block_id` IS NOT NULL
);--> statement-breakpoint
DELETE FROM `interval_blocks`
WHERE `id` NOT IN (
  SELECT `interval_block_id` FROM `exercise_entries` WHERE `interval_block_id` IS NOT NULL
);--> statement-breakpoint
ALTER TABLE `categories` DROP COLUMN `exercises_edited_at`;
