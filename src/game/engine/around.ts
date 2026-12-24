import type { Vec2 } from "../types";

/** Somebody who stands there, and how much room he needs. */
export type Body = readonly [Vec2, number];

/** Where to go next, on the way to `goal`, so that nobody walks through anybody: a step to the side of the first one in the way. */
export function around(at: Vec2, goal: Vec2, bodies: readonly Body[]): Vec2 {
  const d = Math.hypot(goal.x - at.x, goal.z - at.z);
  if (d < 0.05) return goal;
  const [ux, uz] = [(goal.x - at.x) / d, (goal.z - at.z) / d];
  for (const [body, room] of bodies) {
    const [bx, bz] = [body.x - at.x, body.z - at.z];
    // Somebody stands on the very place: stop one step short of it, or he would be circled for ever.
    if (Math.hypot(goal.x - body.x, goal.z - body.z) < room) {
      if (Math.hypot(bx, bz) < room + 0.15) return at;
      continue;
    }
    const along = bx * ux + bz * uz;
    const side = bx * uz - bz * ux;
    if (along < -0.1 || along > Math.min(d, room + 1.2) || Math.abs(side) >= room) continue;
    // A little wider than asked for: a walker who stops a hand's breadth early would never get past.
    const s = (side < 0 ? 1 : -1) * (room + 0.3);
    return { x: body.x + uz * s, z: body.z - ux * s };
  }
  return goal;
}

/** Does somebody who stands at `at` hide `goal` from a lens at `lens`? `wide`: how far beside the line he still does. */
export function hides(lens: Vec2, at: Vec2, goal: Vec2, wide: number): boolean {
  const [gx, gz, ex, ez] = [goal.x - lens.x, goal.z - lens.z, at.x - lens.x, at.z - lens.z];
  const d = Math.hypot(gx, gz) || 1;
  const along = (ex * gx + ez * gz) / d;
  return along > 0 && along < d - 0.8 && Math.abs(ex * gz - ez * gx) / d < wide;
}
