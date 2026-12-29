-- An Exercise in a Workout has one warm-up at most, ahead of its working Sets
-- (ADR 0003's amendment). Until now it could have any number, and one added
-- from History went last. The lifter chose to have the Workouts already logged
-- put right too, over keeping them as they were, so this goes through every
-- one, any in progress with them, and an older Backup file as it's imported.
-- An Exercise's first warm-up stays and its others are deleted, as deleting a
-- Set does, at the time this runs. One stays, so no Workout is left empty.
UPDATE `sets`
SET `deleted_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER),
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `deleted_at` IS NULL AND `is_warm_up` = 1
	AND EXISTS (
		SELECT 1 FROM `sets` AS `earlier`
		WHERE `earlier`.`exercise_entry_id` = `sets`.`exercise_entry_id`
			AND `earlier`.`deleted_at` IS NULL AND `earlier`.`is_warm_up` = 1
			AND (`earlier`.`position`, `earlier`.`rowid`) < (`sets`.`position`, `sets`.`rowid`)
	);
--> statement-breakpoint
-- The one that stays goes ahead of the Exercise's other Sets, when it was
-- logged between or after them. Two Sets can share a position, as a double tap
-- in the first versions could leave them, and are read in the order saved.
UPDATE `sets`
SET `position` = (
		SELECT min(`others`.`position`) - 1 FROM `sets` AS `others`
		WHERE `others`.`exercise_entry_id` = `sets`.`exercise_entry_id`
	),
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `deleted_at` IS NULL AND `is_warm_up` = 1
	AND EXISTS (
		SELECT 1 FROM `sets` AS `earlier`
		WHERE `earlier`.`exercise_entry_id` = `sets`.`exercise_entry_id`
			AND `earlier`.`deleted_at` IS NULL
			AND (`earlier`.`position`, `earlier`.`rowid`) < (`sets`.`position`, `sets`.`rowid`)
	);
--> statement-breakpoint
-- A Workout in progress plans one for an Exercise at most, and none once the
-- Exercise has a Set.
UPDATE `planned_sets`
SET `deleted_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER),
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `deleted_at` IS NULL AND `is_warm_up` = 1
	AND (
		EXISTS (
			SELECT 1 FROM `sets`
			WHERE `sets`.`exercise_entry_id` = `planned_sets`.`exercise_entry_id`
				AND `sets`.`deleted_at` IS NULL
		)
		OR EXISTS (
			SELECT 1 FROM `planned_sets` AS `earlier`
			WHERE `earlier`.`exercise_entry_id` = `planned_sets`.`exercise_entry_id`
				AND `earlier`.`deleted_at` IS NULL AND `earlier`.`is_warm_up` = 1
				AND (`earlier`.`position`, `earlier`.`rowid`)
					< (`planned_sets`.`position`, `planned_sets`.`rowid`)
		)
	);
--> statement-breakpoint
-- It's planned ahead of the working Sets, which an older app planned in the
-- order they were done in.
UPDATE `planned_sets`
SET `position` = (
		SELECT min(`others`.`position`) - 1 FROM `planned_sets` AS `others`
		WHERE `others`.`exercise_entry_id` = `planned_sets`.`exercise_entry_id`
	),
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `deleted_at` IS NULL AND `is_warm_up` = 1
	AND EXISTS (
		SELECT 1 FROM `planned_sets` AS `earlier`
		WHERE `earlier`.`exercise_entry_id` = `planned_sets`.`exercise_entry_id`
			AND `earlier`.`deleted_at` IS NULL
			AND (`earlier`.`position`, `earlier`.`rowid`)
				< (`planned_sets`.`position`, `planned_sets`.`rowid`)
	);
--> statement-breakpoint
-- A second one the lifter had started goes too, as it can't be logged now.
UPDATE `workouts`
SET `warm_up_under_way` = 0,
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `warm_up_under_way` = 1
	AND (
		EXISTS (
			SELECT 1 FROM `sets`
			WHERE `sets`.`exercise_entry_id` = `workouts`.`current_entry_id`
				AND `sets`.`deleted_at` IS NULL
		)
		OR EXISTS (
			SELECT 1 FROM `planned_sets`
			WHERE `planned_sets`.`exercise_entry_id` = `workouts`.`current_entry_id`
				AND `planned_sets`.`deleted_at` IS NULL AND `planned_sets`.`is_warm_up` = 1
		)
	);
