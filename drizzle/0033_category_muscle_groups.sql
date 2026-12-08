-- Categories have muscle groups (#74), which narrow Choose exercise. The
-- built-in Categories' groups are catalogue rows with fixed IDs and times, like
-- the rest of the built-in Splits (0027): change them in a new migration that
-- updates rows in place. Every Category already there is then given groups,
-- in the first way that gives it any: a built-in Category's of its name,
-- whatever its capitals; the groups of the Exercises in its finished Workouts
-- and those set for it to start with; or all ten. Those rows take their IDs
-- from the Category and its groups, and their creation time from the
-- Category, so an older Backup file brought up to date gets exactly the rows
-- the phone did.
CREATE TABLE `built_in_category_muscle_groups` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`deleted_at` integer,
	`built_in_category_id` text NOT NULL,
	`muscle_group` text NOT NULL,
	FOREIGN KEY (`built_in_category_id`) REFERENCES `built_in_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `category_muscle_groups` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`deleted_at` integer,
	`category_id` text NOT NULL,
	`muscle_group` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `category_muscle_groups_category_id` ON `category_muscle_groups` (`category_id`);
--> statement-breakpoint
INSERT INTO `built_in_category_muscle_groups` (`id`, `created_at`, `updated_at`, `built_in_category_id`, `muscle_group`) VALUES
  ('dbf7a2de-ae79-4aa5-849a-d307040cf748', 1796688000000, 1796688000000, '38f8b3de-8fd7-46f0-9385-48f8e4e13f12', 'chest'),
  ('ca3429e6-2530-4a76-90bc-00683ebb627a', 1796688000000, 1796688000000, '38f8b3de-8fd7-46f0-9385-48f8e4e13f12', 'shoulders'),
  ('d27ddf56-ce02-4d76-92b6-44e56cc68d0d', 1796688000000, 1796688000000, '38f8b3de-8fd7-46f0-9385-48f8e4e13f12', 'triceps'),
  ('6afa4bb3-e8e9-4940-8384-68be63da569f', 1796688000000, 1796688000000, '789a6abc-bb55-469b-8f28-f34af574ffce', 'back'),
  ('0b9169bd-a075-49c5-a420-2a36eda8de14', 1796688000000, 1796688000000, '789a6abc-bb55-469b-8f28-f34af574ffce', 'biceps'),
  ('1799d37d-ec2b-4573-b807-bea4d5a28ca6', 1796688000000, 1796688000000, 'c73fe287-ecb4-44d9-a5b9-18c1053a19d9', 'quads'),
  ('fa2d5892-9100-42db-9163-6d7f361d8319', 1796688000000, 1796688000000, 'c73fe287-ecb4-44d9-a5b9-18c1053a19d9', 'hamstrings'),
  ('20337c46-c1c2-4c94-9b9b-777efd9806bc', 1796688000000, 1796688000000, 'c73fe287-ecb4-44d9-a5b9-18c1053a19d9', 'glutes'),
  ('325a3a84-8072-429c-8235-93d387b3ce03', 1796688000000, 1796688000000, 'c73fe287-ecb4-44d9-a5b9-18c1053a19d9', 'calves'),
  ('316fece0-43fc-490e-b656-f7687b338f63', 1796688000000, 1796688000000, 'c73fe287-ecb4-44d9-a5b9-18c1053a19d9', 'core'),
  ('75f67f35-8929-49af-a1a7-ee67b360af27', 1796688000000, 1796688000000, '8a3a301b-e523-4838-b3eb-e2cedc4a2aa9', 'chest'),
  ('263e16b9-a823-4edd-8fe8-96ea7bcc77fb', 1796688000000, 1796688000000, '8a3a301b-e523-4838-b3eb-e2cedc4a2aa9', 'back'),
  ('f088e301-a192-4e8d-a98d-e26d626d5bcf', 1796688000000, 1796688000000, '8a3a301b-e523-4838-b3eb-e2cedc4a2aa9', 'shoulders'),
  ('6b9cf492-36e1-4e38-a268-f9721ff91878', 1796688000000, 1796688000000, '8a3a301b-e523-4838-b3eb-e2cedc4a2aa9', 'biceps'),
  ('5cf73c00-dfdb-4330-a7f6-e3b86aac83f8', 1796688000000, 1796688000000, '8a3a301b-e523-4838-b3eb-e2cedc4a2aa9', 'triceps'),
  ('be480b19-f12c-473e-bb30-ce20e83cb549', 1796688000000, 1796688000000, '2f292265-1e87-4745-87a8-30401f11bc50', 'quads'),
  ('f3d93564-2bd7-49f1-9ba0-1957ea59f762', 1796688000000, 1796688000000, '2f292265-1e87-4745-87a8-30401f11bc50', 'hamstrings'),
  ('cd1cecad-6f36-4a69-909b-e81c69463d28', 1796688000000, 1796688000000, '2f292265-1e87-4745-87a8-30401f11bc50', 'glutes'),
  ('46244f4c-17c6-44d5-a11b-b8195e22e90d', 1796688000000, 1796688000000, '2f292265-1e87-4745-87a8-30401f11bc50', 'calves'),
  ('2d13944c-9bc1-48e3-8aff-0f64246282d3', 1796688000000, 1796688000000, '2f292265-1e87-4745-87a8-30401f11bc50', 'core'),
  ('924d7bfb-3941-46c3-b334-b20ce4b11dff', 1796688000000, 1796688000000, '8710ad5a-ba8e-4980-85a3-f930165ff6f3', 'chest'),
  ('61c4ea94-514c-425b-9941-53b94fce7aaf', 1796688000000, 1796688000000, '8710ad5a-ba8e-4980-85a3-f930165ff6f3', 'back'),
  ('64a7de3c-1500-4c77-8883-d12f3acdc63d', 1796688000000, 1796688000000, 'e5365548-17c4-417b-883a-c94e90366025', 'shoulders'),
  ('5b188619-8d9e-4580-b1a5-afe82d02f6e6', 1796688000000, 1796688000000, 'e5365548-17c4-417b-883a-c94e90366025', 'biceps'),
  ('a1104fb7-23d3-48dd-b016-5f849e5e8cf4', 1796688000000, 1796688000000, 'e5365548-17c4-417b-883a-c94e90366025', 'triceps'),
  ('2da520e7-45bf-4395-b45f-4d0e3696dcc3', 1796688000000, 1796688000000, '813f000c-5390-458d-9c2f-d97b71c0c932', 'chest'),
  ('a0e6f122-a2eb-404d-8a69-a1a3e0874920', 1796688000000, 1796688000000, '937118b2-58a1-4a0b-86f6-2f5d73155262', 'back'),
  ('6ef389fe-9601-4129-8e4b-1aa93b84cb63', 1796688000000, 1796688000000, 'aac263d5-600f-49e3-b787-7cc4108b73c9', 'shoulders'),
  ('fffaf346-6265-4fb9-abd1-49eea27988b3', 1796688000000, 1796688000000, 'ca5ac964-fc97-4b99-bbf3-1746a7882314', 'biceps'),
  ('f319653b-358a-45c1-9179-501d3096a0b0', 1796688000000, 1796688000000, 'ca5ac964-fc97-4b99-bbf3-1746a7882314', 'triceps'),
  ('bf69fd8e-770d-4174-8e69-703ab3dd5472', 1796688000000, 1796688000000, '42942ea6-acff-4d08-8140-2eb31c7b9829', 'chest'),
  ('4b719225-6059-49e1-aef6-abecaa0c6534', 1796688000000, 1796688000000, '42942ea6-acff-4d08-8140-2eb31c7b9829', 'triceps'),
  ('39d36ba1-3729-400f-b22a-14eff33224de', 1796688000000, 1796688000000, '31f46577-0128-486a-b46e-aedca2886a61', 'back'),
  ('622681b4-7f21-4ba8-a01d-eead2592d1e3', 1796688000000, 1796688000000, '31f46577-0128-486a-b46e-aedca2886a61', 'biceps'),
  ('bab9d5c8-3b09-4e0b-a8df-57f437ee0ca6', 1796688000000, 1796688000000, '6438ade9-e455-4fdd-8bc1-85def285aa64', 'shoulders'),
  ('c0d7889a-95a9-4aba-ba52-a4a8560c076d', 1796688000000, 1796688000000, '6438ade9-e455-4fdd-8bc1-85def285aa64', 'quads'),
  ('97ef6043-6f94-4cec-9ae0-ff79289f9723', 1796688000000, 1796688000000, '6438ade9-e455-4fdd-8bc1-85def285aa64', 'hamstrings'),
  ('b8f39ff2-efd3-485f-a802-6f61f5cdfd18', 1796688000000, 1796688000000, '6438ade9-e455-4fdd-8bc1-85def285aa64', 'glutes'),
  ('bacc1195-f063-441e-ab10-5f6fd7e7e153', 1796688000000, 1796688000000, '6438ade9-e455-4fdd-8bc1-85def285aa64', 'calves'),
  ('f1770f7e-8bb5-4dcf-afcb-fea1337fbeb9', 1796688000000, 1796688000000, '6438ade9-e455-4fdd-8bc1-85def285aa64', 'core');
--> statement-breakpoint
INSERT INTO `category_muscle_groups` (`id`, `created_at`, `category_id`, `muscle_group`)
SELECT `categories`.`id` || '-' || `built_in_category_muscle_groups`.`muscle_group`,
       `categories`.`created_at`, `categories`.`id`, `built_in_category_muscle_groups`.`muscle_group`
FROM `categories`
JOIN `built_in_categories`
  ON `built_in_categories`.`name` = `categories`.`name` COLLATE NOCASE
 AND `built_in_categories`.`deleted_at` IS NULL
JOIN `built_in_category_muscle_groups`
  ON `built_in_category_muscle_groups`.`built_in_category_id` = `built_in_categories`.`id`
 AND `built_in_category_muscle_groups`.`deleted_at` IS NULL
WHERE `categories`.`deleted_at` IS NULL;
--> statement-breakpoint
INSERT INTO `category_muscle_groups` (`id`, `created_at`, `category_id`, `muscle_group`)
SELECT DISTINCT `categories`.`id` || '-' || `exercises`.`muscle_group`,
       `categories`.`created_at`, `categories`.`id`, `exercises`.`muscle_group`
FROM `categories`
JOIN (
  SELECT `workouts`.`category_id`, `exercise_entries`.`exercise_id`
  FROM `workouts`
  JOIN `exercise_entries`
    ON `exercise_entries`.`workout_id` = `workouts`.`id`
   AND `exercise_entries`.`deleted_at` IS NULL
  WHERE `workouts`.`finished_at` IS NOT NULL AND `workouts`.`deleted_at` IS NULL
  UNION
  SELECT `category_id`, `exercise_id` FROM `category_exercises` WHERE `deleted_at` IS NULL
) AS `used` ON `used`.`category_id` = `categories`.`id`
JOIN `exercises` ON `exercises`.`id` = `used`.`exercise_id`
WHERE `categories`.`deleted_at` IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM `category_muscle_groups` WHERE `category_muscle_groups`.`category_id` = `categories`.`id`
  );
--> statement-breakpoint
INSERT INTO `category_muscle_groups` (`id`, `created_at`, `category_id`, `muscle_group`)
SELECT `categories`.`id` || '-' || `every`.`column1`, `categories`.`created_at`, `categories`.`id`, `every`.`column1`
FROM `categories`
CROSS JOIN (VALUES ('chest'), ('back'), ('shoulders'), ('biceps'), ('triceps'), ('quads'), ('hamstrings'), ('glutes'), ('calves'), ('core')) AS `every`
WHERE `categories`.`deleted_at` IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM `category_muscle_groups` WHERE `category_muscle_groups`.`category_id` = `categories`.`id`
  );
