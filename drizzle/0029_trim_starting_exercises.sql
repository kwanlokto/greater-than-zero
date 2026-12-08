-- Five starting Exercises for every built-in Category, not five or six
-- (#69's follow-up): the sixth, or the one the lifter would least miss, goes.
-- Updated in place at a fixed time, as 0027 asks, so every install and every
-- older Backup file brought up to date retires the same rows. The lifter's
-- Workouts and edits to a Category's Exercises are their own rows: this
-- changes only what a Category starts with before either.
UPDATE `starting_exercises`
SET `deleted_at` = 1796644800000, `updated_at` = 1796644800000
WHERE `id` IN (
	-- Push: Overhead Triceps Extension
	'89f7b796-d944-4e59-a9de-969ad0420d38',
	-- Pull: Hammer Curl
	'29b1d421-9ffe-415c-8ca4-8b51ebd5460e',
	-- Legs: Leg Extension
	'c664917f-9ffa-4cd1-9010-670b693bcdc9',
	-- Upper: Triceps Pushdown
	'b2dcad2b-82f4-408c-b8c0-1970b2b37fef',
	-- Lower: Hanging Leg Raise
	'41d23d1b-caf5-4cef-94cd-babbfa52513b',
	-- Chest & Back: Lat Pulldown
	'82bb3531-f8ef-40c1-bb57-faba9665e146',
	-- Shoulders & Arms: Triceps Pushdown
	'fde45775-8ae1-4716-821f-ff6e5b2b9284',
	-- Arms: Preacher Curl
	'4664ecf4-8535-4399-b672-d96708d3e418',
	-- Chest & Triceps: Skull Crusher
	'9c133783-69ec-4276-8bbb-71abc065b3e7',
	-- Back & Biceps: Lat Pulldown
	'ddf11059-b5ba-4ad1-a280-19877f7bb684',
	-- Legs & Shoulders: Leg Press
	'06ddb080-c280-4f5e-8626-bc557d6459ec'
);
