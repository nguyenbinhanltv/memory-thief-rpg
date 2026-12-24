# Polish backlog

Details for the open items in [memory-log.md](memory-log.md), from the review of the state after round 7.
Every bug here was checked by a second reader. File names and lines refer to the code at that time.

## 200 % zoom and low windows: titles, skill keys, the boss's name and the parry cue stay visible

*ui* · `src/ui/styles.css`, `scripts/verify.mjs`

**Why.** Verified from styles.css. .screen centres its column, so content taller than the window is cut at the top where scrolling cannot reach: the title loses its first line at 720x405, and the pause heading is cut at 1280x600 with eight cards. Below 760 px `.deck .card > kbd` is hidden in a keyboard-only game. There the toast covers .foe, the boss's only health display. The max-height: 700px block comes later with equal specificity and makes the cards grow again exactly when space is shortest, so .cue lands on the deck.

**How.**

CSS only, plus one verify block.
- Centring: `.screen { justify-content: start } .screen > :first-child { margin-top: auto } .screen > :last-child { margin-bottom: auto }`. Do not use `safe center`. Drop the .pause exception at 1080 px. Auto margins become 0 when the content overflows, so the 1440x810 pictures do not change.
- Delete `.deck .card > kbd { display: none; }`. At 760 px and below: `.deck .card > kbd { font-size: 9.5px; top: 3px; left: 3px }`.
- At 760 px and below: `.toast { top: 188px }`.
- Scope the height block to `(max-height: 700px) and (min-width: 761px)`.
- New block `(max-width: 760px) and (max-height: 520px)`: the deck in one row with the passive group at 52 px wide; .status limited to the objective line; `.foe { top: 8px; width: auto; max-width: 340px }`; `.toast { top: 92px }`; `.cue { top: 36% }`. The extract prompt then covers about 146-260 px and the deck starts near 309 px. (34 % for the cue would hit the boss's name if .foe stayed at 122 px.)

**Done when.** verify at 720x405: the title, pause and ending h1 have getBoundingClientRect().top >= 0 with scrollTop 0; all five slot kbd elements are visible; after a forced swallow .toast and .foe do not intersect; .cue meets none of .foe, .toast or .deck, checked with both the parry cue and the extract prompt. The pause check repeats at 1280x600 with a filled fifth slot. The 1440x810 pictures are unchanged.

## The Anchor means something to the master

*dialogue*

Nothing in the story notices which memory you nail down, or the moment the anchor dissolves.

## Move the strokes out of Game.ts

*tech*

Game.ts is over 1000 lines. Give each move and skill a typed entry in one table, so a new MoveId without a stroke does not compile.
