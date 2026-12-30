# Kẻ Đánh Cắp Ký Ức (Memory Thief)

A playable vertical slice of a 3D web action RPG. There is no health bar: when a blow would kill you,
you burn one of your memories to survive. Each burned memory takes something out of the scene (a skill,
a blade, the colour of the sky, the reflection on the pond) and changes how your old master treats you.

| Intact world, Ally master | Parry-Extract |
| --- | --- |
| ![Intact](docs/screenshots/intact.jpg) | ![Combat](docs/screenshots/combat.jpg) |
| **One World memory burned** | **A Bond memory burned: Hostile master** |
| ![World purged](docs/screenshots/world-purged.jpg) | ![Bond purged](docs/screenshots/bond-purged.jpg) |
| **The moment he forgets you** | **A memory that was cracked before it burned** |
| ![Forgets](docs/screenshots/forgets.jpg) | ![Cracked card](docs/screenshots/card-cracked.jpg) |
| **The choice: the courtyard shows what would be gone** | **A name for the one who eats them** |
| ![Choice](docs/screenshots/choice.jpg) | ![Given](docs/screenshots/given.jpg) |
| **He asks for a name** | **Two memories burned by hand, four letters gone for good** |
| ![Plea](docs/screenshots/plea.jpg) | ![Letters burnt](docs/screenshots/letters-burnt.jpg) |
| **When it is over: follow the lantern to the gate** | **The dusk has burned, and the water still has some of it** |
| ![Way down](docs/screenshots/way-down.jpg) | ![Water](docs/screenshots/water-pools.jpg) |
| **A robbed soldier. What was his can be given back** | **Everything burned: near is wet, far is water** |
| ![Soldier](docs/screenshots/soldier-empty.jpg) | ![Ink depth](docs/screenshots/ink-depth.jpg) |
| **Something under the gate says your name** | |
| ![Voice](docs/screenshots/gate-voice.jpg) | |

## Run it

Needs Node 22+ and pnpm. The generated models are committed, so Blender is optional.

```sh
pnpm install
pnpm dev            # http://localhost:5290
```

| Command | What it does |
| --- | --- |
| `pnpm assets:build` | Regenerates every `.glb` and `src/models/manifest.json` with headless Blender. Looks at `BLENDER_PATH`, then `PATH`, then the usual install folders. Without Blender it keeps the committed files and exits cleanly |
| `pnpm typecheck` | TypeScript, strict |
| `pnpm test` | Unit tests, including whole runs played by a bot without a renderer |
| `pnpm build` | Production build in `dist/` |
| `pnpm shots` | Pictures of the four reference states in `artifacts/shots`, in about ten seconds |
| `pnpm verify` | Plays the build in headless WebGL, writes `artifacts/verify/*.png` and `report.json`, fails on any console or page error. Then once more in English under the production headers: with fingers on a phone, and inside a frame |
| `pnpm check` | typecheck, test, build and verify |

`pnpm verify` uses Playwright's Chromium, or the installed Google Chrome if that is missing
(`pnpm exec playwright install chromium`).

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `J` / left mouse | Three-hit chain |
| `K` / right mouse | Parry |
| `E` | Extract after a parry; talk to the master |
| `Space` / left `Shift` | Dodge |
| `1` to `5` | Use the memory in an active slot |
| `F` held, then `1` to `5` | Burn that memory by choice: one last cast at three times its strength, and two letters out of the boss's name for good |
| `Q` | Change blade |
| `M` | Sound on or off (the volume is in the pause menu) |
| `←` `→`, middle mouse, wheel | Turn and zoom the camera |
| `L`, `` ` ``, `Esc` | Memory Log, debug panel, pause |

On a touch screen the same commands come from two thumbs:

| Touch | Action |
| --- | --- |
| Left half | A stick appears under the thumb: push to walk, half a push to walk slowly |
| Right half | Drag to turn the camera, pinch to zoom |
| Buttons | Strike, Parry, Dodge; Steal or Talk when there is something to steal or someone to talk to; Blade |
| Memories | Tap one to use it. Press Burn first, and the next one burns |

The controls show when the pointer is coarse. The anchor is set in the pause menu. A phone held upright is
asked to turn.

## Two languages

The game is written in Vietnamese, and a player reads English unless they choose otherwise on the title screen
or open it with `?lang=vi`. The rules, the unit tests and the voices work on the Vietnamese text, whose tone
marks are what the voices sing. Only what reaches the screen is translated:

- `src/i18n/en.ts` holds an English line for every Vietnamese one.
- `t("Tạm dừng")` translates a whole text, tr`Đốt “${name}”` one with parts in it (its key is `Đốt “{0}”`).
- `tests/english.test.ts` reads the source and fails for every Vietnamese text without an English line, for a
  sentence with parts that lacks the tag, and for English lines that nothing says any more.

`pnpm verify` plays in Vietnamese, so its checks can read the source texts.

## Put it online

The game runs at <https://memory-thief.alandev.io.vn>. `deploy/release.sh` checks and builds it, puts
`dist/` on the branch `play-memory-thief` of the portfolio repository and the manifest that names that exact build
on the branch `deploy` of this one. Argo CD (`deploy/argocd.yaml`) follows `deploy` and keeps one pod of it
running on a k3s cluster. <https://alandev.io.vn> may show the game inside a frame; Escape on the title or in the pause menu then closes it (`src/game/frame.ts`).

## Rules

**Memory Deck.** Five active slots and three passive ones, in three domains: Combat, World and Bond.
A card decays Intact → Faded → Fractured → Voided, and its effect weakens with it.

**Purge.** Lethal damage stops the simulation and asks which memory to burn. That card is Voided, and
the other cards of its domain decay one step, never as far as Voided. The dialog lists the exact price
first, computed from the same rules that apply it, and the courtyard behind it shows what would be gone.
With nothing left to burn, the run ends.

**The board over the gate.** THANH VÂN has as many letters as you have memories to lose, and one. A letter falls with each
of them, and so does a share of the cherry blossoms. There is no health bar, but there is this.

**The words on a card.** Every memory is one sentence, and the sentence wears away with it: whole, faded, cracked,
gone. A bond taken back from the master is told by him. A move taken from a soldier carries the last thing he knew.

**World-Anchor.** One token per run. It keeps one card safe through the next purge, then it is gone.

**Reading the blow.** The mark on the ground fills until the strike lands. While the master is your ally and
his lessons are whole, he calls the parry early enough to react to.

**Parry-Extract.** A timed parry opens a 1.2 s window. `E` takes a move from the enemy: it goes into
your deck, and that enemy cannot use it again. Fragments fill the empty slot first, then burned Combat and
World cards, then the oldest stolen move. A burned Bond goes last: somebody may still remember it. When a living
memory has to make room, the prompt names it before you press.
Burn a stolen move to stand up again and its living owner has it back; burn it by choice and it is gone for both. Take it again and it comes back faded, then cracked, and
after the third fire not at all. Whoever was robbed carries a hole through the chest, and so do you while the
boss holds a memory of yours.

| Burned | In the scene | The master |
| --- | --- | --- |
| Combat | The skill, its strokes and any stolen blade disappear; basic cuts get thinner. A stolen move goes back to its living owner, unless you burned it by choice | Disappointed, stops calling out parries, unless the move was stolen |
| World | The sky's colour, the lanterns or the pond's reflection goes; ink on parchment spreads from where you burned the first of them. Without the pond wounds stop closing; without the lanterns the mark of a blow shows late | Speaks less, and darker |
| Bond | His name leaves the dialogue box, or the sect cloak burns | Ally → Stranger at once, Hostile 9 s later or on the second Bond; joins the boss fight, or waits until it is over |

**Do not answer.** Between the last soldier and the boss something under the gate calls you by your name. Say nothing and it
has to look for you. Answer, and it eats a memory with every hit, but every blow gives itself away early, and the
name is yours again when it falls.

**Whoever is robbed.** A soldier without his move has nothing left to fight for. He puts the blade down and goes to stand
at a stone lantern. When the fight is over, `E` beside him gives it back. There is one card for all of them: a second
theft writes over what the first man still knew.

**The way down.** Nothing ends on a clock. When it is over the master goes ahead to the gate with his lamp, and the run
ends when you follow him out, or when you have stood still for a long time.

**Endings.** *Remembered Self* with both Bond memories kept, *No-Self (Vô Ngã)* with every World and
Bond memory burned, *Memory Thief* when you took a burned Bond back from the master, *The Name Given Away
(Nhường Tên)* when you handed it to the boss, *Someone Remembers* when you lowered the sword, and *Fragmented
Self* for everything in between. The run exports as Markdown.

**Swallowed names.** Below half strength the boss swallows a skill with every hit he lands, two at most.
Parry him and extract to take it back, or burn that memory while he holds it and hurt him from the inside.
He cannot hold a name for long, his own least of all: now and then he melts away and reads it to himself on the far
side of the courtyard. Feet are too slow to stop him. The master's two lessons are not.
While he holds one of your moves he fights with it. Parry that stroke and exactly that memory comes back.

**His old name.** He was the master's pupil once. Call the master beside him and he stops to listen, one time
only. From then on he hungers for that name, so anchor it if you mean to keep it.

**The water remembers.** Burn the mountain's dusk and the sky turns to paper. The pond has its own memory of that evening
and shows it as long as that lasts.

**The fire that wins.** The boss burned every memory he had to win one fight, and so can you. A memory of your own,
burned by hand while he stands there, takes two of his nine letters, and he cannot read them back. Three of them make
the fight three times as short. The last page knows how you won.

**His last letter.** The blow that would end him beside your master does not. He goes down on his knees and asks for
a name. Give him your master's with `E`: nothing burns, he is whole again, and you are the one who no longer knows
whose lantern that is. Cut him down with `J` and he goes without one. Or wait. For the first moment a key that was
being mashed is no answer.

**Stealing yourself back.** A hostile master below half strength can be parried and robbed of what he
remembers of you. The Bond returns, cracked. He puts the staff down and does not know you any more.

**Or lower the sword.** Parry him three times without cutting him below half his strength and he knows whose
guard it is. `E` then puts the sword down, and with it every move you stole. He is on your side again for good,
whatever you burn afterwards: *Someone Remembers (Còn Người Nhớ)*.

**Sound.** Everything is synthesised, there are no audio files. The memories hold the music up: twilight the long
tones, the lantern festival the bells, the pond the echo, and the master's name the last note of every phrase.
Burn one and its voice falls silent.

**Voices.** Nobody is recorded. Every line is spoken by a synthesised đàn bầu that bends to the written tones. The Name
Eater has no tones left, until the moment he dies with his own name back.

## How it is built

```
scripts/blender/      kit.py (modelling kit, vertex colour, baked occlusion), build_assets.py, preview.py
scripts/              build-assets.mjs, browser.mjs, verify.mjs, verify-touch.mjs, shots.mjs, pictures.mjs
src/game/engine/      GameLoop, MemoryEngine, Encounter, CameraRig, Input, Touch, DisposalRegistry
src/game/combat/      moves (all numbers), Player, EnemyAI, CombatSystem
src/game/audio/       score (pure), synth, sounds, Soundscape, offline measurement
src/game/narrative/   dialogue (data), NPCSystem, consequences, endings
src/game/vfx/         inkErosionShader, worldMemoryPass, worldLayers, inkMaterial, Vfx
src/game/anim/        Puppet, clips, Cloth
src/game/world/       Assets, Arena, ActorView
src/game/Game.ts      wires the simulation to the picture and the UI
src/game/snapshot.ts  window.__MEMORY_THIEF__
src/i18n/             the English lines
src/models/           the generated models, loaded under a hashed name
src/ui/               React overlay; touch.css holds everything that only fingers need
deploy/               the server, its headers and the release script
docs/                 memory-log.md (what each polish round changed), polish-backlog.md
```

- Combat, memory, narrative and the encounter run without Three.js, at a fixed 60 Hz on their own
  `requestAnimationFrame`, from a seeded random stream, so a run can be replayed.
- React hears about discrete events through `UiBridge`. Cooldowns, the extract ring and the debug
  numbers are written to the DOM directly.
- Every GPU resource registers in one `DisposalRegistry`. `pnpm verify` checks that restarting does not
  grow it and that teardown leaves zero geometries and textures.
- Device pixel ratio is capped at 2 and steps down, to 60 % at the lowest, if the frame rate stays under 42.
- Colour lives in vertex colours, so all models share a few materials. Characters are rigid parts on
  pivots, posed by short key lists tied to the combat phase, so a swing cannot drift from its hit.

## Debug hooks

`window.__MEMORY_THIEF__` is always available:

```js
const m = window.__MEMORY_THIEF__;
m.snapshot();                 // deck, world layers, NPC, enemies, render counts
m.forcePurge("Bond");         // or forcePurge("World", "den-long")
m.scrub(0.5);                 // hold every erosion shader at uProgress 0.5; null releases it
m.setCamera("overview");      // follow, duel, mentor, overview, pond
m.hold(); m.step(60);         // stop the clock, then move it by exact ticks
```

## Licence

[Apache License 2.0](LICENSE). The models, the sounds and the voices come out of the scripts and the code of this repository, so
the licence covers them too. What the game is built with keeps its own licences: three.js and React (MIT), the
fonts Be Vietnam Pro and Phudu (SIL Open Font License). Their notices ship with the game in
[public/licenses.txt](public/licenses.txt).
