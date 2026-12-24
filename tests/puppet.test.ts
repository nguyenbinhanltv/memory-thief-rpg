import { Object3D } from "three";
import { describe, expect, it } from "vitest";
import { HELD, MOVE_CLIPS, PLAYER_CLIPS, SKILL_CLIPS } from "../src/game/anim/clips";
import type { Clip, Pose } from "../src/game/anim/clips";
import { Puppet } from "../src/game/anim/Puppet";

/** Hips and legs with the pivots of scripts/blender/build_assets.py. */
function body(kind: "ronin" | "grunt"): Object3D {
  const [hip, thigh, knee, x] = kind === "ronin" ? [0.98, 0.93, 0.52, 0.095] : [0.96, 0.9, 0.5, 0.105];
  const root = new Object3D();
  const add = (name: string, parent: Object3D, px: number, py: number) => {
    const node = new Object3D();
    node.name = name;
    node.position.set(px, py, 0);
    parent.add(node);
    return node;
  };
  const hips = add("hips", root, 0, hip);
  add("torso", hips, 0, 0.08);
  for (const [side, s] of [["L", 1], ["R", -1]] as const) {
    const upper = add(`leg_upper_${side}`, hips, x * s, thigh - hip);
    add(`leg_lower_${side}`, upper, 0.02 * s, knee - thigh);
  }
  return root;
}

const still = { speed: 0, forward: 1, left: 0, clip: null, phase: 0, held: null };

describe("Feet", () => {
  it("never sink into the stone, whatever the pose", () => {
    const clips: Clip[] = [...Object.values(PLAYER_CLIPS), ...Object.values(SKILL_CLIPS), MOVE_CLIPS.g_chop, MOVE_CLIPS.g_lunge];
    for (const kind of ["ronin", "grunt"] as const) {
      const puppet = new Puppet(body(kind), kind, 0);
      puppet.settle(still);
      let worst = Infinity;
      const run = (seconds: number, input: Parameters<Puppet["update"]>[1]) => {
        for (let t = 0; t < seconds; t += 1 / 60) {
          puppet.update(1 / 60, input);
          worst = Math.min(worst, puppet.lowestSole());
        }
      };
      run(1, still);
      for (const held of Object.values(HELD) as Pose[]) run(0.4, { ...still, held });
      for (const clip of clips) for (let phase = 0; phase <= 3; phase += 0.05) run(1 / 60, { ...still, clip, phase });
      run(2, { ...still, speed: 4.6 });
      expect(worst, kind).toBeGreaterThan(-0.005);
    }
  });

  it("stand on the floor instead of hovering over it", () => {
    for (const kind of ["ronin", "grunt"] as const) {
      const puppet = new Puppet(body(kind), kind, 0);
      puppet.settle(still);
      for (const held of [null, HELD.parry, HELD.kneel, HELD.stagger] as (Pose | null)[]) {
        for (let i = 0; i < 40; i++) puppet.update(1 / 60, { ...still, held });
        expect(puppet.lowestSole(), kind).toBeLessThan(0.01);
      }
    }
  });
});
