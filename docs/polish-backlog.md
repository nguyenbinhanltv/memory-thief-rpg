# Polish backlog

Details for the open items in [memory-log.md](memory-log.md): the ideas of two designers who played the state after
round 14, checked against the code, repaired and ranked by a third. Working prototypes were made for several of them.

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
