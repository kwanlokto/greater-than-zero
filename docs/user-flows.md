# User flows

Every screen in Notch has an ID, `S01` to `S47`, and every dialog one from `D01` to `D28`. Use them to name a screen in an issue, a PR or a conversation: "S12's › button" says exactly where.

IDs are permanent. A new screen or dialog takes the next free number, and a removed one's ID is retired, never reused: the retired ones are listed under each table. When a change adds, removes or reconnects a screen or dialog, update this file in the same change.

`src/user-flows.test.ts` checks this file against the app. It fails when a route file has no ID, an ID's file or route is wrong, an ID is listed but not drawn or drawn but not listed, a diagram line isn't written like the others, or a screen navigates somewhere no line (straight, or through dialogs) takes it. It doesn't check going back.

## Screens

| ID | Screen | Route | File |
|---|---|---|---|
| S01 | Splash | (launch) | `src/app/_layout.tsx` |
| S02 | Onboarding: weight unit | `/onboarding`, step 1 | `src/app/onboarding.tsx` |
| S03 | Onboarding: daily targets | `/onboarding`, step 2 | `src/app/onboarding.tsx` |
| S04 | Couldn't open your data | (launch) | `src/app/_layout.tsx` |
| S05 | Today tab | `/` | `src/app/(tabs)/index.tsx` |
| S06 | History tab | `/history` | `src/app/(tabs)/history.tsx` |
| S07 | Food tab | `/food` | `src/app/(tabs)/food.tsx` |
| S08 | Progress tab | `/progress` | `src/app/(tabs)/progress.tsx` |
| S09 | Workout in progress: its Exercises as pages, the current one's next Set | `/workout` | `src/app/workout/index.tsx` |
| S10 | Choose exercise: what to do now in a Workout in progress, or one to superset with, or add to a finished Workout or an Interval block | `/workout/choose-exercise` | `src/app/workout/choose-exercise.tsx` |
| S11 | Past Workout: repeat it, or correct it | `/workout/[id]` | `src/app/workout/[id].tsx` |
| S12 | Day | `/day/[date]` | `src/app/day/[date].tsx` |
| S13 | Meal | `/meals/[id]` | `src/app/meals/[id].tsx` |
| S14 | Add food: choose how | `/meals/choose-food` | `src/app/meals/choose-food.tsx` |
| S15 | Food item: add a one-off, or edit | `/meals/food-item` | `src/app/meals/food-item.tsx` |
| S16 | Portion of a Saved food | `/meals/portion` | `src/app/meals/portion.tsx` |
| S17 | Copy a past Meal | `/meals/choose-past-meal` | `src/app/meals/choose-past-meal.tsx` |
| S18 | Saved foods | `/saved-foods` | `src/app/saved-foods/index.tsx` |
| S19 | New Saved food | `/saved-foods/new` | `src/app/saved-foods/new.tsx` |
| S20 | Saved food | `/saved-foods/[id]` | `src/app/saved-foods/[id].tsx` |
| S21 | All exercises with progress | `/progress/all` | `src/app/progress/all.tsx` |
| S22 | Exercise progress chart | `/progress/[exerciseId]` | `src/app/progress/[exerciseId].tsx` |
| S23 | Weigh-ins | `/weigh-ins` | `src/app/weigh-ins.tsx` |
| S24 | Settings | `/settings` | `src/app/settings.tsx` |
| S25 | Macro targets | `/macro-targets` | `src/app/macro-targets.tsx` |
| S32 | New Split: name your own, or pick a built-in one you don't have | `/splits/new` | `src/app/splits/new.tsx` |
| S33 | Split | `/splits/[id]` | `src/app/splits/[id].tsx` |
| S34 | Choose Category for a Split | `/splits/choose-category` | `src/app/splits/choose-category.tsx` |
| S36 | New exercise: in the library, or straight into a Workout, a Superset or a Category | `/exercises/new` | `src/app/exercises/new.tsx` |
| S37 | Edit exercise: its note, rest and rep range | `/exercises/[id]` | `src/app/exercises/[id].tsx` |
| S38 | Repeat a workout: every kind, or one Category's own | `/workout/repeat` | `src/app/workout/repeat.tsx` |
| S40 | Choose Category for a Workout | `/workout/category` | `src/app/workout/category.tsx` |
| S42 | Built-in split: its Categories by name, in order, to switch on or off | `/splits/built-in` | `src/app/splits/built-in.tsx` |
| S44 | New category: its name and the muscle groups it trains | `/categories/new` | `src/app/categories/new.tsx` |
| S45 | Category's muscle groups, to change | `/categories/muscle-groups` | `src/app/categories/muscle-groups.tsx` |
| S46 | New interval block, or changing one not started | `/workout/interval-block` | `src/app/workout/interval-block.tsx` |
| S47 | Library tab: the lifter's Splits and the built-in ones, and the Exercise library | `/library` | `src/app/(tabs)/library.tsx` |

Retired with Templates: S26 Templates, S27 New Template or Save as template, S28 Template, S29 Choose exercise for a Template, S30 Target.

Retired when Categories stopped being renamed or deleted: S39 Categories.

Retired when the Workout screen's Exercises became pages to swipe between: S41 Workout overview.

Retired when the Library tab took their places: S31 Splits, S35 Exercise library.

Retired when "Start new workout" replaced setting a Category's Exercises: S43 Category's exercises.

A screen opened for a record that's gone (a deleted Meal, Split, Category or Workout) shows that instead of its content, and S12 shows "No such date." for a date that isn't real. These are states of the screen, not screens of their own.

## Dialogs

| ID | Dialog | Shown on | Choices |
|---|---|---|---|
| D01 | Finish workout? | S09, Finish, once a working Set is logged | Finish: the Workout finishes and closes onto S05, or a backfilled one onto its S12. Cancel: stays. It says first how many Exercises have no working Set and Interval blocks not started, which finishing leaves out of the Workout, any warm-ups with them, and that an Interval block under way will end, keeping what was done. |
| D05 | Discard this workout? | S09, Discard, until a working Set is logged; S05, the In progress card's trash icon | Discard: S09 closes onto S05, or a backfilled one onto its S12; on S05 the card goes, and S05 shows what it does with no Workout in progress. Keep it: stays. |
| D06 | Exercise actions (bottom sheet) | S09, S11: an Exercise's ⋮ | Add note, or Edit note once it has one: S37, with the note's box focused. Superset with…, on S09's latest page: S10. Take out of superset, on S09 for an Exercise in one: taken out at once. Progress: S22. Remove exercise: D07, or removed at once with no Sets. |
| D07 | Remove *Exercise* and its *n* sets? | D06, Remove exercise | Remove or Cancel; stays. |
| D08 | Delete this workout? | S11, Delete workout | Delete: back. |
| D09 | Delete *Meal*? | S13, Delete meal | Delete: back. |
| D10 | Remove *food*? | S15, Remove food | Remove: back to S13. |
| D11 | Delete *Saved food*? | S20, Delete | Delete: back. |
| D14 | Delete *Split*? | S33, Delete split | Delete: back. |
| D16 | Hide *Exercise*? | S37, Hide exercise | Hide: back. |
| D17 | Replace all your data? | S24, Import, after a file is picked | Replace: the Backup replaces everything. |
| D18 | Notification permission (Android) | a Workout starts, or the rest timer is switched on during one, while notifications aren't allowed: once a launch, and never with the rest timer off | Allow or Don't allow; the in-app rest timer works either way. Android stops showing it after two declines. |
| D19 | Share sheet (Android) | S24, Export | Save or send the Backup file. |
| D20 | File picker (Android) | S24, Import | Pick a Backup file: D17. |
| D21 | Time picker (Android) | S13, Eaten at | Moves the Meal within its day. |
| D23 | Discard changes? | S33 or S42, going back with changes not saved | Discard: back, nothing saved. Keep editing: stays. |
| D25 | End the block now? | S09, End block, on the page of an Interval block under way | End block: its clock stops for good, keeping what was done, and the page shows what it came to. Keep going: stays, the clock running. |
| D26 | An Exercise in a new interval block (bottom sheet) | S46, an Exercise's ⋮ | Move up or Move down, where it can go: moved a place. Remove: taken out of the block at once, as nothing is saved until Add block or Save. |
| D27 | Name this workout *Category*? | S40, opened from S11: picking a Category, or adding a name you have | Name it: the Workout is in that Category for good, and back to S11. Cancel: stays. It isn't asked for a Workout in progress, which can be changed until it's finished, nor when S44 makes a new one. |

Retired with Templates: D03 Update Template?, D04 Raise the target?, D12 Delete Template?, D13 Remove from Template?

Retired when Finish stopped being offered before a Set is logged: D02 No sets logged yet.

Retired when Categories stopped being renamed or deleted: D22 Delete Category?

Retired when S33 began saving only on Save, so taking a Category out loses nothing: D15 Remove Category from Split?

Retired with S43: D24 Remove this interval block?

Retired when moving on became only the lifter's to do: D28 Stay on *Exercise*?

The dialogs not marked Android are the app's own, drawn over whatever screen is open; tapping outside one, or going back, declines it.

Any command can be refused. A "Couldn't …" alert then says why, and the screen stays as it was.

## How the screens connect

Each diagram covers one area. A screen from another area appears with its ID, and its own diagram carries on from there. "back" returns to the screen underneath.

### Launch and the tabs

```mermaid
flowchart LR
  S01["S01 Splash"] -->|first launch| S02["S02 Onboarding: weight unit"]
  S01 -->|the data can't be updated, or is from a newer app| S04["S04 Couldn't open your data"]
  S01 -->|onboarded| S05
  S01 -->|a Workout was left in progress| S09["S09 Workout in progress"]
  S02 -->|pick lb or kg| S03["S03 Onboarding: daily targets"]
  S03 -->|Save targets, or Skip for now| S05
  subgraph tabs["The tabs: the tab bar moves between them"]
    S05["S05 Today"]
    S47["S47 Library"]
    S06["S06 History"]
    S07["S07 Food"]
    S08["S08 Progress"]
  end
  tabs -->|the Settings button, top right| S24["S24 Settings"]
  tabs -->|the Workout bar, on every tab but Today, while one is in progress| S09
```

Tapping the "Rest over" notification brings the app back where it was. If the app had been closed, it opens on S09.

### Today

```mermaid
flowchart LR
  S05["S05 Today"] -->|Start, on the Next up or Start a workout card, or Empty workout| S09["S09 Workout in progress"]
  S05 -->|Repeat, or the Next up card| S38["S38 Repeat a workout"]
  S05 -->|the In progress card, while a Workout is in progress| S09
  S05 -->|trash icon, on the In progress card| D05{{"D05 Discard this workout?"}}
  S38 -->|tap a Workout, or an earlier one, or Start new workout, opened from Next up| S09
  S05 -->|the Done card, once a Workout is finished today| S11["S11 Past Workout"]
  S05 -->|the Start a workout card, with no Split active: on Splits| S47["S47 Library"]
  S05 -->|the Start a workout card, while the active Split is empty| S33["S33 Split"]
  S05 -->|Meals, or the food card| S07["S07 Food"]
  S05 -->|Set daily targets, when none are set| S25["S25 Macro targets"]
  S05 -->|All weigh-ins| S23["S23 Weigh-ins"]
```

Wherever a Workout is started from a finished one or in a Category, it says about how long it takes, its Usual length, as a range of minutes: first in each S38 card's second line, under S11's Repeat this workout, under S38's Start new workout, and in the Next up card's label. S38 shows each Workout as a card: its name, when it was last done with its Usual length, and its Exercises a line each, a Superset joined with "+" and an Interval block by its format, up to four and then how many more (all of them when opened from Next up). It lists the latest Workout of each kind, and "Show earlier workouts" lists every other finished one on S38 itself. Opened by tapping the Next up card anywhere but Start, it lists only Next up's Category instead, titled with its name: every finished Workout in it, newest first, those with the same Exercises in the same order once, and "Show more" on S38 itself. "Start new workout" above them starts an empty Workout in the Category, as Empty workout on S05 does but in it, so it counts toward the active Split; under it, how long the Category's Workouts take. A Workout started on S38, either way, takes S38's place, as from "Repeat a workout", so hiding it lands on S05. Once a Workout is finished today, the Done card for the latest takes the Start section's place, and "Start another" brings the Start section back on S05 itself, until a Workout starts. The lifter's Splits are in the Library (S47), not on Today. While a Split with Categories is active, the Start section is titled with its name; the Split's order isn't on Today, which hasn't the room, but on S47's Splits. The note under the Done card says "Next up in *Split*: *Category*". With no Split active, or an empty one, the section is "Today's workout" and a Start a workout card takes Next up's place: it says why nothing is next up, its Start starts an empty Workout, and the card opens S47 on its Splits, or S33 for the empty Split that's switched on. While a Workout is in progress, none of it shows. The Next up, Start a workout, In progress and Done cards are one card in four states, the same shape and height, slate, slate, blue and green. Today's Weigh-in is entered on S05 itself.

### Working out

```mermaid
flowchart LR
  S09["S09 Workout in progress"] -->|Do another first, or on the end page or with none yet Add exercise| S10["S10 Choose exercise"]
  S09 -->|swipe to an Exercise reached, or to the end page once reached| S09
  S09 -->|Next exercise, or Next on the last: the next Exercise, or the end page| S09
  S09 -->|an Exercise's ⋮| D06{{"D06 Exercise actions"}}
  S09 -->|an Exercise's name| S37["S37 Edit exercise"]
  D06 -->|Add note or Edit note| S37
  S09 -->|the Ready to go heavier chip| S37
  D06 -->|Progress| S22["S22 Exercise progress"]
  D06 -->|Remove exercise, with Sets| D07{{"D07 Remove and its sets?"}}
  D06 -->|Superset with…, on the latest page| S10
  S10 -->|pick an Exercise: done now, or put in the Superset| S09
  S10 -->|New exercise, or after a search that found nothing| S36["S36 New exercise"]
  S36 -->|Add exercise: added, or put in the Superset| S09
  S09 -->|its title, unless it started in a Category| S40["S40 Choose Category"]
  S40 -->|pick one, add a name you have, or No category when it's in one| S09
  S40 -->|Add, a name you don't have| S44["S44 New category"]
  S44 -->|Create category: past S40| S09
  S40 -->|a Category's ✎| S45["S45 Category's muscle groups"]
  S09 -->|Finish, once a working Set is logged| D01{{"D01 Finish workout?"}}
  S09 -->|Discard, until a working Set is logged| D05{{"D05 Discard this workout?"}}
  D01 -->|Finish| S05["S05 Today"]
  D05 -->|Discard| S05
  D01 -.->|a backfill| S12["S12 Day"]
  D05 -.->|a backfill| S12
  S09 -->|⌄ hide| back(["back"])
  S09 -.->|a Workout starts while notifications aren't allowed| D18{{"D18 Notification permission"}}
  S10 -->|Interval block, opened from S09| S46["S46 New interval block"]
  S46 -->|Add exercise| S10
  S10 -->|pick an Exercise: added to the block| S46
  S46 -->|Add block: past S10| S09
  S09 -->|Change, on a block's page before Start| S46
  S09 -->|End block, on a block's page while it runs| D25{{"D25 End the block now?"}}
  S46 -->|an Exercise's ⋮| D26{{"D26 An Exercise in the block"}}
```

S09 opens from S01, S05, S11, S12, S38 and the Workout bar on any tab but S05. There, while a Workout is in progress, the In progress card takes Next up's place, or the Done card's, and opens it, or discards it after D05 from its trash icon, staying on S05; Repeat and Empty workout go, as does Start another. Hiding it goes "back" to where it was opened, or to S05 after S38 or S11: the Workout takes S38's place, and a repeat from S11 closes the screens under it before it opens. Finishing or discarding it closes everything above the tabs and shows S05. A backfilled Workout goes to the S12 it was added to instead, opening it if it isn't underneath. The header's button is Discard until a working Set is logged, or an Interval block started, and Finish after, the two alike but for their colour; from then on the Workout is discarded only from the In progress card's trash icon on S05. In the header under the title, and first on the In progress card's line and the Workout bar's, the time since the Workout started counts up, as m:ss and then h:mm:ss; a backfilled Workout has none, as its times are only when it was typed in. A backfilled one's title says its day too: "Workout for 10 Sep", or "Push for 10 Sep" in a Category.

S09 shows one page at a time: an Exercise, or a Superset, whose Exercises are done in turn. On a page only the current Exercise takes Sets. Of that Exercise it shows the next Set: the first planned one, or a new one when none is planned. A repeat plans a warm-up if the Exercise had one in the Workout it repeats, at the heaviest it's ever been warmed up at, then as many working Sets as that had, all at the heaviest weight it's ever been done at for 6 reps or more. There's no skipping a planned working Set: Next exercise ends the Exercise with the rest unlogged, and going back to it shows them still planned. Once none is planned it offers a new one, for a Set more, and says the plan is done if a planned working Set was logged. The Sets logged fold behind their count, which opens them to correct, a drop under its Set.

The Last time line above the next Set shows the one it matches from when the Exercise was last done, in the accent, and a tap on it fills in the next Set's weight and reps from it, for the lifter to change or log. For a warm-up, or a Set past those there were last time, the line only says when that was.

Beside the next Set's heading is one button. Until the Exercise has a Set it's Warm-up, which makes the next Set its one warm-up, ahead of any planned: at the heaviest it's ever been warmed up at, or if it never has at half the weight it works up to for 10 reps. With the warm-up logged the place is empty until a working Set of a weighted Exercise is logged, in a Superset any of its Exercises'. Then it's Drop set, which stops the rest and makes the next Set a drop of it, 20% lighter, and is offered again once that's logged. Until it's logged, a warm-up or a drop stays the next Set, through leaving S09 or closing Notch, unless Cancel warm-up or Cancel drop, there in the button's place, ends it or another Exercise is current; Cancel drop starts the rest its Set held back. A planned Set it goes ahead of keeps what's typed in its boxes. A planned warm-up or drop has the same button, which drops it from the plan, a drop with any planned after it.

A swipe right goes back to any page reached, and a swipe left goes forward as far as the latest, then the end page once it's been reached; past those a swipe springs back. A Superset's page has a chip for each of its Exercises above the card of the one due, which a Set logged passes on to the next in turn; tapping a chip makes that one due instead. Only the latest page has Next exercise, which names where it goes ("Next exercise: Cable Fly", "Next: Superset", "Next: Tabata"), takes a working Set of each of its Exercises first, as a warm-up isn't enough, and brings up the next page with an Exercise still to do in the Workout's order; with none it reads just Next and brings up the end page. Nothing moves on by itself: once the plan is done the page stays, for a Set more, until Next exercise is pressed. Every change of page slides. A stepper at the top has a segment for each page and says where the lifter is, e.g. "3 of 6", and on the latest page Do another first sits at its end until a working Set is logged on that page, for any of its Exercises: what's picked on S10 is done now and the page put off comes next, with any warm-up it has. From then on Next exercise is the way on, and the next page offers it again. For TalkBack and Switch Access its line is adjustable, turning the page up or down as a swipe would. The ⋮ of an Exercise on the latest page offers Superset with…, which opens S10 to choose one to do in turn with it; the ⋮ of an Exercise in a Superset offers Take out of superset, which gives it its own page after the Superset. The end page says "That's every exercise" and offers Finish workout and Add exercise. Removing the Exercise on screen brings up the next one, or the end page, or with none left "No exercises yet". S09 reopens on the Exercise it showed when it was hidden. S10 opened from S09 lists the Workout's own Exercises still to do above the library: picking one of those does it now and picking from the library adds it, either way at the place reached. A search there that finds the current Exercise lists it under Doing now, marked Current, rather than leaving it out. S10 opened by Superset with… lists the same, less the Superset's own: picking one still to do moves it into the Superset, and picking from the library or making one on S36 adds it there. S10 opened for a Workout in a Category, from S09 or S11, starts narrowed to the Category's muscle groups, with All exercises one chip away; a search that finds Exercises only in the other groups names them last, under In other muscle groups, in a row that shows them all, and offers S36 only when it finds nothing anywhere. S36 opened from a list narrowed to one muscle group starts with it picked. The dotted line to D18 is a question that comes up on its own. Nothing is asked after a Workout finishes.

On S10 an Exercise done before shows what it was done at, whatever S10 was opened for: "Best 80 kg × 8", its heaviest for 6 reps or more or, never done for 6, for any, then "Last 75 kg × 8, 22 Dec", the heaviest of the latest finished Workout it was done in, up to today even when it's being added to an earlier Workout. Both are in the display unit, and leave out warm-ups, drops and the Workout in progress. One never done shows its muscle group and how it's tracked instead, as every Exercise does on S47.

An Interval block (HIIT, Tabata, EMOM or AMRAP) is a page of its own among the Exercises, from the Interval block row at the top of S10 opened from S09. S46 picks the format from a segmented button, its numbers two to a line, starting from a common one of each, and lists the block's Exercises in order in one card, added through S10 there, each with its weight when it's weighted and its target reps for EMOM and AMRAP, and a ⋮ to move it or take it out (D26). Add block puts it in at the place reached, as an added Exercise goes in, and closes S10 too; until it's started, its page offers Change, which opens S46 on it to Save, Remove block, and Do another first. Start counts down 10 seconds, then the clock runs by itself through work and rest, with a beep and a buzz at each change, beeps at the last three seconds, the screen kept awake, and one notification when it's over unless its page is on screen. While it runs the page shows the countdown under GET READY, WORK, REST or PAUSED, the Exercise now and next, how far in it is, an AMRAP's Round done or an EMOM minute's reps, Pause or Resume, Skip (not in an AMRAP), the block's Exercises in turn with their weights and targets, and End block, which asks D25 first; swiping to another page is held off until it's paused or over, as a line under End block says when there's another page to go to. Once it's over the page shows what it came to, with an AMRAP's rounds and last-round reps, each EMOM minute's reps, or a HIIT's or Tabata's reps by Exercise to fill in, and Next exercise. Finishing the Workout ends a block still running, and leaves out one never started.

### History

```mermaid
flowchart TD
  S06["S06 History"] -->|tap a day| S12["S12 Day"]
  S12 -->|‹ or ›: the day before or after| S12
  S12 -->|tap a Workout| S11["S11 Past Workout"]
  S12 -->|tap a Meal| S13["S13 Meal"]
  S12 -->|Add workout, on a past day| S09["S09 Workout in progress"]
  S12 -->|Go to the workout in progress| S09
  S11 -->|Add exercise| S10["S10 Choose exercise"]
  S11 -->|an Exercise's ⋮| D06{{"D06 Exercise actions"}}
  S10 -->|pick an Exercise| S11
  S11 -->|Repeat this workout: opens over S05| S09
  S11 -->|Go to the workout in progress| S09
  S11 -->|its title, while it's in no Category| S40["S40 Choose Category"]
  S40 -->|pick one, or add a name you have| D27{{"D27 Name this workout?"}}
  D27 -->|Name it| S11
  S40 -->|Add, a name you don't have| S44["S44 New category"]
  S44 -->|Create category: past S40| S11
  S40 -->|a Category's ✎| S45["S45 Category's muscle groups"]
  S11 -->|Delete workout| D08{{"D08 Delete this workout?"}}
  D08 -->|Delete| S12
```

S11 and S12 show each Exercise as its name and a line per weight, Sets in a row at one weight sharing it ("65 kg × 8, 8"), a warm-up muted and tagged, a drop under its Set; a Superset's Exercises together under a "Superset" heading, all in one card with dividers. On S11 an Exercise opens, one at a time, by a tap on it, to correct its Sets as S09's card does or to add one, and Done closes it again; one with no Set stays open. A Warm-up chip marks the Set being added as the Exercise's warm-up, which goes ahead of the others, and is greyed once it has one. Only its first Set can be corrected to one, there or on S09, and only without drops; a warm-up corrected to a working Set goes where it was logged. D06 on S11 offers neither Superset with… nor Take out of superset: a finished Workout keeps its Supersets as they were done. S11 also opens from S05's Done card, and a deleted Workout goes back to where it was opened: S12 or S05. S10 opened from S11 offers S36 as it does from S09, and S36 then returns to S11. D06 opens S37 and S22 from S11 as it does from S09, an Exercise's name opens S37 there too, and "back" from either returns to the Workout it was opened from. The "Ready to go heavier" chip only shows in a Workout in progress. Finishing leaves out of a Workout every Exercise with no working Set, any warm-up with it, so it shows on neither S11 nor S12. One added on S11 afterwards shows "Skipped" until a Set is logged for it, and stays until removed.

### Meals

```mermaid
flowchart TD
  S07["S07 Food"] -->|Add meal: creates one| S13["S13 Meal"]
  S07 -->|tap a Meal| S13
  S07 -->|Copy a meal| S17["S17 Copy a past Meal"]
  S17 -->|pick a Meal: copied into today| S07
  S13 -->|Add food| S14["S14 Add food"]
  S13 -->|tap a food| S15["S15 Food item"]
  S13 -->|Copy to today: opens the copy| S13
  S13 -->|Eaten at| D21{{"D21 Time picker"}}
  S13 -->|Delete meal| D09{{"D09 Delete Meal?"}}
  D09 -->|Delete| back(["back"])
  S14 -->|One-off food| S15
  S14 -->|pick a Saved food| S16["S16 Portion"]
  S14 -->|New saved food| S19["S19 New Saved food"]
  S19 -->|Save food| S16
  S16 -->|Add to meal| S13
  S15 -->|Save, or Add food| S13
  S15 -->|Remove food| D10{{"D10 Remove food?"}}
  D10 -->|Remove| S13
```

S14 gives way to the screen picked from it, so S15, S16 and S19 return straight to S13. A deleted Meal goes back to where it was opened: S07 or S12.

### Saved foods

```mermaid
flowchart LR
  S07["S07 Food"] -->|Saved foods| S18["S18 Saved foods"]
  S24["S24 Settings"] -->|Saved foods| S18
  S18 -->|New saved food| S19["S19 New Saved food"]
  S19 -->|Save food| S18
  S18 -->|tap a food| S20["S20 Saved food"]
  S20 -->|Save| S18
  S20 -->|Delete| D11{{"D11 Delete Saved food?"}}
  D11 -->|Delete| S18
```

S19 opened from S14, while adding to a Meal, goes on to S16 for the amount instead of back to S18.

### Progress

```mermaid
flowchart LR
  S08["S08 Progress"] -->|tap an Exercise| S22["S22 Exercise progress"]
  S08 -->|All n, beside the exercises| S21["S21 All exercises"]
  S21 -->|tap an Exercise| S22
  S08 -->|All weigh-ins| S23["S23 Weigh-ins"]
  S08 -->|Go to Today, before any Workout| S05["S05 Today"]
```

### Settings

```mermaid
flowchart LR
  S24["S24 Settings"] -->|Macro targets| S25["S25 Macro targets"]
  S25 -->|Save targets| S24
  S24 -->|Saved foods| S18["S18 Saved foods"]
  S24 -->|Export| D19{{"D19 Share sheet"}}
  S24 -->|Import| D20{{"D20 File picker"}}
  D20 -->|pick a Backup| D17{{"D17 Replace all your data?"}}
```

S25 returns to whichever screen opened it: S05 or S24. Changing the weight unit and switching the rest timer on or off happen on S24 itself.

### The Library

```mermaid
flowchart LR
  S47["S47 Library"] -->|New split, on Splits| S32["S32 New Split"]
  S47 -->|tap one of your Splits, active or not| S33["S33 Split"]
  S47 -->|tap a built-in Split, active or not| S42["S42 Built-in split"]
  S47 -->|New exercise, on Exercises| S36["S36 New exercise"]
  S47 -->|tap an Exercise| S37["S37 Edit exercise"]
  S36 -->|Add exercise| S47
  S37 -->|Save| S47
  S37 -->|Hide exercise| D16{{"D16 Hide Exercise?"}}
  D16 -->|Hide| S47
```

S47 has two tabs across its top, Splits and Exercises, tapped to switch. It opens on Splits, and after that on the tab last chosen while the app is open; S05's Start a workout card always opens it on Splits. Splits puts the active Split first, under "Active split", highlighted, with a line saying it decides what's next up on Today: the lifter's own, opening S33, or a built-in one, opening S42. With none active, the section says so and how to switch one on. The lifter's other Splits follow under "Your splits", each with its Categories in order, every one theirs to change and delete on S33, whether they named it or "Use this split" made it before built-in Splits were switched on as they are; with none, a line says Splits they make show there. Under "Built-in splits" come the other built-in Splits they have no Split of the name of, each opening S42; the section goes when there are none. The active Split isn't listed twice. Exercises is the Exercise library, the lifter's own under "Custom exercises" first, left out until they've made one, then Notch's under "Built-in exercises", each in alphabetical order; the search box and the muscle-group chips narrow both, and a section they leave empty goes. A built-in Exercise's note, rest length and rep range change on S37 itself; a custom one's name and muscle group too, and only a custom one can be hidden. S36 opened from S10, while choosing an Exercise for a Workout, puts the new one in that Workout and returns there instead of to S47. If the new Exercise is made but can't be put in the Workout, S36 closes onto S10 after the alert, where it's now listed to pick. S37 opened from a Workout, by an Exercise's name, D06 or the "Ready to go heavier" chip, returns to that Workout on Save and after D16's Hide, instead of to S47.

### Categories and Splits

```mermaid
flowchart TD
  S32["S32 New Split"] -->|Create split: active when no other is| S33["S33 Split"]
  S42["S42 Built-in split"] -->|Save: switched on or off| S47["S47 Library"]
  S42 -->|back, with the switch changed and not saved| D23{{"D23 Discard changes?"}}
  S33 -->|Add category| S34["S34 Choose Category"]
  S34 -->|pick Categories, or add names you have, then Done| S33
  S34 -->|Add, a name you don't have| S44["S44 New category"]
  S44 -->|Create category: added| S34
  S33 -->|tap a Category| S45["S45 Category's muscle groups"]
  S33 -->|Save: saved| S47["S47 Library"]
  S33 -->|back, with changes not saved| D23{{"D23 Discard changes?"}}
  D23 -->|Discard| S47
  S33 -->|Delete split| D14{{"D14 Delete Split?"}}
  D14 -->|Delete| S47
```

A Category is made where it's used, and is never renamed or deleted. It's a Workout's name, and S40 opens from the title of S09 or S11 only while that can change: until it's finished for a Workout started in no Category, and once for one finished in none, after D27. The title has a tag then, and is plain text otherwise: on a Workout started from Next up, from Start new workout or as a repeat of one in a Category, and on any finished one in a Category. S40 has No category, to take the Workout out of its Category again, only when it's in one. A name typed on S40 or S34 that the lifter has, whatever its capitals, takes that Category; any other opens S44, for the muscle groups it trains, at least one, picked already when the name is a built-in Category's. S44 from S40 puts the Workout in the new Category and returns to the Workout, past S40; from S34 it adds it to the Split being edited, to be made when the Split is saved, and returns to S34, open for more. S44 refuses a name in use. On S33, renaming the Split, switching it on, and adding, moving and taking out Categories, on S33 itself and through S34 and S44, wait until Save, which writes them all at once and goes back; going back without it asks D23 first, when there's something to lose. Taking a Category out doesn't ask, as nothing is lost until Save. Deleting the Split and S45's muscle groups aren't part of it, and are saved at once. A built-in Split is used as it is, never copied: S42's Active switch is all of it that changes, and waits for Save, which switches it on, in place of any other Split, or off, leaving none, and goes back to S47; going back with the switch changed asks D23 first. Its name, its Categories and their order are Notch's, and its Categories are the lifter's of those names, which every phone has. A Split named on S32 is active at once when none is, the lifter's or built-in. A name is one Split, whatever its capitals, built-in ones included: S32, and S33 on Save, refuse a name another Split has or a built-in Split has, though a Split "Use this split" made before keeps its name, and S47 lists only the built-in Splits the lifter has no Split of the name of. S32 asks only for a name: the built-in Splits are on S47. Should S42 be reached for one they have anyway, its switch is theirs, as they left it. S34 stays open while Categories are added, each leaving its list, until Done. A Category's row on S33, S34, S40 and S42 shows its muscle groups under its name; S42's are the lifter's Categories it runs, under their name with its capitals, and open nothing. On S33 the row has buttons to move it and take it out, and opens S45 to change its muscle groups, once the Category is made; S40's ✎ opens S45 too, which is how a Category in no Split is reached, from a Workout whose Category can change. S45 saves each tap and keeps at least one. S33 takes the place of S32, so "back" from S33 returns to S47.
