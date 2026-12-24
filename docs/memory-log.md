# Memory log

The running log of the polish loop. Each round starts by reading this file and ends by adding to it.

## How a round works

1. Work on `feat/polish-loop`. If its pull request was merged, start the branch again from `origin/main`.
2. `pnpm build && pnpm shots`, then look at `artifacts/shots/{intact,combat,world-purged,bond-purged}.png`.
3. Take the top of the backlog: a feature and a graphics improvement, plus one GLSL erosion detail or one
   dialogue branch. Verified bugs come first. Leave out what does not fit the round.
4. `pnpm check` must pass. Look at the pictures again, before and after.
5. Add the round below, tick the backlog, commit and push. Only the user merges into `main`.

## Backlog

From the review of round 1. Order is provisional; the ranked list replaces it when it arrives.

Bugs
- [ ] Cloak and scarf leave the body above 60 Hz and in slow motion (`Cloth.update` moves in whole steps).
- [ ] The hostile master's red lantern lights nothing: its `PointLight` hangs on the hidden model.
- [ ] Reference shots differ between runs: puppet, cloth, camera and VFX clocks survive `restart()`.
- [ ] Purge lines say false things about stolen fragments, the pond and the lanterns; "Tối." in a white world.
- [ ] Without WebGL the page is blank; a lost context lets the fight go on unseen.
- [ ] Scarf tails cut through the cloak. Feet sink into the stone.

Features
- [ ] Grunts can be stun-locked by mashing `J`, so the first fight often has nothing to parry.
- [ ] Burning a stolen fragment gives the move back to its owner.
- [ ] The pond, the lanterns and blade decay should cost something in play.
- [ ] The boss's second half should show: its hits swallow a skill until you extract it back.
- [ ] Skill keys are not buffered; a stolen move should follow straight from the extract.
- [ ] Pause menu: list the memories you carry, what each key does, and a visible anchor button.

Graphics and GLSL
- [ ] Stage the boss's entrance: nobody sees it being written into the world.
- [ ] Ink arrives as a wash front, and lantern light holds it back.
- [ ] The burning card: thin white-hot ember and real char instead of a peach stain.
- [ ] A body for each allegiance: the master stands the same as Ally and as Stranger.
- [ ] Text and focus ring that fail on parchment, worst on the No-Self ending.

Dialogue
- [ ] "Gọi Tên Người" calls him by name and he never answers.
- [ ] Parry the hostile master and he starts to recognise his own teaching.
- [ ] Endings never say that you killed him. No boss intro for an Ally in ink. One steal line, up to five times.

## Rounds

### 2 (2026-12-24): what the review broke

Six reviewers read a frozen copy of the slice. This round fixes the worst of what they found.

- **Soft lock.** Pressing Escape twice closed the purge dialog and froze the run. Reproduced, fixed, and
  checked: the check fails when the fix is removed.
- **Story timing.** Waves no longer arrive, and the ending no longer cuts in, while somebody is talking.
  The line that turns the master Hostile is heard before he attacks.
- **Extract.** Stealing a move you already know makes the card whole again instead of reporting a theft
  that did not happen. Anchored fragments are never overwritten, and the oldest one goes first. Your own
  Thôn Danh Ảnh no longer closes the window you just opened. Under Tà Dương the parry cue is on time.
- **Interface.** Space no longer skips the ending. A mashed click cannot burn a card. Closing the log goes
  back to the pause menu. Burned cards do not flare up again after a talk. The objective names the master
  when he has to be beaten.
- **Dialogue.** A farewell with the master once the boss is dead: six lines, four ways in, depending on
  what was burned.
- **GLSL.** Telegraphs stay cinnabar on paper. They had faded to a few grey levels exactly when the player
  was weakest.
- **Checks.** 49 unit tests, 48 WebGL checks. `pnpm shots` also captures `ink-danger`.

### 1 (2026-12-24): stealing yourself back

- **Feature.** Below half strength, a parry on the hostile master opens a new extract: the ronin takes
  back the Bond he burned, out of the master's own memory. It returns Fractured and stolen. The master
  stops fighting and no longer knows him, for the rest of the run.
- **Dialogue.** Seven lines for the hollow master, in light and in ink. A new ending, *Memory Thief*.
- **Graphics.** Hit and parry flashes wrap the silhouette instead of flattening the whole body to one
  colour. The camera holds on the master while he forgets.
- **GLSL.** Dissolving surfaces char before they burn: a thin breathing ember line with a charcoal band
  ahead of it. It also shows on the sect cloak once the Oath starts to fade.
- **Checks.** 39 unit tests, 42 WebGL checks. `pnpm shots` is new.
