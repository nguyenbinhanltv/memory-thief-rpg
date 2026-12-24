# Polish backlog

Details for the open items in [memory-log.md](memory-log.md), from the review of round 1. Every bug here was
checked by a second reader. File names and lines refer to the code at that time.

## Endings that say what you did, including that you killed your master

*dialogue* · `src/game/narrative/endings.ts`, `src/game/engine/Encounter.ts`, `src/ui/Screens.tsx`, `tests/npc.test.ts`

**Status.** The silence of a boss intro in ink and the single steal line belong here too.

**Why.** Every surviving run with a burned Bond ends with the Mentor dead, yet the Fragmented text never mentions it. It claims the name is lost even when only the oath burned. A dead ronin 'walks down the mountain', and Remembered says he waits at the foot of the mountain while he stands beside the ronin.

**How.**

endings.ts: endingText(memory, { ending, survived, mentorDefeated }): string, first match wins.
1. Not survived and a pinned card exists: `Ngươi giữ “${card.name}” đến cùng. Nó ở lại. Ngươi thì không.`
2. fragment, mentorDefeated, memory.bondStrength('name') > 0: 'Ngươi vẫn nhớ tên người. Ngươi chỉ quên lời thề không được chém người. Trên sân còn một chiếc đèn, chưa tắt.'
3. fragment, mentorDefeated, name burned: 'Một ông lão nằm cạnh chiếc đèn. Ngươi khép mắt cho ông, rồi đứng mãi, không biết vì sao chưa đi.'
4. remembered and allVoided('World'): 'Trời trắng, nước trắng. Ngươi không còn biết đây là đâu. Nhưng có người nắm tay áo ngươi, và ngươi biết tên người ấy.'
5. remembered otherwise: 'Ngươi quên vài đường kiếm, quên vài buổi chiều. Nhưng ngươi còn biết ai cầm đèn đi trước mình, và ngươi thưa khi người ấy gọi tên.'
6. Otherwise ENDINGS[ending].text (No-Self unchanged).

RunSummary gets text: string, filled in Encounter.finish. EndingScreen and exportRun print summary.text instead of ENDINGS[id].text. Titles, ids and decideEnding stay as they are.

**Done when.** One unit test per branch. A run with only Lời Thề Tông Môn burned and one with only Tên Sư Phụ burned show the same title and two different texts. The Markdown export matches the screen.

## Pause menu lists the memories you carry, with a visible anchor button, and text stays readable on parchment

*ui* · `src/ui/Screens.tsx`, `src/ui/App.tsx`, `src/ui/styles.css`

**Why.** What a skill does is only in a mouse tooltip, and the World-Anchor is a 26 px button at opacity 0 until hovered. No picture or control list shows it. On parchment the empty slot, the struck-through names of the No-Self ending and the focus ring fall to between 1.6:1 and 2.9:1 contrast.

**How.**

Screens.tsx: CarriedMemories list in PauseMenu above Controls, given state.memory. One row per card, active slots first:
- <kbd> slot number for active cards
- Glyph, name, DECAY_LABEL
- SKILLS[card.skill].hint, or card.text for passive cards
- a real text button 'Neo lại' / 'Gỡ neo' with aria-pressed, calling game.togglePin(card.id). Show it only when memory.anchors > 0 or the card is pinned, never for Voided cards, whose row is struck through.
Heading 'Ký ức còn giữ', and one line under it: 'Neo giữ một ký ức qua đúng một lần đốt.' Two columns beside Controls above 1080 px, one below.

styles.css:
- .remains [data-decay="Voided"] .glyph { opacity: .42 } and .remains [data-decay="Voided"] :is(span, small) { opacity: .75 } instead of fading the whole row.
- .card[data-empty] { background: rgb(22 25 24 / 0.86) }.
- :focus-visible { outline: 2px solid var(--lamp); outline-offset: 2px; box-shadow: 0 0 0 6px var(--ink); }. Leave .purge .card:has(:focus-visible) alone.

**Done when.** Pause, Tab to 'Neo lại' on Tên Sư Phụ, press Enter: the row shows 'Gỡ neo', the HUD card gets its lamp border, and the next purge dialog shows 'Đang neo'. In ending-no-self.png all burned names are readable and the focus ring is visible on both buttons. In world-ink.png the empty slot text is readable.

## Figures stand on the stone, and stand still when the run ends

*bug* · `src/game/anim/Puppet.ts`, `src/game/combat/CombatSystem.ts`, `src/game/Game.ts`, `src/game/snapshot.ts`, `tests/puppet.test.ts`, `tests/combat.test.ts`

**Status.** Standing still at the end is done (round 2). Left: the feet.

**Why.** Verified. Hand-tuned lifts bury feet up to 13 cm, and in combat.png the grunt's shin runs straight into the floor. On the ending screen the ronin keeps running on the spot and trembles up to 7.7 cm, because velocity and prev freeze at their last values.

**How.**

Puppet.ts: add plant(dt) at the end of update() for bases 'ronin' and 'grunt'.
- Sole points under each leg_lower pivot: ronin (0,-0.52,0.19) and (0,-0.52,-0.08); grunt (0,-0.50,0.18) and (0,-0.50,-0.075).
- After the slerps set hips.position.y = restY + lift and call root.updateMatrixWorld(true). Take low = min(y of the four points) - root.position.y, reusing one scratch Vector3.
- want = low < 0 ? -low : (speed < 0.3 ? -low : 0); ground += (want - ground) * (1 - exp(-28 * dt)); ground = Math.max(ground, -low); hips.position.y = restY + lift + ground.
- The clamp matters: smoothing alone still leaves fast strikes below the floor.
- Expose the lowest sole height in snapshot() for the ronin and each grunt.

CombatSystem.settle(): player.vel.x = player.vel.z = 0; copy player.pos into player.prev; call player.stand(0) unless he is kneeling. For each enemy copy pos into prev and set speedNow = 0. Call it first in the encounter 'ended' handler in Game.wire().

Add snapshot().player.view = { x, z } read from ronin.root.position.

**Done when.** tests/puppet.test.ts builds hips and legs from Object3Ds with the pivots of build_assets.py (ronin 0.98/0.93/0.52, grunt 0.96/0.90/0.50). The lowest sole stays above -0.02 m through idle, every held pose and every clip key. combat.png shows the whole black boot on the stone. A run that ends while W is held gives speed 0 and an identical view position 30 ticks later.

## Hot edges that keep their ink: parry rim on the enemy, ember and char on the burning card

*glsl* · `src/game/vfx/inkMaterial.ts`, `src/game/world/ActorView.ts`, `src/game/Game.ts`, `src/game/vfx/inkErosionShader.ts`

**Status.** The card is done (round 3) and the flash follows the rim (round 1). Left: the parry rim.

**Why.** The two most important close-ups lose their contrast to the filmic curve. In combat.png the parried grunt is a flat beige mannequin with no red lacing. The burning memory card shows a pale peach stain, with no black char and no bright line.

**How.**

inkMaterial.ts, replace the even flash mix:
float hot = uFlash * mix(0.04, 1.0, pow(1.0 - facing, 1.6));
outgoingLight = mix(outgoingLight, uFlashColor, hot);
outgoingLight += uFlashColor * uFlash * smoothstep(0.70, 0.95, 1.0 - facing) * 1.2;

ActorView.hitFlash(color, amount, rate = 7) stores the rate for fade(). Game passes 4.5 for the parry flash only, so the rim lasts through the hit-stop.

inkErosionShader.ts, KIND 3:
float fray = (ink_noise(q * vec2(52.0, 38.0) + uSeed) - 0.5) * 0.045; // added to front
need = p * 1.53 - 0.06; // so the frayed edge is fully gone at p = 1
float lit = step(0.001, p);
float lip = smoothstep(0.045, 0.008, near) * lit;
paint = mix(face.rgb, vec3(0.30, 0.16, 0.07), smoothstep(0.30, 0.13, near) * 0.6 * lit);
paint = mix(paint, INK * 0.35, smoothstep(0.17, 0.05, near) * lit);
float flick = 0.75 + 0.5 * ink_noise(q * 34.0 + vec2(p * 46.0, -p * 31.0));
rim = body * lip * flick;
Final colour for KIND 3: paint + uEdge * rim * (1.1 + 1.5 * lip).

No new uniforms.

**Done when.** In combat.png the grunt's chest plate stays below about 60 in every channel, with its red lacing readable inside a bright gold contour. During a burn, scrub(0.35), 0.5 and 0.7 read from paper to hole as brown singe, black char, one thin glowing orange line, then nothing. An unburned card is unchanged, and nothing is left at scrub(1).

## Pause, log and deck keep their state: no surprise resume, no dead W key, no re-burning cards

*bug* · `src/game/Game.ts`, `src/game/engine/Input.ts`, `src/ui/App.tsx`, `src/ui/MemoryDeck.tsx`, `src/ui/styles.css`, `scripts/verify.mjs`

**Status.** The log, the pause menu and the burned cards are done (round 2). Left: movement keys held through a pause.

**Why.** Verified. Esc, L, L drops the player from the pause menu straight into the fight. Esc can close a hidden talk instead of the menu. Tab walks behind the pause menu and can spend the World-Anchor unseen. Held movement keys are dead after a pause or a purge. Every burned card flares again each time a conversation closes.

**How.**

Game.ts:
- private logFromPause = false. toggleLog(): const { logOpen, phase } = ui.get(); if (!logOpen) this.logFromPause = phase === 'paused'; ui.set({ logOpen: !logOpen }); this.setPaused(!logOpen || this.logFromPause). Clear the flag in restart().
- 'pause' command, in this order: logOpen, then phase 'paused' (resume), then inConversation (closeTalk), then pause.
- Remove the input.clear() calls from setPaused, openPurge and confirmPurge. keyup and blur already keep `held` correct, and fixed() ignores axes outside 'playing'.

Input.ts: if (event.repeat) { if (AXES[event.code]) this.held.add(event.code); return; }

App.tsx: pass covered={state.phase === 'paused' && !state.logOpen} to PlayHud and use inert={hidden || covered}. Keep data-dim for the purge only. Render TopBar only when the log is closed.

MemoryDeck.tsx: move the filled branch of Slot into a Card component with key={card.id}. const [from, setFrom] = useState(card.decay); if (from === 'Voided' && !burned) setFrom(card.decay). Set data-burning={(burned && from !== 'Voided') || undefined} on the li.

styles.css: move animation: burn 1.3s from .card[data-decay="Voided"] to .card[data-burning].

**Done when.** verify.mjs: Escape, L, L ends in 'paused' with .pause visible; L, L while playing ends in 'playing'. keyboard.down('KeyW'), Escape, Escape, 20 ticks moves the ronin with no second key press. 12 Tab presses in the menu never focus inside .hud. After forcePurge, talk and Escape there are 0 running 'burn' animations; straight after a forcePurge there is 1.

## The Hostile turn gets its own beat, and objective, name and voice agree with the fight

*bug* · `src/game/narrative/NPCSystem.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/objective.ts`, `src/game/Game.ts`, `src/game/combat/CombatSystem.ts`, `tests/npc.test.ts`

**Status.** The beat and the objective are done (round 2). Left: one name for him in the foe bar and the box, and a word when the boss dies first.

**Why.** Verified. His line on turning Hostile is overwritten in the same tick by the engage line. If the boss dies first, the HUD still says 'Lắng nghe điều còn lại' while he is attacking. The foe bar and the dialogue box use two different names for him. He is silent for bossDown and for every purge once he is Hostile.

**How.**

NPCSystem.ts:
- export const TURN_BEAT = 3.2; private drawIn: number | null = null.
- setAllegiance: replace the last maybeEngage() with if (to === 'Hostile') this.drawIn = TURN_BEAT.
- update(dt): keep the turning branch and return after it. Otherwise count drawIn down; at <= 0 set it to null and call maybeEngage().
- setStage: if (!(stage === 'aftermath' && this.drawIn !== null)) this.maybeEngage(). An already Hostile Mentor therefore still engages at once when the boss appears.
- Clear drawIn when he engages, in defeat() and in reset().
- bark(): return false when defeated, except for trigger 'defeated'.
- onPurge, Bond branch: when already Hostile, call bark('purge').
- preview(), Hostile: 'Người ấy đứng nhìn ngươi cháy.' instead of 'Người ấy không quan tâm.', and 'Người ấy đã chĩa đèn vào ngươi.' instead of 'Người đã rút đèn.'

New src/game/narrative/objective.ts, pure objectiveFor(stage, npcState, talked):
- aftermath, Hostile and not defeated: 'Hạ người từng dạy ngươi'
- aftermath, Stranger: 'Chờ xem người ấy chọn gì'
- boss, engaged and not defeated: 'Hạ Kẻ Nuốt Tên và người từng dạy ngươi'
- prologue and talked: 'Bước vào giữa sân'
- otherwise the current OBJECTIVES string
Call it from the encounter 'stage' handler and the npc 'change' handler. Set `talked` on the first 'talk' line. In restart() clear it before npc.reset().

Name: in Game.syncUi use foe.def.kind === 'mentor' ? npc.speaker : foe.def.name for the name, the letter count and the comparison. Do the same for the lethal cause in CombatSystem.enemyStrike.

Lines:
- bossDown Hostile [0,1] 'Tuyết Hành nằm xuống rồi. Giờ tới ngươi.'; [2,9] 'Còn ngươi.'
- bossDown Stranger [0,1] 'Nó từng gọi ta là sư phụ. Ngươi cũng định gọi thế, phải không?'; [2,9] 'Nó im rồi. Ngươi là ai?'
- purge Stranger World [0,1] 'Trời vừa nhạt đi. Ngươi làm, phải không?'; [2,9] 'Lại nhạt nữa.'
- purge Hostile Combat 'Kiếm còn chẳng nhớ, ngươi lấy gì đỡ ta?'
- purge Hostile World [0,1] 'Đốt cả trời để thở thêm một hơi. Nó ngày xưa cũng thế.'; [2,9] 'Đốt nữa đi.'
- purge Hostile Bond 'Mắt ngươi trống rồi. Vậy cũng đỡ đau.'

**Done when.** Tests: setStage('boss'); purge('ten-su-phu'); update(9.1) gives last line 'turn-hostile' and no engage event; update(3.3) gives 'engage-boss' and exactly one engage. A table test covers objectiveFor. The existing 'waits for the boss stage' test stays green. In play: burn loi-the, wait, kill the boss first; objective, foe bar and dialogue box agree and he speaks.

## Skill keys are buffered

*feature* · `src/game/combat/CombatSystem.ts`, `src/game/combat/Player.ts`

**Why.** `J`, `K` and `Space` are buffered for 0.22 s, keys 1 to 5 are not: a press in the middle of a chain is lost.

**How.** Give skills the same buffer, and let a freshly stolen move be used straight from the extract pose.

## The page without WebGL

*bug* · `src/ui/App.tsx`, `src/game/Game.ts`

**Why.** `new Game()` throws inside an effect, so the page stays blank. After a lost context the fight goes on unseen.

**How.** Catch it and show the existing error screen. On `webglcontextlost`, prevent the default and pause.
