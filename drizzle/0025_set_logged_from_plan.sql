-- A Set remembers the planned Set it was logged from, so the current Exercise
-- says its plan is done only once a planned Set was logged, not just skipped.
-- Sets logged before this have none: a Workout in progress mid-plan as the
-- app updates won't say its plan is done. An older Backup file goes through
-- this same migration as it's imported.
ALTER TABLE `sets` ADD `planned_set_id` text REFERENCES planned_sets(id);
