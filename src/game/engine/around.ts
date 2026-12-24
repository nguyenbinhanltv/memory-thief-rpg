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
    const along = bx * ux + bz * uz;
    const side = bx * uz - bz * ux;
    if (along < -0.1 || along > Math.min(d, room + 1.2) || Math.abs(side) >= room) continue;
    const s = side < 0 ? 1 : -1;
    return { x: body.x + uz * s * (room + 0.15), z: body.z - ux * s * (room + 0.15) };
  }
  return goal;
}
