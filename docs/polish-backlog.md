# Polish backlog

Details for the open items in [memory-log.md](memory-log.md), from the review of the state after round 7.
Every bug here was checked by a second reader. File names and lines refer to the code at that time.

## Lines that are false in the run they describe, and a talk that ends itself

*bug* · `src/game/narrative/NPCSystem.ts`, `src/game/narrative/endings.ts`, `src/game/narrative/dialogue.ts`, `tests/npc.test.ts`

**Why.** Verified.
(5) Encounter.update() calls npc.update() every tick, so a Stranger you are talking to turns Hostile mid-sentence: bark() clears `talking` and the answers vanish.
(1) endingText() returns the fixed 'Ngươi quên vài đường kiếm, quên vài buổi chiều' for nearly every remembered run. verify/ending-remembered.png shows it above three World cards marked 'Nguyên vẹn', and a run with zero burns gets the same text.
(2) After burning a stolen move, after-fear still claims he has counted nothing, because combatLost is only set for his own lessons.
(3) after-greet asks whether he remembers a name he already said aloud at bossIntro.
(4) Falling with nothing left to burn prints the survivor's No-Self text.

**How.**

Order: (5), (1), (2), then (3) and (4).

(5) NPCSystem.update(): first line `if (this.talking) return;`. Both `turning` and `drawIn` then wait for the end of the sentence.

(1) endingText, ending 'remembered': keep the all-World-burned variant first. Otherwise read memory.state.log entries of kind 'purged'. The log is needed because a Voided card can be overwritten by a theft.
- No entries: 'Ngươi không đốt gì cả. Vết nào ngươi cũng nhớ, vết nào cũng đau, và vết nào cũng là của ngươi.'
- Otherwise build parts without duplicates: any Combat entry -> 'quên vài đường kiếm'; cardId hoang-hon -> 'quên một buổi chiều'; ho-soi-trang -> 'quên một mặt hồ'; den-long -> 'quên một đêm hội'. Text: `Ngươi ${parts.join(', ')}. Nhưng ngươi còn biết ai cầm đèn đi trước mình, và ngươi thưa khi người ấy gọi tên.`

(2) after-fear: 'Mỗi lần con đốt thứ của chính mình, ta đều đếm. Hôm nay ta chưa phải đếm lần nào.'

(3) The choice label 'Người còn nhớ tên nó không?' becomes 'Tên ấy là người đặt cho nó à?'. after-name becomes 'Tuyết Hành. Ta đặt vào một sáng tuyết. Từ giờ con giữ giúp ta.'

(4) endingText, ending 'no-self' and !survived (after the existing kept-card case): 'Không còn gì để đốt. Sáng mai dưới cổng núi có thêm một Kẻ Vô Danh, tay cầm thanh kiếm không nhớ là của ai.'

Wording, same commit:
- ally-parry, last sentence -> 'Đòn con lấy rồi, nó không dùng được nữa.'
- after-world -> 'Nắm lấy tay áo ta. Đường xuống núi không còn như con nhớ đâu.'
Leave hollow-talk as it is.

Tests: change the expectation at tests/npc.test.ts line 255 (zero burns). Add a table for endingText: no burns, only Combat, each single World card, both domains, all World, fallen. Add: purge a Bond, npc.talk(), update(30) -> still Stranger and inConversation; closeTalk(), update(9.1) -> Hostile.

**Done when.** In the table test every ending text names exactly the losses that happened. verify/ending-remembered.png (Combat burned, World whole) no longer mentions afternoons. A Stranger never turns on you while the answer list is open.

## The third way: he recognises you, you lower the sword (new ending 'Còn Người Nhớ')

*dialogue* · `src/game/combat/CombatSystem.ts`, `src/game/engine/MemoryEngine.ts`, `src/game/engine/Encounter.ts`, `src/game/narrative/NPCSystem.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/endings.ts`, `src/game/Game.ts`, `src/ui/Hud.tsx`, `scripts/verify.mjs`, `tests/npc.test.ts`, `tests/combat.test.ts`, `README.md`

**Why.** After the third parry the hostile master says 'Đừng đỡ nữa. Ta sắp nhớ ra rồi.', but the player cannot act on it: above half strength E gives extractFailed and the prompt reads 'Không còn đòn để đoạt'. He can only be killed or robbed. The Memory Thief ending ('Ngươi nhớ người. Người không còn nhớ ngươi') has no mirror image.

**How.**

RULE. CombatSystem.yields(enemy) = enemy.def.kind === 'mentor' && npc.recognised && !reclaimable(enemy). Three parries without cutting him below half and E means mercy; below half E still means theft. Encounter's 'parry' listener runs before Game's, so `recognised` is already true when the third prompt is drawn.

PRICE, printed on the prompt: 'Buông kiếm, và mọi đòn đã đoạt' ('Buông kiếm xuống' if nothing was stolen). ExtractPrompt takes a finished label instead of always writing 'Đoạt'. MemoryEngine.letGo() sets every living stolen Combat card in `active` to null and logs kind 'released', note 'Buông xuống cùng thanh kiếm'. CombatSystem forgets swallowed ones, sends each to its living owner through recall()/'recalled', and resets the blade to katana.

CODE. tryExtract, right after the reclaim branch: if yields -> letGo(), enemy.leave(), npc.recognise(), emit 'lowered', return true. NPCSystem.recognise(): drawIn = null; patch { allegiance: 'Ally', buff: null, hints: false, turning: null, engaged: false, known: true }; emit 'allegiance'; bark('known'). onPurge: a Bond burned while `known` only barks and never turns him again. Game: move the body swap out of the 'reclaim' handler into unmask(enemy) and reuse it; beatLeft = 3.4; the lamp goes amber through the allegiance event. reset() clears known.

LINES (LineCondition.known; the talk lines need priority 12 to beat the after-* lines).
- known: 'Là con. Ta nhận ra rồi. Con quên ta cũng được, ta nhớ cho cả hai.' / worldLost 2+: 'Là con. Đứng gần đèn.'
- talk: 'Con nhìn ta như nhìn người qua đường. Không sao. Hồi ta mới nhặt con về, con cũng nhìn thế.' Choice 'Con tên là gì?' -> 'Xuống tới chân núi ta nói. Phải có gì cho con đi theo chứ.' / dark: 'Đi theo đèn.'
- purge Bond: 'Quên nốt câu ấy rồi à. Để ta nhớ giùm.'
- preview(): 'Người nhớ thay ngươi rồi.'
- status panel: 'Người nhớ ngươi. Không còn trợ lực.'

ENDING 'known' (decideEnding gets known && survived; right after 'thief', before 'no-self'). Title 'Còn Người Nhớ', subtitle 'Someone Remembers'.
- Name burned: 'Người nhớ ngươi. Ngươi không còn nhớ người. Suốt đường xuống núi, ông lão cầm đèn kể về một đứa trẻ nhặt được ở bãi tha ma, và ngươi hỏi: rồi đứa bé ấy sau ra sao?'
- Only the oath burned: 'Ngươi quên mình đã thề gì. Người thì nhớ, cả giọng run hôm ấy. Người bảo thế là đủ cho hai người.'

This is at the upper size limit. If it does not fit, ship rule, body swap, 'known' lines and ending first, and the talk, purge and preview lines next round.

**Done when.** Unit: three echoes at full strength -> tryExtract() is true, no stolen cards are left, the blade is katana, the state is known and Ally, purging the other Bond never turns him, and the ending is 'known'. With hp at 40 % the same input still gives 'thief'. A new verify picture shows the amber lamp back and the 'Đồng minh' badge under the name 'Người cầm đèn'.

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

## Three framings that lose their subject: two foes, the master's lamp, the boss entrance

*graphics* · `src/game/engine/CameraRig.ts`, `src/game/Game.ts`, `src/game/snapshot.ts`, `tests/camera.test.ts`

**Why.** (a) bond-purged.png, a README picture, has the ronin half cut at the left edge, the hostile master from behind, the boss at the right edge and nothing in the middle. The rig knows one focus, so with two foes only 75 % of random layouts show both, and the view swings each time `target` flips. (b) MentorView says his lantern shows whose side he is on, yet it is cropped or out of frame in bond-ally, bond-reclaimed and bond-stranger. (c) In boss-arrival.png the camera should look up at the boss, but the ronin in front is taller on screen and covers his arm.

**How.**

All in CameraRig.frame(), plus a new field `threat: Vec2 | null` in CameraSubject. Game.subject() and snapshot's subjectOf() fill it with the other living, non-spawning enemy: one that is attacking first, else the nearest.

(a) Follow, with focus and threat: `off = angleDelta(focusYaw, threatYaw)`.
- `want = focusYaw + off * 0.5 + 0.3 * (1 - Math.min(1, Math.abs(off) / 0.6))`.
- If `Math.abs(angleDelta(this.yaw, want)) > Math.PI / 2`, add Math.PI: the other side of the bisector shows both as well.
- `spread = Math.abs(Math.sin(off / 2)) * Math.max(gap, threatGap)`; `distance += Math.min(3, 0.55 * spread)`; `height += 0.1 * spread`.
- wantLook uses the midpoint of the two foes times `share`.
The bisector is the same whichever foe is the target, so the see-saw stops. Ease the threat weight in and out over about 0.4 s, so a death does not snap the view.
Duel: centre on the centroid of the three, `d = Math.max(4.6 + s.focusHeight * 0.8, 1.6 + 0.8 * extent)`, and flip the sign of the 1.12 side angle when the threat would stand between camera and pair. Without a threat, follow and duel stay exactly as today, so combat.png does not move.

(b) Mentor mode: back 1.5 -> 2.1, side -1.35 -> -1.7, height 1.78 -> 1.6, look height 1.02 -> 1.45. His waist stays above the choice box.

(c) Reveal: a staged low shot instead of the pull-in, blended by s.reveal: `side = player.x >= focus.x ? -1.8 : 1.8`, at = (focus.x + side, 0.6, focus.z + 5.4), look = (focus.x, 2.0, focus.z). He cannot be fought for those 1.4 s, so the ronin may leave the frame.

**Done when.** tests/camera.test.ts builds the rig without a renderer, runs 3 s of update for 200 seeded layouts and finds both foes at |ndc.x| < 0.92. The whole lamp is visible in bond-ally, bond-stranger and bond-reclaimed. In boss-arrival the boss is at least 1.5 times as tall as any other figure. bond-purged.png shows all three.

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

## Strokes stop burying the fighters: a real ink splat, and a sweep that parts around the ronin

*glsl* · `src/game/vfx/inkErosionShader.ts`, `src/game/vfx/inkMaterial.ts`

**Why.** In boss-half.png the boss's sweep lies over the ronin as an opaque sheet at the moment he is hit: his blue robe averages (124,110,153), the colour of the stroke. The splats there and in extract.png are even spiky stars, closer to a comic-book burst than to thrown ink, because `reach` in KIND 2 is a constant plus two smooth noises.

**How.**

All in inkErosionShader.ts. No new program or texture.

1) KIND 2: few long fingers, detached drops, a darker wet edge. Replace `fingers`, `reach` and `mass`:
```
float grow = 1.0 - pow(1.0 - min(1.0, p * 2.4), 3.0);
float sector = ink_fbm(dir * 3.4 + uSeed * 3.0);
float spike = pow(ink_noise(dir * 9.0 + uSeed), 3.0);
float reach = min(0.16 + 0.34 * sector + 0.62 * spike, 0.95) * grow;
float mass = smoothstep(reach, reach - 0.06, r);
vec2 cell = c * 7.0, id = floor(cell);
vec2 jit = vec2(ink_hash(id + uSeed), ink_hash(id + uSeed + 7.3));
float size = 0.06 + 0.18 * ink_hash(id + uSeed + 3.1);
float drops = smoothstep(size, size * 0.6, length(fract(cell) - 0.25 - 0.5 * jit)) * step(0.62, ink_hash(id * 1.7 + uSeed));
drops *= smoothstep(0.30, 0.45, r) * smoothstep(grow, grow * 0.85, r);
paint *= mix(1.0, 0.5, smoothstep(0.55, 0.95, r / max(reach, 0.05)));
mass = max(mass, drops);
```
grit, need, pool and rim stay.

2) Veil for KIND 0 and 2. The vertex shader passes `vWorld = (modelMatrix * vec4(position, 1.0)).xyz`. Put `uSeeA` in erosionShared and let inkShared.uSeeA reference that same object (inkMaterial already imports this file). Before `body *= uOpacity`:
```
vec3 ray = uSeeA - cameraPosition; float len = length(ray); ray /= len;
vec3 q = vWorld - cameraPosition; float along = dot(q, ray);
vec3 off = q - ray * along; off.y *= 0.45;                 // a standing figure, not a ball
float veil = smoothstep(0.30, 0.80, length(off));
body *= mix(mix(0.22, 1.0, veil), 1.0, step(len - 0.15, along));
```
Only paint between the camera and the ronin thins; strokes behind him keep full strength. The parry glint is also a KIND 2 splat (0.5 m, 0.24 s): check that it still reads as a flash on the blade.

**Done when.** In boss-half.png the ronin's robe reads dark blue through the sweep (mean of x 490-550, y 400-470 below 80, about 129 today) while the rest of the arc looks as before. The splats in extract.png and erosion-scrub.png differ from each other and have loose drops. The check 'erosion paints a stroke and then eats it' stays green and the program count is unchanged.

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
