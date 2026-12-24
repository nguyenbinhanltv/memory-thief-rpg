# Polish backlog

Details for the open items in [memory-log.md](memory-log.md), from the review of round 1. Every bug here was
checked by a second reader. File names and lines refer to the code at that time.

## Parry the Hostile Mentor and he starts to remember who taught that guard

*dialogue* · `src/game/narrative/dialogue.ts`, `src/game/narrative/NPCSystem.ts`, `src/game/engine/Encounter.ts`, `src/game/Game.ts`, `tests/npc.test.ts`

**Why.** The Mentor duel is the price of a Bond burn, but the game's main verb gives nothing there. A parry only says there is no move to take, and he has one death line for every state.

**How.**

Encounter constructor: combat.events.on('parry', ({ enemy }) => { if (enemy === this.mentorFoe) npc.echo(); }).

NPCSystem: private echoes = 0, cleared in reset(). echo() raises it and calls bark('echo'). LineCondition gets echoes?: [number, number], tested in matches(). Later parries match no line and stay silent.

Lines, Trigger 'echo':
- [1,1], worldLost [0,1]: 'Thế đỡ ấy... ai dạy ngươi?'
- [2,2], worldLost [0,1]: 'Cổ tay hạ thấp, mắt không chớp. Ta chỉ dạy một người như thế.'
- [3,3], worldLost [0,1]: 'Đừng đỡ nữa. Ta sắp nhớ ra rồi.'
- [1,1], worldLost [2,9]: 'Thế đỡ ấy...'
- [3,3], worldLost [2,9]: 'Đừng.'

Trigger 'defeated':
- echoes [3,99], worldLost [0,1], priority 5: 'À... là con. Cầm lấy đèn. Xuống núi nhớ thắp.'
- echoes [3,99], worldLost [2,9], priority 6: 'À... là con.'
- echoes [0,2], worldLost [2,9], priority 3: 'Đèn...'
- Otherwise the existing 'Đèn... giữ lấy đèn. Dù ngươi là ai.' stays.

Add a comment that this is the only place a Hostile says 'con': the pronoun change is the payoff.

In Game, when extractFailed comes from the Mentor, skip the toast 'Kẻ này không còn đòn nào để đoạt' so it does not cover the line.

**Done when.** Tests: three echo() calls then defeat() give the recognition line; two calls give the old one; reset() clears the count. In play: burn a Bond, kill the boss, parry him three times and finish him; the pronoun changes from ngươi to con.

## A body for each allegiance: Ally, Stranger and Hostile read from the silhouette alone

*graphics* · `src/game/anim/clips.ts`, `src/game/anim/Puppet.ts`, `src/game/world/ActorView.ts`

**Why.** intact.png and bond-stranger.png show the Mentor in exactly the same pose. Half of the game's cost is told only by text and a lamp colour, even in his dialogue close-up.

**How.**

clips.ts: export MENTOR_STANCE: Record<Allegiance, Pose>, angles in degrees.
- Ally: torso [8,0,0], head [8,0,0], arm_upper_L [-38,-8,10], arm_lower_L [-58,-18,0] (left palm offered).
- Stranger: hips [0,-34,0], torso [-2,-8,0], head [2,38,0], arm_upper_L [-2,0,4], arm_lower_L [-8,0,0], arm_upper_R [-58,16,0], arm_lower_R [-30,0,0] (body turned away, face still on the ronin, staff upright between them).
- Hostile while waiting: torso [16,-24,0], head [-10,22,0], arm_upper_R [-72,-24,-8], arm_lower_R [-18,0,0], weapon_grip [122,0,0], lift -0.05 (staff levelled at the ronin).

Puppet.ts: optional stance?: Pose on PuppetInput. locomotion() starts from { ...this.base, ...input.stance }, so breathing and walking still add on top.

ActorView.ts MentorView: setAllegiance stores the stance. update() and snap() pass it, and update() uses snap 5 so the turn takes about half a second. During a conversation as Ally add a small nod to the head, sin(clock * 2.3) * 3 degrees.

Treat the numbers as starting values and tune them against the pictures. Check that the staff does not cross the robe or the floor.

**Done when.** Three HUD-hidden stills from the 'mentor' camera, one per allegiance: the allegiance is clear from the outline alone. The change from Ally to Stranger is a visible turn, not a cut. The walk to the watch point still looks like a walk.

## The pond, the lanterns and stolen blades have a price in the fight

*feature* · `src/game/combat/CombatSystem.ts`, `src/game/vfx/Vfx.ts`, `src/game/Game.ts`, `src/game/narrative/consequences.ts`, `README.md`, `tests/combat.test.ts`

**Why.** Burning Hồ Soi Trăng or Đêm Hội Đèn Lồng changes no combat rule, so those cards are always the cheapest burn. README says a card's effect weakens with it, but a stolen blade deals full damage at every decay step.

**How.**

1) Pond = calm. CombatSystem.update: composure regenerates at REGEN * memory.layerStrength('reflection'). Price line: 'Tâm không còn tự lành sau mỗi vết thương.'
2) Lanterns = seeing the blow. Game's windup handler passes light = memory.layerStrength('lantern') to Vfx.telegraph. The ground mark stays hidden until enemy.phase >= 0.4 * (1 - light), then uOpacity = 0.6 + 0.4 * light. These are gentler than the first draft (0.55 and 0.4), so the seal-red telegraph on paper stays readable. The blade glint always stays, so parrying remains fair. Price line: 'Vệt báo đòn dưới đất hiện muộn và mờ.'
3) Blades. CombatSystem.playerStrike: multiplier = 1 + (blade.damage - 1) * strength(living card that carries this blade). The katana stays at 1. For the cleaver this gives about 1.5, 1.33 and 1.17.

consequences.ts: LAYER_LOSS becomes a list per layer, so the pond and the lanterns show both the picture line and the new rule line.

Update the README table for the World row.

**Done when.** Tests: from composure 40, 20 s of quiet heals with the pond and not without it; cleaver damage falls with each decay step; previewBurn contains the new lines; the 'Full run' bot tests still pass. In play: after den-long burns, the red circle of b_slam appears late and fainter, and is still visible on parchment.

## Stage the boss: the camera watches him being written in, and half his name falling is heard

*graphics* · `src/game/Game.ts`, `src/game/engine/CameraRig.ts`, `src/game/world/ActorView.ts`, `src/game/engine/Encounter.ts`, `src/game/narrative/dialogue.ts`, `scripts/shots.mjs`, `tests/npc.test.ts`

**Status.** The arrival is done (round 3). Left: the moment half his name falls.

**Why.** Kẻ Nuốt Tên, the most detailed model in the game, appears in none of the reference pictures. The camera ignores enemies in state 'spawn', so his 1.4 s ink-in often plays off screen. His second phase at 50 % passes with no sign at all.

**How.**

Game.subject(): const arriving = combat.enemies.find((e) => e.def.kind === 'boss' && e.state === 'spawn'). Use arriving ?? target as focus and pass reveal: arriving ? smoothstep(arriving.time / 0.35) : 0.

CameraRig.frame (follow mode only), when reveal > 0:
- lerp height to 0.95 and wantLook.y to 2.1
- distance *= mix(1, 0.86, reveal)
- look share to 0.6
- turn rate 3.0 instead of 1.5
Input stays live. reveal falls to 0 when he leaves 'spawn', and the existing lerp glides back.

EnemyView.update: turn the halo at 4x while spawning. Keep eyes and mouth glow at full strength once uErode < 0.85, so they appear before the body.

Encounter boss case: when boss.enraged is first true, set a halved flag (cleared in reset) and call npc.bark('bossHalf'). Game adds rig.shake(0.8) and a spirit vortex on him. Lines, Trigger 'bossHalf':
- Ally [0,0] 'Nửa cái tên đã rơi. Tuyết Hành, con nghe ta không?'
- Ally [1,1] 'Tuyết Hành, nghe ta không?'
- Ally [2,9] 'Tuyết Hành.'
- Stranger 'Nó đau. Ngươi thì không. Ai mới là quỷ?'
- Hostile [0,1] 'Nó sắp xong. Rồi tới ngươi.'
- Hostile [2,9] 'Sắp xong.'

shots.mjs: scenes 'boss-arrival' (boss(), step 45, follow camera) and 'boss-windup' (force('b_slam') at 80 %).

**Done when.** boss-arrival.png shows him half written and in frame from three different starting camera yaws, with eyes lit before the body. m.boss() then m.hurt(760) gives exactly one bossHalf line, and it shrinks to the bare name as World memories burn.

## Erosion belongs to the body: ragged shadows, a full-length dissolve, pigment that does not swim

*bug* · `src/game/vfx/inkMaterial.ts`, `src/game/anim/Cloth.ts`, `src/game/world/Assets.ts`, `src/game/world/ActorView.ts`

**Why.** Verified. A dissolving body keeps a complete shadow. The dissolve uses only about 40 % of its time, and a Faded cloak shows no holes at all. The ink wash is sampled in world space, so pigment slides over anyone who moves. Cloth holes are fixed to the courtyard and crawl over the fabric.

**How.**

inkMaterial.ts:
1) Shared GLSL: float ink_line(float e) { return mix(0.17, 0.86, e); }. Use float line = ink_line(uErode); if (uErode >= 1.0 || eaten < line - 0.04) discard;. The ember uses the same `line`.
2) New Surface kind 'cloth'. In the vertex patch add '#ifdef INK_CLOTH\nattribute vec3 aRest;\n#endif' and '#ifdef INK_CLOTH\nvInkLocal = aRest;\n#else\nvInkLocal = position;\n#endif'. Each directive needs its own line.
3) Pigment, each directive on its own line: for INK_SCENERY or INK_FOLIAGE, vec3 pig = vInkWorld; float wide = 0.55; for everything else, vec3 pig = vInkLocal; float wide = 2.4. Then vec2 washUv = pig.xz * wide + pig.y * vec2(0.31, 0.47) * wide / 0.55; float wash = ink_fbm(washUv) * 0.7 + ink_noise(pig.xy * 9.0 + pig.z * 7.0) * 0.3;
4) For 'ink', 'steel' and 'cloth' also build a plain new MeshDepthMaterial(). Its onBeforeCompile binds the same uErode object, sets vInkLocal after '#include <project_vertex>' and adds the same discard after '#include <alphatest_fragment>'. Use customProgramCacheKey `ink-shadow-${kind}` and registry.track. Expose it as material.shadow.

Cloth.ts: static attribute aRest = (u * w, -t * length, 0) per vertex. Set mesh.customDepthMaterial = material.shadow.

Assets.dress sets customDepthMaterial on lit meshes. Actor.dispose releases the shadow materials too. RoninView asks for surface('cloth') for the scarf and the cloak.

**Done when.** Mid-spawn in the overview camera the shadow is as ragged as the body, and there is none at erode 1. A Faded Oath shows its first few holes in the cloak. With the cloak at uErode 0.4, two shots 0.3 m apart show the holes and robe pigment on the same body spots. The restart-leak and teardown checks in verify stay flat.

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

## Four small shader faults: splat seam, lopsided bloom, thin paper outline, teleporting petals

*bug* · `src/game/vfx/inkErosionShader.ts`, `src/game/vfx/worldMemoryPass.ts`, `src/game/world/Arena.ts`, `src/game/vfx/Vfx.ts`, `src/game/vfx/inkMaterial.ts`

**Why.** All verified numerically. Splats, rings and vortices have a radial cut where atan wraps. The wide bloom is blurred along one diagonal first, so halos are tilted ellipses. At DPR 1 the outline never gets heavier on paper. Petals jump 4 m mid-air about three times a second and are 1.8x too large in the pond.

**How.**

inkErosionShader.ts: after r add vec2 dir = c / max(r, 1e-4) and replace the angle in noise:
- Ring wobble: ink_fbm(dir * 2.6 + uSeed + r * vec2(1.7, -2.3)). Ring streak: ink_fbm(dir * 14.0 + uSeed + vec2(0.0, r * 2.0 - p)).
- Splat: ink_fbm(dir * 3.4 + uSeed * 3.0) * 0.62 + ink_noise(dir * 11.0 + uSeed) * 0.22.
- Vortex: ink_fbm(dir * 4.0 + vec2(0.0, r * 9.0 + p * 6.0)). Keep the swirl term with a * 3.0, which is already periodic.

worldMemoryPass.ts:
- Bloom: uniform int uMode replaces uBright: 0 blur, 1 downsample, 2 downsample plus the 0.75..1.6 threshold. The first draw of the wide chain uses 1.
- Outline: float crease(vec2 uv, float d, vec2 o) returns (abs(wx) + abs(wy)) * d. vec2 px = vUv / uTexel / uPixel; brush = 0.65 + 0.7 * ink_noise(px * 0.16); o = uTexel * uPixel; line = smoothstep(0.012, 0.05, crease(vUv, d, o) * brush).
- On paper: if (uInk > 0.0) { float press = smoothstep(0.35, 0.65, ink_noise(px * 0.035 + 7.0)); line = max(line, smoothstep(0.024, 0.10, crease(vUv, d, o * 2.0) * brush) * press * uInk); }. Then line *= 1.0 - smoothstep(26.0, 58.0, d).
- Skip the fibre fbm when uInk is 0 and the creep fbm when uWound is 0.

Arena.ts:
- Sky craters: only when m < 0.1. dome.renderOrder = 10.
- Petals: p.x += sin(t * 1.7 + aSeed.x * 6.28) * 0.9 + uTime * 0.45 + aSeed.y * 24.0; p.x = mod(p.x + 14.0, 28.0) - 14.0; float grow = smoothstep(7.2, 6.4, p.y) * smoothstep(14.0, 12.8, abs(p.x)). Multiply gl_PointSize by grow, pass grow as a varying and discard below 0.02.
- Mirror size: one shared uniform inkShared.uPixelHeight replaces uSize (x 0.085) and the droplets' uScale (x 1.15). Wrap the Reflector's onBeforeRender with inner.call(this.pond, ...): set the uniform to the mirror target height, restore it in finally, and keep the wrapper as this.mirrorRender.

**Done when.** specimen() with scrub(0.3) over ten seeds shows no straight vertical edge under a splat. A lantern halo has equal luminance 40 px up-right and up-left. In world-ink.png the gate outline swells from 1 to 2 px at DPR 1. A TypeScript port of the petal formula has no step over 0.1 m per tick while |x| < 12.8, and reflected petals match the real ones in the pond camera. If the round runs long, ship petals and mirror separately.

## Cloak and scarf stay on the body at every frame rate, and the scarf lies on top of the cloak

*bug* · `src/game/anim/Cloth.ts`, `src/game/world/ActorView.ts`, `tests/cloth.test.ts`

**Status.** The frame-rate part is done (round 3). Left: the scarf under the cloak.

**Why.** Verified. Cloth points move only in whole 1/60 s steps while the body moves every frame, so the pinned edge is 6 cm off at 75 and 144 Hz and 7 cm off in the memory-burn slow motion. The red tails and the cloak are pushed onto the same plane and cut through each other. That is on the ronin's back, which the camera shows all game.

**How.**

Cloth.ts interpolation:
- In simulate(), before the pinned row is overwritten, copy it into `old`. The other rows of `old` already hold the previous step.
- In update(), after the loop: a = min(1, carry / STEP); p[r,k] = old + (now - old) * a; delta_k = rest(k, 0) - p[0,k]; write p[r,k] + delta_k * (1 - r / (rows - 1)). Reuse one module-level Vector3.

Cloth.ts layering:
- Add an optional over?: Cloth to the options.
- Add backAt(height, body, sin, cos): find the two rows of `now` that bracket that height and return the largest distance behind the wearer, -((x - body.x) * sin + (z - body.z) * cos), over all their columns. Return 0 outside the sheet.
- In simulate(), replace the constant 0.03 by max(0.03, over && over.mesh.visible ? over.backAt(h, body, sin, cos) + 0.035 : 0). Allocate nothing per step.

ActorView.ts RoninView: create the cloak first and push it first into this.cloths, then the two tails with over: this.cloak.

**Done when.** tests/cloth.test.ts moves a socket at 4.6 m/s at 60, 75, 144 and 165 Hz and at timeScale 0.08. The pinned row stays within 1 mm of the socket, and the hem jumps less than 1 cm per frame relative to the body. In intact.png each red tail is one unbroken ribbon on the cloak. After loi-the burns the tails rest on the coat with no gap.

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

## Repeatable reference shots and an erosion check that reads pixels

*tech* · `src/game/anim/Puppet.ts`, `src/game/anim/Cloth.ts`, `src/game/engine/CameraRig.ts`, `src/game/vfx/Vfx.ts`, `src/game/world/ActorView.ts`, `src/game/Game.ts`, `scripts/verify.mjs`

**Status.** The repeatable shots are done (round 3). Left: an erosion check that reads pixels.

**Why.** Verified: the scripted intact state differs between two runs on thousands of pixels, because Puppet, Cloth, camera and VFX clocks survive restart(). Graphics rounds cannot be compared until this is fixed. The only erosion check reads back the number it just wrote, so a broken dissolve would still pass.

**How.**

Make restart() reset the picture:
- Puppet takes a `phase` constructor argument instead of Math.random() * 10, and gets reset() { clock = phase; cycle = 0; lift = 0; }. Call it before snap(), because settle() advances the clock by 1 s.
- Fixed phases for ronin and Mentor. Enemies use (n * 2.399) % 10, where n is a spawn counter in Game that restart() zeroes.
- Cloth.reset() also zeroes time and carry.
- CameraRig.reset() zeroes clock.
- Vfx.reset() zeroes seed and the droplet cursor drop.next.
- Actor.flash becomes 0 in snap().

verify.mjs repeatability: run { restart(); step(70) } twice with a different number of extra steps in between. Assert the same render.pixelRatio, and that no pixel of the HUD-hidden shots differs by more than 2/255. Repeat for the combat scene.

verify.mjs erosion: after m.specimen(); m.step(1), render the frozen frame with m.scrub(p); m.step(0). Helper coverage(a, b): draw both PNGs to a 480x270 canvas and return the share of pixels whose largest channel difference is above 24, against the p = 1.0 baseline. Assert c(0.35) > 0.01 and c(0.35) > c(0.6) > c(0.85). Print the three numbers in the report.

**Done when.** pnpm verify passes the two repeatability checks and prints three falling coverage numbers. Temporarily using uProgress instead of uScrub in the shader makes the erosion check fail.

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

## The boss's second half

*feature* · `src/game/combat/CombatSystem.ts`, `src/game/combat/EnemyAI.ts`, `src/game/Game.ts`

**Why.** Below half his hits only get faster. Nothing in the fight shows him eating names, which is his title.

**How.** Past 50 % a hit that lands swallows one living skill: its slot goes dark until the player parries and
extracts it back. A parry then always offers something, even after both signature moves were stolen.

## Skill keys are buffered

*feature* · `src/game/combat/CombatSystem.ts`, `src/game/combat/Player.ts`

**Why.** `J`, `K` and `Space` are buffered for 0.22 s, keys 1 to 5 are not: a press in the middle of a chain is lost.

**How.** Give skills the same buffer, and let a freshly stolen move be used straight from the extract pose.

## The page without WebGL

*bug* · `src/ui/App.tsx`, `src/game/Game.ts`

**Why.** `new Game()` throws inside an effect, so the page stays blank. After a lost context the fight goes on unseen.

**How.** Catch it and show the existing error screen. On `webglcontextlost`, prevent the default and pause.
