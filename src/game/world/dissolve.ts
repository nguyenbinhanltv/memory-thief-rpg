import { MathUtils } from "three";
import type { EnemyAI } from "../combat/EnemyAI";
import { RECITE, WANDERS } from "../combat/moves";
import { SCAR } from "../vfx/inkMaterial";

const WRITE_IN = 1.25;
/** Seconds in which he is back after he has melted away. */
const RETURN = 0.35;

export const deathTime = (enemy: EnemyAI): number => (enemy.def.kind === "boss" ? 3.4 : 1.6);

/** How much of him has closed since he was given a name, 0..1. */
export const mended = (enemy: EnemyAI): number =>
  enemy.state === "pupil" ? MathUtils.smoothstep(enemy.time, 0.5, 3.2) : enemy.state === "home" ? MathUtils.smoothstep(enemy.time, 0.2, 1.8) : 0;

/** How much of an enemy is missing, and how strongly he glows. `null`: whole and ordinary. */
export function dissolve(enemy: EnemyAI): { body: number; glow: number } | null {
  if (enemy.state === "spawn") {
    // Eyes and mouth first, then the body around them.
    const body = MathUtils.clamp(1 - enemy.time / WRITE_IN, 0, 1);
    return { body, glow: MathUtils.clamp((1 - body) * 5, 0, 1) };
  }
  // The light in his eyes goes with what he had to fight for.
  if (enemy.state === "empty") return { body: 0, glow: 1 - 0.9 * MathUtils.clamp(enemy.time / 0.8, 0, 1) };
  if (enemy.state === "home") {
    // The path takes him in.
    const gone = MathUtils.smoothstep(-enemy.pos.z, -WANDERS.fades, -WANDERS.gone);
    return { body: gone, glow: Math.min(1, enemy.time) * (1 - gone) };
  }
  if (enemy.state === "left") return { body: 1, glow: 0 };
  if (enemy.state === "pupil") {
    // Somebody said his name: what was burned closes again, slowly.
    const mend = mended(enemy);
    return { body: SCAR * (1 - mend), glow: 1.45 };
  }
  const from = enemy.enraged ? SCAR : 0;
  const light = enemy.enraged ? 1.45 : 1;
  // He lets go of his shape to read himself, and is there again before the first letter.
  if (enemy.state === "fading" || enemy.state === "recite") {
    const here = enemy.state === "fading" ? 1 - enemy.time / RECITE.gone : enemy.time / RETURN;
    const body = MathUtils.lerp(1, from, MathUtils.clamp(here, 0, 1));
    // The light goes out with the last of him, or it would be seen to jump across the courtyard.
    return { body, glow: 1.6 * MathUtils.clamp((1 - body) * 5, 0, 1) };
  }
  if (enemy.state === "dead") {
    const k = MathUtils.clamp((enemy.time - 0.15) / (deathTime(enemy) - 0.3), 0, 1);
    // The names inside flare through the cracks before they leave.
    const flare = enemy.def.kind === "boss" && enemy.time < 0.15 ? 2.2 : light;
    return { body: from + (1 - from) * k, glow: flare * Math.max(0, 1 - k * 1.4) };
  }
  return enemy.enraged ? { body: SCAR, glow: light } : null;
}
