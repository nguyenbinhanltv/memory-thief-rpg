# Polish backlog

Designs for the open items in [memory-log.md](memory-log.md): the ideas of two designers who played the state after
round 19, one as a player and one as a painter, checked against the code, repaired and ranked by a third. The pictures
and prototypes they mention lie on the machine of the polish loop and may be gone.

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
