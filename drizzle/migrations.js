// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_create_settings.sql';
import m0001 from './0001_insert_settings_row.sql';
import m0002 from './0002_create_exercises.sql';
import m0003 from './0003_insert_built_in_exercises.sql';
import m0004 from './0004_add_exercises_is_custom.sql';
import m0005 from './0005_create_workouts.sql';
import m0006 from './0006_add_sets_is_warm_up.sql';
import m0007 from './0007_add_exercise_entries_notes.sql';
import m0008 from './0008_add_rest_timer.sql';
import m0009 from './0009_add_workouts_is_backfilled.sql';
import m0010 from './0010_create_templates.sql';
import m0011 from './0011_start_workouts_from_templates.sql';
import m0012 from './0012_link_entries_to_template_exercises.sql';
import m0013 from './0013_create_rotations.sql';
import m0014 from './0014_create_meals.sql';
import m0015 from './0015_create_saved_foods.sql';
import m0016 from './0016_add_macro_targets.sql';
import m0017 from './0017_create_weigh_ins.sql';
import m0018 from './0018_drop_exercise_entries_notes.sql';
import m0019 from './0019_add_planned_sets_is_warm_up.sql';
import m0020 from './0020_add_exercises_rep_range.sql';
import m0021 from './0021_templates_become_categories.sql';
import m0022 from './0022_drop_workouts_rotation_id.sql';
import m0023 from './0023_add_read_indexes.sql';
import m0024 from './0024_one_exercise_at_a_time.sql';
import m0025 from './0025_set_logged_from_plan.sql';
import m0026 from './0026_splits_replace_rotations.sql';
import m0027 from './0027_create_built_in_splits.sql';
import m0028 from './0028_add_categories_built_in_category_id.sql';
import m0029 from './0029_trim_starting_exercises.sql';
import m0030 from './0030_category_exercises.sql';
import m0031 from './0031_merge_split_copies.sql';
import m0032 from './0032_drop_built_in_starting_exercises.sql';
import m0033 from './0033_category_muscle_groups.sql';
import m0034 from './0034_exercise_note.sql';
import m0035 from './0035_more_built_in_splits.sql';
import m0036 from './0036_latest_exercise.sql';
import m0037 from './0037_leave_out_exercises_with_no_sets.sql';
import m0038 from './0038_fewer_built_in_splits.sql';
import m0039 from './0039_supersets_and_drop_sets.sql';
import m0040 from './0040_drop_set_under_way.sql';
import m0041 from './0041_rest_timer_switch.sql';
import m0042 from './0042_interval_blocks.sql';
import m0043 from './0043_active_built_in_split.sql';
import m0044 from './0044_built_in_categories.sql';
import m0045 from './0045_retire_starting_exercises.sql';
import m0046 from './0046_started_in_category.sql';
import m0047 from './0047_warm_up_under_way.sql';
import m0048 from './0048_one_warm_up.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010,
m0011,
m0012,
m0013,
m0014,
m0015,
m0016,
m0017,
m0018,
m0019,
m0020,
m0021,
m0022,
m0023,
m0024,
m0025,
m0026,
m0027,
m0028,
m0029,
m0030,
m0031,
m0032,
m0033,
m0034,
m0035,
m0036,
m0037,
m0038,
m0039,
m0040,
m0041,
m0042,
m0043,
m0044,
m0045,
m0046,
m0047,
m0048
    }
  }
  