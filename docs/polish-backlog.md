# Polish backlog

Designs for the open items in [memory-log.md](memory-log.md): the ideas of two designers who played the state after
round 19, one as a player and one as a painter, checked against the code, repaired and ranked by a third. The pictures
and prototypes they mention lie on the machine of the polish loop and may be gone.

## He really kneels: the plea as a picture

*graphics, medium* · `src/game/vfx/inkMaterial.ts`, `src/game/world/ActorView.ts`, `src/game/anim/clips.ts`, `src/game/engine/CameraRig.ts`, `src/game/Game.ts`, `src/game/narrative/bossVoice.ts`, `src/i18n/en.ts`, `src/ui/PerfOverlay.tsx`, `src/ui/styles.css`, `src/ui/touch.css`, `tests/camera.test.ts`, `scripts/verify.mjs`

**Why.** Confirmed. In artifacts/shots/boss-begging.png the boss asks for a name while standing behind the ronin, taller than him and half hidden, and the two answers lie on their bodies. The model has a floating robe and no legs, so HELD.beg bends joints that do not exist.

The designer wanted a second robe in Blender and 11 loose tablets, which is a large job. I built a version without Blender in a patched copy. Before and after: D:/claude-tmp/claude/s/698522844838/scratchpad/review10-out/judge/kneel-before-after.png. The code is in judge/kneel-prototype-patch.py. He now reads as somebody on his knees, with the master looking on behind them.

**How.**

1. FOLD THE ROBE IN THE VERTEX SHADER. Add `uFold` (default 0) to InkUniforms.

#ifdef INK_INK
if (uFold > 0.0) {
  float down = pow(clamp(-position.y / 1.4, 0.0, 1.0), 0.8);
  vec3 f = position * vec3(1.0 + 0.45*down, 0.42, 1.0 + 0.65*down);
  f.z += step(0.0, position.z) * 0.25 * down;
  transformed = mix(transformed, f, uFold);
}
#endif

Put the same lines into the shadow material. Only the boss's `hips` mesh may fold. Give it its own material that shares the body uniforms, exactly like `sleeves` in Actor: materials.surface("ink", ink.ink). It must also be in `torn` and in dispose(). vInkLocal stays `position`, so holes, embers and the gold seams do not move.

Trap I ran into: a morph target gives the same picture but compiles two new shader programs when the boss arrives. The uniform compiles none.

2. POSE. HELD.beg: hips 0, torso [12,0,0], head [-34,0,0], upper arms [-34,-10,10] and [-34,10,-10], lower arms [-58,0,0], lift -1.02. The leg entries can go. uFold runs to 1 with 1-exp(-5 dt) in `begging` and in `pupil` before STANDS_UP, and back to 0 after that. While folded, multiply the glow by 0.35 and the erosion by 0.45, easing with the same factor, so that the mask is brighter than the embers on his head.

3. THE NAMES FALL. When begging starts, root.attach(halo). After 0.5 s it falls, y = from - 4.9 t^2, turns flat (-90 degrees about X), grows to 1.45, bounces once by 0.12 m and lies at y 0.05 round his knees. At scale 1 the tablets stick out under the hem like sandals, hence the 1.45. Halo and gold ring are one node, so there is no extra draw call. If he gets a name, the ring rises back in 1.2 s and is attached to `torso` with its old matrix. If he dies, it stays on the stone and goes with him. Everything is driven by enemy.time.

4. CAMERA MODE `plea`. followStory switches to it from `follow` while combat.plea is set, and back afterwards. Middle point between both; angle = line between them plus or minus 1.35 rad, on the side from which the master is in the background; distance max(5.4, this.fit(middle, [player, focus], a).needed); lens height 1.3, look at height 0.8. Return before `yaw` is touched, then the movement keys keep their meaning. With reduced motion it is a cut. `plea` must be left out of CAMERA_MODES and of the type DebugCamera in PerfOverlay.tsx, or the type check fails.

5. HUD. While .plea is up: .deck visibility hidden (the phone does this already), .cue.plea top auto, bottom 40px, both answers side by side.

LINE, boss, 1 s after the ring lands: VI 'Rụng hết đi. Toàn tên người khác.' EN 'Let them fall. They were all other people's names.' Only if he has not been answered by then.

**Done when.** Shots boss-begging and boss-given before and after, and six frames of the falling ring.

Unit test in camera.test.ts with 200 random positions of boss, ronin and master: both heads lie in the frame and at least 0.2 of the width apart, and `yaw` is unchanged by the mode.

verify checks:
- the mask is lower in the picture than the ronin's hat;
- the answers overlap neither body at 1440x810 and 844x390;
- the ring lies below y 0.1 after 1.5 s and is back above y 2 after E;
- render.programs in the boss fight equals the number at the title. Extend the existing check at verify.mjs line 628.

## The fire that wins (Đốt thì phải thắng)

*feature, medium* · `src/game/combat/CombatSystem.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/moves.ts`, `src/game/narrative/consequences.ts`, `src/game/narrative/bossVoice.ts`, `src/game/narrative/endings.ts`, `src/game/vfx/inkMaterial.ts`, `src/game/world/ActorView.ts`, `src/game/Game.ts`, `src/ui/Hud.tsx`, `src/ui/styles.css`, `src/i18n/en.ts`, `tests/combat.test.ts`, `README.md`

**Why.** The story says of the boss: 'It burned every memory it had to win one fight.' The rules say the opposite. I ran 60 bot runs per case. Today, burning Flash Cut by hand makes the boss last longer, because the skill is gone for the rest of the fight: 34.8 s instead of 32.5 s at parry 0.9, and 34.5 instead of 32.8 at 0.5. Burning all four of your own takes 34.7 s against 32.5 s.

So `F` is a trap without a bait, and all the warnings of the master are about something nobody would want to do.

**How.**

RULE. A memory of your own that you burn by hand while the boss stands in the courtyard takes two letters out of his name for good, on top of its last cast. ASH = 300, which is exactly two letters in the name bar (floor((1 - hp/1500) * 9.999)).

The designers' one letter (167) is too weak for the first burn: 31.5 s against 32.5 s. With two letters the four memories take eight of nine letters, and only the last one is left.

WHERE. In CombatSystem's purge listener: willing, origin 'own', boss alive and neither spawning nor begging, then damageEnemy with inner = true. Divide by the support factor and by the 1.35 for a stagger, so that it is always 300. Dusk and the master's name count too, although they hit nobody. Stolen moves keep today's rule. A memory he has swallowed and you burn by hand takes the 300 instead of INNER_FIRE (150), never both. A burn after a fall keeps INNER_FIRE.

FOR GOOD. EnemyAI gets `ash`, counted in burns. Reading may not lift hp above 1500 - 300 * ash, and inner damage no longer counts towards `worn`.

PRICE PANEL, one more line per own card while the boss lives (BurnPreview.fate): VI 'Xóa hẳn hai chữ trong tên nó.' EN 'Burns two letters out of its name for good.'

PICTURE. In the bar the last 2 * ash letters are charred and stay visible as ash, also while he reads: data-charred, colour #3a3431, no blur. In the scene the tablets of his halo burn away one after another. The halo mesh gets its own material that shares the body uniforms (like `sleeves` in Actor), plus a uniform uBurnt that glides to 2 * ash over 1.4 s:
float k = floor((atan(vInkLocal.x, vInkLocal.y) + 2.182) / 0.4363 + 0.5);
float gone = step(0.715, length(vInkLocal.xy)) * clamp(uBurnt - k, 0.0, 1.0);
Use max(uErode, gone) in the erosion. The gold ring lies at 0.70 and stays. Do not put uBurnt on the shared body material: the skirt also lies outside 0.715 and would burn. Guard it with if (uBurnt > 0.0), so there is no new shader program.

HE KNOWS. First burn, boss: VI 'Phải rồi. Ngày ấy ta cũng làm thế này.' EN 'Yes. This is how I did it, too.' Third: VI 'Còn một thứ nữa thôi. Rồi ngươi đứng vào chỗ ta.' EN 'One more. Then you can stand where I stand.' He says them once the master has finished his own line about that fire (purge-willing).

ENDING. Three or more own memories burned by hand and the boss dead, before the other texts of `fragment` and `no-self`, only if survived: VI 'Ngươi thắng nhanh lắm. Ngươi đứng giữa sân, cố nhớ mình đã thắng vì ai.' EN 'You won quickly. You stand in the middle of the courtyard and try to remember who you won for.'

TRAPS
- memory.state.byHand also counts stolen cards. Count log entries of kind `purged` on own cards with the willing flag, or keep a counter in CombatSystem.
- If the burn takes his last strength, the plea still has to come. It does when the damage goes through damageEnemy. If the memory was the master's name, there is nobody left to ask for, and he dies. That is right.

**Done when.** My numbers with 300 over 60 seeds, to be kept as a test with 10 % of room (the raw list is in review10-out/judge/fire2.txt).
- Parry 0.9: 32.5 s with no fire, 25.4 with the dusk, 28.1 with Flash Cut, 21.7 with both, 14.3 with all four.
- Parry 0.1: falls from 2.48 to 1.07 with two and 0.27 with four. The weak player is tempted most.

Unit tests:
- a reading never lifts him over the cap;
- a stolen card takes no letters;
- a swallowed card takes 300 and not 450;
- the ending text needs three own burns.

Shot `letters-burnt`: four tablets missing in the halo, four charred letters in the bar.

## Follow the lantern to the gate (Theo đèn ra cổng)

*feature, medium* · `src/game/engine/Encounter.ts`, `src/game/Game.ts`, `src/game/world/Arena.ts`, `src/game/narrative/objective.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/NPCSystem.ts`, `src/i18n/en.ts`, `src/ui/styles.css`, `tests/helpers.ts`, `tests/combat.test.ts`, `tests/npc.test.ts`, `scripts/shots.mjs`, `scripts/verify.mjs`

**Why.** Confirmed in Encounter.ts: after the boss's death come 3.6 s of silence and then a hidden clock of 9 s. My bot runs wait 14.2 s from the plea to the last page. The objective is 'Listen to what is left', and then the story cuts to the ending while the player stands around.

The ending text says the ronin still knows 'who walks ahead with the lantern'. Nobody ever does.

**How.**

The designers' corridor to z -12.6 would lead over water, because the gate stands in the pond at z -13.5. It is not needed. The ronin can already walk to radius 8.3, right up to the opening between the two northern stone lanterns.

RULE. The way opens in the aftermath when all of this holds:
- the silence is over and his word for the dead has been heard (sinceLine > 3.2);
- nobody is left alive, nobody is `turning`, no hostile master is undefeated;
- `welcome` has run out.
Whoever then stands for 0.5 s at z < -7.6 and |x| < 2.6 ends the run with finish(true), unless a memory is burning or a talk is open. Somebody who was already standing there when the way opened has to leave the spot once. FAREWELL goes from 9 to 25 s and is only the last resort for a player who does nothing. A talk no longer closes the story: remove the line `rest = max(rest, FAREWELL - 1.5)`.

THE MASTER GOES AHEAD. When the way opens, an Ally walks to (1.3, -6.9) with his lamp instead of staying beside the player. This is a new goal in Game.visual in place of besidePlayer(). He turns round and waits. He can still be talked to there. A hollow master stays where he is, a fallen one lies where he fell.

OBJECTIVE. With an Ally: VI 'Theo đèn ra cổng' EN 'Follow the lantern to the gate'. Otherwise: VI 'Qua cổng, xuống núi' EN 'Through the gate, down the mountain'.

ONE LINE when the player comes within 3.5 m of him at the gate, trigger `way`, once a run:
- Ally, worldLost 0-1: VI 'Bậc thứ ba hay trơn. Hồi bé con ngã ở đó hoài.' EN 'Mind the third step. You always fell there when you were small.'
- Ally, worldLost 2-3: VI 'Bậc thứ ba. Trơn đấy.' EN 'The third step. It is slippery.'
- known: VI 'Ta từng nhặt được một đứa bé. Đường còn dài, con muốn nghe không?' EN 'I once found a child. It is a long way down. Would you like to hear about it?'
- given: VI 'Ba người. Lâu lắm ta mới lại đếm tới ba.' EN 'Three of us. It has been a long time since I last counted to three.'

THE LANE. Behind the gate 36 of the 170 paper lanterns drift into two rows. In lampVertex, with a new uniform uLane that runs 0 to 1 in 6 s:
float id = float(gl_VertexID);
if (id < 36.0) {
  float s = smoothstep(aSeed.w * 0.4, aSeed.w * 0.4 + 0.6, uLane);
  vec3 lane = vec3((mod(id, 2.0) * 2.0 - 1.0) * (1.3 + 0.03 * id), p.y, -15.0 - floor(id * 0.5) * 1.1);
  p = mix(p, lane, s);
  vFar = mix(vFar, 1.0, s);
}
The gate posts stand at x +-2.3, so the lane passes between them. Each lamp keeps its own vLit: with the festival burned the lane is dark, and no extra rule is needed. restart() sets uLane to 0.

SMALL REPAIR in the same screens: at 1280x720 the button 'Play again' touches the lower edge (review10-out/player/runs/en-good/zz-end.png). For max-height 740px reduce the h1 of .ending to 72px and the gap to 0.8rem.

NOT IN THIS ROUND: picking up the fallen master's lantern.

TRAPS
- The last picture clamps the ronin to z >= -6.5 and looks north, as the follow camera does then. The cut is about 1.5 m, so leave it.
- shots.mjs and verify.mjs wait for `ended`. They need api.walk(0,-1,...) to the gate, or 25 s more of steps.
- The bots in tests/helpers.ts need the habit 'walk to the gate', and one of them must stay without it.

**Done when.** Unit tests:
- all six endings are reached by walking;
- none during the silence, with a living enemy, with a master who is still turning, or in a talk;
- a player who does nothing still gets his ending after 25 s;
- somebody who won while standing at the gate is not thrown out at once.

Measured: from the end of the silence to the last page under 9 s for a bot that walks at once.

WebGL check: with uLane 1 at least 20 bright points lie inside |x| < 2.4 behind the gate, and none when the festival has burned.

New shots `way-down` and `way-down-ink`. 'Play again' has at least 16 px below it at 1280x720.

## The one you robbed puts down his sword (Người rỗng)

*feature, medium* · `src/game/combat/EnemyAI.ts`, `src/game/combat/CombatSystem.ts`, `src/game/engine/MemoryEngine.ts`, `src/game/narrative/lastWords.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/endings.ts`, `src/game/world/ActorView.ts`, `src/game/world/dissolve.ts`, `src/game/Game.ts`, `src/ui/Hud.tsx`, `src/ui/TouchControls.tsx`, `src/ui/MemoryLog.tsx`, `src/i18n/en.ts`, `tests/combat.test.ts`, `scripts/shots.mjs`

**Why.** The game is called Memory Thief, and robbing a soldier changes nothing. The designers' 60 runs per case show 13.0 s for the soldiers with and without theft, and equal hits. The rules agree: EnemyAI.extract only removes one move from his list. In artifacts/shots/robbed.png he has a burning hole in his chest and his cleaver raised for the next blow. Then you kill him like the others.

**How.**

I took out the designers' third option (cutting him down). It needs a second way of hitting people who are not alive, and a mashed J would kill him by accident.

RULE. A soldier whose move was stolen stops fighting. New state `empty` in EnemyAI; `alive` is false for it. So the next wave comes, nobody can target or hit him, and his view stays, like `pupil`. He lowers the cleaver and walks at 0.9 m/s to the nearest free stone lantern of the four at 68, 118, 202 and 248 degrees (x = 7.7 sin, z = -7.7 cos). The two at the gate stay free for the boss and for the way out. There he stands with his face to the light, through the boss fight too. In collide() he stays solid for the ronin.

GIVE IT BACK. While nobody is alive to fight, within 2.2 m, as long as the card 'manh-thich-hon' is alive and its `voice` is his `face`: E, VI 'Trả lại đòn cho người lính' EN 'Give the soldier his move back', button on touch VI 'Trả' EN 'Return'. The card leaves the deck and the cleaver the hand (back to the katana). He says the second half of his sentence, walks towards the gate and dissolves from z -6.5 on (state `home`, then `left`).
Second halves, in the order of WORDS:
0 'Cây hồng... trước sân, bên giếng. Ta về đây.' / 'The persimmon tree... in the front yard, by the well. I am going home.'
1 'Cơm nguội mất rồi. Ta phải về thôi.' / 'It will be cold by now. I have to go.'
2 'À, thì ra nhớ là thế này. Cảm ơn ngươi.' / 'So this is what it feels like. Thank you.'
3 'Thạch. Anh ta tên Thạch.' / 'Stone. My brother's name is Stone.'
4 'Mẹ ta. Sáng nào mẹ cũng phải gọi hai lần.' / 'My mother. Every morning she had to call twice.'
5 'Ngươi trả à? Chưa ai trả lại bao giờ.' / 'You are giving it back? Nobody ever does.'

THERE IS ONE CARD FOR ALL SOLDIERS. A second theft overwrites the first man's sentence, and he can never be made whole. The prompt says so before you press, if the living card carries another man's voice: VI 'Đoạt {0}, xóa lời người lính trước' EN 'Steal {0}, erase the first soldier’s words'.
Burned after a fall, the move goes back to him as it does today (let ownerOf also accept `empty`): he says his sentence and goes home. Burned by choice, he stands there for ever.

MASTER, once each, when 3.2 s have passed since his last line:
- theft, trigger `emptied`: VI 'Con lấy đòn của nó, lấy luôn cả lý do nó đứng đây.' EN 'You took its move, and with it the reason it was standing here.'
- return, trigger `returned`: VI 'Con trả lại. Tuyết Hành chưa từng trả ai cái gì.' EN 'You gave it back. Snowstep never gave anything back.'

ENDING TAIL, same conditions as today's tail:
- still carried: today's words;
- returned: VI ' Đâu đó dưới núi, một người lính đã nhớ ra đường về.' EN ' Somewhere below, a soldier has remembered the way home.';
- neither, but one still stands there: VI ' Trên sân còn một người lính đứng ngắm ngọn đèn. Hắn không biết mình đang đợi ai.' EN ' In the courtyard a soldier still stands looking at a lantern. He does not know whom he is waiting for.'

ALSO: `faces` starts at 0 with every page load, so everybody hears the same three sentences on each visit. Keep the counter under 'memory-thief:faces', with try/catch as in seenEndings.ts.

TRAPS
- MemoryEngine.gave looks for a log entry `given` and leads to the ending Nhường Tên. Use a new kind `returned` with the icon 'Trả', also in MemoryLog.tsx.
- Game.fixed disposes every view that is not alive except `pupil`: exempt `empty` and `home`.
- EnemyAI.update returns early when not alive: the walk has to come before that.
- E near him, near the master and at the plea: the plea first, then the nearer one.
- lower() (the sword put down) also returns moves: he goes home there too.

**Done when.** Bot numbers from the designers' prototype, to hold within 10 %: soldiers over after 10.6 s instead of 13.0 at parry 0.9 (0.32 hits instead of 0.48), and 11.4 s at parry 0.5 (1.13 instead of 1.42).

Unit tests:
- giving back removes card and blade and does not change decideEnding;
- the first of two robbed men cannot be made whole;
- a burn after a fall sends him home, a burn by choice does not;
- the boss comes although he stands there.

Browser: opened twice in the same profile, the first soldier says another sentence. Draw calls in the boss fight with two robbed soldiers are measured and written down.

Shots `soldier-empty` (at the lantern, with the boss in front) and `soldier-home`.

## The water remembers: burn the dusk and the pond still shows it

*glsl, medium* · `src/game/world/Arena.ts`, `src/game/vfx/inkFront.ts`, `src/game/vfx/worldMemoryPass.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/NPCSystem.ts`, `src/game/narrative/consequences.ts`, `src/i18n/en.ts`, `scripts/shots.mjs`, `scripts/verify.mjs`, `tests/npc.test.ts`

**Why.** Confirmed in artifacts/shots/world-purged.png: the dusk has burned, the pond is only Faded (0.66), and it is a grey strip. The memory called Moonlit Pond has no picture of its own while it lives.

The prototype in D:/claude-tmp/claude/s/698522844838/scratchpad/review10-out/painter/proto-1-pond-before-after.png (right column) is the strongest picture of the whole review: a white world with one violet evening left, upside down. It costs no draw call. If burning by hand becomes worth it (the fire idea), players will also see it more often.

**How.**

RULE. As long as the pond memory holds, its mirror shows the world as it was before any World memory burned. How much water keeps it is layerStrength("reflection"): Faded nearly all of it, Fractured only pools at the stone, burned none.

MIRROR PASS. Arena.mirrorRender already swaps uPixelHeight. If uInk > 0, also set inkShared.uInk = 0, inkSky = 0 and uFog and fog.color = #4a3f5e before `draw`, and restore all four after it.

SHARED GLSL in inkFront.ts, used by the pond and by the composite so that both have one edge. uPond.x = height of the water, uPond.y = pass.current.reflection:
float pond_keeps(vec3 w) {
  if (uPond.y <= 0.0) return 0.0;
  float off = max(length(w.xz) - 11.6, 0.0);
  float pools = ink_fbm(w.xz * 0.17 + 5.0) * 0.75 + ink_noise(w.xz * 1.1) * 0.08;
  float need = 0.04 + pools * 0.70 + 0.62 * smoothstep(2.0, 40.0, off);
  float soft = 0.03 + 0.12 * smoothstep(10.0, 34.0, off);
  return smoothstep(need - soft, need + soft, uPond.y * 1.06) * (1.0 - smoothstep(28.0, 40.0, off));
}

POND SHADER. keeps = uInk > 0.0 ? pond_keeps(vWorld) : 0.0; ink = min(ink, 1.0 - keeps); c = mix(dry, lit, max(uMirror, keeps)); the fog colour is mix(uFog, dusk, keeps).

COMPOSITE. If uInk > 0.0 && abs(at.y - uPond.x) < 0.06 && length(at.xz) > 11.3: compute keeps, ink = min(ink, 1.0 - keeps), and add keeps to the max() that protects saturation, or the water is drained to grey.

TRAPS
- Without the fade from 28 to 40 m the far edge is a hard black line. Also multiply `wet` by 1.0 - smoothstep(0.02, 0.2, keeps) * smoothstep(16.0, 26.0, length(at - uEye)).
- With uInk 0 nothing may change by a single pixel.
- In the pond view the mirrored bamboo becomes green snakes at the stone: multiply ripple by smoothstep(0.0, 2.5, off).
- Two existing checks measure how much colour the dusk takes. 'colour drains from the picture' allows 45 % of the intact saturation; the prototype measured 36 %. The purge dialog check wants a drop of 0.12 in the upper half (0.267 to 0.074 today). If the violet strip spoils that one, crop it to the sky and do not weaken the limit.
- The painter's patch.py also holds other experiments behind flags. Take only the parts named here.

TEXTS
- Ally, trigger purge, burnedCard hoang-hon, pond true, worldLost 0-1, priority 7: VI 'Trời mất màu rồi. Nhưng cúi xuống đi con: dưới nước vẫn còn buổi chiều ấy.' EN 'The sky has lost its colour. But look down, child: that evening is still in the water.'
- Ally, ho-soi-trang burned after hoang-hon, priority 8 (needs a new condition `duskLost`): VI 'Buổi chiều cuối cùng nằm dưới đó. Con vừa tát cạn nó.' EN 'The last evening lay down there. You have just drained it.'
- Price in the purge dialog for ho-soi-trang while the dusk is burned: VI 'Màu trời cuối cùng còn trong nước cũng mất.' EN 'The last of the sky's colour, still in the water, goes too.'

**Done when.** New shots `water-remembers` (dusk burned, overview) and `water-pools` (dusk and lanterns burned, pond camera).

verify checks:
- dusk burned: mean saturation of the visible water above 0.3, of the sky above it below 0.1;
- pond burned as well: water below 0.1;
- nothing burned: identical pixels with uPond.y forced to 0 and to 1;
- the number of draw calls stays the same (103 in the prototype, before and after).

Unit tests for the two lines and the price line.

## Near is wet, far is water: depth in the ink world

*glsl, small* · `src/game/vfx/worldMemoryPass.ts`, `src/game/world/Arena.ts`, `src/game/Game.ts`, `scripts/shots.mjs`, `scripts/verify.mjs`

**Why.** Confirmed in artifacts/shots/ink-danger.png: the gate, 15 m away, is the blackest and largest mass on the page. The soldier who attacks and the ronin are smaller spots of the same black. In a painting it is the other way round. The prototype (first row of review10-out/painter/proto-2-cherry-before-after.png, right side) makes the ronin the darkest thing on the page, but its gate has become a flat grey.

Two small faults in the same pictures: thin joints far away show up as dotted lines, and drifting petals are black specks like dirt on the lens.

**How.**

DEPTH. In the composite after `painted` has its seal red. uRonin = distance from the lens to the ronin, set per frame through a setter like `wound`:
float air = smoothstep(uRonin + 5.0, uRonin + 20.0, d) * (1.0 - ink_far(at));
float low = smoothstep(3.2, -0.2, at.y + 1.6 * (ink_fbm(at.xz * 0.13 + vec2(uTime * 0.02, 0.0)) - 0.47));
float mist = air * (0.22 + 0.40 * low);
painted = mix(painted, PAPER * 0.985, mist * (1.0 - seal));
line *= 1.0 - 0.75 * mist * ink;
`painted` only counts where ink is, so the coloured world is untouched.

I changed the designers' numbers. With the start at +5 m instead of +3 m a soldier 8 m from the ronin loses under 8 % of his black, so the extra uniform with five body positions is not needed. The gate gets 0.14 to 0.40, a little less than in the prototype, where it went flat. These values are calculated and not yet looked at. The rule for tuning: the foot of the gate stands in mist, and its roof keeps two tones.

The distance must be measured from the ronin. Measured from the lens, the overview camera at 18 m bleached the ronin himself.

JOINTS. Fade lines on lying stone by their width in pixels. Reuse the uniform for the tangent of half the field of view, or add one (uHalf):
float px = 0.022 / (d * 2.0 * uHalf * uTexel.y);
float steep = normalize(uEye - at).y;
if (at.y < 0.08) line *= mix(1.0, smoothstep(0.5, 1.4, px * steep), step(length(at.xz), 11.4));
This also changes the coloured world, for the better. What disappears is replaced by the baked dark of the joint. Leave out the pond: the water line at the kerb has to stay.

PETALS. In petalFragment on paper: mix(vec3(0.45), vec3(0.62,0.055,0.035), step(0.85, vTone)) instead of vec3(0.03). In the vertex shader set vGrow to 0 when gl_PointSize < 3.0.

TRAPS
- Telegraphs are seal red and already excluded. Compare ink-danger.
- Title and endings use the same pass. Look at title-blank, ending-no-self and ending-sword. On the last pages the lens stands 5.8 m behind the ronin, so uRonin has to be right there too.

**Done when.** Shots ink-danger, ink-pond, world-ink, bond-purged and ending-sword before and after.

verify checks on the all-ink scene:
- the mean luminance of a gate post is at least 0.12 higher than that of the ronin's coat, and the darkest and brightest tenth of the roof still differ by 0.15;
- a soldier placed 8 m from the ronin keeps at least 90 % of his contrast against the floor;
- isolated dark pixels along one known far joint fall by 80 %.

In the coloured scene everything above y 0.08 is pixel-identical.

## Do not answer (Đừng thưa)

*feature, medium* · `src/game/engine/Encounter.ts`, `src/game/combat/CombatSystem.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/NPCSystem.ts`, `src/game/narrative/bossVoice.ts`, `src/game/narrative/endings.ts`, `src/game/audio/wireSound.ts`, `src/game/world/ActorView.ts`, `src/game/Game.ts`, `src/game/UiBridge.ts`, `src/ui/Hud.tsx`, `src/ui/TouchControls.tsx`, `src/i18n/en.ts`, `tests/combat.test.ts`, `scripts/shots.mjs`

**Why.** After the last soldier the player stands in an empty courtyard for 5.2 s in every run (BOSS_COMES in Encounter.ts). The master says 'It has gone quiet. Something under the gate is reading your name. Do not answer.', and there is no voice, nobody under the gate and no way to answer. The best threat of the game is a promise that is not kept.

**How.**

I cut the designers' version down. The board that writes itself, a second warning voice before every blow and a new flag inside the AI are out. What remains is one scene, one choice and one consequence.

SCENE. BOSS_COMES goes from 5.2 to 8.0 s, on the same clock that already stops in a talk. At 1.8 s the master's line as today. At 3.6, 5.2 and 6.8 s the voice: VI '“......, ơi.”' EN '“......, come here.”', as a boss toast. What the ear hears is the ronin's name, 'Vãn Quy', sung with THROATS.boss at range 1: he has not swallowed this one yet, so it still has its tones. speech.ts does it without any file. The text on screen never shows the name.

PICTURE without a new shader: at the first call create a boss view that is not in combat.enemies, at (0, -10.6), with setErode(1, glow). The body is gone, and only eyes and the mouth in his chest burn. Glow 0.25, 0.5, 0.8 with each call and 0.8 m nearer each time. Dispose it when he spawns.

CHOICE, from the second call on, with 0.8 s in which a mashed key does not count: E, VI 'Thưa: “Dạ, con đây.”' EN 'Answer: “I am here.”', button on touch VI 'Thưa' EN 'Answer'. While the prompt is up, canTalk is false.

SILENCE. At 8.0 s he comes, looks round for somebody and stands open for 1.2 s (falter() at the end of the spawn). The master, 3.2 s after his boss line: VI 'Giỏi. Nó không biết tên con.' EN 'Good. It does not know your name.'

ANSWER. He comes at once. Instead of his boss line the master says: VI 'Ta bảo đừng thưa mà. Giờ nó biết tên con rồi.' EN 'I told you not to answer. Now it knows your name.' Consequences:
- He swallows from his first hit, not only below half. In swallow() the test becomes `!enemy.enraged && !this.answeredCall`. Do not set `enraged`, it also shortens his windups.
- He says your name before he strikes, so the early parry warning (PARRY_LEAD.called) works for the whole fight, also when the master no longer helps.

THE NAME, only after an answer and only when he is dead. Master, trigger bossDown, Ally, worldLost 0-1, priority 10: VI 'Vãn Quy. Nó trả tên con lại rồi đấy. Ta đặt thế để con lúc nào cũng biết đường về.' EN 'Latehome. It has given your name back. I called you that so you would always find the way home.' With worldLost 2-3: VI 'Vãn Quy. Đi thôi.' EN 'Latehome. Come.' The exported log gets a line VI '**Tên:** Vãn Quy' EN '**Name:** Latehome'. A master who knows you (`known`) then answers 'Con tên là gì?' with VI 'Vãn Quy. Nó đọc cho con nghe rồi đấy thôi.' EN 'Latehome. You have heard it read aloud.'

NOBODY HAS TO WAIT in a tenth run: walking past z -3 in silence brings him at once, and that counts as silence.

TRAPS
- For a Stranger or hostile master there is no waveClear line. The voice comes all the same, the two lines of the master do not.
- `talks` in Encounter holds the clock for a line about the last fire. The calls hang on `rest`, so they wait with it.
- reset() clears everything, also the view under the gate.
- startBoss() from the debug API must work without the scene, or every shot changes.

**Done when.** My 60 runs per case with 'swallows from the first hit':
- parry 0.9: 1.85 swallowed memories instead of 0.70, falls 0.05 against 0.08;
- parry 0.5: 3.72 instead of 2.35, falls 0.98 against 0.87.
The test holds falls to at most 0.3 more.

Unit tests:
- without an answer his moves and swallowing are as today;
- the name is in no line, toast or log before he is dead, and never after silence;
- a key mashed since the last soldier is no answer;
- walking north brings him early.

measureTone shows a broken rise and then a level tone. The number of shader programs does not change.

New shot `gate-voice` with the eyes under the gate and the prompt.
