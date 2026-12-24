# Polish backlog

Details for the open items in [memory-log.md](memory-log.md), from the review of the state after round 7.
Every bug here was checked by a second reader. File names and lines refer to the code at that time.

## A stolen move comes back weaker each time, and the purge row shows what every card is going through

*feature* · `src/game/engine/MemoryEngine.ts`, `src/game/narrative/consequences.ts`, `src/game/Game.ts`, `src/ui/PurgeModal.tsx`, `src/ui/App.tsx`, `src/ui/styles.css`, `tests/memory.test.ts`, `tests/combat.test.ts`, `scripts/verify.mjs`, `README.md`

**Status.** The purge row is done (round 9). Left: a stolen move that comes back weaker each time.

**Why.** Burning a stolen move returns it to its living owner, a second theft makes it Intact again, and recover() resets composure. From the third loop on nothing else decays, so one parry per death buys unlimited deaths at no cost to the scene or the master, against the brief. The dialog also hides what matters: PurgeModal drops data-held and data-stolen, so a swallowed card (150 damage inside the boss) or a stolen move looks like any other, and nothing marks which cards will fade.

**How.**

RULE. MemoryEngine.steal(): burns = number of 'purged' log entries for seed.id (use the log even if the card was overwritten meanwhile). burns 0 -> Intact, 1 -> Faded, 2 -> Fractured, 3 or more -> return null. The enemy then loses the move for good and you do not get it. For that case the toast in Game's 'extract' handler is 'Nó mất đòn. Ngươi đã đốt ký ức này quá nhiều lần để còn nhớ được.'; the existing no-room text stays for the other case. A living Faded card that was never burned still becomes whole.

PREVIEW. previewBurn(), stolen card with a living owner, from the same count (this burn included): 'Đoạt lại lần nữa cũng chỉ còn mảnh phai.' / 'Đoạt lại lần nữa cũng chỉ còn mảnh vỡ.' / 'Đốt lần này là hết: không đoạt lại được nữa.'

ROW. BurnPreview.weakened becomes { id, name, to: Decay }[], `to` one step down. PurgeModal, per option: held = state.swallowed.includes(id), stolen = origin === 'stolen', fades = preview.weakened.find((w) => w.id === id).
- Set data-held, data-stolen (existing violet and cinnabar styles) and a new data-fading: dashed border, glyph opacity 0.6, a thin ash line along the bottom edge, no motion. It moves with the selection.
- Status text, first match: 'Đang neo', 'Bị nuốt', `→ ${DECAY_LABEL[fades.to]}`, 'Đoạt được', then the decay label.
- Active cards show their slot number as <kbd>.
- Heading: `Phai theo, vì cùng là ký ức ${DOMAIN_LABEL[domain]}`.
- When memory.anchors > 0, one line under the button: 'Ngươi còn Neo Thế Giới. Đặt nó trong màn tạm dừng (Esc) để giữ một ký ức qua lần đốt sau.'
The status text is part of the radio's label, so screen readers hear it. Update README 'Parry-Extract'.

**Done when.** Unit: the steal and burn loop gives Intact, Faded, Fractured, then null (update the 'Stealing the same move twice' test, which expects Intact after a burn). verify swallows nguyet-luan, calls lethal() and finds one label with data-held and 'Bị nuốt'; selecting hoang-hon marks exactly ho-soi-trang and den-long with '→ Phai'; selecting nhat-thiem moves the mark. purge-choice.png reads without looking at the price columns.

## Draw everything between ticks: cloak hem, scarf, facing and the thrown crescent

*bug* · `src/game/anim/Cloth.ts`, `src/game/world/ActorView.ts`, `src/game/combat/Player.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/CombatSystem.ts`, `src/game/vfx/Vfx.ts`, `src/game/Game.ts`, `src/game/snapshot.ts`, `tests/cloth.test.ts`, `scripts/verify.mjs`

**Why.** Verified and reproduced numerically. Actor.place() interpolates only the position. Cloth.settleOnSocket() weights its shift to 0 at the free end, so at 144 fps 59 % of frames show no hem motion and the rest jump up to 10.7 cm. Facing is the raw tick yaw, and the crescent follows raw bolt.pos, 25 cm per tick. During a burn, timeScale is 0.08 for 1.23 s, so cloth, facing and bolts update 4.8 times a second in the game's signature moment, even on a 60 Hz screen.

**How.**

Cloth.ts:
- simulate(): first copy row 0 of `now` into `old` (row 0 is never written there today).
- settleOnSocket(): a = carry / STEP; for every point p = old + (now - old) * a. Compute the per-column shift from the interpolated row 0, then write p + shift * hold.
- Hoist the per-point `accel` array out of the loop.
- RoninView.update(): skip the cloak while cloakGone >= 0.99 and call its reset() when it returns.

Player.ts and EnemyAI.ts: add prevYaw, set on the same lines as prev. Also set it wherever yaw is assigned outside update(): Player.reset(), CombatSystem.settle(), snapshot.place(), and Game's 'spawn' handler for the mentor (`enemy.yaw = this.mentor.root.rotation.y`), or he is drawn half turned for a frame.

Actor.place(prev, pos, prevYaw, yaw, alpha): rotation.y = prevYaw + angleDelta(prevYaw, yaw) * alpha. MentorView advances its yaw by simDt already, so it passes yaw twice; update the snap() calls. Pass root.rotation.y to cloth.update().

Projectile: add prev, set in fly(). Vfx.crescent() takes the bolt itself and lerps prev to pos with alpha. Vfx.update() receives alpha; telegraphs lerp enemy.prev to pos and prevYaw to yaw. If the round grows too big, ship Cloth and yaw first; telegraphs barely move during a windup.

Add player.view.yaw to snapshot().

**Done when.** cloth.test.ts runs 144 fps at 4.6 m/s; after 0.5 s every per-frame hem displacement lies between 2 and 4.6 cm (more than half are exactly 0 today). verify confirms a purge with KeyD held, steps about 14 ticks so the ronin is really turning, then samples player.view.yaw over 12 steps and finds at least 10 distinct values. The reference shots move by one tick at most.

## Frame loop: no black frame on resize, paused means paused, and the resolution can come back

*bug* · `src/game/Game.ts`, `src/game/engine/Resolution.ts`, `src/game/snapshot.ts`, `tests/resolution.test.ts`, `scripts/browser.mjs`, `scripts/verify.mjs`

**Why.** Verified. render() draws and then measure() may resize, which clears the canvas, so a slow GPU sees up to four black frames mid-fight; the ResizeObserver does the same while a window edge is dragged. While paused, visual() still feeds realDt to the burning card, the ink wash and the flashes: Escape right after confirming a purge burns the card behind the menu, and resuming plays slow motion with nothing to see. Every pause screen redraws the whole scene at full rate. `quality` only ever goes down, so one stall or a 30 Hz display leaves the outlines soft for the session.

**How.**

1) `stale` flag: the observer and measure() only set it. render() begins with `if (this.stale) this.resize()`. Use renderer.setSize(w, h, false), since .stage is 100 % in CSS. In the 500 ms span also set stale when cappedPixelRatio() differs from the last value used.

2) visual(): `const lived = this.loop.paused ? 0 : realDt`, passed to ronin.update, enemy views, mentor.update, mentor.carry, vfx.updateCard and pass.update. pass.focus and pass.wound are plain setters and unaffected. Give the rig `lived` too unless perfOpen. Do NOT make Cloth.update() return just because dt is 0: hit-stop also has simDt 0, and E can turn the ronin then. Skip the cloth from Game only while loop.paused.

3) render() while `loop.paused && !loop.manual && !perfOpen`: draw at most every 100 ms, but at once on the frame that enters or leaves pause and after a resize. Reset perf.time, frames and slowSpans while paused, or 10 fps would be read as a slow GPU.

4) New pure class src/game/engine/Resolution.ts, `scale` and `sample(fps): boolean`, one call per 500 ms span:
- 4 spans under 42 fps -> 0.1 down, floor 0.6; remember the fps before the FIRST step.
- At the floor, if fps is not at least 10 % better than that, the GPU was not the limit: go back to 1 and stop stepping down until reset(). Do not judge single steps: a vsync-locked GPU can sit at 30 fps until several steps bring it under 16.7 ms.
- 40 spans in a row at 55 fps or more -> one step up. Slow again within 8 spans -> step back and keep that level as the ceiling.
- reset() from restart().

5) Add render.frames and burn (card age / life, or null) to snapshot(). Replace the check that cannot fail, 'pixel ratio is capped at 2' (it runs at deviceScaleFactor 1): openGame({ width, height, scale = 1 }), a second page at 640x360 with scale 3, and require canvas.width === 1280.

**Done when.** tests/resolution.test.ts covers a slow GPU, a 30 Hz cap, a vsync-quantised GPU (30, 30, 30, then 60 fps), a single stall that recovers, and no oscillation. verify: confirm a purge, step 20, Escape, step 120 -> burn and world.ink unchanged; Escape again, step 60 -> burn has advanced. With the clock released and the pause menu open for 1 s, render.frames grows by at most 15. Five viewport resizes with the canvas width setter and draw calls patched: no frame ends with 'size' as its last event.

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

## The courtyard remembers your last run

*feature*

The game now remembers the endings, but the first words and the title are the same every time. In a game about remembering, let the master's opening line and the title's light depend on how the last run ended.

## A different order of waves

*feature*

Every run has one grunt at point A, then two at A and B. Vary the order, the positions and the opening move from the run's seed.

## The three nameless soldiers have last words

*dialogue*

They die without a sound. One short line each, unless you robbed them first: then there is nothing left to say.

## The Anchor means something to the master

*dialogue*

Nothing in the story notices which memory you nail down, or the moment the anchor dissolves.

## Move the strokes out of Game.ts

*tech*

Game.ts is over 1000 lines. Give each move and skill a typed entry in one table, so a new MoveId without a stroke does not compile.
