ALTER TABLE `category_exercises` ADD `superset_id` text;--> statement-breakpoint
ALTER TABLE `exercise_entries` ADD `superset_id` text;--> statement-breakpoint
ALTER TABLE `planned_sets` ADD `is_drop` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `sets` ADD `is_drop` integer DEFAULT false NOT NULL;