import type { CardSeed } from "../engine/MemoryEngine";
import type { BladeId, SkillId, Vec2 } from "../types";

export type Shape =
  | { kind: "arc"; radius: number; angle: number }
  | { kind: "lane"; length: number; width: number }
  | { kind: "circle"; radius: number; forward?: number };

export type EnemyKind = "grunt" | "boss" | "mentor";
export type MoveId =
  | "g_chop"
  | "g_lunge"
  | "b_sweep"
  | "b_back"
  | "b_slam"
  | "b_devour"
  | "m_staff"
  | "m_thrust"
  | "m_flare";

export interface MoveDef {
  id: MoveId;
  name: string;
  windup: number;
  active: number;
  recovery: number;
  cooldown: number;
  /** Distance to the target at which the AI may choose this move. */
  range: [number, number];
  shape: Shape;
  damage: number;
  parryable: boolean;
  /** Skill fragment that Parry-Extract takes. The enemy then loses the move. */
  steals?: SkillId;
  /** Metres travelled forward while the move is active. */
  lunge: number;
  weight: number;
  /** Follow-up started straight after the active phase. */
  chain?: MoveId;
}

export const MOVES: Record<MoveId, MoveDef> = {
  g_chop: {
    id: "g_chop", name: "Heavy Chop", windup: 0.72, active: 0.12, recovery: 0.85, cooldown: 0.8,
    range: [0, 2.3], shape: { kind: "arc", radius: 2.5, angle: 115 }, damage: 28, parryable: true, lunge: 0.4, weight: 1,
  },
  g_lunge: {
    id: "g_lunge", name: "Soul Thrust", windup: 0.85, active: 0.2, recovery: 1.05, cooldown: 4.2,
    range: [2.2, 5.2], shape: { kind: "lane", length: 4.6, width: 1.1 }, damage: 40, parryable: true,
    steals: "thich_hon", lunge: 3.1, weight: 2,
  },
  b_sweep: {
    id: "b_sweep", name: "Wide Sweep", windup: 0.72, active: 0.14, recovery: 0.75, cooldown: 1.4,
    range: [0, 3.6], shape: { kind: "arc", radius: 3.9, angle: 170 }, damage: 30, parryable: true, lunge: 0.8, weight: 2,
    chain: "b_back",
  },
  b_back: {
    id: "b_back", name: "Back Sweep", windup: 0.44, active: 0.14, recovery: 0.95, cooldown: 0,
    range: [0, 0], shape: { kind: "arc", radius: 3.9, angle: 170 }, damage: 30, parryable: true, lunge: 0.7, weight: 0,
  },
  b_slam: {
    id: "b_slam", name: "Falling Names", windup: 1.15, active: 0.14, recovery: 1.3, cooldown: 7.5,
    range: [0, 5.4], shape: { kind: "circle", radius: 3.7, forward: 2.1 }, damage: 65, parryable: true,
    steals: "van_danh", lunge: 1.2, weight: 3,
  },
  b_devour: {
    id: "b_devour", name: "Devour", windup: 1.0, active: 0.3, recovery: 1.25, cooldown: 8.5,
    range: [3.4, 14], shape: { kind: "lane", length: 7.4, width: 2.1 }, damage: 55, parryable: true,
    steals: "thon_danh", lunge: 5.8, weight: 3,
  },
  m_staff: {
    id: "m_staff", name: "Staff Sweep", windup: 0.6, active: 0.12, recovery: 0.6, cooldown: 1.0,
    range: [0, 2.7], shape: { kind: "arc", radius: 2.9, angle: 150 }, damage: 28, parryable: true, lunge: 0.5, weight: 2,
    chain: "m_thrust",
  },
  m_thrust: {
    id: "m_thrust", name: "Staff Thrust", windup: 0.46, active: 0.14, recovery: 0.95, cooldown: 0,
    range: [0, 0], shape: { kind: "lane", length: 3.8, width: 1.0 }, damage: 30, parryable: true, lunge: 1.4, weight: 0,
  },
  m_flare: {
    id: "m_flare", name: "Lantern Flare", windup: 1.05, active: 0.14, recovery: 1.1, cooldown: 6.5,
    range: [0, 6.5], shape: { kind: "circle", radius: 3.4 }, damage: 48, parryable: true, lunge: 0, weight: 2,
  },
};

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  speed: number;
  radius: number;
  height: number;
  /** Distance the AI likes to keep between attacks. */
  spacing: number;
  moves: MoveId[];
  blade: BladeId | null;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: "grunt", name: "Nameless One", hp: 135, speed: 2.2, radius: 0.45, height: 1.9, spacing: 3.1,
    moves: ["g_chop", "g_lunge"], blade: "cleaver",
  },
  boss: {
    kind: "boss", name: "Name Eater", hp: 1500, speed: 2.3, radius: 0.85, height: 3.1, spacing: 4.2,
    moves: ["b_sweep", "b_slam", "b_devour"], blade: "spirit",
  },
  mentor: {
    kind: "mentor", name: "Lantern Bearer", hp: 560, speed: 2.5, radius: 0.45, height: 1.9, spacing: 3.4,
    moves: ["m_staff", "m_flare"], blade: null,
  },
};

/** Damage and guard multipliers the boss gains once half its name is gone. */
export const BOSS_PHASE_TWO = { at: 0.5, windup: 0.86, cooldown: 0.7 };

export interface BladeDef {
  id: BladeId;
  name: string;
  damage: number;
  speed: number;
  reach: number;
}

export const BLADES: Record<BladeId, BladeDef> = {
  katana: { id: "katana", name: "First Sword", damage: 1, speed: 1, reach: 1 },
  cleaver: { id: "cleaver", name: "Demon Cleaver", damage: 1.5, speed: 0.78, reach: 1.06 },
  spirit: { id: "spirit", name: "Spirit Blade", damage: 1.28, speed: 1.02, reach: 1.24 },
};

export interface SkillDef {
  id: SkillId;
  name: string;
  hint: string;
  cooldown: number;
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  shape: Shape;
  lunge: number;
  /** One line used by the purge dialog: what leaves the scene with this skill. */
  vfx: string;
}

export const SKILLS: Record<SkillId, SkillDef> = {
  nhat_thiem: {
    id: "nhat_thiem", name: "Flash Cut", hint: "Dash and cut through the enemy", cooldown: 5.5, windup: 0.16, active: 0.16, recovery: 0.26,
    damage: 34, shape: { kind: "lane", length: 6.2, width: 1.7 }, lunge: 5.2, vfx: "the dash and its long ink stroke",
  },
  nguyet_luan: {
    id: "nguyet_luan", name: "Crescent Moon", hint: "Throw a crescent of moonlight", cooldown: 4.5, windup: 0.18, active: 0.1, recovery: 0.28,
    damage: 26, shape: { kind: "lane", length: 11, width: 2.0 }, lunge: 0, vfx: "the flying crescent",
  },
  ta_duong: {
    id: "ta_duong", name: "Long Dusk", hint: "Hold on to the dusk: enemies slow down", cooldown: 14, windup: 0.2, active: 0.1, recovery: 0.2,
    damage: 0, shape: { kind: "circle", radius: 14 }, lunge: 0, vfx: "the dusk that slows your enemies",
  },
  goi_ten: {
    id: "goi_ten", name: "Call His Name", hint: "Your master's lantern strikes for you", cooldown: 16, windup: 0.18, active: 0.1, recovery: 0.2,
    damage: 38, shape: { kind: "circle", radius: 14 }, lunge: 0, vfx: "the fire of your master's lantern",
  },
  thich_hon: {
    id: "thich_hon", name: "Soul Thrust", hint: "Thrust forward and push back", cooldown: 4.5, windup: 0.14, active: 0.14, recovery: 0.28,
    damage: 38, shape: { kind: "lane", length: 4.4, width: 1.3 }, lunge: 3.0, vfx: "the red point of ink",
  },
  van_danh: {
    id: "van_danh", name: "Falling Names", hint: "Slam down and shake the ground around you", cooldown: 8, windup: 0.34, active: 0.12, recovery: 0.4,
    damage: 62, shape: { kind: "circle", radius: 4.4, forward: 1.2 }, lunge: 1.0, vfx: "the shockwave of names",
  },
  thon_danh: {
    id: "thon_danh", name: "Devour", hint: "Drag enemies in, then tear", cooldown: 9, windup: 0.26, active: 0.2, recovery: 0.34,
    damage: 54, shape: { kind: "circle", radius: 5.4 }, lunge: 0, vfx: "the whirlpool that eats names",
  },
};

/** Memory cards created by Parry-Extract. */
export const STOLEN_CARDS: Partial<Record<SkillId, CardSeed>> = {
  thich_hon: {
    id: "manh-thich-hon", name: "Soul Thrust", domain: "Combat", skill: "thich_hon", blade: "cleaver",
    text: "The memory of a soldier whose name nobody kept.",
  },
  van_danh: {
    id: "manh-van-danh", name: "Falling Names", domain: "Combat", skill: "van_danh", blade: "spirit",
    text: "Ten thousand names, falling on one blade.",
  },
  thon_danh: {
    id: "manh-thon-danh", name: "Devour", domain: "Combat", skill: "thon_danh", blade: "spirit",
    text: "Its hunger. Mine now.",
  },
};

export interface AttackDef {
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  shape: Shape;
  lunge: number;
}

/** Three-hit basic chain. */
export const COMBO: AttackDef[] = [
  { windup: 0.1, active: 0.08, recovery: 0.2, damage: 12, shape: { kind: "arc", radius: 2.25, angle: 130 }, lunge: 0.55 },
  { windup: 0.09, active: 0.08, recovery: 0.22, damage: 13, shape: { kind: "arc", radius: 2.25, angle: 140 }, lunge: 0.55 },
  { windup: 0.17, active: 0.1, recovery: 0.36, damage: 22, shape: { kind: "arc", radius: 2.6, angle: 110 }, lunge: 0.9 },
];

/** True when a target circle touches the attack shape. Yaw 0 looks along +Z. */
export function inShape(origin: Vec2, yaw: number, shape: Shape, target: Vec2, radius: number): boolean {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const forward = dx * sin + dz * cos;
  const side = dx * cos - dz * sin;
  if (shape.kind === "lane") {
    return forward > -radius && forward < shape.length + radius && Math.abs(side) < shape.width / 2 + radius;
  }
  if (shape.kind === "circle") {
    return Math.hypot(forward - (shape.forward ?? 0), side) < shape.radius + radius;
  }
  const distance = Math.hypot(dx, dz);
  if (distance > shape.radius + radius) return false;
  if (distance < radius + 0.4) return true;
  const half = ((shape.angle / 2) * Math.PI) / 180;
  return Math.abs(Math.atan2(side, forward)) <= half + Math.asin(Math.min(1, radius / distance));
}

export function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
