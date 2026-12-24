# Polish backlog

Details for the open items in [memory-log.md](memory-log.md), from the review of the state after round 7.
Every bug here was checked by a second reader. File names and lines refer to the code at that time.

## The boss fights with the memory he swallowed

*feature* · `src/game/combat/moves.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/CombatSystem.ts`, `src/game/anim/clips.ts`, `src/game/Game.ts`, `scripts/shots.mjs`, `tests/combat.test.ts`

**Why.** swallow() disables your key and nothing else: the boss does nothing with what he took. After both signature thefts his only move is b_sweep for the rest of the fight, so good play makes him poorer. The master promises more: 'Giờ nó giật ký ức của con mà vá vào.'

**How.**

moves.ts: two new MoveIds.
- s_thiem 'Nhất Thiểm': lane 6.2 x 1.9, windup 0.8, active 0.16, recovery 1.0, cooldown 5, range [2, 7], damage 38, lunge 5.2, weight 5, parryable.
- s_nguyet 'Nguyệt Luân': lane 11 x 2, windup 0.95, active 0.12, recovery 1.0, cooldown 5, range [3, 12], damage 34, lunge 0, weight 5, parryable.
`SWALLOWED_MOVE: Partial<Record<SkillId, MoveId>> = { nhat_thiem: 's_thiem', nguyet_luan: 's_nguyet', thich_hon: 'g_lunge', van_danh: 'b_slam', thon_danh: 'b_devour' }`.

EnemyAI: `borrowed = new Set<MoveId>()`. availableMoves() = def moves not stolen, plus the borrowed ones without duplicates. fragments() must read def.moves minus stolen only, or a borrowed g_lunge would count as a move of his.

CombatSystem: one helper rebuilds the boss's `borrowed` from `swallowed`; call it from swallow, tryExtract, burnInside and forgetSwallowed.
Parrying a borrowed stroke returns that exact memory: inBelly and tryExtract pick the swallowed card whose SWALLOWED_MOVE equals enemy.move?.id, otherwise the last one. Splice that id instead of pop().

Picture: anim/clips.ts maps s_thiem to the existing thrust clip and s_nguyet to sweepLeft. Game.enemyVfx has no default case, so add both ids there: a 'moon' streak and slash with an ink edge. Your own colour comes back at you, and nothing new compiles. b_slam and g_lunge keep their strokes.
Foe hint while he holds a card with a move: 'Nó đang chém bằng Nhất Thiểm của ngươi: đỡ đòn để đoạt lại' (the skill name varies). ta_duong and goi_ten keep the current hint.
Add a shot 'boss-borrowed'.

**Done when.** Unit: after a swallow of nhat-thiem, availableMoves contains s_thiem; parrying it returns nhat-thiem even with a second card in the belly; after the return the move is gone; fragments() never lists a borrowed move. The bot runs still finish (record burns before and after in the memory log). boss-borrowed.png shows the pale streak coming from the boss.

## The boss speaks with what he eats, and dies under his real name

*dialogue* · `src/game/narrative/bossVoice.ts`, `src/game/Game.ts`, `src/game/UiBridge.ts`, `src/game/combat/CombatSystem.ts`, `src/ui/Hud.tsx`, `src/ui/App.tsx`, `src/ui/styles.css`, `tests/combat.test.ts`, `scripts/verify.mjs`

**Why.** The boss has no line at all. The moment he takes a memory is a narrator toast, 'Nó nuốt mất Nguyệt Luân', which is the third copy of one fact on screen (the foe hint and the violet card say it too). His false name is unwritten letter by letter, but at the last letter the bar just disappears, and 'Tuyết Hành' never appears on it. When a memory burns inside him nobody reacts, because burnInside emits nothing.

**How.**

New pure module src/game/narrative/bossVoice.ts: bossSays(moment, { skill, worldLost, mentorDown }): string. Show it through the existing toast: toast: { key, text, voice?: 'boss' }. CSS .toast[data-voice='boss']: italic, colour #b9b0ff, 4.2 s instead of 2.8 s.

LINES.
Swallow (replaces 'Nó nuốt mất ...'):
- nhat_thiem: '“Một sáng tuyết... Ta cũng từng có một sáng như thế.”'
- nguyet_luan: '“Nửa vầng trăng. Nửa kia ta nuốt lâu rồi.”'
- ta_duong: '“Ấm. Màu này gọi là gì?”'
- goi_ten: '“Vô Trần. Ta gọi tên này trước ngươi.”'
- thich_hon: '“Đứa này ta nuốt rồi. Sao còn sót?”'
- van_danh, thon_danh: '“Trả đây. Của ta.”'
Torn back out by a parry: '“Khoan. Ta vừa mới nhớ ra.”'
Burned inside him: '“Nóng... Sư phụ, nóng.”' New event innerFire { enemy, card }, emitted in burnInside BEFORE the damage, so his last words win if the fire kills him.
Death, first match wins:
- mentorDown: '“Sư phụ đâu?”'
- worldLost 2+: '“Trắng quá... Tuyết rơi rồi à?”'
- otherwise: '“Tuyết Hành. À. Hóa ra là tên ta.”'
Say it in the 'enemyHit' handler when killed and kind is boss. In 'regurgitate' skip the toast when !torn: it fires right after the kill and would overwrite his last words.

TRUE NAME. In syncUi, while encounter.boss?.state === 'dead' and boss.time < 3.4 (EnemyView.deathTime), set foe = { name: 'Tuyết Hành', erased: 0, hint: 'Nó nhớ ra rồi' }, ahead of the mentorFoe branch. FoeName keys its spans by index, so letters without a predecessor would mount at full strength: key the word list by foe.name and give new letters a 0.9 s opacity and blur keyframe, off under prefers-reduced-motion. Keep whatever the in-flight round did for the master's name in this function.

**Done when.** Unit: bossSays returns a line for every SkillId that has a card and for every death case. verify: after the kill .foe has an aria-label starting with 'Tuyết Hành', then disappears. boss-half.png shows the violet quote instead of the narrator toast. The program count is unchanged.

## Call the master's name and the boss hears it too: he was a pupil first

*feature* · `src/game/combat/CombatSystem.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/moves.ts`, `src/game/narrative/dialogue.ts`, `src/game/Game.ts`, `scripts/shots.mjs`, `tests/combat.test.ts`, `tests/npc.test.ts`

**Why.** ally-enemy says the boss was 'Từng là một đệ tử của ta', yet when the ronin shouts the master's name beside him nothing happens. Kẻ Nuốt Tên eats Combat skills first and in a normal run never touches the one card that is a name. When the oath is burned and the name still lives, key 4 costs 16 s of cooldown for a line of text.

**How.**

RULE, once per run. When goi_ten is used while the boss is alive, past 'spawn' and not already staggered:
- He stops and listens. New EnemyAI.falter(): move = null; enter('stagger'). That is 1.2 s at damage x1.35, with no extract window, because extractState stays null.
- From then on he is hungry for that name: CombatSystem.heardName = true, and swallow() picks the card with skill 'goi_ten' first if it is living and not pinned. The World-Anchor is the honest counter.
- It works whatever the master's allegiance.

CODE. In playerSkill before emitting 'skill': `const startled = skill.id === 'goi_ten' && this.startle();`. startle() returns false if heardName is already set; otherwise it finds the boss, sets the flag, calls falter() and emits 'startled' { enemy }. Add `startled` to the skill event. Clear heardName in reset().

Game: skillVfx 'goi_ten' barks trigger 'calledBoth' when startled, otherwise 'called'; skip the 'Không ai thưa' toast when startled. On 'startled': enemyViews.get(enemy)?.hitFlash('#ffb45e', 1, 2), vfx.ring at his feet, tone 'lamp', radius 4, and the toast '“Sư... phụ?”' (with voice 'boss' if that has shipped). All effects are pooled, so nothing new compiles.

LINES (calledBoth, new Trigger).
- Ally, worldLost 0-1: 'Ta đây. Cả hai đứa.'
- Ally, 2+: 'Cả nó cũng nghe.'
- Stranger: 'Sao nó cũng quay lại? Hai ngươi gọi ai?'
- Hostile: 'Im. Nó nghe thấy rồi.'
- Hollow: 'Hai đứa gọi chung một tên. Chắc người ấy tốt lắm.'
skill hint for goi_ten: 'Sư phụ thắp đèn giúp ngươi. Nó cũng nghe thấy.'
Add a shot 'boss-called'.

**Done when.** Unit: duel('boss'), useSlot(3) -> enemy.state 'stagger' and extractState null; a second call gives no stagger. Below half, the next landed hit swallows 'ten-su-phu' for 20 seeds, and another card when the name is pinned. boss-called.png shows the boss slumped in his stagger pose with the master's amber streak on him and 'Ta đây. Cả hai đứa.' in the box.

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

## Smooth the brush outlines: an edge pass after the grade

*glsl* · `src/game/vfx/worldMemoryPass.ts`, `scripts/verify.mjs`

**Why.** The outline is computed from a single-sample depth texture after the MSAA resolve, and the canvas has no antialiasing, so nothing smooths it. On paper the picture is nothing but outlines, so the state that should look crispest looks the most pixelated. In ink-danger.png (x 960-1430, y 320-420) 581 neighbouring pixel pairs differ by more than 110 levels.

**How.**

WorldMemoryPass: a new target `this.ldr = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })` through registry.track, sized w x h in resize(). In render() the composite goes to ldr; then draw with this.blur, uMode 3, tSource = ldr.texture, uStep = (1/w, 1/h), target null. At the top of main() in brightFragment:
```
if (uMode == 3) {
  const vec3 L = vec3(0.299, 0.587, 0.114);
  vec3 m = texture2D(tSource, vUv).rgb;
  float c = dot(m, L);
  float nw = dot(texture2D(tSource, vUv + vec2(-1.0,  1.0) * uStep).rgb, L);
  float ne = dot(texture2D(tSource, vUv + vec2( 1.0,  1.0) * uStep).rgb, L);
  float sw = dot(texture2D(tSource, vUv + vec2(-1.0, -1.0) * uStep).rgb, L);
  float se = dot(texture2D(tSource, vUv + vec2( 1.0, -1.0) * uStep).rgb, L);
  float lo = min(c, min(min(nw, ne), min(sw, se)));
  float hi = max(c, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.06, hi * 0.12)) { gl_FragColor = vec4(m, 1.0); return; }  // grain and washes stay untouched
  vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  dir /= min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03125, 0.0078);
  dir = clamp(dir, -8.0, 8.0) * uStep;
  vec3 a = 0.5 * (texture2D(tSource, vUv - dir / 6.0).rgb + texture2D(tSource, vUv + dir / 6.0).rgb);
  vec3 b = 0.5 * a + 0.25 * (texture2D(tSource, vUv - dir * 0.5).rgb + texture2D(tSource, vUv + dir * 0.5).rgb);
  float lb = dot(b, L);
  gl_FragColor = vec4(lb < lo || lb > hi ? a : b, 1.0);
  return;
}
```
Correction to the original review: three's program key contains the output colour space, which differs between a render target and the screen. Drawing `blur` to the screen therefore creates one extra variant of it. warm() already runs the whole pass, so the variant compiles behind the loading screen; expect the title's program count to rise by one (27 to 28) and stay flat afterwards. The shaders write sRGB themselves and include no colour-space chunk, so the picture does not shift.

**Done when.** verify counts horizontal steps above 110 levels in that ink-danger box with the HUD hidden and expects fewer than 300 (581 today). Dusk pictures keep their grain. No program compiles after the title, and the tracked-resource and teardown checks stay green.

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
