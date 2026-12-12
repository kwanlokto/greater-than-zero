CREATE TABLE `interval_block_periods` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`deleted_at` integer,
	`interval_block_id` text NOT NULL,
	`period` integer NOT NULL,
	`reps` integer NOT NULL,
	FOREIGN KEY (`interval_block_id`) REFERENCES `interval_blocks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `interval_block_periods_interval_block_id` ON `interval_block_periods` (`interval_block_id`);--> statement-breakpoint
CREATE TABLE `interval_blocks` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`deleted_at` integer,
	`format` text NOT NULL,
	`work_seconds` integer,
	`rest_seconds` integer,
	`rounds` integer,
	`tabatas` integer,
	`rest_between_seconds` integer,
	`length_seconds` integer,
	`period_seconds` integer,
	`started_at` integer,
	`paused_at` integer,
	`paused_ms` integer DEFAULT 0 NOT NULL,
	`skipped_ms` integer DEFAULT 0 NOT NULL,
	`skipped_work_ms` integer DEFAULT 0 NOT NULL,
	`skipped_intervals` integer DEFAULT 0 NOT NULL,
	`ended_at` integer,
	`rounds_done` integer DEFAULT 0 NOT NULL,
	`extra_reps` integer
);
--> statement-breakpoint
ALTER TABLE `category_exercises` ADD `interval_block_id` text REFERENCES interval_blocks(id);--> statement-breakpoint
ALTER TABLE `category_exercises` ADD `block_weight` real;--> statement-breakpoint
ALTER TABLE `category_exercises` ADD `block_weight_unit` text;--> statement-breakpoint
ALTER TABLE `category_exercises` ADD `target_reps` integer;--> statement-breakpoint
ALTER TABLE `exercise_entries` ADD `interval_block_id` text REFERENCES interval_blocks(id);--> statement-breakpoint
ALTER TABLE `exercise_entries` ADD `block_weight` real;--> statement-breakpoint
ALTER TABLE `exercise_entries` ADD `block_weight_unit` text;--> statement-breakpoint
ALTER TABLE `exercise_entries` ADD `target_reps` integer;--> statement-breakpoint
ALTER TABLE `exercise_entries` ADD `block_reps` integer;--> statement-breakpoint
CREATE INDEX `exercise_entries_interval_block_id` ON `exercise_entries` (`interval_block_id`);
--> statement-breakpoint
-- Conditioning Exercises for Interval blocks, under the new Full body muscle
-- group. These IDs are permanent, as 0003's are: change these rows in a new
-- migration, never by editing this one. Their times are fixed too, so they're
-- the same on every phone and in every Backup file brought up to date.
INSERT INTO `exercises`
  (`id`, `created_at`, `updated_at`, `name`, `tracking_type`, `muscle_group`) VALUES
  ('51790b4b-bbaa-4be4-b229-81b1715e2a33', 1797033600000, 1797033600000, 'Burpee', 'bodyweight', 'full body'),
  ('841ff8f4-ab7b-4251-bd4c-48a8bd61ba05', 1797033600000, 1797033600000, 'Kettlebell Swing', 'weighted', 'full body'),
  ('07d4fbb2-fe17-4e72-aa53-c488970a2013', 1797033600000, 1797033600000, 'Mountain Climber', 'bodyweight', 'full body'),
  ('3574fc7d-b9ba-42d4-9395-e3fda55b8cb7', 1797033600000, 1797033600000, 'Jumping Jack', 'bodyweight', 'full body'),
  ('79a144f2-dbb7-4576-8d14-62c4e691fe2f', 1797033600000, 1797033600000, 'Jump Squat', 'bodyweight', 'full body'),
  ('73eb7a99-9e6a-41ad-9d57-0bbbec88e14d', 1797033600000, 1797033600000, 'Box Jump', 'bodyweight', 'full body'),
  ('b069c964-e81b-47c5-bb12-1470b70f591c', 1797033600000, 1797033600000, 'Jump Rope', 'bodyweight', 'full body'),
  ('a289e4e1-668b-4cac-b0c2-9411767e5a55', 1797033600000, 1797033600000, 'Battle Ropes', 'bodyweight', 'full body');
