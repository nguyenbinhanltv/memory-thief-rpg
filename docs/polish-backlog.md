# Polish backlog

Details for the open items in [memory-log.md](memory-log.md): the ideas of two designers who played the state after
round 14, checked against the code, repaired and ranked by a third. Working prototypes were made for several of them.

## The burning card is a window: you see the memory while it burns

*graphics, medium* · `src/game/vfx/MemoryWindow.ts`, `src/game/vfx/Vfx.ts`, `src/game/Game.ts`, `scripts/verify.mjs`, `scripts/shots.mjs`

**Why.** The game asks for memories and never shows one. Vfx.paintCard draws the same brush circle on every card (artifacts/verify/memory-burning.png), so a first-time player burns a label. The prototype puts a small ink scene behind the paper, built from the two models that already ship. I rebuilt it and looked at all seven cards: D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/judge/cards.png.

Two things in the original design had to change:
- The picture stays whole for only about 0.7 s of the 1.5 s burn (D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/judge/strip.png, frames at 10, 20, 30, 40, 50, 60 and 75 ticks).
- On four cards the master's lantern was cut off by the card edge, and the pond scene ran into its title.

**How.**

Start from D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/judge-patch/src/game/vfx/MemoryWindow.ts. It has the poses, the ink shader and the corrected framing.

**Target.** `WebGLRenderTarget(480, 720, { type: HalfFloatType, samples: 4 })`. When the burned card has a scene, this becomes `uMap` of the card material instead of cardTexture. The burn shader needs no change.

**Stage.**
- Its own Scene. The paper is `paintCard(card, mark = false)` on a plane 14 m behind the lens.
- `PerspectiveCamera(24, 2/3)` at (0.12, 1.3, 8.6) looking at (0.12, 0.34, 0).
- During the burn move camera.x from -0.25 to 0.45, so it reads as a window and not a print. Leave that out when `rig.calm` is set.

**Framing, checked in pictures.**
- `stage.scale` per card: loi-the 0.84, den-long 0.84, nhat-thiem 0.86, hoang-hon 0.84, ho-soi-trang 0.9, the others 1.
- `stage.position.y` = 0.36 for ho-soi-trang.

**Who is in each scene.**
- ten-su-phu: the master bends down to a kneeling child.
- loi-the: the boy kneels with both arms out to receive the sword.
- den-long: two backs, the child's arm up.
- hoang-hon: two backs, the ronin with his hat.
- nhat-thiem: a boy in a lunge, the master bent over him.
- ho-soi-trang: a kneeling boy and his mirror image.
- nguyet-luan: the ronin in a sweep, with the old brush circle behind him as the moon.
- Stolen moves keep the plain circle: they are not his memories. Say that in a comment, not in a caption.

**Time to look.**
- `burnCard(card, life, hold)` with `uProgress = max(0, (t - hold) / (1 - hold))`.
- A purge from the dialog uses life 2.4 s and hold 0.36, so the figures stay whole for about 1.4 s. Set `slowLeft = 2.4 * 0.82` in confirmPurge.
- A burn by choice with `F` keeps 1.5 s and 0.16, because the fight goes on around it.

**Rendering.** In Game.render(), after `info.reset()` and before `pass.render`, only while `vfx.burn !== null`. Turn `shadowMap.autoUpdate` off for that call and restore it. Draw one scene in warm() so no program compiles in a fight.

**Disposal.** The prototype tracks nothing. Register the target, the ink ShaderMaterial, the page geometry and the page material in the DisposalRegistry. The figures are clones with shared geometry, so there is nothing else to free.

**Done when.** verify burns 'ten-su-phu', 'den-long' and 'manh-van-danh' in three fresh runs, steps 20 ticks and crops the upper half of the card (x 880-1195, y 110-390 at 1440x810).
- The first two crops differ from each other in more than 8 % of the pixels. Today they are the same drawing.
- The stolen card still shows the circle.
- After a purge through the real dialog, the crop at 60 ticks differs from the crop at 20 ticks in less than 5 %. With today's timing the upper half is on fire by then.
- `programs()` is the same before and after the first burn, `tracked` is unchanged after restart(), and teardown leaves 0 textures.

## Kẻ Nuốt Tên stops to read his own name, and only a lesson you kept can cut him off

*feature, medium* · `src/game/combat/moves.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/CombatSystem.ts`, `src/game/world/dissolve.ts`, `src/game/world/ActorView.ts`, `src/game/narrative/bossVoice.ts`, `src/game/narrative/dialogue.ts`, `src/game/engine/Encounter.ts`, `src/game/Game.ts`, `src/game/UiBridge.ts`, `src/ui/Hud.tsx`, `src/ui/styles.css`, `tests/combat.test.ts`, `tests/helpers.ts`

**Why.** The fight is over before its best parts are seen, and one key wins it. My own run of the unmodified code, 40 seeds per habit:
- The boss lasts 22 to 24 s.
- A bot that only presses J still ends in 'Còn Nhớ Mình' 24 times out of 40.
- Thôn Danh Ảnh is used 0 to 0.15 times per run, and the strokes borrowed from the ronin (the feature of round 12) 0 to 0.07 times.
- Burning Nhất Thiểm costs a card, but the hands never miss it.

I re-ran the designer's prototype and his numbers hold: J only takes 40 s against the boss and is 'remembered' once in 40.

**How.**

He cannot hold a name for long, so he has to read it to himself.

`export const RECITE = { after: 300, gone: 0.45, time: 1.6, heal: 100, reach: 9, edge: 7.4, most: 4 };`

**EnemyAI, two states**
- In `hit()` the boss adds the damage to `worn`. When `worn >= after`, `readings < most` and he is in `approach` or `recover`: `worn = 0`, `readings += 1`, `move = null`, enter `fading`.
- `fading` (0.45 s): not targetable, not hurt. Then he moves to `farFrom(target)`: 12 directions 0.55 rad apart, starting with his own side, at 9 m, clamped to radius 7.4. Change direction only for more than 0.4 m of extra room. Then `recite`.
- `recite` (1.6 s): gives back up to 100 strength. When he finishes: `rest()`, `think = 0`, and a borrowed move that is ready and in range starts at once.
- Any hit during `recite` calls `falter()`: 1.2 s open at x1.35, nothing to steal.
- `swallow()` calls `enemy.digest()`, which sets `worn = after`: he goes away with what he ate and tries it out.

**Repairs the prototype needs**
- `enraged` must latch: once below half, always below half. Today it is computed from hp, and the reading can lift him above half again. In my runs `halved` then fired twice in 8 to 11 of 40 runs, so the master repeats his line and the boss stops swallowing in between.
- `falter()`, `interrupt()` and `startle()` return early in `fading`. In `recite`, `interrupt()` counts as a cut-off.
- burnInside() must hurt him even in `fading`: a fire in his belly does not care where he is. Give damageEnemy a flag for it.
- cameraSubject() keeps the fading boss as focus. Otherwise the camera drops to its no-enemy framing for half a second.

**Picture**
- `dissolve()` gives body 0->1 over `fading` and 1->0 over the first 0.35 s of `recite`, glow 1.6, halo spin 3.4. `vfx.vortex(at, 4, "spirit", 0.9)` where he leaves and where he returns.
- The bar shows what to do: `foe.reading` lights the letters that are left one after the other over 1.6 s, by a CSS animation delayed by letter index. 100 strength is only two thirds of a letter, so the returned strength alone would not be noticed.

**Event** `recite: { enemy, how: "start" | "done" | "broken" }`.

**He reads worse every time** (bossVoice.ts, moment `read`):
1. 'Kẻ... Nuốt... Tên. Phải. Là ta.'
2. 'Kẻ Nuốt Tên. Ta vừa đọc rồi, phải không?'
3. 'Kẻ Nuốt... Ai đọc hộ ta với.'
4. 'Có chữ nào ta không nhận ra.'
Cut off: 'Ta đang đọc dở...'

**The master, once per run** (trigger `recite`):
- Ally: 'Nó lùi ra để đọc lại tên mình. Đừng để nó đọc hết!'
- Ally, dark: 'Đừng để nó đọc.'
- Stranger: 'Đến tên mình nó cũng phải đọc lại. Ngươi thì sao?'
- Hostile: 'Đọc đi. Rồi ngươi cũng phải làm thế thôi.'
- Hollow: 'Nó lẩm nhẩm gì thế? Nghe quen quen.'

The borrowed strokes rise only to about 0.3 per run. This does not fully solve that part.

**Done when.** tests/combat.test.ts, 40 seeds per bot:
1. The J-and-skills bot sees `b_devour` at least 0.6 times per run (today 0.15, prototype 0.8).
2. A bot that uses slots 1 and 2 only while he reads meets at least 3 readings per run and cuts off at least 80 % of them (prototype 3.3 of 3.6), and at most 60 % when both lessons were burned beforehand (1.7 of 3.6).
3. The J-only bot ends 'remembered' in at most 8 of 40 runs (today 24, prototype 1).
4. `halved` fires at most once in every run. The prototype fails this in about a quarter of them.
5. `recover()` during `fading` does not change his state, and burning a swallowed memory then still costs him strength.
6. Every run ends within 600 s.

Negative control: set `RECITE.most` to 0, and checks 1 to 3 must go red. Do not use `after = 1e9` for this: `digest()` copies that number into `worn`, he goes on reading, and check 2 can stay green.

## He opens his eyes: the moment the master forgets you is on screen

*feature, medium* · `src/game/Game.ts`, `src/game/engine/CameraRig.ts`, `src/game/world/ActorView.ts`, `src/game/audio/wireSound.ts`, `src/game/UiBridge.ts`, `src/ui/App.tsx`, `src/ui/styles.css`, `src/game/snapshot.ts`, `scripts/verify.mjs`, `scripts/shots.mjs`

**Why.** Burning his name is the heart of the game, and the player never sees it happen. 'Ngươi... vừa gọi ta là gì?' is spoken by a man outside the picture (D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/pics/bn-2-after1.png). The model already holds the answer: his eyes are shut in every picture, because an Ally does not need to look.

I rendered the shot closer than the prototype. At 3.1 m the eyes are a few pixels. At 2.1 m the look is unmistakable: D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/judge/eyes-a.png, with the memory burning beside him.

**How.**

**1. Trigger.** In Game.wire(): on `allegiance` from Ally to Stranger, when he is not hollow and it was not `forcePurge` (a flag set there keeps the reference shots), set `forget = 2.6`. This covers the dialog and a burn with `F`.

**2. Time.** The world stands still, so nobody can strike from outside the picture. In confirmPurge(): `loop.timeScale = 0; slowLeft = 2.6` instead of the usual slow motion. For a burn with `F`, set it in the allegiance handler. command() ignores fight keys while `forget > 0`, as it does for `purgeIn`.

**3. Camera.** New CameraRig mode 'witness', entered and left with a cut. With f = unit vector from master to ronin and d the distance:
- `wantAt = (m.x + f.x*d, 1.5 + 0.12*k, m.z + f.z*d)`, `wantLook = (m.x + f.z*0.31*d, 1.62 + 0.12*k, m.z - f.x*0.31*d)`.
- k eases 0 -> 1 between 0.4 and 1.4 s, and d goes from 3.1 to 2.1 with it: first the lamp in frame, then the face. With `calm`, hold k at 1.
- He stands on the left third and the card burns on the right.
- Hide the HUD except the dialogue box.
- Two traps. `inkShared.uSeeB` must follow the master in this mode too (today only for 'mentor'). The ronin (if nearer than 3.6 m) and any enemy within 1.2 m of the line from lens to master must be hidden for the shot, cloths included.

**4. Body.** MentorView gets `turn(realDt, t)`, because simDt is 0 and `puppet.update` ignores 0. Set his yaw to the ronin on the cut.
- 0 to 0.55 s: palm offered, amber lamp.
- 0.55 s: play 'turned', the lamp goes to the Stranger colour in 0.25 s, the hand drops. Pose: `{ hips: [0,-8,0], torso: [-2,-4,0], head: [-3,12,5], arm_upper_L: [-2,0,4], arm_lower_L: [-8,0,0] }`.
- 0.9 to 1.25 s: the eyes open.
- 1.1 s: only now show the line. Game holds the `line` event that arrives with the purge and sends it then. Move the 'turned' and 'word' sounds along with it.
- 2.6 s: cut back, time runs, today's Stranger stance.

**5. Eyes.** Two meshes on the `head` node at (±0.034, 0.126, 0.0925): `SphereGeometry(0.0145, 16, 12)`, linear colour (0.34, 0.31, 0.27), with a child pupil `SphereGeometry(0.0088, 12, 10)` at (0, 0.001, 0.0078), colour 0.004. `scale.set(1.15, 0.05 + 0.5 * open, 0.75)`. Add them to the EnemyView of kind 'mentor' as well.
- Ally and known: 0. Stranger, Hostile and hollow: 1.
- When he recognises you (*Còn Người Nhớ*) they close again. Nothing explains it.

The text stays as it is:
- 'Ngươi... vừa gọi ta là gì? Không. Ngươi chẳng gọi gì cả. Ngươi là ai?'
- or, for the oath: 'Lời thề tắt rồi. Vậy thanh kiếm kia không còn lý do gì để tha cho ta. Đứng yên đó.'

Prototype: D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/patch/src/game/probe.ts (openEyes, witness, lift).

**Done when.** Add `npc.frame` (his head projected to -1..1) and `npc.eyes` to snapshot(). verify: begin the first wave, lethal(), burn 'ten-su-phu' through the real dialog.
- After 30 ticks no line is on screen, and `npc.eyes` is 0.
- After 90 ticks |npc.frame.x| < 0.9, |npc.frame.y| < 0.9, `npc.eyes` > 0.9 and the line is 'turn-stranger-name'. Today he is outside the picture.
- Enemy positions and composure are the same as at confirmPurge.
- After 170 ticks the camera is 'follow', timeScale is 1, and the ronin and all enemies are visible again.
- Repeat with the ronin 1.5 m from the master: no pixel of the straw hat in the left half.
- An Ally and a 'known' master have eyes 0. forcePurge does not start the shot. programs() does not change.

## The purge dialog shows the loss in the courtyard before you confirm it

*graphics, medium* · `src/game/engine/MemoryEngine.ts`, `src/game/Game.ts`, `src/game/engine/CameraRig.ts`, `src/game/vfx/Vfx.ts`, `src/ui/PurgeModal.tsx`, `src/ui/styles.css`, `tests/memory.test.ts`, `tests/camera.test.ts`, `scripts/verify.mjs`

**Why.** This is the central choice of the game, and today it is a table of text. In artifacts/verify/purge-choice.png a 980 px opaque panel covers the ronin, and the rest of the picture is almost black. A player who reads nothing sees seven icons and one red button, already set to Nhất Thiểm.

The prototype proves the idea: D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/hands/proto2-purge-hoang-hon.png and D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/hands/proto2-purge-ten-su-phu.png.

**How.**

Selecting a card changes the world behind the dialog, and another card gives it back. The grade already glides on real time while the clock is stopped.

**MemoryEngine**
```ts
/** The deck as it would be after this fire. Nobody is told. */
imagine(id: string): MemoryEngine {
  const other = new MemoryEngine(this.clock);
  other.current = this.current;
  other.purge(id);
  return other;
}
```

**Game.imagine(id)**, called from PurgeModal with `useEffect(() => game.imagine(chosen), [game, chosen])`:
- `now = worldLayers(memory)`, `then = worldLayers(memory.imagine(id))`, every field `lerp(now, then, 0.7)`, then `pass.setTarget(then)`. The last third belongs to the fire.
- `ronin.setOath(after.bondStrength("oath"))`.
- Ink origin: remember it when the dialog opens. Move it to the ronin only while a World card is selected, and put it back for every other card. The prototype always moves it. Paper left by an earlier burn would then jump while the player looks at a sword card, and stay in the wrong place after confirming.

**What each domain shows**
- World: paper spreads from the kneeling ronin, the lanterns dim, or the pond dries.
- Bond: the sect cloak starts to burn or is gone. Do not show the master turning away here. That moment belongs to the shot after the fire ('He opens his eyes'), and showing it twice kills it.
- Combat: one still, dry grey stroke round the ronin, so these cards do not look free. New `Vfx.ghost(at | null)` holds one ribbon with uDry 1 at progress 0.3. It stays still because simDt is 0.

**Making the picture visible**
- During the purge phase `pass.focus = 0` and `pass.wound = 0.3` (today about 0.84).
- CameraRig gets `lift` 0..1, eased on real time. It is applied as `camera.setViewOffset(aspect * 1000, 1000, 0, 200 * lift, aspect * 1000, 1000)`, and as `clearViewOffset()` once it is below 0.001. The aspect form survives a resize, and all other pictures stay identical.
- CSS inside `@media (min-width: 1000px) and (min-height: 640px)`: `.purge { inset: auto 0 0; margin: 0 auto 12px; width: min(1240px, calc(100vw - 32px)); max-height: 46dvh; background: rgb(22 25 24 / 0.9) }`, `.purge::backdrop { background: none }`, burn button on the right of the card row. Below 740 px height use 52dvh and hide `.tip`.
- Smaller windows keep today's centred dialog with `lift` 0 and `focus` 1. Ask matchMedia with the same query.

**Confirm.** The purge event already sets the real target and the real cloak. Also call `ghost(null)`, restore the origin unless a World card burns, and set `lift` to 0.

**One more line.** Nothing in play ever says that `F` exists. From the second dialog on, while the player has never burned anything by choice, add this tip:
'Lần sau khỏi đợi gục: giữ F rồi bấm số, tự tay đốt thì đòn cuối mạnh gấp ba.'

**Done when.** Unit: `memory.imagine(id)` leaves `memory.state` the same object and emits nothing.

verify at 1440x810 with the dialog open:
- The mean saturation of the upper half of the frame is at least 0.12 lower with 'hoang-hon' selected than with 'nhat-thiem' (the designer measured 0.074 against 0.263), and comes back within 0.02 when 'nhat-thiem' is selected again.
- The ronin's `frame.y` lies above the dialog's top edge.
- Confirm 'nhat-thiem' after looking at 'hoang-hon': 200 frames later `world.ink` is 0 and `saturation` is 1.
- With 'den-long' already burned from another spot, select 'hoang-hon', go back to 'nhat-thiem' and confirm: the floor crop differs by less than 1 % from the same run without the detour. This fails if the origin leaks.
- After confirming and 120 frames, `camera.view` is null or disabled.

## The last picture tells the truth: only a sword in Vô Ngã, a burning lamp where the master fell

*feature, small* · `src/game/Game.ts`, `src/game/world/ActorView.ts`, `src/game/snapshot.ts`, `scripts/verify.mjs`

**Why.** Two endings say things the picture contradicts.
- *Vô Ngã*: 'Trên trang giấy trắng chỉ còn một thanh kiếm, và nó thấy đói.' The picture shows the ronin, whole (artifacts/verify/ending-no-self.png).
- Killing the master ends with 'Trên sân còn một chiếc đèn, chưa tắt.' In the code his body is gone 1.6 s after he falls, and his light fades with it.

The staged sword is one of the strongest images this game has: D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/pics/sword.png.

The third part of the proposal, a walk out over stones in the water, is left out. It is most of the effort, it needs another framing for the picture that already works best (ending-remembered.png), and it breaks four existing checks on that picture.

**How.**

**1. Sword.** Only for ending 'no-self' with `survived` true. Whoever fell gets the text about 'một Kẻ Vô Danh, tay cầm thanh kiếm', and there the man must stay.
- The ronin stands for 2 s, then dissolves over 5 s on real time. The proposed 5 s wait is longer than most people stay on the screen.
- `RoninView.leave(k)`: `setErode(k)` for ink and steel, the same k on the scarf's `ink.uErode` (keep a reference to that material, today it is local to the constructor), blades in the hand hidden from k = 0.25, root and all cloths invisible at k = 1. snap() calls `leave(0)`.
- At k = 0.25 his blade stands in the stone: `assets.clone("blades", "blade_" + player.blade.id)`, dressed like the ones in RoninView, position (x, y, z), rotation (PI - 0.1, 0.6, 0.07), point down. y = tip height - 0.06: katana 0.86, cleaver 0.99, spirit 1.21. If he died holding the boss's sword, that is the one that is hungry.
- Clone the three blades at load and hide them, so nothing compiles or allocates here.
- After that only the petals move. Music: pass an empty mood (sky, lantern, name 0), so only the wind is left.
- With `rig.calm`, show the sword alone from the first frame.

**2. Lamp.** For `mentorDefeated` and ending other than 'no-self', whose text says 'không đèn'.
- Lay `assets.clone("npc_master", "staff")` on the stone at (player.x + 1.3, 0.06, player.z - 0.2), lying across the picture, with its own dress and the amber glow (#ffb45e, 3.4).
- Light it with the existing `mentor.lamp`. Do not create a second PointLight: another light makes every lit material recompile (see the comment in MentorView). Let `carry()` accept the staff's `lantern_socket` as holder and set the colour to amber at intensity 2.4.
- It fades in over the first second. Next to 'Một ông lão nằm cạnh chiếc đèn. Ngươi khép mắt cho ông, rồi đứng mãi, không biết vì sao chưa đi.' the lamp alone is enough. Do not try to lay down a body made of rigid parts.

restart() hides both and gives the lamp back to the master.

**Done when.** Add `last: { ronin: boolean, sword: string | null, lamp: { x, y } | null }` to snapshot(), with lamp projected to the picture.

verify:
- no-self: after 1 s `ronin` is true and `sword` is null. After 8 s `ronin` is false and `sword` is the blade he held, and a crop at his old place differs from the crop at 1 s in more than 5 % of its pixels.
- Falling with nothing left: after 8 s the ronin still stands.
- Master killed and the oath burned: in a 120 px box round `lamp` more than 80 pixels are lamp-coloured (r > 205, r - b > 70), and none are in the same box with the feature switched off. Do not count the whole right half: the stone lanterns there are lit as well.
- Master killed in a no-self run: `lamp` is null.
- programs() does not change on the ending screen, and restart() after 8 s gives the same first frame as a fresh run.

## Whose words are on the card: your own fade, a stolen one is a dead man's, and the prompt says what it pushes out

*dialogue, small* · `src/game/narrative/recall.ts`, `src/game/narrative/lastWords.ts`, `src/game/narrative/consequences.ts`, `src/game/narrative/endings.ts`, `src/game/engine/MemoryEngine.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/CombatSystem.ts`, `src/game/vfx/Vfx.ts`, `src/game/Game.ts`, `src/ui/PurgeModal.tsx`, `src/ui/MemoryDeck.tsx`, `src/ui/Screens.tsx`, `tests/memory.test.ts`, `tests/npc.test.ts`, `scripts/verify.mjs`

**Why.** Two proposals about the same sentence, merged.
- A card goes Nguyên vẹn, Phai, Rạn vỡ, but its sentence never changes: a cracked 'Đêm Hội Đèn Lồng' still says 'Một ngàn ngọn đèn, và ai đó nắm tay ta.' In a game about forgetting, nobody can watch himself forget.
- A robbed soldier dies with '...', and his card says the same for everybody: 'Ký ức của một người lính không còn ai nhớ tên.'
- Stealing has a cost that nobody mentions. In my baseline a living stolen memory was replaced without a word in 20 of 40 runs at 40 % parry, 39 of 40 at 70 % and 40 of 40 at 95 %, while the prompt only said 'Đoạt Vạn Danh Trảm'.

**How.**

**1. New src/game/narrative/recall.ts: `recall(card): string`.** Use it wherever `card.text` is shown today: PurgeModal's blockquote, the tooltip in MemoryDeck, the rows of the pause menu, and Vfx.paintCard.

| Card | Phai | Rạn vỡ |
| --- | --- | --- |
| Nhất Thiểm | 'Đường kiếm đầu tiên ta học được, vào một sáng lạnh.' | 'Một đường kiếm. Trời lạnh.' |
| Nguyệt Luân | 'Vầng trăng vỡ. Trên lưỡi kiếm, hay dưới nước?' | 'Có gì đó vỡ làm đôi.' |
| Hoàng Hôn Thanh Vân | 'Màu trời trên một đỉnh núi, ngày ta đi đâu đó.' | 'Một màu. Không nhớ là màu gì.' |
| Tên Sư Phụ | 'Vô T... Người nhặt ta về từ đâu đó.' | 'Có người từng nhặt ta về.' |
| Hồ Soi Trăng | 'Mặt nước từng trả lại một khuôn mặt.' | 'Một khuôn mặt, không rõ của ai.' |
| Đêm Hội Đèn Lồng | 'Nhiều đèn lắm, và ai đó nắm tay ta.' | 'Tay ta còn ấm, không biết vì sao.' |
| Lời Thề Tông Môn | 'Kiếm này không chém người đã... cho ta.' | 'Kiếm này không chém ai đó.' |

I shortened the cracked lines of Hồ Soi Trăng and Đêm Hội: as proposed they were longer than the whole memory.

Trap: the purge event carries the card already Voided. Paint the burning card with `{ ...card, decay: previous }`, or every card burns with 'Ngươi không còn nhớ đây là gì.' on it.

In the purge dialog the column 'Phai theo' shows under each name the sentence it would become. A tooltip would be missed.

**2. A Bond taken back from the master is his memory of you** (`origin === "stolen" && domain === "Bond"`):
- Tên Sư Phụ: 'Ta nhặt nó ở bãi tha ma. Nó không khóc, chỉ nắm chặt tay áo ta.'
- Lời Thề Tông Môn: 'Nó quỳ mà run. Ta bảo: kiếm này, đừng chém ta.'
On `reclaim`, show the card unburned for 2.2 s (`vfx.showCard`, uProgress 0) under the 3.4 s beat on his face.

**3. The soldier's sentence.** `EnemyAI.words` is dealt at spawn from a counter plus the run's offset, not from the seeded random stream, which would change every recorded run. Stealing Xuyên Hồn Thích from a soldier uses `{ ...STOLEN_CARDS.thich_hon, text: <his sentence>, voice: words }`, with a new optional `voice?: number` on MemoryCard. At that moment his sentence also appears as his voice line, so when he dies with '...' the player has just read what is missing. The pause menu shows only the skill hint for cards with a skill: add the sentence under it when `voice` is set.

**4. The prompt tells the price.** Move the slot search out of steal() into `slotFor(id)` and let Game.offer() use it. If the slot holds another living card: 'Đoạt Vạn Danh Trảm, quên “Xuyên Hồn Thích”'. Not pressing E is now a choice.

**5.** Burning a soldier's card while he is already dead adds to `body`: 'Không còn ai nhớ người lính ấy nữa.' (`voice !== undefined` and no living owner).

**6. If his card is still alive at the end**, one sentence follows the text of 'remembered', 'known' or 'fragment':
- cây hồng: 'Ngươi nhớ nhà mình có một cây hồng. Mà ngươi được nhặt về từ bãi tha ma.'
- đợi cơm: 'Chiều nào ngươi cũng thấy phải về, vì có người đợi cơm. Không ai đợi cả.'
- còn nhớ mình: 'Có lúc ngươi thấy ghen với chính mình, như một người đứng ngoài nhìn vào.'
- lính thay anh: 'Ngươi nhớ mình có một người anh, và đã đi lính thay anh. Chuyện ấy chưa từng xảy ra với ngươi.'
- gọi dậy: 'Sáng nào ngươi cũng đợi một giọng gọi dậy. Đó không phải giọng của người cầm đèn.'
- giữ tên: 'Trên đầu lưỡi ngươi có một cái tên. Không phải của ngươi, cũng không phải của ai ngươi quen.'
Do this part last: bots that always steal still carry him at the end in only 15 of 180 runs, so it pays off only once part 4 is in.

**Done when.** Unit:
- For each of the seven own cards the three sentences are all different, and the cracked one is shorter than the whole one.
- After two World burns recall() of the third World card is its cracked line. After reclaim('ten-su-phu') it begins with 'Ta nhặt nó'.
- For each of the six soldiers the stolen card's text equals the sentence he would have said, and lastWords then gives '...'.
- `slotFor` names the slot that steal() then uses, for a full deck, a deck with a burned card and a deck with an empty slot.
- The ending contains the soldier's sentence while his card lives, and not after it was burned or replaced.

verify:
- Burn 'ho-soi-trang', open the dialog, choose 'den-long': the blockquote reads 'Nhiều đèn lắm, và ai đó nắm tay ta.'
- The text handed to the burning card is never 'Ngươi không còn nhớ đây là gì.'
- With slot 5 filled by a soldier, parry the boss's slam: the prompt contains 'quên “Xuyên Hồn Thích”'. With an empty slot it does not contain 'quên'.

## Nhường Tên: at his last letter the boss begs for a name, and you can give him your master's

*feature, large* · `src/game/combat/moves.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/CombatSystem.ts`, `src/game/engine/MemoryEngine.ts`, `src/game/engine/Encounter.ts`, `src/game/narrative/NPCSystem.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/bossVoice.ts`, `src/game/narrative/endings.ts`, `src/game/narrative/objective.ts`, `src/game/world/ActorView.ts`, `src/game/Game.ts`, `src/game/UiBridge.ts`, `src/ui/Hud.tsx`, `src/ui/App.tsx`, `src/ui/MemoryLog.tsx`, `README.md`, `tests/combat.test.ts`, `tests/npc.test.ts`, `tests/memory.test.ts`, `scripts/verify.mjs`

**Why.** Memories are the only currency, yet the game has only two verbs for them, burn and steal. A competent player never meets a temptation. In my baseline all 120 bot runs that parry 40 % or more ended in 'Còn Nhớ Mình', and at 95 % parry nothing burned at all. The set-up is already in the script and never pays off: 'Từng là một đệ tử của ta', 'Ta đây. Cả hai đứa.', 'Sư... phụ?'.

I re-ran the prototype. At 40 % parry the plea appears in 40 of 40 runs, giving ends 'given' in 40 of 40, and mashing J ends 'remembered' in 40 of 40.

It has one hole. My bots that know nothing about the plea still gave the name away in 3 to 9 of 40 runs, because `E` for an extract landed in the same second.

**How.**

The blow that would kill him does not, if the master is an Ally and 'Tên Sư Phụ' is not burned. He sinks to his knees and asks.

`export const PLEA = { time: 7, deaf: 1.4 } as const;`

**Rules**
- damageEnemy: boss, `hp <= damage`, Ally, card `ten-su-phu` alive and not in `spent` -> `enemy.beg()` (hp 1, `move = null`, state `begging`). Set `extractState = null`, emit `regurgitate` for everything he swallowed, then `begging`.
- For 1.4 s he hears nothing: neither a cut nor `E` counts. The prototype protects only against J. After that any cut kills him. After 7 s he dies by himself with the lines he has today.
- `E` -> `memory.give("ten-su-phu")`: decay Voided, new log kind `given` ('Trao', note 'Trao cho Tuyết Hành'), nothing else fades, `purges` does not count it, an anchor on it returns to the hand. The boss enters `pupil` (`alive` false). `npc.receive()` patches `{ buff: null, hints: false, turning: null, known: true }`, so no later fire turns the master.
- decideEnding: `if (known && memory.gave) return "given";` first.

**Traps**
- interrupt() and falter() return early for `begging` and `pupil`. When the last blow is a swallowed memory burned in the purge dialog, recover() runs right after it and knocks him out of the plea.
- Game.fixed must not dispose a `pupil`, and `ended` must not hide his view.
- collide() keeps him solid.
- No `bossDown` bark and no silence after a gift.
- listen(): a begging boss counts as `fight: 0`, so the drums stop while he asks.

**Prompt** in the place of the extract ring, same ring over 7 s, both keys dimmed for the first 1.4 s:
- `E` 'Trao “Tên Sư Phụ” cho nó'
- `J` 'Không. Kết thúc cho nó'
- Objective: 'Nó đang xin ngươi một cái tên'

**Lines**
- Boss asks: 'Đừng... Cho ta một cái tên. Một cái thôi.'
- Master, Ally: 'Nó xin con đấy. Cho hay không, ta không trách.' Dark: 'Nó xin đấy.'
- Boss, name whole or faded: 'Vô Trần... Sư phụ. Con về trễ.' Cracked: 'Vô... Vô gì? Thôi. Chừng ấy cũng đủ ấm.'
- Boss, refused with J: 'Ừ. Giữ lấy. Đừng làm như ta.'
- Master, 3 s after the gift: 'Tuyết Hành đấy à. Vào đây cho ấm.' At that moment the bar writes 'Tuyết Hành'.
- Talk (`given-talk`, priority 14, above the `known-talk` lines): 'Nó nhớ ra ta rồi, còn con thì quên. Ta có hai đứa học trò, mà chưa lúc nào đủ cả hai.' Answer 'Con từng biết người à?' -> 'Biết. Con gọi tên ta nghe hay lắm. Thôi, để nó gọi thay một lúc.' Then 'Cúi đầu, rời đi'.

**Sixth ending.** Title 'Nhường Tên', subtitle 'The Name Given Away', text 'Tuyết Hành gọi được tên người. Ngươi thì không. Ba người cùng xuống núi, và suốt đường ngươi cứ hỏi nhỏ hắn: ông lão cầm đèn kia tên là gì?'

**Next run** (`start-given`): 'Con về rồi. Đêm qua ta mơ có người gọi tên ta, giọng không phải của con. Lại đây, trước khi chúng kéo tới.'

**Picture.** `HELD.kneel` for the boss, erosion held at the 0.12 scar, mouth glow turned from spirit to lamp colour. In the last picture he stands at (player.x - 0.6, player.z - 3.0), behind the ronin and right of the text. That spot is only calculated: look at the screenshot.

Prototype of the rules: D:/claude-tmp/claude/s/698522844838/scratchpad/review5-out/hands/proto/src.

**Done when.** Unit, 40 seeds at 40 % parry:
- The plea appears in 40 of 40.
- Answering with E after 2 s gives 'given' in 40 of 40, with `purges` unchanged and Lời Thề still Intact.
- Mashing J gives 'remembered' in 40 of 40, with the kill never earlier than 1.4 s after the plea starts.
- The ordinary bot, which presses E in every extract window and knows nothing of the plea, never gives the name within the first 1.4 s. The prototype fails this.
- Doing nothing ends the plea after 7 s, and the run ends.
- With the name burned first he never begs, in 20 of 20 runs, and every run ends.
- `combat.recover()` during the plea leaves him in `begging`.

verify: the prompt shows both keys, the deck shows the card as given, the speaker reads 'Người cầm đèn', the ending screen says 'Nhường Tên', and the boss is inside the last picture.
