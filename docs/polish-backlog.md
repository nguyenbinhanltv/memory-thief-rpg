# Polish backlog

Designs for the open items in [memory-log.md](memory-log.md): the ideas of two designers who played the state after
round 22, one as a player and one as a painter, checked against the code, prototyped, repaired and ranked by a third. The
pictures and the prototype they mention lie on the machine of the polish loop and may be gone.

## Hold it up before you burn it (Cầm lên rồi hãy đốt)

*graphics, small* · `src/game/vfx/Vfx.ts`, `src/game/Game.ts`, `src/ui/PurgeModal.tsx`, `src/game/vfx/inkMaterial.ts`, `src/game/engine/CameraRig.ts`, `src/game/snapshot.ts`, `scripts/verify.mjs`, `scripts/shots.mjs`, `tests/camera.test.ts`

**Why.** Confirmed. The seven painted memories are the best pictures in the game, and a player sees each one only once it is already on fire. It hangs whole for 0.86 s (BURN life 2.4, hold 0.36) and then goes. The choice itself is made over small icons and a price list (artifacts/verify/purge-choice.png). The master says 'Con cầm tên ta lên, ngắm một lúc, rồi đặt xuống. Ta thấy cả đấy.', but nothing in the picture is ever picked up.

I built it with the riskiest part, the way from the hand into the fire, and looked at it: D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/pics/hold-1440-ten-su-phu.png, hold-1160-ten-su-phu.png and burning-1440.png. The old man bends down to the child above the button 'Burn “Master's Name”'. The card you were looking at is then the card that burns. Every fall shows this, in every run.

A real bug in the next picture belongs to the same moment. After a Bond burns, the bamboo behind the master hangs in the air without stems and a stone lantern is missing (artifacts/verify/forgets.png).

**How.**

Built in D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/prototype.diff. That diff stacks five of these six ideas (not the stories). Here only Vfx.ts, PurgeModal.tsx, inkMaterial.ts and the parts of Game.ts named below count.

VFX (Vfx.ts)
- holdCard(card | null). With a card it is queued: at once if nothing is held, otherwise after the choice has stood for 0.12 s, so arrow keys do not rebuild seven scenes. With null: remember id, position and scale in `release`, then free it. If a choice is still queued at that moment, give `release` the queued card's id.
- raise(card): call present(), then put `this.seed` back to what it was and set uSeed from a hash of the id. present() draws from the cosmetic random stream, and without this every later reference picture changes.
- hang(dt), called first in updateCard(): uProgress 0. uOpacity goes from 0 to 1 in 0.25 s, from 0.45 when one card replaces another. Scale rises from 90 % to 100 %.
- While a card is held, updateCard() does not call advance() for it, `burn` returns 0.3 - 0.3 * exp(-2.4 * age), and `busy` stays true so MemoryWindow is rendered.
- Rotation y = -0.16 - 0.22 * exp(-3 * age), z = 0.02. With `calm` there is no turn.

IT COMES TO REST. The first design swayed for ever. That broke the check 'the world stands still, and only the imagined paper breathes' (2.69 % of the pixels moved, 0.2 % allowed). Coming to rest gives 0.02 %.

WHERE IT HANGS. Not at fixed numbers: the first design touched the dialog at 1160 x 640, and at 2560 x 1080 a fixed place is far outside the dialog. PurgeModal calls game.dialogTop(top, right) after showModal(), both as shares of the window.
- gap = 12 px / window height
- free = min(0.42, top - 2 * gap), card height in clip units = 2 * free
- y in clip units = 1 - 2 * (top - gap - free / 2) - 0.4. The 0.4 is the lift of the view offset.
- half = tan(fov / 2) * 2.2, z = -2.2, scale = height * half / 1.08
- Right edge 14 px inside the right edge of the dialog: x = rightClip * half * aspect - 0.36 * scale. I had 8 px, and the turn of the card pushed its corner 5 px over the edge.

INTO THE FIRE. In present(): if `release.id` is this card, start at the released place and glide in 0.45 s, k = 1 - (1 - t)^3, to (0.66, 0.12, -2.2) and scale 1, with opacity 1 from the first frame. Without a release, set the position back to (0.66, 0.12, -2.2) as today.

GAME
- imagine(): vfx.holdCard(this.roomy ? card : null)
- wake(): vfx.holdCard(null). It runs before burnCard() in the purge handler, which is the right order.
- stagePurge(): drop the card if the window has become too small.

Windows under 1160 x 640 and phones keep today's dialog. No new text.

THE BUG (inkMaterial.ts, ink_blocks). A point behind the lens counts as standing in the way, so everything on the far side of the master is cut off along the line to the ronin. Cure, checked in pictures:
return step(0.0, along) * step(along, reach - 1.1) * step(off, 0.95 + 0.7 * ink_noise(at.xy * 3.1 + at.z * 2.3));
The bamboo has stems again. From some places the roof of the stone lantern now stands behind his neck. In the camera mode `witness`, project the four lanterns at 68, 118, 202 and 248 degrees (x = 7.7 sin, z = -7.7 cos). If one is closer than 0.12 to his head in clip x, turn the lens round him by 0.22 rad, to the side that leaves more room. I looked at both turns.

**Done when.** Measured in the prototype at 1440 x 810, 1366 x 768, 1160 x 640 and 2560 x 1080:
- the card ends 8 to 12 px above the dialog and at least 15 px under the upper edge;
- running along the row, one step every 160 ms, gave no frame over 11 ms;
- 33 shader programs before and after;
- the glide moves less than 2.5 % of the picture height per frame.

New checks in verify, for all seven own cards and one stolen one, at 1440 x 810, 1366 x 768 and 1160 x 640, by projecting the four corners:
- the card lies wholly above the dialog and does not cover the ronin;
- any two cards differ in more than 8 % of their pixels;
- after the choice the card never jumps more than 4 % of the height between two frames, and is never invisible in between;
- the two old checks 'the world stands still...' and 'what was only imagined leaves nothing behind' stay green.

Unit test: a point behind the lens never blocks the view.

Shots: new `hold-name` and `hold-cracked`. `forgets` changes: the stems behind him are unbroken. All pictures without a dialog or that scene are pixel-identical.

With five prototypes stacked, all 178 checks of verify and all 43 of verify-touch passed. The only failing unit test was the one for missing English lines.

## Where he stands, the stone forgets its colour (Chỗ nó đứng, đá mất màu)

*glsl, small* · `src/game/vfx/worldMemoryPass.ts`, `src/game/Game.ts`, `src/game/narrative/dialogue.ts`, `src/i18n/en.ts`, `scripts/shots.mjs`, `scripts/verify.mjs`

**Why.** Confirmed. In every boss picture he is a dark violet mass on dark violet ground (artifacts/shots/boss-reading.png, boss-half.png). Measured again: robe 0.06, stone beside it 0.44. He is called the Name Eater, yet he can stand anywhere for a minute and nothing round him changes.

A torn pool of blank paper round his feet follows him and grows with every memory he swallows. The stone goes to 0.63, and the saturation under him falls from 0.17 to 0.07. This is on screen for the whole boss fight, more than half of every run.

The design had a real fault. Its claim that telegraphs still read as seal red on the pool is wrong: they came apart into grey blotches, exactly where the player has to read the blow. I repaired it and compared: D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/pics/c1.png (left today, middle as designed, right repaired). Other views: pool.png, called.png, beg.png and rim-big.png in the same folder.

**How.**

Code: D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/prototype.diff, the parts with uVoid, hunger and listens.

PASS (worldMemoryPass.ts). Uniforms vec4 uVoid (his x and z, then the x and z of the tail) and float uVoidReach.

float hollow(vec3 w) {
  if (uVoidReach <= 0.0) return 0.0;
  vec2 to = w.xz - uVoid.xy, way = uVoid.zw - uVoid.xy;
  float along = clamp(dot(to, way) / max(dot(way, way), 1e-4), 0.0, 1.0);
  float off = length(to - way * along) + 0.55 * uVoidReach * along * min(1.0, length(way) / 1.5);
  float torn = (ink_fbm(w.xz * 0.55 + vec2(uTime * 0.05, 0.0)) - 0.467) * 1.5 + (ink_noise(w.xz * 3.1) - 0.5) * 0.22;
  float lies = 1.0 - smoothstep(0.05, 0.13, w.y);
  return smoothstep(uVoidReach + 0.16, uVoidReach - 0.16, off + torn * min(1.0, uVoidReach)) * lies;
}

In main(), after `ink = min(ink, 1.0 - keeps)`:
float mark = smoothstep(0.34, 0.52, (hdr.r - max(hdr.g, hdr.b)) / max(hdr.r, 1e-3));
float eaten = hollow(at) * (1.0 - mark * (1.0 - uInk));
float rimmed = 4.0 * eaten * (1.0 - eaten) * (1.0 - ink);
ink = max(ink, eaten);
float wet = max(<today's expression>, rimmed);
`mark` is the repair: whatever is painted red on the ground keeps its own colour, and the pool lies round it.

In the `warm` line test step(0.001, uInk + uVoidReach). Leave the `gold` line as it is.
Tone: float tone = luma * (1.0 + 0.55 * eaten * (1.0 - uInk)) + fibre * 0.13;

SETTER hunger(at | null, reach, realDt)
- the reach eases with 1 - exp(-2.2 dt) and snaps to exactly 0 below 0.02;
- the tail eases towards him with 1 - exp(-1.6 dt);
- when the reach was 0, put the tail on him at once.

RULE (Game.visual, from view.root.position so that it moves between ticks)
- normal: 2.8 m + 0.8 m per swallowed memory + 0.4 m once he is enraged;
- begging: 1.9 m;
- fading, dead, pupil or last page: 0, so the colour comes back over about a second;
- when the master's name is called beside him (`startled`): 0 while his state is `stagger`. I tried it: the pool shrinks from 2.8 to 0.3 m, his stone has its colour while he says 'Mas... ter?', and then it grows back.

ONE LINE, after the fight. A choice shared by `after-greet` and `after-combat`, before LEAVE:
VI 'Chỗ nó đứng, đá mất màu' EN 'The stone lost its colour where it stood'
Answer `after-stone`, choices [LEAVE]:
VI 'Nó không còn biết gọi màu ấy là gì. Thứ không ai gọi tên thì cứ nhạt dần.'
EN 'It no longer knew what to call that colour. What nobody can name grows pale.'

TRAPS
- Only what lies flat may change. With a softer height limit his hem and the ronin's shoes went grey-green.
- Without min(1.0, length(way) / 1.5) a dead straight line crosses the stone when he stands still.
- Without (1.0 - ink) in `rimmed` a grey ring appears in a world that is already white.
- restart() has to set the reach to 0 at once. My prototype does not do that yet.
- Do not change the shared uInk.
- At the rim with the biggest pool (4.8 m) no water turned to paper in my picture. Keep a check on it.
- The backlog item 'Near is wet, far is water' touches the same lines of the grade. The two do not conflict, but do not build them in parallel.

**Done when.** New shots `boss-pool` (follow view, 80 ticks after the arrival) and `boss-called`, and boss-half again.

verify:
- the stone 1.3 m beside his robe is at least 0.5 brighter than the robe (0.38 today, 0.57 in the prototype);
- its saturation is under 0.09, and 6 m away it is unchanged (0.17);
- the telegraph check, new: inside the mark of b_sweep and b_slam, 40 ticks into the windup, at least 95 % of the pixels are as red as in the same picture without the pool;
- one swallowed memory makes the pool at least 0.6 m wider;
- 90 ticks after his death every pixel of the floor is as before he came;
- intact, combat and world-purged are pixel-identical to the round before;
- with all three World memories burned the picture is the same with and without the pool;
- restarting twice gives the same picture.

Draw calls and shader programs stay the same (134 and 33 in my scene, with and without).

## Three taps of the staff: the guard he taught you (Ba cái gõ)

*feature, medium* · `src/game/combat/moves.ts`, `src/game/combat/EnemyAI.ts`, `src/game/combat/CombatSystem.ts`, `src/game/engine/Encounter.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/NPCSystem.ts`, `src/game/narrative/objective.ts`, `src/game/anim/clips.ts`, `src/game/vfx/strokes.ts`, `src/game/world/ActorView.ts`, `src/game/audio/wireSound.ts`, `src/game/Game.ts`, `src/i18n/en.ts`, `tests/combat.test.ts`, `tests/npc.test.ts`, `scripts/shots.mjs`, `scripts/verify.mjs`

**Why.** Confirmed. The parry is the core of the game. Whoever asks 'Dạy con đỡ đòn' ('Teach me to parry') gets two sentences to read, and the first blow he ever tries to parry is a real one. Later the hostile master says 'Cổ tay hạ thấp, mắt không chớp. Ta chỉ dạy một người như thế' about a guard that nobody was ever taught.

The ending Someone Remembers is rare. In my 80 bot runs with his name burned first it came up in 3 of 49 at parry 0.5.

I built it and played it with real keys: talk, 'Cho con thử', one key too early, three parries, and the old man stands there again with shut eyes and an amber lamp. It took 10 s. Pictures: D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/pics/lesson-ask.png, lesson-parry.png and lesson-after.png. This is the first minute of every new player.

**How.**

Code: D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/prototype.diff, everything with `spar`, `guard`, `lesson` and `taught`. I made the design smaller. The payoff needs no second threshold, the sound part is out, and 'too early' works differently.

LESSON. First choice in `ally-parry`, only in the prologue: VI 'Cho con thử' EN 'Let me try'. Choice gets a flag `first: true`. NPCSystem.speak() leaves such choices out after the prologue, and choose() closes the talk and emits a new event `lesson`.

He is spawned as the fighter he already is: combat.spawn('mentor', mentorAt, …) with `spar`. moves.ts: SPAR = { ...ENEMIES.mentor, moves: ['m_tap'], spacing: 2.2 }.
m_tap: name VI 'Gõ Trượng' EN 'Staff Tap', windup 0.95, active 0.12, recovery 0.55, cooldown 0.4, range [0, 2.7], arc radius 2.9 / 150 degrees, damage 0, parryable, lunge 0.3, weight 1, clip staffSweep, stroke vfx.slash(at, yaw, { radius: 2.4, tone: 'lamp', life: 0.4, roll: -0.15 }).

Objective while it lasts: VI 'Đỡ ba cái gõ của Sư phụ' EN 'Parry your master’s three taps'.

WHAT HE SAYS (trigger `guard`, condition `guard`)
- 1st parry: VI 'Được. Cổ tay thấp xuống.' EN 'Good. Wrist low.'
- 2nd: VI 'Đừng chớp mắt.' EN 'Do not blink.'
- 3rd: VI 'Đúng rồi đấy. Cái này không giấy nào ghi, nên không lửa nào đốt được.' EN 'That is it. No paper holds this one, so no fire can burn it.'
- too early: VI 'Sớm quá. Đợi nó lóe.' EN 'Too early. Wait for the flash.'
- too late: VI 'Muộn một chút.' EN 'A little late.'
- no key: VI 'Nhìn đầu trượng.' EN 'Watch the end of the staff.'
- after eight taps: VI 'Thôi. Chúng sắp tới rồi.' EN 'Enough. They will be here soon.'
Too early means that the ronin entered the state `parry` at any time during this windup. Asking for that state at the moment of the tap is not enough: the parry is over by then, and my test got 'Nhìn đầu trượng.' for an early key. Too late means he enters it within 0.35 s after the tap.

IT ENDS 0.9 s after the third parry or the eighth tap, or at once when the ronin is more than 4.5 m away. A new encounter event `taught` calls Game.unmask(enemy), which already turns the fighter back into the old man on the same spot. If the ronin stands north of z 0.6 by then, the first wave comes as usual.

PAYOFF, one line. After three parries npc.teach() sets `echoes` to 1 instead of 0: he has seen this guard once today. If he turns hostile later in this run, the first parry already brings 'Cổ tay hạ thấp, mắt không chớp. Ta chỉ dạy một người như thế.', the second 'Đừng đỡ nữa. Ta sắp nhớ ra rồi.', and the sword can be lowered. Every condition on `echoes` stays right as it is. One new line, because the dark version has a gap there: trigger `echo`, echoes [2, 2], worldLost [2, 9], priority 2: VI 'Cổ tay thấp...' EN 'Wrist low...'.

TRAPS, all needed in the prototype
- damageEnemy() returns at once for `spar`. enemyStrike(): no wound and no `playerHit`, only player.hurt(yaw, 1.5). After a parry there is no extractState and no E prompt.
- listen() must not count him as a foe, or the war drums start.
- begin() must do nothing while he spars, or crossing the middle starts the wave with the master still in the fight.
- Glow '#ffb45e' instead of red in the spawn handler, and shut eyes in EnemyView. Their opening belongs to the moment he forgets you. wireSound plays 'turned' when a mentor spawns: not for this one.
- The slowed first 'Parry!' of a visit now happens here and not with the first soldier. That is right.
- Encounter.reset() clears `sparring`.

**Done when.** Bots, 80 seeds, his name burned first, counting the runs in which something burned (measured):
- parry 0.5: Someone Remembers rises from 3 to 16 of 49;
- parry 0.3: from 1 to 8 of 72.
Without the lesson every run is identical to today, tick for tick.

Unit tests:
- three parries end the lesson, and the next hostile duel needs two;
- eight taps end it without that;
- composure is 100 before and after, whatever happens;
- J and every skill do him no damage;
- walking away ends it, and the first wave comes;
- restart() in the middle of it leaves one master;
- the choice is there in the prologue and missing between the waves;
- a key pressed 0.6 s before the tap gets 'Sớm quá. Đợi nó lóe.'

Browser, with real keys: talk, 1, 1, three times K at the flash, and he stands there again with shut eyes and an amber lamp within 12 s. Programs stay at 33 and the tracked resources return to the number before (260 in the prototype).

verify-touch: the same with the Parry button. New shot `lesson`.

## The soldier who found what you burned (Kẻ nhặt được)

*feature, medium* · `src/game/combat/CombatSystem.ts`, `src/game/combat/EnemyAI.ts`, `src/game/engine/Encounter.ts`, `src/game/engine/MemoryEngine.ts`, `src/game/narrative/seenEndings.ts`, `src/game/narrative/lastWords.ts`, `src/game/narrative/dialogue.ts`, `src/game/narrative/consequences.ts`, `src/game/world/ActorView.ts`, `src/game/audio/wireSound.ts`, `src/game/Game.ts`, `src/ui/MemoryDeck.tsx`, `src/i18n/en.ts`, `tests/combat.test.ts`, `tests/memory.test.ts`, `scripts/shots.mjs`, `scripts/verify.mjs`

**Why.** Confirmed. All that survives a run is one opening line (`npc.last`). A bot that repeats its habits heard 10 of the 180 lines in four runs, and in run 4 none was new apart from the opening. The fiction promises more: whoever burns everything and falls reads 'Sáng mai dưới cổng núi có thêm một Kẻ Vô Danh', and then nobody new stands there.

In the second run a soldier wears your straw hat and comes at you with the Flash Cut you burned last time. The master's line 'Thế ấy ta dạy con, không dạy nó. Đỡ lấy, rồi đòi lại!' already exists for exactly this. It is the moment a player tells a friend about.

I rebuilt it with a smaller reward and measured it with bots. Pictures: D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/pics/s4.png.

**How.**

Code: D:/claude-tmp/claude/s/698522844838/scratchpad/review13-out/judge/prototype.diff, everything with `carries`, `regain` and `ashes`.

I CUT THE REWARD DOWN. The design invented a card that is 'held twice', with its own fire, event, labels and dialog lines, in nineteen files. What you take back is now simply nailed down with the World-Anchor that exists. Its rules, icon and toast are already there, and the master's sentence 'Lần này đừng đánh rơi nữa' ('Do not drop it this time') says just that.

RULE. What burned in the last finished run lies under the gate, and one soldier has picked it up: always the second soldier of wave 2, early or late.

STORAGE. Key `memory-thief:ashes`: the ids of own cards from log entries `purged`, unique, in order. Written on every `ended`, also when the list is empty, with try/catch as in seenEndings.ts. Read in Game.restart() into encounter.ashes; empty while loop.manual is true, so shots and checks do not change.

WHAT HE CARRIES. The first of nhat-thiem, nguyet-luan, otherwise the first that burned. spawn(kind, at, carries) sets `enemy.carries` BEFORE the spawn event, because the view reads it in its constructor, and only if the card is alive in this run.
- nhat-thiem gives him s_thiem in `enemy.borrowed`, nguyet-luan gives s_nguyet. AI, clips, bitten strokes and the fall text work for a soldier without a change.
- Any other card gives no move, only the hat and the words.
- The first time his carried move is possible in choose(), he takes it.
- His blows do 70 % while he carries. At full damage weak players fell 2.59 times instead of 2.23.

LOOK. In EnemyView: const hat = assets.clone('ronin', 'hat'); dress(hat, this.dress); this.socket('head').add(hat); hat.position.y += 0.05. The horns of the helmet come through the straw. He put it on over the helmet, and it reads well.

TAKE IT BACK. Parry him. If the parried stroke is the carried one, or if he carries a card without a move, E gives your memory back. If it is his own stroke, E steals as today. The prompt is the existing tr`Đoạt lại “${name}”` and 'Đoạt lại' in offer().
MemoryEngine.regain(id): the card becomes Intact and pinned; if it was already pinned, one anchor returns to the hand. Log kind `anchored`, note VI 'Giành lại từ tay Kẻ Vô Danh' EN 'Taken back from a Nameless One'. It does not count as a theft and leaves no hole in his chest. New event `regained`, with the picture of `regurgitate`.
Toast: VI 'Giành lại “{0}”. Lần này nó được neo' EN '“{0}” is yours again, and anchored this time'.

TWO ANCHORS. Now two can exist.
- MemoryDeck: with more than one, tr`Còn ${n} Neo Thế Giới` EN '{0} anchors left'.
- PurgeEvent keeps `kept` and gets `held: MemoryCard[]` with all of them. The toast 'Neo tan ra...' and the price line 'Neo trên...' name each.
- A pinned card cannot be burned by hand. The existing toast says so, and unpinning gives the token back.

WORDS
Master, trigger `finder`, 1.2 s after he spawns:
- Ally, worldLost 0-1: VI 'Nhìn cái nón kìa. Nó nhặt được thứ con bỏ lại.' EN 'Look at the hat. It has found what you left behind.'
- Ally, worldLost 2-9: VI 'Cái nón ấy.' EN 'That hat.'
- Stranger: VI 'Lại thêm một đứa đội nón như ngươi.' EN 'Another one with a hat like yours.'
Master, trigger `regained`:
- Ally, worldLost 0-1: VI 'Cầm lấy. Lần này đừng đánh rơi nữa.' EN 'Take it. Do not drop it this time.'
- Ally, worldLost 2-9: VI 'Cầm chắc vào.' EN 'Hold it tight.'
His last words, if he still carries it, are your own cracked sentence: recall({ ...card, decay: 'Fractured', origin: 'own' }), for example 'Tay ta còn ấm, không biết vì sao.' This also holds if his own stroke was stolen: yours is all he has left. If you took it back: VI 'Trả ngươi đấy. Nó cũng ấm được một lúc.' EN 'Take it, then. It kept me warm for a while.'

TRAPS
- Encounter's `borrowed` bark takes the first s_thiem or s_nguyet of the run. Give the soldier and the boss a flag each, or the soldier uses up the boss's line. The soldier's must wait until `finder` has been read (HEARD).
- If the card burns between his arrival and the parry, regain() returns null. Then E steals his own move as today.
- Run verify in a fresh profile: a check that ends a run and starts another one with the clock running now meets the hat.
- If the backlog item 'Người rỗng' comes first: this man was not robbed of his own move, so he fights on.

**Done when.** Balance from my prototype, 80 bot runs per case, to hold within 10 %:
- hits taken in the waves with Nhất Thiểm carried: 2.50 against 2.01 (parry 0.2), 1.77 against 1.41 (0.5), 0.84 against 0.63 (0.8);
- falls per run change by at most 0.2: 2.40 against 2.23, 0.76 against 0.81, 0.11 against 0.13;
- the boss comes at most 0.5 s later;
- he shows Nhất Thiểm in 80 of 80 runs, Nguyệt Luân in at least 74;
- taken back in 9, 32 and 51 of 80 runs with Nhất Thiểm, in 17, 40 and 59 with a card that has no move.

Unit tests:
- a card taken back is whole, pinned, survives the next fire and counts as no theft;
- with the token already set there are two anchors, and one fire dissolves both;
- empty ashes give the same run as today, tick for tick;
- broken or missing storage does not throw;
- a run in which nothing burned clears the ashes.

Browser:
- a run that burned Nhất Thiểm is followed by a run with a hat on the second soldier of wave 2;
- shader programs stay at 33 (measured);
- new shot `finder` with both hats in the picture;
- all old shots are pixel-identical.

## One story for every time you come back (Kể con nghe một chuyện)

*dialogue, small* · `src/game/narrative/dialogue.ts`, `src/game/narrative/NPCSystem.ts`, `src/game/narrative/seenEndings.ts`, `src/game/Game.ts`, `src/i18n/en.ts`, `tests/npc.test.ts`, `scripts/verify.mjs`, `scripts/verify-touch.mjs`

**Why.** Confirmed. Somebody who has finished the game three times gets the same three questions in the prologue. On the last page the unseen endings are grey boxes that say 'Chưa thấy', with no hint what to do differently. All 180 bot runs at parry 0.4 to 0.8 ended in the same one, Remembered Self. Most players will see one ending and stop.

The biggest question of the story is never answered. The Name Eater 'quên mất mình thắng vì ai' ('forgot who it was fighting for'), and the master never says for whom, although it can only be him. He even admits 'Ngày trước nó xin ở lại, ta cũng không cho', without a reason.

**How.**

RULE. From the second run on the master tells one short story in the prologue. Each belongs to one ending that this browser has NOT seen, and says between the lines how to get there. When all six are seen he tells the truth.

PICK. Order: given, thief, known, no-self, fragment, remembered. Take the next unseen one after the story told last. Store that under `memory-thief:tale`, with try/catch as in seenEndings.ts, when it is told and not when the run starts. With all six seen the pick is `truth`, every time. Game.restart() hands the pick to NPCSystem next to `npc.last`. Asked twice in one run he tells the same one.

ENTRY. New line `ally-greet-again`: trigger talk, priority 6, same conditions as `ally-greet` plus two new ones, `again: true` (`npc.last !== null`) and `prologue: true`:
VI 'Về rồi thì ngồi xuống đã. Chúng chưa tới đâu.' EN 'You are back, so sit down first. They are not here yet.'
The design had no `prologue` condition. Between the waves he would have said that they are not here yet.
Choices: VI 'Kể con nghe một chuyện đi' EN 'Tell me a story' (about: 'tale'), then 'Dạy con đỡ đòn', 'Kẻ Nuốt Tên là ai?', LEAVE. The anchor question goes from this line, and stays in `ally-greet` between the waves.

STORIES (trigger `tale`, condition `tale: <id>`, choices [LEAVE])
- given: VI 'Có lần nó xin mượn tên ta, để dọc đường có cái mà gọi. Ta bảo tên đâu phải thứ cho mượn. Giờ ta nghĩ khác rồi.' EN 'Once it asked to borrow my name, to have something to call on the road. I said a name is not for lending. I think otherwise now.'
- thief: VI 'Chuyện của hai thầy trò, con giữ một nửa, ta giữ một nửa. Lỡ con đốt nửa của con, thì trong đầu ta vẫn còn. Muốn lấy lại, phải giành.' EN 'Of all that was between us, you hold one half and I hold the other. Burn yours, and mine is still in my head. You would have to take it from me.'
- known: VI 'Hồi mới tập, có hôm nó đỡ ta ba đòn liền mà không chém trả nhát nào. Nhắm mắt ta cũng biết là nó.' EN 'When it was learning, it once parried me three times and never cut back. I would have known it with my eyes shut.'
- no-self: VI 'Đêm ấy nó đốt trời, đốt nước, đốt đèn, rồi đốt luôn cả ta. Sáng ra, giữa sân chỉ còn thanh kiếm đứng một mình.' EN 'That night it burned the sky, the water, the lanterns, and then me. In the morning there was only a sword, standing alone in the courtyard.'
- fragment: VI 'Cũng có đứa quên ta rồi mà vẫn xuống núi được. Nó ngoái lại hoài, không biết mình để quên gì.' EN 'There was one who forgot me and went down the mountain all the same. That one kept looking back, and could not say what was left behind.'
- remembered: VI 'Chưa đứa nào xuống núi mà còn giữ được cả tên ta lẫn lời đã hứa. Con thử xem.' EN 'No pupil of mine has ever gone down with both my name and a promise. Try.'
- truth: VI 'Trận ấy là vì ta. Ta nằm dưới cổng này, nó đứng chắn phía trước. Lúc ta gượng dậy được, nó hỏi ta là ai. Ta giận quá, đuổi nó đi.' EN 'That fight was for me. I lay under this gate, and it stood in front of me. When I could get up, it asked me who I was. I was angry, and I sent it away.' Choices: VI 'Sao người không nói với nó?' EN 'Why did you never tell it?' (goto tale-why), LEAVE.
- tale-why (trigger null): VI 'Ta đợi nó hỏi. Mà nó đâu còn biết để hỏi.' EN 'I waited for it to ask. It no longer knew there was anything to ask.' Choices [LEAVE].

PAYOFF of the truth, in the same run only. Condition `truth: true`, set when `truth` is spoken:
- trigger `plea`, Ally, priority 4: VI 'Hồi đó ta đuổi nó đi. Hôm nay, con quyết giùm ta.' EN 'Back then I sent it away. Today you decide for me.'
- trigger `given`, priority 4: VI 'Tuyết Hành. Trận ấy, ta chưa kịp cảm ơn con.' EN 'Snowstep. I never thanked you for that fight.'

TRAPS
- A newcomer (`last` null) sees exactly today's talk.
- The stories say 'nó' / 'it' for the Name Eater, as everywhere before he has a name. 'Hồi đó' and 'Có lần' keep it in the past: he must not sound as if he knew about other runs.
- NPCSystem.reset() clears `truth`. `tale` is set again by restart().
- verify plays with an empty profile, but some checks end a run first. Where a check asks for `ally-greet`, clear the two keys.
- If 'Ba cái gõ' is built, its choice sits behind 'Dạy con đỡ đòn' and needs nothing here. If the moon is built, its question is still reachable through 'Kẻ Nuốt Tên là ai?'.

**Done when.** Unit tests:
- without a finished run the talk offers today's four choices in today's order;
- with one ending seen, six runs in a row tell the five unseen stories and then the first of them again, never the one of a seen ending;
- walking past him without asking does not use up a story, and asking twice in one run tells the same one;
- between the waves he greets as today;
- with all six seen he tells the truth, and only then do the two payoff lines appear, in that run and not in the next;
- broken storage gives a story and no error.

Browser, with the endings written into localStorage: E and 1 reach the story in both languages.

verify-touch: the longest story and the greeting with four choices fit at 667 x 375. I measured this with the real texts in both languages: the boxes run from 179 and from 101 px down to 365 px, and nothing scrolls.

Reading: every story is under 140 characters in Vietnamese and is spoken in 3.9 to 7.0 s (measured with syllables()).

A person who does not know the game reads the stories for given, known and thief and can say what to try next.
