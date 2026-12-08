-- One Split per name, whatever its capitals (#71): until now a built-in
-- Split used twice, or a name typed twice, made two. Of each name's Splits
-- one is kept: the active one, else the one made last, a tie going by ID so
-- every phone keeps the same. The rest are deleted with their places, as
-- deleting a Split does, at the time this runs. Nothing else changes: the
-- copies shared their Categories, and Workouts don't refer to Splits.
-- A Split goes when another of its name ranks above it; the one ranked first
-- is never changed, so each statement finds the same ones.
UPDATE `split_entries`
SET `deleted_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER),
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE `deleted_at` IS NULL
	AND `split_id` IN (
		SELECT `copy`.`id` FROM `splits` AS `copy`
		WHERE `copy`.`deleted_at` IS NULL
			AND EXISTS (
				SELECT 1 FROM `splits` AS `kept`
				WHERE `kept`.`deleted_at` IS NULL
					AND `kept`.`name` = `copy`.`name` COLLATE NOCASE
					AND (`kept`.`is_active`, `kept`.`created_at`, `kept`.`id`)
						> (`copy`.`is_active`, `copy`.`created_at`, `copy`.`id`)
			)
	);
--> statement-breakpoint
UPDATE `splits`
SET `deleted_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER),
	`updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER),
	`is_active` = 0
WHERE `deleted_at` IS NULL
	AND EXISTS (
		SELECT 1 FROM `splits` AS `kept`
		WHERE `kept`.`deleted_at` IS NULL
			AND `kept`.`name` = `splits`.`name` COLLATE NOCASE
			AND (`kept`.`is_active`, `kept`.`created_at`, `kept`.`id`)
				> (`splits`.`is_active`, `splits`.`created_at`, `splits`.`id`)
	);
