-- New split offers only the five most common built-in Splits: Full Body,
-- Upper / Lower, Push / Pull / Legs, Arnold and Body Part, in that order. The
-- other 21 that 0035 added are deleted with their places, so they're no longer
-- listed or previewed. Their Categories stay, as a Category the lifter names
-- like one still starts with its muscle groups, and a Split already made from
-- one of them is the lifter's own and stays as it is.
UPDATE `built_in_splits` SET `position` = 0, `updated_at` = 1796860800000 WHERE `id` = '828cbacb-d251-5fc8-b00d-0deedf9bab29';
--> statement-breakpoint
UPDATE `built_in_splits` SET `position` = 1, `updated_at` = 1796860800000 WHERE `id` = '8729c0a5-af56-5580-bc39-dab374f07787';
--> statement-breakpoint
UPDATE `built_in_splits` SET `position` = 2, `updated_at` = 1796860800000 WHERE `id` = '51db9097-befc-4a40-915b-26bb0844f995';
--> statement-breakpoint
UPDATE `built_in_splits` SET `position` = 3, `updated_at` = 1796860800000 WHERE `id` = 'a662328e-825e-4631-9d98-a86b519f7376';
--> statement-breakpoint
UPDATE `built_in_splits` SET `position` = 4, `updated_at` = 1796860800000 WHERE `id` = 'd050d1a2-e825-44f3-8656-371c0e6ec2aa';
--> statement-breakpoint
UPDATE `built_in_split_entries` SET `deleted_at` = 1796860800000, `updated_at` = 1796860800000 WHERE `deleted_at` IS NULL AND `built_in_split_id` IN (
  '75cd2698-3555-5143-b466-f3dfb334e73d',
  '05970ad6-d3c1-5b53-b7b6-721eaee36617',
  '6fe703fa-23d7-5b46-8939-076701374517',
  '9e50e13a-bf0a-58ae-8519-ada7ce72b04b',
  '560478e4-1580-55c7-97d1-50ea63cfe7d2',
  '31449e35-a442-5cc2-8f6c-5b634cb273c3',
  'f93c53f1-a6dc-4e1f-8abd-9468a64aced3',
  '5059142c-8790-5fa7-aac1-93b42f4fc026',
  'e4c9d368-7ba7-5821-9e83-fddddb13ffbc',
  '99f9768c-cc45-56f4-98a3-3114547edbeb',
  '8aab087b-735c-5339-8f56-8abe0452f2ce',
  'f5786a8d-3dda-593f-bdd6-00308c26316d',
  '826d7e59-2ee6-5570-bc2b-ecbc432de2c3',
  'b3d315da-9292-569b-bf47-09cac4abb101',
  '747a0687-be5f-5315-8526-a93735b78c9a',
  '8ac30e0f-66a6-5003-b272-9cf46d9413e2',
  '2cf2e4d7-8684-5023-aaae-6e6b318a4acc',
  '31f4a250-9c00-5c19-808b-b8c81e0fecc3',
  'c0bd739d-d770-4792-8c79-308ca52da2c3',
  'a53f8ed1-e7c1-558d-a485-350f9f24156d',
  'c0b0d4e0-8169-51a6-9107-f1bf96470975'
);
--> statement-breakpoint
UPDATE `built_in_splits` SET `deleted_at` = 1796860800000, `updated_at` = 1796860800000 WHERE `deleted_at` IS NULL AND `id` IN (
  '75cd2698-3555-5143-b466-f3dfb334e73d',
  '05970ad6-d3c1-5b53-b7b6-721eaee36617',
  '6fe703fa-23d7-5b46-8939-076701374517',
  '9e50e13a-bf0a-58ae-8519-ada7ce72b04b',
  '560478e4-1580-55c7-97d1-50ea63cfe7d2',
  '31449e35-a442-5cc2-8f6c-5b634cb273c3',
  'f93c53f1-a6dc-4e1f-8abd-9468a64aced3',
  '5059142c-8790-5fa7-aac1-93b42f4fc026',
  'e4c9d368-7ba7-5821-9e83-fddddb13ffbc',
  '99f9768c-cc45-56f4-98a3-3114547edbeb',
  '8aab087b-735c-5339-8f56-8abe0452f2ce',
  'f5786a8d-3dda-593f-bdd6-00308c26316d',
  '826d7e59-2ee6-5570-bc2b-ecbc432de2c3',
  'b3d315da-9292-569b-bf47-09cac4abb101',
  '747a0687-be5f-5315-8526-a93735b78c9a',
  '8ac30e0f-66a6-5003-b272-9cf46d9413e2',
  '2cf2e4d7-8684-5023-aaae-6e6b318a4acc',
  '31f4a250-9c00-5c19-808b-b8c81e0fecc3',
  'c0bd739d-d770-4792-8c79-308ca52da2c3',
  'a53f8ed1-e7c1-558d-a485-350f9f24156d',
  'c0b0d4e0-8169-51a6-9107-f1bf96470975'
);
