# Polish backlog

Details for the open items in [memory-log.md](memory-log.md): the ideas of two designers who played the state after
round 14, checked against the code, repaired and ranked by a third. Working prototypes were made for several of them.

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
