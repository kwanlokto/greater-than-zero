## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `kwanlokto/greater-than-zero`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## User flows

Screen IDs (S01…, dialogs D01…) and diagrams of every way between screens are in `docs/user-flows.md`. Read it before working on or naming a screen, and update it in any change that adds, removes or reconnects a screen or dialog.

## Flows

A flow that decides something lives in `src/`, takes the tracker and a prompter, and has a test; screens pass in theirs. `src/leave-workout.ts` shows the shape.

## Design

The look is Material 3, drawn by the app's own components: see `docs/adr/0004-material-3-in-the-apps-own-components.md`. A screen is built from `src/components/`, with colours from the roles in `src/palette.ts` and type, shape and spacing from `src/theme.ts`, never values of its own. Icons are named in `src/components/icon-paths.ts`.

Status colours: anything that has a status (a Workout, an Exercise in a Workout, a Set, a day, the active Split) is slate while not started (`notStarted` / `onNotStarted`), blue while in progress or active (`inProgress` / `onInProgress`, `inProgressSolid` where it must be solid) and green once done (`tertiaryContainer` / `onTertiaryContainer`, `tertiary` for a tick). Always pair the colour with an icon or a word. Controls (buttons, links, switches, the floating button) keep their Material colours from the accent whatever they sit on, and never stand for a status. The button a screen adds with (New split, Add food) is grey with an accent label, so it isn't taken for what's in progress: the floating button, or `variant="neutral"`. Today's lead card is `LeadCard` in every state: one shape and height, three one-line rows. A new state is a new `status`, label and words, never a layout of its own.

A screen holds still while the lifter stays on it: whatever changes, everything else keeps its place and size, unless the lifter adds, removes or opens something (an Exercise, a Set, a fold). The Workout screen is one screen, so its pages line up with each other too. When changing a screen, compare its states before and after each thing the lifter can do there, and leave no movement your change causes. The two exceptions, how to hold a screen still and what doesn't yet are in ADR 0004's amendment "a screen holds still"; a new exception is the user's to agree and is named there.

Text the lifter reads on one line is a `ScrollingText`, which scrolls to be read whole when it doesn't fit, unless it's text that shrinks to fit. Buttons, tabs and boxes don't scroll. See ADR 0004's amendment "a line too long scrolls".
