# Polish backlog

Details for the open items in [memory-log.md](memory-log.md), from the review of round 1. Every bug here was
checked by a second reader. File names and lines refer to the code at that time.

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

## The page without WebGL

*bug* · `src/ui/App.tsx`, `src/game/Game.ts`

**Why.** `new Game()` throws inside an effect, so the page stays blank. After a lost context the fight goes on unseen.

**How.** Catch it and show the existing error screen. On `webglcontextlost`, prevent the default and pause.
