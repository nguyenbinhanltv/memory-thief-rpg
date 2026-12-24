# Memory Thief

Working title: *Kẻ Đánh Cắp Ký Ức*. A playable vertical slice of a 3D web action RPG. There is no health bar: when a blow would kill you,
you burn one of your memories to survive. Each burned memory takes something out of the scene (a skill,
a blade, the colour of the sky, the reflection on the pond) and changes how your old master treats you.
It plays with a keyboard and mouse or with two thumbs.

| Intact world, Ally master | Parry-Extract |
| --- | --- |
| ![Intact](docs/screenshots/intact.jpg) | ![Combat](docs/screenshots/combat.jpg) |
| **One World memory burned** | **A Bond memory burned: Hostile master** |
| ![World purged](docs/screenshots/world-purged.jpg) | ![Bond purged](docs/screenshots/bond-purged.jpg) |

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
| `pnpm verify` | Plays the build in headless WebGL under the production headers: first with keys, then with fingers on a phone and inside a frame. Writes pictures and a report to `artifacts/`, fails on any console error or policy violation |
| `pnpm check` | typecheck, test, build and verify |
| `node scripts/pictures.mjs` | Takes the pictures and the film (needs ffmpeg) from the build, with the clock held, into `artifacts/pictures` |

`pnpm verify` uses Playwright's Chromium, or the installed Google Chrome if that is missing
(`pnpm exec playwright install chromium`).

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `J` / left mouse | Three-hit chain |
| `K` / right mouse | Parry |
| `E` | Steal a move after a parry; talk to the master |
| `Space` / left `Shift` | Dodge |
| `1` to `5` | Use the memory in an active slot |
| `Q` | Change blade, once you have stolen one |
| `←` `→`, middle mouse, wheel | Turn and zoom the camera |
| `L`, `` ` ``, `Esc` | Memory log, debug panel, pause |

| Finger | Action |
| --- | --- |
| Left half | A stick appears under the thumb: push to walk, half a push to walk slowly |
| Right half | Drag to turn the camera, pinch to zoom |
| Buttons | Strike, Parry, Dodge; Steal or Talk when there is something to steal or someone to talk to; Blade |
| Memories | Tap a skill memory to use it |

The touch controls show when the pointer is coarse. They end in the same commands and axes as the keys
(`src/game/engine/Input.ts`), so the rules are the same. A phone held upright is asked to turn. There is
no sound yet.

## Put it online

The game runs at <https://memory-thief.alandev.io.vn>. `deploy/release.sh` checks and builds it, then rolls
that exact build out to a k3s cluster. The code stays private: only `dist/` is published, without source
maps, on the branch `play-memory-thief` of the public portfolio repository.

## Rules

**Memories.** Five skill memories and three quiet ones, in three domains: Combat, World and Bond.
A memory goes Intact → Faded → Cracked → Burned, and its effect weakens with it. The code calls the last
two `Fractured` and `Voided`.

**The purge.** A killing blow stops the simulation and asks which memory to burn. The other memories of
its domain decay one step, never as far as Burned. The dialog lists the exact price first, computed from
the same rules that apply it. With nothing left to burn, the run ends.

**The anchor.** One per run. "Protect one memory" keeps it safe through the next purge, then it is gone.

**Parry and steal.** A timed parry opens a 1.2 s window. `E` takes a move from the enemy: it goes into
your memories, and that enemy cannot use it again. It fills the empty slot first, then burned ones.

| Burned | In the scene | The master |
| --- | --- | --- |
| Combat | The skill, its strokes and any stolen blade disappear; basic cuts get thinner | Disappointed, stops calling out parries |
| World | Colour, lanterns or the pond's reflection go; the picture turns to ink on parchment | Speaks less, and darker |
| Bond | His name leaves the dialogue box, or the sect cloak burns | Ally → Stranger at once, Hostile 9 s later or on the second Bond; joins the boss fight, or waits until it is over |

**Endings.** *Remembered Self* with both Bond memories kept, *No Self* with every World and
Bond memory burned. The rules also allow burning only some of them, so there is a third ending,
*Fragmented Self*, for everything in between. The run exports as Markdown.

## How it is built

```
scripts/blender/      kit.py (modelling kit, vertex colour, baked occlusion), build_assets.py, preview.py
scripts/              build-assets.mjs, browser.mjs, verify.mjs, verify-touch.mjs, pictures.mjs
deploy/               security-headers.conf, for nginx and for `vite preview`
src/models/           the generated .glb files and their manifest
src/game/engine/      GameLoop, MemoryEngine, Encounter, CameraRig, Input, DisposalRegistry
src/game/combat/      moves (all numbers), Player, EnemyAI, CombatSystem
src/game/narrative/   dialogue (data), NPCSystem, consequences, endings
src/game/vfx/         inkErosionShader, worldMemoryPass, worldLayers, inkMaterial, Vfx
src/game/anim/        Puppet, clips, Cloth
src/game/world/       Assets, Arena, ActorView
src/game/Game.ts      wires the simulation to the picture and the UI
src/game/frame.ts     the message to the page around the game
src/game/snapshot.ts  window.__MEMORY_THIEF__
src/ui/               React overlay
```

- Combat, memory, narrative and the encounter run without Three.js, at a fixed 60 Hz on their own
  `requestAnimationFrame`, from a seeded random stream: the same seed and the same input give the same run.
  Nothing records the input, so a run played live cannot be played back.
- React hears about discrete events through `UiBridge`. Cooldowns, the extract ring and the debug
  numbers are written to the DOM directly.
- Every GPU resource registers in one `DisposalRegistry`. `pnpm verify` checks that restarting does not
  grow it and that teardown leaves zero geometries and textures.
- Device pixel ratio is capped at 2 and steps down, to 60 % at the lowest, if the frame rate stays under 42.
- Colour lives in vertex colours, so all models share a few materials. Characters are rigid parts on
  pivots, posed by short key lists tied to the combat phase, so a swing cannot drift from its hit.

## Publish it

Only the built game is public. This code is not: all rights reserved.

- Serve `dist/` as it is. Everything under `dist/assets` carries a hash and can be cached for good; `index.html`
  and `licenses.txt` cannot. There are no source maps, and no comments from the shaders.
- Include `deploy/security-headers.conf` in nginx. `vite preview` reads the same file, so `pnpm verify` plays
  the game under the real policy: no inline script or style, no `eval`, nothing from another host.
- Compress `.glb` too (`model/gltf-binary`). The models shrink to less than half.
- The game may run in a frame on `https://alandev.io.vn` and nowhere else. It takes the keyboard on the first
  click. Escape on a screen where nothing runs (title, pause, ending) posts `"leave-game"` to that page;
  during play it pauses.
- `public/licenses.txt` carries the notices of the packages in the build. `tests/shipping.test.ts` compares
  it with `node_modules`: run it after an update.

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
