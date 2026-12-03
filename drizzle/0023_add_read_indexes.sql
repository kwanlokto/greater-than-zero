CREATE INDEX `exercise_entries_workout_id` ON `exercise_entries` (`workout_id`);--> statement-breakpoint
CREATE INDEX `exercise_entries_exercise_id` ON `exercise_entries` (`exercise_id`);--> statement-breakpoint
CREATE INDEX `food_items_meal_id` ON `food_items` (`meal_id`);--> statement-breakpoint
CREATE INDEX `food_items_saved_food_id` ON `food_items` (`saved_food_id`);--> statement-breakpoint
CREATE INDEX `meals_local_date` ON `meals` (`local_date`);--> statement-breakpoint
CREATE INDEX `planned_sets_exercise_entry_id` ON `planned_sets` (`exercise_entry_id`);--> statement-breakpoint
CREATE INDEX `sets_exercise_entry_id` ON `sets` (`exercise_entry_id`);--> statement-breakpoint
CREATE INDEX `workouts_local_date` ON `workouts` (`local_date`);--> statement-breakpoint
CREATE INDEX `workouts_category_id` ON `workouts` (`category_id`);