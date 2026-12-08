-- Built-in Categories bring no Exercises (#73): their starting Exercises go,
-- and so does each Category's link to the built-in Category it came from,
-- which only found them. A Category never done now starts empty; what the
-- lifter set for one, and every Workout, stay. Written by hand: drizzle-kit
-- drops the link by making `categories` again under PRAGMA foreign_keys=OFF,
-- which can't run in the migrator's transaction. The link was added with its
-- foreign key on the column (0028), so DROP COLUMN takes both.
DROP TABLE `starting_exercises`;--> statement-breakpoint
ALTER TABLE `categories` DROP COLUMN `built_in_category_id`;
