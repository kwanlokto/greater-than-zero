-- Every phone has the Categories of the built-in Splits, so a built-in Split
-- switched on as it is always has the lifter's Categories of its names to
-- start Workouts in (#89). One per name: a name the lifter has, whatever its
-- capitals, is theirs and is left as it is; one an older app deleted doesn't
-- count. Each is made with its built-in Category's muscle groups.
--
-- The IDs are the built-in rows' own and the time is fixed, so every phone,
-- and every older Backup file brought up to date, ends up with the same rows,
-- which a later migration can update in place. A built-in Split added later
-- brings its Categories the same way.
INSERT INTO `categories` (`id`, `created_at`, `updated_at`, `name`)
SELECT `built_in`.`id`, 1797465600000, 1797465600000, `built_in`.`name`
FROM `built_in_categories` AS `built_in`
WHERE `built_in`.`deleted_at` IS NULL
  AND EXISTS (
    SELECT 1 FROM `built_in_split_entries` AS `entry`
    JOIN `built_in_splits` AS `split` ON `split`.`id` = `entry`.`built_in_split_id`
    WHERE `entry`.`built_in_category_id` = `built_in`.`id`
      AND `entry`.`deleted_at` IS NULL
      AND `split`.`deleted_at` IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM `categories` AS `theirs`
    WHERE `theirs`.`name` = `built_in`.`name` COLLATE NOCASE
      AND `theirs`.`deleted_at` IS NULL
  );
--> statement-breakpoint
INSERT INTO `category_muscle_groups` (`id`, `created_at`, `updated_at`, `category_id`, `muscle_group`)
SELECT `group`.`id`, 1797465600000, 1797465600000, `group`.`built_in_category_id`, `group`.`muscle_group`
FROM `built_in_category_muscle_groups` AS `group`
JOIN `categories` AS `made` ON `made`.`id` = `group`.`built_in_category_id`
WHERE `group`.`deleted_at` IS NULL
  AND `made`.`created_at` = 1797465600000;
