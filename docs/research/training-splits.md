# Weight-training splits, for Notch's built-in Splits

Researched 2026-12-09. Each claim cites a numbered source (list at the end). The source list marks what was read and how:
**P** is the author's own or the owning body's text, read in full. **P†** is the owner's page, which refused automated fetching, so it was read only through search-engine excerpts. **S** is a secondary write-up, used where the primary couldn't be reached or no single author owns the split. "How common" is **my judgement** throughout, not a measured fact. The only usage data found is for competitive bodybuilders [11].

**What Notch ships from this** (migration 0035, ADR 0005's amendment of 2026-12-09): every split in the table below except nSuns (#26), with #24 in its four-day form. They're listed fewest Categories first, then the most common first, under the Notch names given here. Full Body A / B stands for the programs merged into it.

**Since 2026-12-10** (migration 0038, ADR 0005's amendment of that day), Notch offers only five of them, the lifter's pick of the most common: Full Body (#1), Upper / Lower (#5), Push / Pull / Legs (#10), Arnold (#14) and Body Part (#15). The "In Notch" column below is as of 2026-12-09.

## How days were mapped to the ten groups

- Each prescribed exercise counts for its group in Notch's library (`drizzle/0003_insert_built_in_exercises.sql`). That gives Deadlift, rows, chin-ups, pull-ups and pulldowns → Back. Squat, front squat, leg press, lunge, Bulgarian split squat and leg extension → Quads. Romanian deadlift and leg curl → Hamstrings. Hip thrust → Glutes. Bench, incline, push-up and cable fly → Chest. Close-grip bench, dips, skull crushers, pushdowns and overhead extensions → Triceps. Overhead and dumbbell presses, lateral raises, face pulls and reverse flyes → Shoulders. Curls → Biceps. Crunches, hanging leg raises and ab wheel → Core.
- Lifts the library doesn't have are my calls:
  - Power clean and sumo deadlift → Back, like the Deadlift.
  - Stiff-legged deadlift, good morning, back extension and glute-ham raise → Hamstrings, like the RDL and leg curl.
  - Hack squat → Quads, upright row → Shoulders, shrugs → Back, calf press → Calves.
- Where an author prescribes accessories, they count. Where the author leaves them to the lifter, only what the author names counts.
- A side effect of the library: a day built on squats and deadlifts maps to Quads and Back, not Hamstrings or Glutes. A lower day with a Deadlift (PHUL's Lower Power, for example) has the Deadlift outside the existing **Lower** groups. The Deadlift stays "a tap away" (CONTEXT.md, Muscle group).
- **Full-body days** get all ten groups. Narrowing a full-body day to its two or three barbell lifts would hide most of the library.

## Two app constraints that shape the findings

1. **A Split can't hold one Category twice.** `src/core/splits.ts` refuses with "… is already in that Split". So any cycle that alternates two different sessions of the same kind needs distinct Categories: StrongLifts' A/B, PHUL's two upper days, and GZCLP's four days. "Upper, Lower, Upper, Lower" with identical days collapses to Upper / Lower.
2. **Next up repeats a Category's latest Workout** (CONTEXT.md). A lifter alternating sessions A and B under one Category would be offered A again after A. That is a functional reason, beyond naming, for lettered Categories.

---

## 1. Summary

- **27 distinct cycles** found (table below). Several named programs merge into generic cycles:
  - Starting Strength, StrongLifts 5×5, Greyskull LP and 5/3/1 for Beginners are all Full Body A / B.
  - Texas Method and Madcow are Full Body A / B / C.
  - Lyle McDonald's Generic Bulking Routine is Upper / Lower.
  - Westside's conjugate week is the same shape as PHUL.
- **PPLUL and ULPPL are one cycle.** Upper, Lower, Push, Pull, Legs is Push, Pull, Legs, Upper, Lower started at Upper. Only the weekly rest days differ, and Notch has none. The existing built-in already covers both.
- **Most new splits need no new Category names.** PPL + Arms, PPL + Shoulders & Arms, and the 4-day body-part splits are built from the 14 existing Categories.
- **New names are needed for:**
  - Full Body, and Full Body A–D;
  - the two-day Push/Pull;
  - Torso / Limbs;
  - Anterior / Posterior;
  - PHUL and PHAT's days;
  - 5/3/1's lift days;
  - a few niche days.
- **Clashes:**
  - Two-day Push/Pull's "Push" (with quads, calves) and "Pull" (with hamstrings, glutes) against PPL's Push and Pull.
  - "Torso" (Torso/Limbs: chest, back, shoulders, core) against ACE's 6-day "Torso" (core work).
  - Program letters: Starting Strength's **A** (squat, press, deadlift) is StrongLifts' **B**. "Workout A" can't mean one thing across programs.
- **Lettered days should be "Full Body A", "Full Body B" (C, D)**, each with all ten groups, not "Workout A". Reasons:
  - the letters mean different lifts in each program;
  - "Workout" is Notch's word for one logged session (CONTEXT.md);
  - full-body days train everything anyway.
- **Evidence on frequency:**
  - With weekly volume equated, split and full-body routines give the same strength and hypertrophy [9][10], and so do different weekly frequencies [7][8].
  - Without equating, training a muscle twice a week beats once [5].
  - ACSM 2009 [1]:
    - novice: total body, 2–3 days/week;
    - intermediate: 3 days total-body, or 4 days upper/lower;
    - advanced: 4–6 days, where muscle-group splits are common.
  - ACSM 2026 [2] reports strength benefits from ≥2 sessions/week.

## 2. Every split

"In Notch" says whether the split is already built in. "Existing names" means every Category exists, but the Split doesn't.

| # | Split | Categories in order (Notch names) | Length | Level | How common (judgement) | In Notch |
|---|---|---|---|---|---|---|
| 1 | Full Body | Full Body | 1 | Beginner | Mainstream | New |
| 2 | Full Body A/B (Starting Strength, StrongLifts 5×5, Greyskull LP, 5/3/1 for Beginners) | Full Body A, Full Body B | 2 | Beginner | Mainstream | New |
| 3 | Full Body A/B/C (Texas Method, Madcow 5×5) | Full Body A, Full Body B, Full Body C | 3 | Beginner–intermediate | Common | New |
| 4 | GZCLP | Full Body A, B, C, D | 4 | Novice–early intermediate | Common (Reddit) | New |
| 5 | Upper / Lower (Generic Bulking Routine) | Upper, Lower | 2 | Intermediate | Mainstream | Existing names |
| 6 | PHUL (and Westside conjugate) | Upper Power, Lower Power, Upper Hypertrophy, Lower Hypertrophy | 4 | Intermediate | Mainstream | New |
| 7 | Push / Pull, two days | Push & Quads, Pull & Hamstrings | 2 | Intermediate | Niche | New, clash |
| 8 | Torso / Limbs | Torso, Limbs | 2 | Intermediate | Niche | New |
| 9 | Anterior / Posterior | Anterior, Posterior | 2 | Intermediate | Niche | New |
| 10 | Push / Pull / Legs | Push, Pull, Legs | 3 | Beginner–advanced | Mainstream | Built in |
| 11 | Upper / Lower / Full Body (= Full / Upper / Lower) | Upper, Lower, Full Body | 3 | Intermediate | Common | New |
| 12 | PPL + Upper/Lower (PPLUL = ULPPL) | Push, Pull, Legs, Upper, Lower | 5 | Intermediate–advanced | Mainstream | Built in |
| 13 | PHAT | Upper Power, Lower Power, Back & Shoulders, Lower Hypertrophy, Chest & Arms | 5 | Intermediate–advanced | Common | New |
| 14 | Arnold | Chest & Back, Shoulders & Arms, Legs | 3 | Advanced | Mainstream | Built in |
| 15 | Body Part, 5 days ("bro split") | Chest, Back, Legs, Shoulders, Arms | 5 | Intermediate–advanced | Mainstream | Built in |
| 16 | Body Part, 4 days in pairs | Chest & Triceps, Back & Biceps, Shoulders, Legs | 4 | Intermediate–advanced | Common | Existing names |
| 17 | Body Part, 4 days with Shoulders & Arms | Chest, Back, Legs, Shoulders & Arms | 4 | Intermediate–advanced | Niche | Existing names |
| 18 | Body Part, 4 days (Hevy) | Chest & Shoulders, Back, Legs, Arms & Abs | 4 | Intermediate | Niche | New |
| 19 | Body Part, 6 days (ACE) | Legs, Back, Chest, Shoulders, Arms, Core | 6 | Advanced | Obscure | New, clash |
| 20 | Chest & Triceps / Back & Biceps / Legs & Shoulders | Chest & Triceps, Back & Biceps, Legs & Shoulders | 3 | Intermediate | Common | Built in |
| 21 | PPL + Arms | Push, Pull, Legs, Arms | 4 | Intermediate | Common | Existing names |
| 22 | PPL + Shoulders & Arms | Push, Pull, Legs, Shoulders & Arms | 4 | Intermediate | Niche | Existing names |
| 23 | Full Body / Upper / Lower / Shoulders & Arms (Nippard Min-Max, phase 1) | Full Body, Upper, Lower, Shoulders & Arms | 4 | Intermediate–advanced | Obscure | New |
| 24 | Upper / Lower / Push / Pull (/ Arms) (Nippard Min-Max, phase 2) | Upper, Lower, Push & Quads, Pull & Hamstrings (, Arms) | 4–5 | Intermediate–advanced | Obscure | New, clash |
| 25 | 5/3/1, four days | Press Day, Deadlift Day, Bench Day, Squat Day | 4 | All levels | Mainstream (strength) | New |
| 26 | nSuns 5/3/1 LP | Bench & Press, Squat & Sumo, Press & Incline, Deadlift & Front Squat, Bench & Close-Grip | 5 (4, 6) | Late beginner–intermediate | Common (Reddit) | New |
| 27 | Pollack's revised upper/lower | Upper Anterior, Lower Posterior, Upper Posterior, Quads & Abs | 4 | Advanced | Obscure | New |

Left out:
- **ACE's movement-pattern splits** (Pushing; Pulling; Bend-and-Lift; Single-leg; Rotation) [42]. Their days are movement patterns, not muscle groups.
- **Nippard's 5-day Upper/Lower/Upper/Lower/Arms + Delts** [31]. It repeats Upper and Lower within a cycle, so in Notch it needs lettered days, as in #6 plus Shoulders & Arms.

## 3. Each split

### 1. Full Body
- **Days:** Full Body: all ten groups.
- **Sources:**
  - ACSM: "novice individuals train the entire body 2–3 d·wk⁻¹" (evidence category A) [1, p. 693].
  - NSCA: novices train the entire body 2–3 non-consecutive days a week [3, P†].
  - Thibaudeau & Sheppard use "three whole-body workouts on nonconsecutive days" with about 90% of clients [30].
  - StrengthLog lists 4–5-day full-body splits for advanced lifters [37, S].
- **In Notch:** a one-Category Split always suggests Full Body and repeats its latest Workout. A lifter who alternates sessions needs #2.

### 2. Full Body A / B
Each program is two alternating full-body workouts, three days a week (A/B/A, then B/A/B).

| Program | Day | Lifts | Groups by main lifts |
|---|---|---|---|
| Starting Strength [12][13] | A | Squat, Press, Deadlift (+ chin-ups [13]) | Quads, Shoulders, Back |
| | B | Squat, Bench Press, Power Clean (5×3) | Quads, Chest, Back |
| StrongLifts 5×5 [14] | A | Squat 5×5, Bench 5×5, Barbell Row 5×5 | Quads, Chest, Back |
| | B | Squat 5×5, Overhead Press 5×5, Deadlift 1×5 | Quads, Shoulders, Back |
| Greyskull LP, Phrak's variant [23] | A | Overhead Press, Chin-up, Squat | Shoulders, Back, Quads |
| | B | Bench Press, Bent-over Row, Deadlift | Chest, Back |
| 5/3/1 for Beginners [18] | Days 1, 3 | Squat and Bench | Quads, Chest |
| | Day 2 | Deadlift and Press | Back, Shoulders |

- **Starting Strength:**
  - In its first phase, A and B are identical except that press and bench alternate [12, P†].
  - The power clean enters in phase 2, on B [12, P†].
- **Greyskull LP:** Sheaffer's book wasn't reachable. Sources disagree on his original A/B [23, S].
- **Clash:** the letters don't travel between programs. Starting Strength's A has the same groups as StrongLifts' B, and its B nearly matches StrongLifts' A.
- **Notch names:** Full Body A and Full Body B, all ten groups each.
- **Level:**
  - StrongLifts: "new or returning lifters" [14].
  - Greyskull LP: 0–6 months of lifting [23, S].
  - 5/3/1 for Beginners: novices [18].
  - metallicadpa points lifters wanting lower frequency to Greyskull LP, StrongLifts or Starting Strength [26].

### 3. Full Body A / B / C
Three full-body days that differ by load and by a lift or two, not by muscle group.

- **Texas Method** [21, S]: three days a week.
  - Volume day: 5×5 squats, an upper-body press, and a pull.
  - Light day: squats at about 80% of Monday's, the other press, and light pulling.
  - Intensity day: a new 5RM on squat, bench and/or press, and deadlift.
  - Groups each day: Quads, Chest or Shoulders, Back.
  - Rippetoe's *Practical Programming* wasn't reachable, and startingstrength.com refused fetching.
- **Madcow 5×5** [15, S]: based on Bill Starr's 5×5.
  - A ("medium"): squat, bench, row.
  - B ("light"): squat, incline or overhead press, deadlift.
  - C ("heavy"): squat, bench, row.
  - Groups: Quads, Chest, Back (B: Chest or Shoulders).
  - The day labels are StrongLifts' reading. The original Madcow page wasn't reachable.
- **StrengthLog Full-Body Hypertrophy** [37, S]: three workouts. Each trains legs, chest, back, shoulders, hamstrings, triceps, biceps and abs.
- **Thibaudeau & Sheppard's hybrid** [30]: overhead press + squat, then bench + deadlift, then power clean + row.
- **Notch names:** Full Body A, B, C, all ten groups each. "Volume / Light / Intensity" and "Heavy / Light / Medium" name loads, which Notch doesn't model.
- **Level:**
  - Madcow suits lifters stalled on StrongLifts [15].
  - Barbell Logic presents the Texas Method as a program for intermediates [21, S]. Search summaries attribute to Rippetoe the line "This is not a beginners workout", but I couldn't trace it to a page.

### 4. GZCLP
- **Source:** Cody LeFever's own post, 5 February 2016 [19]. Four workouts, run three days a week in rotation (A1, B1, A2; B2, A1, B1; …).

| Day | T1 | T2 | T3 | Groups |
|---|---|---|---|---|
| A1 | Squat | Bench | Lat Pulldown | Quads, Chest, Back |
| B1 | Overhead Press | Deadlift | Dumbbell Row | Shoulders, Back |
| A2 | Bench | Squat | Lat Pulldown | Chest, Quads, Back |
| B2 | Deadlift | Overhead Press | Dumbbell Row | Back, Shoulders |

- A1 and A2 share groups, and B1 and B2 do too. They still need four Categories for Next up.
- **Notch names:** Full Body A–D (all ten), or program names such as "GZCLP A1".
- **Level:** "new lifters", with weight jumps for "novice and early intermediates" [19]. Listed on the r/Fitness wiki as a 3- or 4-day routine [44].

### 5. Upper / Lower
- **Generic Bulking Routine:** Lyle McDonald: "My go-to is an Upper/Lower split", with each muscle trained twice weekly, or every 5th day for poorer recovery [27]. His posted routine, reproduced by JC Deen [27, S], runs Monday lower, Tuesday upper, Thursday lower, Friday upper.
  - Lower: squat, stiff-legged deadlift or leg curl, leg press, leg curl, two calf raises → Quads, Hamstrings, Calves.
  - Upper: bench, row, incline or shoulder press, pulldown or chin-up, triceps, biceps → Chest, Back, Shoulders, Triceps, Biceps.
- **ACSM** defines the "upper/lower body split (upper-body musculature trained 1 d and lower-body musculature trained another day)" [1, p. 692]. It recommends 4 d·wk⁻¹ for an intermediate upper/lower split, "thereby training each major muscle group twice" [1, p. 693].
- **NSCA's** intermediate example: upper body Monday and Thursday, lower body Tuesday and Friday [3, P†].
- **StrengthLog:** Upper is chest, back, shoulders, biceps, triceps. Lower is quads, glutes, hamstrings, calves. Abs are optional on either [37, S].
- **Notch:** matches the existing Upper and Lower.
- **Level:** intermediate [1][27, S], or beginners to intermediates [37, S].

### 6. PHUL, and Upper / Lower with two of each
- **Source:** Brandon Campbell's PHUL at Muscle & Strength [25] refused fetching. The exercises below are from Liftosaur's reproduction [25, S].
- **Schedule:** Monday, Tuesday, Thursday, Friday.

| Day | Exercises | Groups |
|---|---|---|
| Upper Power | Bench, incline DB press, bent-over row, lat pulldown, overhead press, barbell curl, skullcrusher | Chest, Back, Shoulders, Biceps, Triceps |
| Lower Power | Squat, deadlift, leg press, lying leg curl, standing calf raise | Quads, Back (deadlift), Hamstrings, Calves |
| Upper Hypertrophy | Incline bench, chest fly, seated row, one-arm row, lateral raise, incline curl, cable triceps extension | Chest, Back, Shoulders, Biceps, Triceps |
| Lower Hypertrophy | Front squat, lunge, leg extension, seated leg curl, seated calf raise, calf press | Quads, Hamstrings, Calves |

- **Same shape:**
  - Westside Barbell's standard week is Max Effort Lower, Max Effort Upper, Dynamic Effort Lower, Dynamic Effort Upper (Monday, Wednesday, Friday, Saturday) [29]. Started at Max Effort Upper, it's Upper, Lower, Upper, Lower.
  - Hevy's Upper 1, Lower 1, Upper 2, Lower 2 [43, S].
- **Why not merge into #5:** the two upper days differ in exercises, not only in sets and reps, so Next up needs them as two Categories.
- **Notch names:**
  - Upper Power and Upper Hypertrophy, with Upper's groups.
  - Lower Power and Lower Hypertrophy, with Lower's groups.
  - Lower Power's deadlift is Back, outside Lower. Adding Back would fit PHUL but surface rows and pulldowns on a leg day.
  - Westside's day names are powerlifting-specific. I'd not ship them (judgement).
- **Level:** intermediate, 1–3 years [25, S].

### 7. Push / Pull, two days (legs split between them)
- **Source:** StrengthLog's push/pull routine [33, S]. Schedule: Push (strength), Pull (hypertrophy), rest, Push (hypertrophy), rest, Pull (strength), rest.
- **Push:** quads (squat, Bulgarian split squat, leg press, leg extension), chest, front and side delts, triceps, and calves, called "pushing muscles" → Chest, Shoulders, Triceps, Quads, Calves.
- **Pull:** hamstrings (RDL, deadlift, leg curl), back, biceps, rear delts → Back, Shoulders, Biceps, Hamstrings.
  - Glutes: the article assigns them to neither day. The RDL is credited with building them, so they go on Pull (my call).
  - Core: abs are suggested on pull days.
- **Also seen:** Nippard's Min-Max phase 2: Push includes a quad movement and Pull a hip hinge [31, P†].
- **Clash:** this Push has quads and calves, and this Pull has hamstrings, glutes and shoulders. PPL's Push (chest, shoulders, triceps) and Pull (back, biceps) differ.
- **Notch names:** Push & Quads (Chest, Shoulders, Triceps, Quads, Calves) and Pull & Hamstrings (Back, Shoulders, Biceps, Hamstrings, Glutes, Core).
- **Level:** "intermediate lifters and above" [33, S].

### 8. Torso / Limbs
- **Source:** StrengthLog [32, S]. No originator found; the article says it "has traditionally been more of a bodybuilding thing".
- **Days:**
  - Torso: chest, back, shoulders, usually abs → Chest, Back, Shoulders, Core.
  - Limbs: quads, hamstrings, glutes, biceps, triceps, calves.
- **Schedule:** Torso A, Limbs A, rest, Torso B, Limbs B.
- **Clash:** ACE uses "Torso" for core work (#19).
- **Level:** intermediate; beginners are pointed to full body 2–3×/week [32, S].

### 9. Anterior / Posterior
- **Source:** the Jefit Team's guide, January 2026 [38, S]. It names no originator, and I found no controlled study of the split.
- **Rule:** classify each exercise by where the muscle sits.
- **Days:**
  - Anterior: front delts, chest, quads, biceps, abs → Chest, Shoulders, Biceps, Quads, Core.
  - Posterior: rear delts, lats, upper back, hamstrings, glutes (hip thrust), triceps, lower back → Back, Shoulders, Triceps, Hamstrings, Glutes, plus Calves. The guide doesn't place calves; they're on the back of the leg (my call).
- Shoulders fall on both days, as front and rear delts are both Shoulders in Notch.
- **Schedule:** Anterior, Posterior, rest, Anterior, Posterior.
- **Level:** intermediate, about 1+ year [38, S].

### 10. Push / Pull / Legs
- **metallicadpa's PPL** [26], read from the r/Fitness wiki's archive of the post. "A beginner routine, for beginners", six days a week, Pull → Push → Legs preferred.
  - Pull: deadlift or barbell row (alternating), pulldowns or pull-ups, cable or chest-supported row, face pulls 5×15–20, hammer curls, dumbbell curls → Back, Shoulders (face pulls), Biceps.
  - Push: bench or OHP (alternating), the other press, incline DB press, pushdowns and overhead extensions each supersetted with lateral raises → Chest, Shoulders, Triceps.
  - Legs: squat, RDL, leg press, leg curls, calf raises → Quads, Hamstrings, Calves.
- **NSCA's** advanced example: "upper body push, lower body, upper body pull", three days on and one off [3, P†].
- **Other write-ups:**
  - Wikipedia: push = chest, front/side delts, triceps; pull = lats, traps, rhomboids, biceps, rear delts. "Some argue" for Pull/Push/Legs, to separate the heavy squat and deadlift days [47, S].
  - StrengthLog [37, S] and Pollack [39] give the same groups.
  - NASM's 3-day "chest, shoulders, triceps / back and biceps / legs" is this split [40, S].
- **Order:** metallicadpa's Pull → Push → Legs, and NSCA's Push → Legs → Pull, run the cycle the other way from the built-in Push → Pull → Legs.
- **Mapping notes:**
  - Built-in Pull (Back, Biceps) leaves out the face pulls, which are Shoulders, that metallicadpa puts on every pull day. CONTEXT.md defines Pull as Back and Biceps.
  - Built-in Legs adds Glutes and Core, which is harmless.
- **Level:** beginner [26] to advanced [3].

### 11. Upper / Lower / Full Body
- **Source:** StrengthLog [34, S]. Monday upper, Wednesday lower, Friday full body.
  - Upper: bench, row, OHP, pulldown, curl, lying triceps extension.
  - Lower: squat or leg press, RDL, leg extension, leg curl.
  - Full Body: deadlift, Bulgarian split squat, incline DB press, row, lateral raise, curl, pushdown.
- **Same cycle:** Full / Upper / Lower is this cycle started at Full Body.
- **Also described by:** Thibaudeau & Sheppard, a "whole-body, upper-body, lower-body split" used occasionally [30].
- **Notch:** existing Upper and Lower, plus Full Body (all ten).
- **Level:** intermediate; advanced beginners [34, S].

### 12. PPL + Upper / Lower (PPLUL, ULPPL)
- **Nippard's own program pages** [31, P†, rate-limited, read by excerpt]:
  - Ultimate Push Pull Legs System, 5×/week: Push, Pull, Legs, rest, Upper, Lower, rest.
  - Essentials Program, 5×/week: Upper, Lower, rest, Push, Pull, Legs, rest.
  - Pure Bodybuilding: "Upper/Lower/Pull/Push/Legs".
- **StrengthLog's 5-day split** [35, S]:
  - Upper (Strength): bench, OHP, row, dip, hammer curl.
  - Lower (Strength): squat, deadlift, leg curl, calf raise.
  - Chest, Shoulders & Triceps.
  - Back & Biceps.
  - Legs & Calves.
- **One cycle:** ULPPL is PPLUL started at Upper. The built-in "Push / Pull / Legs + Upper / Lower" covers both. Pure Bodybuilding's Pull-before-Push is the other direction for that pair.
- **Level:** intermediate–advanced [35, S].

### 13. PHAT
- **Source:** Layne Norton's own article, 30 May 2016 [24]. Days 1, 2, rest, 4, 5, 6, rest.

| Day | Exercises | Groups | Notch name |
|---|---|---|---|
| Upper Body Power | Rows, weighted pull-ups, rack chins, flat DB press, weighted dips, seated DB shoulder press, cambered-bar curls, skull crushers | Back, Chest, Triceps, Shoulders, Biceps | Upper Power |
| Lower Body Power | Squats, hack squats, leg extensions, stiff-legged deadlifts, glute-ham raise or lying leg curl, standing and seated calf raises | Quads, Hamstrings, Calves | Lower Power |
| Back and Shoulders Hypertrophy | Row speed work, rack chins, seated cable rows, DB rows or shrugs, close-grip pulldowns, seated DB press, upright rows, lateral raises | Back, Shoulders | Back & Shoulders |
| Lower Body Hypertrophy | Squat speed work, hack squats, leg press, leg extensions, RDL, lying and seated leg curls, donkey and seated calf raises | Quads, Hamstrings, Calves | Lower Hypertrophy |
| Chest and Arms Hypertrophy | Flat DB press speed work, incline DB press, Hammer Strength press, incline cable flyes, three curls, three triceps extensions | Chest, Biceps, Triceps | Chest & Arms |

- Upper Power, Lower Power and Lower Hypertrophy share their names and groups with PHUL (#6). No clash.
- **Level:** for trainees already adapted to higher frequency and volume [24]. Listed on the r/Fitness wiki [44].

### 14. Arnold
- **Source:** *The (New) Encyclopedia of Modern Bodybuilding* (Schwarzenegger & Dobbins, 1985; revised 1998). Not reachable. Wikipedia cites pp. 203–204 of the 1987 printing for "chest/back, shoulders/arms and core/legs" [47, S].
- **Days, per StrengthLog's and Liftosaur's reproductions** [28, S]. Six days, the three workouts twice; abs in every workout.
  - Chest & Back: bench, incline DB press, pullover, chin-up, bent-over row, deadlift, crunch → Chest, Back, Core.
  - Shoulders & Arms: OHP, lateral raise, upright row, curl, incline curl, close-grip bench, skullcrusher, reverse crunch, and wrist curls in the original → Shoulders, Biceps, Triceps, Core. Forearms have no group.
  - Legs: squat, lunge, good morning, stiff-legged deadlift, standing calf raise, hanging leg raise → Quads, Hamstrings, Calves, Core.
- **In Notch:** the built-in Chest & Back and Shoulders & Arms leave out Core, which Arnold trained daily.
- **Order variant:** StrengthLog's "3-1-3" runs Chest & Back, Quads & Hamstrings, Shoulders & Arms [37, S], the other direction.
- **Level:** not a beginner routine [28, S].

### 15. Body Part, 5 days
- **Days:** Chest, Back, Legs, Shoulders, Arms. This is the built-in order, and NASM's [40, S]. ACE's is "Chest; Back/Torso; Legs; Shoulders/Torso; Arms" [42, S].
- **Order variant:** StrengthLog's "Bodybuilding Ballet": Chest (+abs), Back, Shoulders, Quads & Hamstrings, Biceps & Triceps [37, S].
- **Usage data:** 85.5% of 235 competitive male bodybuilders used split routines. Off-season sessions most often trained 2–3 muscle groups (56%), and over half trained major groups twice a week [11].
- **Level:** intermediate–advanced, not beginners [37, S].

### 16. Body Part, 4 days in pairs
- **StrengthLog's 4-day bodybuilding split** [36, S]: Chest and Triceps; Back and Biceps; Shoulders and Abs; Legs and Calves.
- **Other orders:**
  - StrengthLog: Back & Biceps; Chest & Triceps; quads, hamstrings, calves; Shoulders [37, S].
  - Muscle & Strength ("Shaun's"): Chest, Triceps, Abs; Legs; Shoulders and Abs; Back and Biceps [45, P†].
- **Notch:** existing Chest & Triceps, Back & Biceps, Shoulders, Legs. "Shoulders and Abs" maps to Shoulders, dropping Core, or to a new "Shoulders & Abs".
- **Level:** intermediate–advanced [36, S].

### 17. Body Part, 4 days with Shoulders & Arms
- **StrengthLog** [37, S]: chest; back; quads, hamstrings, calves; shoulders, biceps, triceps.
- **Variant:** Chest & Triceps, Back & Biceps, Legs & Abs, Shoulders & Arms [46, S, excerpt only].
- **Notch:** existing names, Chest, Back, Legs and Shoulders & Arms, or the variant's.

### 18. Body Part, 4 days (Hevy)
- **Source:** Hevy [43, S]: Chest and Shoulders (presses, flyes, shoulder press, lateral raises, shrugs); Back; Legs; Arms and Abs.
- **New names:** Chest & Shoulders (Chest, Shoulders) and Arms & Abs (Biceps, Triceps, Core).

### 19. Body Part, 6 days (ACE)
- **Source:** ACE [42, S]: Legs; Back; Chest; Shoulders; Arms; Torso, run three days on, one off. ACE's "torso" is core work; its 4-day table adds "Torso" to upper and lower days.
- **Notch name:** Core (Core) for the sixth day, as "Torso" clashes with #8.

### 20. Chest & Triceps / Back & Biceps / Legs & Shoulders
- **Sources:** weakly sourced. Search excerpts describe it as a "classic" three-day split: Chest/Triceps, Back/Biceps, Legs/Shoulders, in Jefit user routines and others. The top hit was Muscle & Strength's "Shaun's 3 Day Muscle Building Split" [45], which refused fetching, so I couldn't confirm that page's order. Generation Iron's version puts shoulders on the chest day, which is #10.
- **Notch:** built in.

### 21. PPL + Arms
- **Hevy's "Push/Pull/Legs Plus One":** Push, Pull, (rest,) Legs, then a fourth day that can be an arm day [43, S].
- **Nippard's Pure Bodybuilding PPL:** Pull, Push, Legs, "Arms & Weak Points" on a 12-day cycle [31, P†].
- **Notch:** existing Push, Pull, Legs, Arms. "Arms & Weak Points" maps to Arms; the weak point is the lifter's pick.

### 22. PPL + Shoulders & Arms
- **Weakest-sourced split here.** I found no program that names this exact cycle.
  - The nearest are Hevy's "PPL plus one" with a free fourth day [43, S].
  - SetForSet has a 4-day plan whose "Day 4: Shoulders, Arms, and Core" was seen only in a search excerpt; its other days are unconfirmed.
  - Nippard has an "Arms + Delts" day, though he pairs it with #23, not PPL [31, P†].
- **Notch:** existing names.

### 23. Full Body / Upper / Lower / Shoulders & Arms
- **Source:** Nippard's Min-Max phase 1, 4-day: Full Body / Upper / Lower / Arms + Delts [31, P†]. Its 5-day version, Upper / Lower / Upper / Lower / Arms + Delts, needs lettered Upper and Lower in Notch.
- **Notch:** Arms + Delts is Shoulders & Arms. Paid program.

### 24. Upper / Lower / Push / Pull (/ Arms)
- **Source:** Nippard's Min-Max phase 2 [31, P†]. 4-day: Upper, Lower, Push, Pull. 5-day: adds Arms. Push days include a quad movement and Pull days a hip hinge.
- **Notch:** Push & Quads and Pull & Hamstrings (#7), not PPL's Push and Pull.

### 25. 5/3/1, four days
- **Source:** Jim Wendler's own pages. One main lift a day.
- **Boring But Big order** [16]: Press, Deadlift, Bench, Squat. Each day: the main lift, the same lift 5×10, then two assistance lifts.
  - Press: rows or chin-ups, abs → Shoulders, Back, Core.
  - Deadlift: face pulls, abs → Back, Shoulders, Core.
  - Bench: rows or chin-ups, abs → Chest, Back, Core.
  - Squat: face pulls, abs → Quads, Shoulders, Core.
- **5/3/1 for Hardgainers** [17]: Squat, Bench, Deadlift, Standing Press, the other direction.
  - Every day: a push (dips, push-ups, DB presses) and a pull (pull-ups, rows, pulldowns, curls, shrugs).
  - Squat and deadlift days add abs, low back, single-leg or kettlebell work.
  - Bench and press days add prowler or sled.
- **Same family:** Thibaudeau calls a lift-specific split "a form of upper/lower split" [30].
- **Notch names:** Press Day, Deadlift Day, Bench Day, Squat Day. The "Day" keeps them apart from the Exercises of the same names.
- **Level:** the r/Fitness wiki calls 5/3/1 effective for all levels [44, S].

### 26. nSuns 5/3/1 LP
- **Sources:** by u/nSuns. Reddit refused fetching. Structure from the r/Fitness wiki [22, S] and Liftosaur [22, S].
- **Days:** 5-day base, T1 then T2:
  1. Bench, OHP.
  2. Squat, Sumo Deadlift.
  3. OHP, Incline Bench.
  4. Deadlift, Front Squat.
  5. Bench, Close-Grip Bench.
- **Variants:** the 4-day drops day 3. The 6-day adds a Squat/Sumo or Deadlift/Front Squat day.
- **Groups by T1/T2:** Chest, Shoulders; Quads, Back; Shoulders, Chest; Back, Quads; Chest, Triceps.
- **Accessories:** the wiki leaves them to the lifter. Liftosaur's (pulldowns and curls; leg raises and leg extensions; lateral raises and face pulls; ab wheel and chin-ups; pushdowns and hammer curls) would add Back, Biceps and Core.
- **Notch names:** in the §2 table, program-specific. I'd not ship it as a built-in (judgement).
- **Level:** late beginner to intermediate, 6–18 months [22, S].

### 27. Pollack's revised upper/lower
- **Source:** Ben Pollack, EliteFTS, 2 July 2022 [39].
- **Days:**
  - Upper Anterior: chest, side delts, biceps → Chest, Shoulders, Biceps.
  - Lower Posterior: hamstrings, glutes, calves.
  - Upper Posterior: back, rear delts, triceps → Back, Shoulders, Triceps.
  - Quads & Abs: Quads, Core.
- **Level:** Pollack holds that most lifters should use full body or upper/lower until advanced, about a triple-bodyweight squat and deadlift [39].

## 4. Every Category name

**E** = an existing built-in Category. **N** = new. Groups are in Notch's order.

| Name | Groups | Splits | Status |
|---|---|---|---|
| Push | Chest, Shoulders, Triceps | 10, 12, 21, 22 | E. Clashes with two-day "Push" (7, 24): renamed Push & Quads |
| Pull | Back, Biceps | 10, 12, 21, 22 | E. Clashes with two-day "Pull" (7, 24): renamed Pull & Hamstrings. PPL pull days often add face pulls (Shoulders) |
| Legs | Quads, Hamstrings, Glutes, Calves, Core | 10, 12, 14–17, 19, 21, 22 | E |
| Upper | Chest, Back, Shoulders, Biceps, Triceps | 5, 11, 12, 23, 24 | E |
| Lower | Quads, Hamstrings, Glutes, Calves, Core | 5, 11, 12, 23, 24 | E. Deadlifts on lower days are Back |
| Chest & Back | Chest, Back | 14 | E. Arnold added abs |
| Shoulders & Arms | Shoulders, Biceps, Triceps | 14, 17, 22, 23 | E. Also Nippard's "Arms + Delts" |
| Chest | Chest | 15, 17, 19 | E |
| Back | Back | 15, 17, 18, 19 | E |
| Shoulders | Shoulders | 15, 16, 19 | E. StrengthLog's "Shoulders and Abs" adds Core |
| Arms | Biceps, Triceps | 15, 19, 21, 24 | E |
| Chest & Triceps | Chest, Triceps | 16, 20 | E |
| Back & Biceps | Back, Biceps | 16, 20 | E |
| Legs & Shoulders | Shoulders, Quads, Hamstrings, Glutes, Calves, Core | 20 | E |
| Full Body | All ten | 1, 11, 23 | N |
| Full Body A | All ten | 2, 3, 4 | N. Replaces program letters, which clash (2) |
| Full Body B | All ten | 2, 3, 4 | N |
| Full Body C | All ten | 3, 4 | N |
| Full Body D | All ten | 4 | N |
| Upper Power | Chest, Back, Shoulders, Biceps, Triceps | 6, 13 | N. Upper's groups |
| Upper Hypertrophy | Chest, Back, Shoulders, Biceps, Triceps | 6 | N. Upper's groups |
| Lower Power | Quads, Hamstrings, Glutes, Calves, Core | 6, 13 | N. Lower's groups; PHUL's deadlift is Back |
| Lower Hypertrophy | Quads, Hamstrings, Glutes, Calves, Core | 6, 13 | N. Lower's groups |
| Push & Quads | Chest, Shoulders, Triceps, Quads, Calves | 7, 24 | N. Lifters call it "Push": clash |
| Pull & Hamstrings | Back, Shoulders, Biceps, Hamstrings, Glutes, Core | 7, 24 | N. Lifters call it "Pull": clash |
| Torso | Chest, Back, Shoulders, Core | 8 | N. Clashes with ACE's "Torso" (core) |
| Limbs | Biceps, Triceps, Quads, Hamstrings, Glutes, Calves | 8 | N |
| Anterior | Chest, Shoulders, Biceps, Quads, Core | 9 | N |
| Posterior | Back, Shoulders, Triceps, Hamstrings, Glutes, Calves | 9 | N |
| Back & Shoulders | Back, Shoulders | 13 | N |
| Chest & Arms | Chest, Biceps, Triceps | 13 | N |
| Chest & Shoulders | Chest, Shoulders | 18 | N |
| Arms & Abs | Biceps, Triceps, Core | 18 | N |
| Core | Core | 19 | N. ACE calls it "Torso" |
| Press Day | Shoulders, Back, Core | 25 | N |
| Deadlift Day | Back, Shoulders, Core | 25 | N |
| Bench Day | Chest, Back, Core | 25 | N |
| Squat Day | Quads, Shoulders, Core | 25 | N |
| Bench & Press | Chest, Shoulders | 26 | N, program-specific |
| Squat & Sumo | Quads, Back | 26 | N, program-specific |
| Press & Incline | Shoulders, Chest | 26 | N, program-specific |
| Deadlift & Front Squat | Back, Quads | 26 | N, program-specific |
| Bench & Close-Grip | Chest, Triceps | 26 | N, program-specific |
| Upper Anterior | Chest, Shoulders, Biceps | 27 | N |
| Lower Posterior | Hamstrings, Glutes, Calves | 27 | N |
| Upper Posterior | Back, Shoulders, Triceps | 27 | N |
| Quads & Abs | Quads, Core | 27 | N |

**Names not to use:**
- **"Workout A/B"**: the letters clash across programs, and "Workout" is Notch's word for a session.
- **"Volume / Light / Intensity" and "Heavy / Light / Medium"**: they name loads, which Notch doesn't model, and the days' groups are the same.
- **Bare lift names ("Squat")**: they read as Exercises.

## 5. Frequency evidence

**Position stands**
- **ACSM 2009** [1]:
  - Defines total-body, upper/lower and muscle-group split workouts [p. 692].
  - **Strength:** novices "train the entire body 2–3 d·wk⁻¹" (category A). Intermediates 3–4 d·wk⁻¹, "3 d if using a total-body workout, 4 d if using a split routine thereby training each major muscle group twice" (B). Advanced 4–6 d·wk⁻¹ (C) [pp. 693–694].
  - "Similar increases in strength have been observed between upper/lower- and total-body workouts" [p. 693].
  - **Hypertrophy:** the same pattern [p. 695]. Advanced: "Muscle group split routines (one to three muscle groups trained per workout) are common enabling higher volume per muscle group."
- **ACSM 2026** [2], an overview of 137 systematic reviews that updates the 2009 stand:
  - Strength benefited from "≥2 sessions per week".
  - Hypertrophy benefited from ≥10 sets per week.
  - The abstract doesn't compare split and whole-body routines. The full text wasn't reachable.
- **NSCA:**
  - *Essentials of Personal Training*, 2nd ed. [3, P†]: novices 2–3 non-consecutive days of whole-body training. Intermediates 3–4 days, as an upper/lower split. Advanced up to six days, e.g. push, lower, pull.
  - *Essentials of Strength Training and Conditioning*, 4th ed.: 2–3 sessions/week for beginners, 3–4 for intermediates, 4–7 for advanced. Only reached through a CSCS study site [4, S].

**Meta-analyses and trials**
- **Schoenfeld, Ogborn & Krieger 2016** [5], 10 studies:
  - Higher frequency gave ES 0.49 against 0.30 for lower (p = 0.002).
  - "Frequencies of training twice a week promote superior hypertrophic outcomes to once a week." Whether three beats two couldn't be judged.
- **Schoenfeld, Grgic & Krieger 2019** [7], 25 studies: frequency "does not significantly or meaningfully impact muscle hypertrophy when volume is equated". Without equating, higher frequency had a modest edge.
- **Grgic et al. 2018** [8], strength, 22 studies:
  - ES 0.74 (1×), 0.82 (2×), 0.93 (3×), 1.08 (4+×).
  - No effect once volume was equated (p = 0.421). The effect seems to come from volume.
- **Schoenfeld et al. 2015** [6], 20 trained men:
  - Split: each muscle once a week, 2–3 groups per session.
  - Total-body: three times a week.
  - Total-body gained more forearm-flexor thickness. Strength didn't differ.
- **Ramos-Campo et al. 2024** [9], 14 studies, 392 subjects: split versus full body "does not significantly impact either strength gains or muscle hypertrophy when volume is equated".
- **Pedersen et al. 2022** [10], 50 untrained women, volume-matched: full body 2×/week against upper/lower 4×/week showed no differences.

**What this suggests for the built-ins (my reading):**
- Weekly volume per muscle matters more than how it's split.
- Twice a week per muscle is the safe default, and once a week is the weak case when volume isn't matched.
- Full Body (2–3 days), Upper/Lower (4), PPL run twice (6) and PPLUL (5) all reach twice a week.
- A 5-day body-part split reaches once a week. Body-part splits are still what most competitive bodybuilders report using [11].

## 6. Sources

**Position stands, textbooks and studies**
1. American College of Sports Medicine. Progression models in resistance training for healthy adults. *Med Sci Sports Exerc* 41(3):687–708, 2009. doi:10.1249/MSS.0b013e3181915670. Full text read from https://sfu.ca/~ryand/kin343/ACSMresistance.pdf — **P**
2. Currier BS, …, Phillips SM. ACSM Position Stand. Resistance training prescription for muscle function, hypertrophy, and physical performance in healthy adults: an overview of reviews. *Med Sci Sports Exerc* 58(4):851–872, 2026. doi:10.1249/MSS.0000000000003897. Abstract via https://europepmc.org/articles/PMC12965823 — **P**, abstract only
3. NSCA, *Essentials of Personal Training*, 2nd ed., excerpt "Determination of Resistance Training Frequency": https://www.nsca.com/education/articles/kinetic-select/determination-of-resistance-training-frequency/ — **P†**
4. NSCA, *Essentials of Strength Training and Conditioning*, 4th ed., frequency table, via Achievable CSCS: https://app.achievable.me/study/cscs/learn/program-design-for-resistance-training-training-frequency-exercise-order-and-training-load-and-repetitions — **S**
5. Schoenfeld BJ, Ogborn D, Krieger JW. Effects of resistance training frequency on measures of muscle hypertrophy: a systematic review and meta-analysis. *Sports Med* 46(11):1689–1697, 2016. doi:10.1007/s40279-016-0543-8 (PMID 27102172) — abstract
6. Schoenfeld BJ, Ratamess NA, Peterson MD, Contreras B, Tiryaki-Sonmez G. Influence of resistance training frequency on muscular adaptations in well-trained men. *J Strength Cond Res* 29(7):1821–1829, 2015. doi:10.1519/JSC.0000000000000970 (PMID 25932981) — abstract
7. Schoenfeld BJ, Grgic J, Krieger J. How many times per week should a muscle be trained to maximize muscle hypertrophy? *J Sports Sci* 37(11):1286–1295, 2019. doi:10.1080/02640414.2018.1555906 (PMID 30558493) — abstract
8. Grgic J, et al. Effect of resistance training frequency on gains in muscular strength: a systematic review and meta-analysis. *Sports Med* 48(5):1207–1220, 2018. doi:10.1007/s40279-018-0872-x (PMID 29470825) — abstract
9. Ramos-Campo DJ, et al. Efficacy of split versus full-body resistance training on strength and muscle growth: a systematic review with meta-analysis. *J Strength Cond Res* 38(7):1330–1340, 2024. doi:10.1519/JSC.0000000000004774 (PMID 38595233) — abstract
10. Pedersen H, et al. A randomized trial on the efficacy of split-body versus full-body resistance training in non-resistance trained women. *BMC Sports Sci Med Rehabil* 14:87, 2022. doi:10.1186/s13102-022-00481-7 — abstract
11. Hackett DA. Training, supplementation, and pharmacological practices of competitive male bodybuilders across training phases. *J Strength Cond Res* 36(4):963–970, 2022. doi:10.1519/JSC.0000000000003989 (PMID 33651737) — abstract

**Named programs**

12. Rippetoe M., Starting Strength programs: https://startingstrength.com/get-started/programs — **P†**
13. Rippetoe M., "Who Wants to Be a Novice? You Do": https://startingstrength.com/article/who_wants_to_be_a_novice_you_do — **P†**
14. Hadim M., StrongLifts 5×5 Quick Start Guide: https://stronglifts.com/stronglifts-5x5/workout-program/ — **P**
15. Hadim M., Madcow 5×5 workout guide: https://stronglifts.com/madcow-5x5/workout-guide/ — **S**. Madcow's original page was not reached.
16. Wendler J., "Boring But Big: 3-Month Challenge": https://www.jimwendler.com/blogs/jimwendler-com/boring-but-big-3-month-challenge — **P**
17. Wendler J., "5/3/1 for Hardgainers": https://www.jimwendler.com/blogs/jimwendler-com/5-3-1-for-hardgainers — **P**
18. Wendler J., "5/3/1 for Beginners": https://www.jimwendler.com/blogs/jimwendler-com/5-3-1-for-beginners — **P**
19. LeFever C., "GZCL Applications & Adaptations" (GZCLP section), 5 Feb 2016: https://swoleateveryheight.blogspot.com/2016/02 — **P**
20. r/Fitness wiki, GZCLP: https://thefitness.wiki/routines/gzclp/ — **S**
21. Texas Method:
    - Barbell Logic, "The Texas Method Explained": https://barbell-logic.com/the-texas-method-explained/ — **S**
    - Rippetoe & Baker, *Practical Programming for Strength Training* — not reached
22. nSuns 5/3/1 LP:
    - r/Fitness wiki: https://thefitness.wiki/routines/nsuns-lp/ — **S**
    - Liftosaur: https://www.liftosaur.com/programs/nsuns — **S**
23. Greyskull LP (Phrak's variant), Liftosaur: https://www.liftosaur.com/programs/phrakgreyskull — **S**. Sheaffer's book *The Greyskull LP* was not reached.
24. Norton L., "PHAT: Power Hypertrophy Adaptive Training", 30 May 2016: https://biolayne.com/?p=9939 — **P**
25. PHUL:
    - Campbell B., PHUL: https://www.muscleandstrength.com/workouts/phul-workout — refused fetch
    - Liftosaur reproduction: https://www.liftosaur.com/programs/phul — **S**
26. metallicadpa, "A Linear Progression Based PPL Program for Beginners", r/Fitness. Archived copy read at https://thefitness.wiki/reddit-archive/a-linear-progression-based-ppl-program-for-beginners/ (original https://www.reddit.com/r/Fitness/comments/37ylk5/ refused fetch) — **P**
27. Generic Bulking Routine:
    - McDonald L., "A Look at Some Popular Hypertrophy Programs": https://bodyrecomposition.com/muscle-gain/popular-hypertrophy-programs — **P**
    - Deen J.C., "Lyle McDonald's Bulking Routine": https://jcdfitness.com/2009/01/lyle-mcdonalds-bulking-routine/ — **S**
28. Arnold split:
    - Schwarzenegger A., Dobbins B., *The New Encyclopedia of Modern Bodybuilding* — not reached
    - StrengthLog: https://www.strengthlog.com/arnold-split — **S**
    - Liftosaur: https://www.liftosaur.com/programs/arnold-split — **S**
29. Westside Barbell — **P**:
    - Hawk B., "Understanding the Conjugate Method Standard Template", 2022: https://www.westside-barbell.com/blogs/the-blog/understanding-the-standard-template
    - "Powerlifting Training Splits", 2023: https://www.westside-barbell.com/blogs/the-blog/powerlifting-training-splits
30. Thibaudeau C., Sheppard T., *The Overload System for Strength*, excerpt "Training Frequency and Split": https://us.humankinetics.com/blogs/excerpt/training-frequency-and-split — **P**
31. Nippard J., program pages — **P†**, the site rate-limited fetching:
    - https://jeffnippard.com/products/the-ultimate-push-pull-legs-system
    - https://jeffnippard.com/products/the-essentials-program
    - https://jeffnippard.com/products/the-min-max-program
    - https://jeffnippard.com/products/min-max-program-phase-2
    - https://jeffnippard.com/products/the-pure-bodybuilding-program

**General split types (no single owner)**

32. Abelsson A., "The Best Torso/Limbs Split", StrengthLog: https://www.strengthlog.com/torso-limbs-split/ — **S**
33. StrengthLog, "The Best Push Pull Workout Routine for Muscle and Strength": https://www.strengthlog.com/?p=24648 — **S**
34. Abelsson A., "The Best Upper/Lower/Full Body Split", StrengthLog: https://www.strengthlog.com/upper-lower-full-body-split/ — **S**
35. Abelsson A., "StrengthLog's 5 Day Workout Split": https://www.strengthlog.com/strengthlogs-5-day-workout-split/ — **S**
36. Abelsson A., "StrengthLog's 4-Day Bodybuilding Split": https://www.strengthlog.com/strengthlogs-4-day-bodybuilding-split/ — **S**
37. StrengthLog, "The 10 Best Bodybuilding Splits": https://www.strengthlog.com/bodybuilding-split/ — **S**
38. Jefit Team, "Anterior Posterior Split: The Complete Guide", Jan 2026: https://www.jefit.com/blog/anterior-posterior-split-the-complete-guide-to-front-back-training — **S**
39. Pollack B., "The Optimal Bodybuilding Split", EliteFTS, 2 Jul 2022: https://elitefts.com/blogs/training/the-optimal-bodybuilding-split — **P**
40. Cherry H., "Bro Splits: Do They Actually Work?", NASM, 2025: https://www.nasm.org/resource-center/blog/bro-splits — **S**
41. Cherry H., "Upper/Lower Splits Explained", NASM: https://www.nasm.org/resource-center/blog/training/upper-lower-splits-explained — **S**
42. Gagliardi C., Green D.J., "Mastering the Art of the Split Routine", ACE *Certified*, May 2024: https://acefitness.org/continuing-education/certified/may-2024/8630/mastering-the-art-of-the-split-routine — **S**
43. Stefanov P., "4-Day Workout Split: Complete Guide", Hevy: https://www.hevyapp.com/4-day-workout-split-complete-guide/ — **S**
44. r/Fitness wiki, strength training and muscle building routines: https://thefitness.wiki/routines/strength-training-muscle-building/ — **S**, used as a popularity signal
45. Muscle & Strength, "Shaun's 3 Day Muscle Building Split" (https://www.muscleandstrength.com/workouts/shaun--s-3-day-muscle-building-split.html) and "Shaun's 4 Day Muscle Building Split Routine" (https://www.muscleandstrength.com/workouts/shauns-4-day-muscle-building-split-routine.html) — **P†**
46. Exercise With Style, "4-Day Workout Split": https://exercisewithstyle.com/4-day-workout-split/ — **S**, search excerpt only
47. Wikipedia, "Split weight training": https://en.wikipedia.org/wiki/Split_weight_training — **S**
