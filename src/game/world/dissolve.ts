import { MathUtils } from "three";
import type { EnemyAI } from "../combat/EnemyAI";

/** How far the halved boss is burned away while he still stands. */
const SCAR = 0.12;
const WRITE_IN = 1.25;

export const deathTime = (enemy: EnemyAI): number => (enemy.def.kind === "boss" ? 3.4 : 1.6);

/** How much of an enemy is missing, and how strongly he glows. `null`: whole and ordinary. */
export function dissolve(enemy: EnemyAI): { body: number; glow: number } | null {
  if (enemy.state === "spawn") {
    // Eyes and mouth first, then the body around them.
    const body = MathUtils.clamp(1 - enemy.time / WRITE_IN, 0, 1);
    return { body, glow: MathUtils.clamp((1 - body) * 5, 0, 1) };
  }
  const from = enemy.enraged ? SCAR : 0;
  const light = enemy.enraged ? 1.45 : 1;
  if (enemy.state === "dead") {
    const k = MathUtils.clamp((enemy.time - 0.15) / (deathTime(enemy) - 0.3), 0, 1);
    // The names inside flare through the cracks before they leave.
    const flare = enemy.def.kind === "boss" && enemy.time < 0.15 ? 2.2 : light;
    return { body: from + (1 - from) * k, glow: flare * Math.max(0, 1 - k * 1.4) };
  }
  return enemy.enraged ? { body: SCAR, glow: light } : null;
}
