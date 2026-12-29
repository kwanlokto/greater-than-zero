# A Workout in progress goes one Exercise at a time, and moving on closes the one left

A Workout in progress shows only its current Exercise, and only that one takes a Set. Ending it, Skip before a Set or Done after, brings up the next Exercise still to do in the Workout's order, or the lifter does another first. Once a Set is logged for the Exercise after it, the one left is closed: its Sets can still be corrected, but none added. The Workout keeps its order, whatever order the Exercises were done in. A lifter repeating a Workout was shown every Exercise at once when only one mattered, and could add Sets to an Exercise long after moving on from it (#56).

## Considered Options

- **Show one Exercise, but let any of them take a Set at any time.** Rejected: the lifter asked that starting the next Exercise ends the last one, and the core holds that wherever a Set is logged from.
- **Close the Exercise left as soon as the lifter taps across.** Rejected: a tap is easy to make by mistake, and it's the first Set on the next one that shows the lifter has moved on. A done Exercise stays open through any left since with no Set.
- **Keep the order the Exercises were done in, so the next repeat follows the day.** Rejected: one taken bench would reorder next week's Workout. Changing the order on purpose is #50.

## Consequences

- Supersets and circuits, alternating two Exercises Set by Set, don't fit: each switch closes the Exercise left, so it's chosen again every round and joins as another entry.
- A skipped Exercise stays in the Workout, so the next repeat brings it, planned from the last Workout it was done in. That changes ADR 0001's rule that planned Sets come from the Workout repeated, for skipped Exercises only.
- A finished Workout takes Sets for any Exercise, as before: History is for putting things right.
- The Workout stores which Exercise is current and which was left. Data a phone opens with this version stops an older version at launch, as the check from #54 intends.

## Amendment: the plan running out moved on (#63), then stopped

#63 had logging or skipping the current Exercise's last planned Set end it, as Done would, and bring up the next Exercise by itself. The lifter had asked to be shown only what's next, the next Set or, once an Exercise is complete, the next Exercise. Using it, though, they wanted a Set more after the plan without going back for it. So the Exercise now stays current once its plan is done: the card says every planned Set is done, offers the row for a Set more, and Done moves on. The app again never moves on by itself. One Set at a time stays.

- **Keep moving on by itself, and offer "Add a set to …" on the next Exercise.** Rejected by the lifter: the Set more belongs on the Exercise it's for.
- **Ask before moving on.** Rejected: a dialog between every two Exercises.

Consequences:

- Every Exercise ends with a tap on Done (or Skip), as it did before #63.
- "Back to …" goes back to being for undoing a move the lifter made.

## Amendment: swiping between the Exercises reached (#78, 2026-12-10)

The Exercises of a Workout in progress are now pages the lifter swipes between. Any Exercise up to the latest one reached can be made current again, to log a Set or correct one there, so none is closed. Only the latest has Done, which takes a Set first and is the one way past it. Skip and "Back to …" go, and so does the Workout overview, which was there to see and correct the other Exercises. A stepper at the top shows how far in the lifter is.

- **The Workout's order follows what was done.** An Exercise done ahead of its place, or added, moves to the place reached, so the pages run in the order the lifter did them and the next repeat follows the day. This reverses the third option above, which the lifter accepted.
- **The plan becoming done moves on again**, about a second after the latest Exercise's last planned Set is logged or skipped, once a Set from the plan is logged. This reverses the amendment above. A Set more is a swipe back away, and the move is called off by a swipe during that second. Nothing moves on by itself for an Exercise with nothing planned, for a Set more, or on an earlier Exercise swiped back to.
- **Buttons to go forward and back**, or TalkBack's previous and next actions. Rejected by the lifter: Done is the only button forward, and a swipe the way back.
- **Swiping forward onto Exercises not reached yet.** Rejected by the lifter: every Exercise passed has a Set.

Consequences:

- Alternating two Exercises Set by Set works by swiping between them once both are reached, though nothing pairs them as a superset.
- With no Skip, a Workout in progress marks nothing skipped: an Exercise with no Set is to do. `is_skipped` is no longer written or read, and the column stays.
- The Workout stores its latest Exercise in place of the one left. A Workout in progress at the update has its current Exercise as its latest, and one with none current opens on the end page.

## Amendment: finishing leaves out Exercises with no Set (2026-12-10)

The lifter asked that Exercises with no Set logged not be part of the Workout. Finishing a Workout now removes every Exercise with no Set, as removing one by hand does, and a migration removed those already in finished Workouts. This reverses the consequence above that a skipped Exercise stays in the Workout so the next repeat brings it: a repeat now brings only what was done, and an Exercise not reached once is added back from the library. Finish workout? says first how many will be left out.

- **Keep them, but hide them from History.** Rejected: the repeat would still bring back what the lifter left out, which is what they didn't want.
- **Also remove one added to a finished Workout from History while it has no Set.** Rejected: it would vanish before a Set could be logged for it. It stays until a Set is logged or it's removed, and a repeat plans it from the last Workout it was done in, as before.

Consequences:

- While a Workout is in progress nothing changes: an Exercise with no Set is to do, and can be done after all, until Finish.
- "Skipped" shows in History only for an Exercise added there with no Set yet.

## Amendment: Supersets, one page for several Exercises (#79, 2026-12-10)

The #78 consequence above says nothing puts Exercises together as a superset. Supersets now do. A Superset's Exercises are done in turn, one Set of each, round after round, and the Workout screen shows them as one page with one step on the stepper. "One Exercise at a time" still holds for logging: a page shows one card, the Exercise due, and only it takes Sets. A Set logged passes the turn on by itself, and a chip for each Exercise goes out of turn.

- **The page, not the Exercise, is what's reached.** Reaching a Superset reaches all of it, and Done on its page ends all of it. Done waits for a Set of each of its Exercises, as it waits for one Set of an Exercise on its own: every Exercise passed has a Set.
- **The plan becoming done moves on by itself** only once every one of the Superset's Exercises has its plan done. One with nothing planned keeps the page from moving on by itself, as an Exercise on its own with nothing planned does.
- **Rest only after a round.** The turn moving forward within a round starts no rest; the round's last Set starts the longest rest of its Exercises.
- **Swiping between a Superset's Exercises.** Rejected: the swipe stays for going between pages, and a chip is one tap to any of them.

Consequences:

- The stepper counts pages: its line reads "3 of 6" rather than "Exercise 3 of 6", as a page may be a Superset.
- Superset with… is offered on the latest page only, like Switch exercise, and an Exercise with Sets can't join a Superset, so what's done stays where it was done.

## Amendment: Interval blocks, a page run by a clock (#80, 2026-12-12)

An Interval block (HIIT, Tabata, EMOM or AMRAP) is Exercises done against a clock rather than as Sets. It is a page of its own, its Exercises together as a Superset's are, and one step on the stepper. Its Exercises take no Sets: what's done is the block's, so two rules above give way on its page.

- **Done waits for the block, not for a Set.** Done is offered once the block is over, its time up or ended, and a block started counts as done at Finish as a Set does. One never started is left out, as an Exercise with no Set is.
- **The swipe is held while the clock runs.** The #78 amendment makes the swipe the way back; on a block's page it waits until the block is paused or over, so a stray swipe mid-interval can't take the lifter off the countdown.
- **Switch exercise is offered on a block's page only before Start.** Once started, Done is the way on.
- **A block in the Superset's place.** Rejected: a Superset's Exercises are done one Set at a time by the lifter's pace; a block's are paced by its clock, and its reps never become Sets.

Consequences:

- An Exercise in a block is current on its page, so the read stays "one Exercise at a time", but no Set can be logged for it.
- Block reps stay out of Last time, "Ready to go heavier" and Progress, which read Sets.

## Amendment: no Skip set (#92, 2026-12-20)

The next planned Set had Skip set, which dropped it for good. The lifter found it of no use: when they're done with an Exercise they tap Done. So Skip set is gone, and Done is the way to end an Exercise, whatever is left of its plan.

- **Planned Sets left at Done stay planned.** Going back to the Exercise shows the next one ready to log. Finishing drops them, as it always has, so the next repeat brings only what was logged.
- **A planned drop has Cancel drop,** the ✕ a drop started with Drop set already had. It drops the planned drop and the drops planned after it, starts the rest the Set before it held back unless another Exercise's Set has been logged since, and in a Superset passes the turn on.
- **A planned warm-up has nothing.** It's logged, or Done ends the Exercise once it has a Set.

Consequences:

- The plan becomes done only by logging, or by cancelling a planned drop at its end, which moves on by itself as logging the last planned Set does.

## Amendment: Switch exercise only before a Set (#94, 2026-12-24)

Switch exercise is offered on the latest page only until something is done there: a Set of any of its Exercises, a warm-up included, as a block's page already had it only until Start. Switching after a Set did what Done does, ending the Exercise with the Sets it had, and the lifter didn't want a way off a page they'd started besides Done.

- It's hidden, not disabled, and the stepper's line keeps its height, so nothing moves when it goes.
- Sets on other pages don't count: the next page offers it again until a Set is logged there.

## Amendment: Done reads "Next exercise", and Discard goes once a Set is logged (2026-12-24)

Done said "Done · next: Cable Fly". It now says what it does: "Next exercise: Cable Fly", with a forward arrow, or "Next: Superset" and "Next: Tabata" for a page that isn't a single Exercise. On the last page still to do, where it goes to the end, it stays "Done" with its tick. What it does, when it can be pressed and moving on by itself are unchanged, and the amendments above and the code go on calling it Done.

Once a Set was logged, each page also had "Discard workout" at its foot, as Finish takes Discard's place in the bar. The lifter wanted it gone from under the button they press after every Exercise.

- **A Workout with a Set is discarded only from Today,** by the In progress card's trash icon. Until a Set is logged the Workout screen's bar still has Discard.
- **Discard and Finish share one place in the bar,** both small and as wide as each other, so it doesn't move as the first Set is logged. Finish is tonal. Discard was too, in the error container, until the lifter found it too harsh later the same day: it's red text with no fill now, as Delete workout and every other button that loses something is.

## Amendment: Switch exercise is "Do another first" (2026-12-24)

"Switch exercise" read as replacing the Exercise on screen, and its ⇄ icon said the same, but nothing is replaced: what's picked on S10 is done now and the page on screen comes next. The button now says that, "Do another first", with Material's move_down icon, an item moved down a list. Its name for TalkBack and Voice Access is the words it shows, and its hint names what's put off: "Picks an exercise to do now, with Bench Press after it", "… with this superset after it", "… with this Tabata after it". Where and when it's offered, and what it does, are unchanged, and the amendments above call it Switch exercise.

- "Next" stays Done's, which reads "Next exercise: …", and "Skip" stays retired (#78, #92), so the name uses neither.
- It's two pixels wider than "Switch exercise" on a 360-wide phone, so the stepper's line fits it as it did.

## Amendment: the plan becoming done asks before moving on (2026-12-24)

The lifter asked that the app not move on by itself once an Exercise's planned Sets are done, but ask whether they'd like to stay. So where #78 moved on after a second, the Workout screen now asks "Stay on Bench Press?" and counts down 10 seconds. Next exercise, or no answer by then, moves on as Done does, from the last page to the end; it never finishes the Workout. Stay leaves the lifter on the page for a Set more.

This takes up an option rejected in the #63 amendment above, a dialog between every two Exercises. It differs in needing no answer: a lifter who has put the phone down is moved on all the same.

- **When it asks is when the app moved on by itself:** the moment the latest page's plan becomes done, once for a Superset, and never for an Exercise with nothing planned, for an Interval block or on a page swiped back to. Only a repeat has planned Sets, so a Workout started empty never asks.
- **It asks once.** After Stay, a Set more doesn't bring it back: Next exercise is the way on.
- **Tapping outside it, or Android's Back, stays.** Moving on takes the button or the count.
- **A Drop set button on it.** Rejected: Stay, then Drop set, keeps it to one question with two answers.
- **A setting for how long it counts, a sound or a buzz.** Rejected: 10 seconds suits everyone but those who need longer. It lasts as long as Android's own "Time to take action" where the phone is set to more than 10 seconds, and with TalkBack on it doesn't count but waits for an answer.

Consequences:

- The count is on the clock's time, as a rest is: with the phone locked it runs out, and the lifter comes back to the next Exercise. Should Android close Notch meanwhile, the Workout opens on the Exercise it was on and doesn't ask.
- The rest that the last Set started keeps counting behind it, and its ±15 s wait until it closes.
- It comes up by itself, just after a tap on Log, where the second of a double tap would dismiss it unread. So no dialog of the app's takes an answer for as long as Android waits for a second tap, 0.3 seconds, nor does the page a dialog was over once it closes, nor Drop set just after a Set.
- Coming up by itself, it gives way: with anything else asked or told as it comes up, as when Finish was pressed just before, it isn't asked and the lifter stays.
- A finger on it holds the count at its end until it lifts, so pressing Stay at the last moment stays.

## Amendment: only the lifter moves on (2026-12-25)

The question above, "Stay on Bench Press?" with its count of 10 seconds, is gone the day after it came. The lifter wants moving on to be a press of their own, with no countdown. So the Workout stays on an Exercise once its plan is done, as it did after #63 was stopped, until they press Next exercise. "All planned sets done" and the button turning from outlined to filled say it's time.

- **The question without its count.** Rejected: it would be one more tap between every two Exercises, for what the button already does.
- **The button never says "Done".** On the last page still to do it reads just "Next", with the arrow it has on every other page in place of the tick, and goes to the end as before. It still names the next Exercise on the others. The amendments above, the code and the glossary go on calling it Done.
- **What still changes by itself is within a page.** A Superset passes to its next Exercise after each Set, and an Interval block's clock runs through its own.
- **What the question brought for double taps stays,** as any dialog can be tapped twice. None takes an answer for its first 0.3 seconds, the page under one takes no tap for as long after it closes, and Drop set takes none that soon after a Set.

## Amendment: Warm-up works like Drop set (2026-12-27)

A warm-up was marked by a chip under a new Set's boxes, and while Sets are planned there's no new Set to mark. So a repeat had no way to add one: the lifter logged a planned Set as their warm-up and corrected it after, which used up one of the plan. Warm-up is now a button beside the next Set's heading, where Drop set is later, and works as that does.

- **It makes the next Set a new warm-up,** ahead of the planned Sets and using up none of them. Once it's logged the planned Set is back, what was typed in its boxes too, and Warm-up with it for another, until the Exercise has a working Set. From then on the place is Drop set's.
- **The Workout keeps it under way,** through leaving the screen or closing Notch, until it's logged, Cancel warm-up ends it, or another Exercise is current.
- **Its boxes start a step up to the working weight:** half of it for 10 reps, the second warm-up 70% for 5, the third and any after 85% for 3, rounded as a drop is. That's the weight of the first working Set planned, or with nothing planned of the Exercise's Best set (ADR 0001). With neither they're blank, as they are for a bodyweight Exercise, where a share of the added weight says little.
- **A planned warm-up has Cancel warm-up,** which drops it for good. This reverses "a planned warm-up has nothing" above. It drops one at a time, starts no rest, as a warm-up holds none back, and in a Superset keeps the turn.
- **In a Superset, an Exercise with no working Set has Warm-up** even while another's Set could take a drop. Drop set is then a tap on that one's chip away.
- **A finished Workout keeps the chip,** under Add a set or warm-up: "until the first working Set" doesn't suit a Workout that's done. Correcting a Set keeps its Warm-up switch.
- **The rest after a warm-up stays** as it is after any Set. A rest length of its own was left for when it's missed.

Consequences:

- Planned warm-ups always come ahead of the working Sets, one logged between them that day included.
- Log and the button beside the heading each bring up another control under the thumb, where the second of a double tap logged the next planned Set too, or cancelled the drop it had just started. Neither takes a tap now for 0.3 seconds after a Set is logged or the button is pressed, on any card of a Superset's page.

## Amendment: moving on takes a working Set (2026-12-27)

Done, the Next exercise button, took any Set, so a warm-up alone was enough to move on, and the Exercise went into History as done with nothing but its warm-up. The lifter asked that there be no going on to the next Exercise with no working Set logged. So an Exercise of a Workout in progress is now done with a working Set, or once its Interval block has started, and with only warm-ups it's still to do.

- **Done waits for a working Set,** of each of its Exercises on a Superset's page. One is enough, whatever is left of the plan, so an Exercise can still be ended early.
- **Do another first stays until the page has a working Set.** This reverses "a warm-up included" in the #94 amendment above: Done no longer takes a lifter who has only warmed up past a bench that's been taken, so this has to. The Exercise put off keeps its warm-ups and comes next.
- **Keep Do another first on a Superset's page until each of its Exercises has a working Set.** Rejected: once one has, what's picked goes after the Superset and leaves the others behind, a way past an Exercise with no working Set. So it still goes with the first working Set on the page, as #94 had it, and an Exercise that can't be done then is taken out of the Superset, to come next.
- **Finishing leaves out an Exercise with no working Set, its warm-ups with it,** and Finish workout? counts it among those left out.
- **Keep an Exercise only warmed up, as History records what was done.** Rejected by the lifter: with no working Sets, the warm-ups go too.
- **The bar has Discard until a working Set is logged,** or a block started, as there's nothing to finish before then. It asks first, as ever.
- **An Exercise only warmed up can join a Superset,** and one taken out goes after it, as any still to do.

Consequences:

- Correcting an Exercise's only working Set to a warm-up, or deleting it and leaving warm-ups, makes it still to do again: on the latest page Done waits and Do another first is back.
- Workouts in History stay as they are. No migration takes out the Exercises only warmed up in them, and correcting a Set there leaves nothing out, as only finishing does.
- Repeating a Workout with such an Exercise plans it from the last one it had a working Set in, as it does one added from History, rather than warm-ups with nothing after them.
- In a Workout in progress at the update, an Exercise passed with only warm-ups is to do again. A swipe goes back to it, for a working Set, or finishing leaves it out.

## Amendment: one warm-up, ahead of the working Sets (2026-12-28)

Warm-up could be pressed again until the first working Set, each one a step heavier, and correcting a Set or adding one to a finished Workout could put a warm-up anywhere. The lifter asked that an Exercise have only one, and at the start. So an Exercise has one warm-up or none in a Workout, always ahead of its other Sets, in a finished Workout as in one in progress.

- **No exception for a heavy lift** warmed up for in two or three steps. The steps at 70% for 5 and 85% for 3 are gone, and any lighter Set more goes unlogged.
- **It starts at the Max warm-up** (ADR 0001), or for an Exercise never warmed up for at half the working weight for 10 reps, as the first one did. Starting every one at half was turned down by the lifter. With neither it's blank, as a bodyweight Exercise's first is.
- **Its button goes once the Exercise has a Set,** and the place stays empty until Drop set is there, so nothing moves. Deleting the warm-up before the first working Set brings the button back. In a Superset, Drop set can be there before the Exercise's own first working Set, for another Exercise's, as it can at any Set after it.
- **Repeat last set waits for a working Set,** as there's no second warm-up to log.
- **Only an Exercise's first Set can be corrected to its warm-up,** and only while it has no other, nor a drop logged, planned or under way. The switch isn't there on a Set that can't be one. A warm-up can always be corrected to a working Set, and goes where it was logged: one added to a finished Workout, after the Sets it was put ahead of.
- **A finished Workout can be given one it's missing,** ahead of the Sets it has. No numbers are filled in for it, as they're to be what was done.
- **Each has its own:** every Exercise of a Superset, and one that's in a Workout twice, each time.
- **Workouts already logged are put right too.** A migration deletes every warm-up but an Exercise's first in each Workout, and moves one logged between or after the working Sets ahead of them. Leaving them as they were done was rejected by the lifter. It keeps the first rather than the heaviest, as the Max warm-up is found among those left, and the last of three steps is a lot to start at with none before it.

Consequences:

- The migration can't be undone in the app. It leaves a past Workout with fewer Sets wherever an Exercise had several warm-ups, and goes through a Workout in progress and an older Backup file as it does the rest.
