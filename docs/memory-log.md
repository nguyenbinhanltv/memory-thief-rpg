# Memory log

The running log of the polish loop. Each round starts by reading this file and ends by adding to it.

## How a round works

1. Work on `feat/polish-loop`. If its pull request was merged, start the branch again from `origin/main`.
2. `pnpm build && pnpm shots`, then look at `artifacts/shots/{intact,combat,world-purged,bond-purged}.png`.
3. Take the top of the backlog: a feature and a graphics improvement, plus one GLSL erosion detail or one
   dialogue branch. Verified bugs come first. Leave out what does not fit the round.
4. `pnpm check` must pass. Look at the pictures again, before and after.
5. Add the round below, tick the backlog, commit and push. Only the user merges into `main`.

## Backlog

Being ranked from a six-way review; see the next round.

## Rounds

### 1 (2026-12-24): stealing yourself back

- **Feature.** Below half strength, a parry on the hostile master opens a new extract: the ronin takes
  back the Bond he burned, out of the master's own memory. It returns Fractured and stolen. The master
  stops fighting and no longer knows him, for the rest of the run.
- **Dialogue.** Seven lines for the hollow master, in light and in ink. A new ending, *Memory Thief*.
- **Graphics.** Hit and parry flashes wrap the silhouette instead of flattening the whole body to one
  colour. The camera holds on the master while he forgets.
- **GLSL.** Dissolving surfaces char before they burn: a thin breathing ember line with a charcoal band
  ahead of it. It also shows on the sect cloak once the Oath starts to fade.
- **Checks.** 39 unit tests, 42 WebGL checks. `pnpm shots` is new.
