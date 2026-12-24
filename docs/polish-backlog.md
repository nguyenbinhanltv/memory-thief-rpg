# Polish backlog

Designs for the open items in [memory-log.md](memory-log.md): the ideas of two designers who played the state after
round 19, one as a player and one as a painter, checked against the code, repaired and ranked by a third. The pictures
and prototypes they mention lie on the machine of the polish loop and may be gone.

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
