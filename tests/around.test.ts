import { describe, expect, it } from "vitest";
import { around, hides } from "../src/game/engine/around";
import { createRandom } from "../src/game/engine/random";

describe("Going round somebody", () => {
  it("goes straight when nobody is in the way", () => {
    const goal = { x: 1.3, z: -6.9 };
    expect(around({ x: 0, z: 0 }, goal, [[{ x: 5, z: 0 }, 1]])).toBe(goal);
    // Whoever stands behind him, or beyond the place he is going to, is not in the way.
    expect(around({ x: 0, z: 0 }, goal, [[{ x: 0, z: 2 }, 1]])).toBe(goal);
    expect(around({ x: 0, z: -6 }, goal, [[{ x: 3, z: -9 }, 1]])).toBe(goal);
  });

  it("stops a step short when somebody stands on the very place", () => {
    const goal = { x: 1.3, z: -6.9 };
    const at = { x: -3, z: 0 };
    let far = 0;
    for (let i = 0; i < 900; i++) {
      const next = around(at, goal, [[goal, 1]]);
      const d = Math.hypot(next.x - at.x, next.z - at.z);
      if (d < 1e-6) break;
      const step = Math.min(0.045, d);
      at.x += ((next.x - at.x) / d) * step;
      at.z += ((next.z - at.z) / d) * step;
      far += step;
    }
    expect(Math.hypot(at.x - goal.x, at.z - goal.z)).toBeCloseTo(1.15, 1);
    expect(far).toBeLessThan(9);
  });

  it("arrives, and never through the one who stands there", () => {
    const random = createRandom(4);
    const goal = { x: 1.3, z: -6.9 };
    let closest = Infinity;
    for (let i = 0; i < 300; i++) {
      const body = { x: random() * 8 - 4, z: random() * 8 - 5 };
      const at = { x: random() * 14 - 7, z: random() * 10 - 2 };
      if (Math.hypot(body.x - at.x, body.z - at.z) < 1.3 || Math.hypot(body.x - goal.x, body.z - goal.z) < 1.3) continue;
      let steps = 0;
      while (Math.hypot(goal.x - at.x, goal.z - at.z) > 0.1 && steps++ < 1200) {
        const next = around(at, goal, [[body, 1]]);
        const d = Math.hypot(next.x - at.x, next.z - at.z);
        at.x += ((next.x - at.x) / d) * Math.min(0.045, d);
        at.z += ((next.z - at.z) / d) * Math.min(0.045, d);
        closest = Math.min(closest, Math.hypot(body.x - at.x, body.z - at.z));
      }
      expect(steps, `layout ${i}`).toBeLessThan(1200);
    }
    expect(closest).toBeGreaterThan(0.6);
  });
});

describe("Standing in the picture", () => {
  it("counts only between the lens and whom it looks at", () => {
    const [lens, ronin] = [{ x: 0, z: 8 }, { x: 0, z: 0 }];
    expect(hides(lens, { x: 0.3, z: 3 }, ronin, 0.5)).toBe(true);
    // Beside the line, behind the lens, beyond him, and right at his side.
    for (const at of [{ x: 0.7, z: 3 }, { x: 0, z: 9 }, { x: 0, z: -3 }, { x: 0.2, z: 0.6 }]) expect(hides(lens, at, ronin, 0.5)).toBe(false);
    expect(hides(lens, { x: 0.7, z: 3 }, ronin, 0.75)).toBe(true);
  });
});
