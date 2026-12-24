import type { CardSeed } from "../engine/MemoryEngine";
import type { Allegiance, BladeId, SkillId, Vec2 } from "../types";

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
  | "s_thiem"
  | "s_nguyet"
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
    id: "g_chop", name: "Chém Vô Danh", windup: 0.72, active: 0.12, recovery: 0.85, cooldown: 0.8,
    range: [0, 2.3], shape: { kind: "arc", radius: 2.5, angle: 115 }, damage: 28, parryable: true, lunge: 0.4, weight: 1,
  },
  g_lunge: {
    id: "g_lunge", name: "Xuyên Hồn Thích", windup: 0.85, active: 0.2, recovery: 1.05, cooldown: 4.2,
    range: [2.2, 5.2], shape: { kind: "lane", length: 4.6, width: 1.1 }, damage: 40, parryable: true,
    steals: "thich_hon", lunge: 3.1, weight: 2,
  },
  b_sweep: {
    id: "b_sweep", name: "Quét Danh", windup: 0.72, active: 0.14, recovery: 0.75, cooldown: 1.4,
    range: [0, 3.6], shape: { kind: "arc", radius: 3.9, angle: 170 }, damage: 30, parryable: true, lunge: 0.8, weight: 2,
    chain: "b_back",
  },
  b_back: {
    id: "b_back", name: "Hồi Danh", windup: 0.44, active: 0.14, recovery: 0.95, cooldown: 0,
    range: [0, 0], shape: { kind: "arc", radius: 3.9, angle: 170 }, damage: 30, parryable: true, lunge: 0.7, weight: 0,
  },
  b_slam: {
    id: "b_slam", name: "Vạn Danh Trảm", windup: 1.15, active: 0.14, recovery: 1.3, cooldown: 7.5,
    range: [0, 5.4], shape: { kind: "circle", radius: 3.7, forward: 2.1 }, damage: 65, parryable: true,
    steals: "van_danh", lunge: 1.2, weight: 3,
  },
  b_devour: {
    id: "b_devour", name: "Thôn Danh Ảnh", windup: 1.0, active: 0.3, recovery: 1.25, cooldown: 8.5,
    range: [3.4, 14], shape: { kind: "lane", length: 7.4, width: 2.1 }, damage: 55, parryable: true,
    steals: "thon_danh", lunge: 5.8, weight: 3,
  },
  // The ronin's own lessons, thrown back by the boss while he holds the memory
  s_thiem: {
    id: "s_thiem", name: "Nhất Thiểm", windup: 0.8, active: 0.16, recovery: 1.0, cooldown: 5,
    range: [2, 7], shape: { kind: "lane", length: 6.2, width: 1.9 }, damage: 38, parryable: true, lunge: 5.2, weight: 5,
  },
  s_nguyet: {
    id: "s_nguyet", name: "Nguyệt Luân", windup: 0.95, active: 0.12, recovery: 1.0, cooldown: 5,
    range: [3, 12], shape: { kind: "lane", length: 11, width: 2 }, damage: 34, parryable: true, lunge: 0, weight: 5,
  },
  m_staff: {
    id: "m_staff", name: "Trượng Hồi", windup: 0.6, active: 0.12, recovery: 0.6, cooldown: 1.0,
    range: [0, 2.7], shape: { kind: "arc", radius: 2.9, angle: 150 }, damage: 28, parryable: true, lunge: 0.5, weight: 2,
    chain: "m_thrust",
  },
  m_thrust: {
    id: "m_thrust", name: "Điểm Danh", windup: 0.46, active: 0.14, recovery: 0.95, cooldown: 0,
    range: [0, 0], shape: { kind: "lane", length: 3.8, width: 1.0 }, damage: 30, parryable: true, lunge: 1.4, weight: 0,
  },
  m_flare: {
    id: "m_flare", name: "Đăng Hỏa", windup: 1.05, active: 0.14, recovery: 1.1, cooldown: 6.5,
    range: [0, 6.5], shape: { kind: "circle", radius: 3.4 }, damage: 48, parryable: true, lunge: 0, weight: 2,
  },
};

/** What the boss can do with a memory while it is in his belly. The others only keep him warm. */
export const SWALLOWED_MOVE: Partial<Record<SkillId, MoveId>> = {
  nhat_thiem: "s_thiem",
  nguyet_luan: "s_nguyet",
  thich_hon: "g_lunge",
  van_danh: "b_slam",
  thon_danh: "b_devour",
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
    kind: "grunt", name: "Kẻ Vô Danh", hp: 135, speed: 2.2, radius: 0.45, height: 1.9, spacing: 3.1,
    moves: ["g_chop", "g_lunge"], blade: "cleaver",
  },
  boss: {
    kind: "boss", name: "Kẻ Nuốt Tên", hp: 1500, speed: 2.3, radius: 0.85, height: 3.1, spacing: 4.2,
    moves: ["b_sweep", "b_slam", "b_devour"], blade: "spirit",
  },
  mentor: {
    kind: "mentor", name: "Người Cầm Đèn", hp: 560, speed: 2.5, radius: 0.45, height: 1.9, spacing: 3.4,
    moves: ["m_staff", "m_flare"], blade: null,
  },
};

/**
 * The blow that would end him does not: he goes down on his knees and asks for a name. Seconds he asks, seconds in
 * which neither a mashed `J` nor a mashed `E` is an answer, when the master speaks up for him, and when he greets him.
 */
export const PLEA = { time: 7, deaf: 1.4, master: 2, again: 4.7, welcome: 3 } as const;

/** Seconds until the one who was given a name gets up from his knees: the master has greeted him by then. */
export const STANDS_UP = 3.6;

/**
 * The boss cannot hold a name for long. After this much damage he melts away, comes back far off and reads
 * himself aloud: `gone` and `time` in seconds, `heal` what a finished reading gives back, `reach` how far he
 * goes, `edge` how close to the rim, `most` how often in one fight.
 */
export const RECITE = { after: 300, gone: 0.45, time: 1.6, heal: 100, reach: 9, edge: 7.4, most: 4 };

/**
 * A memory of the ronin's own, thrown into the fire by hand, takes two of the nine letters out of the boss's name.
 * No reading brings them back.
 */
export const ASH = { damage: 300, letters: 2 } as const;

/** Damage and guard multipliers the boss gains once half its name is gone. */
export const BOSS_PHASE_TWO = { at: 0.5, windup: 0.86, cooldown: 0.7 };

/**
 * Seconds of warning before a blow lands. The master calls it early enough to react to; the blade
 * alone flashes just as the parry window opens.
 */
export const PARRY_LEAD = { called: 0.42, alone: 0.27 } as const;

export interface BladeDef {
  id: BladeId;
  name: string;
  damage: number;
  speed: number;
  reach: number;
}

export const BLADES: Record<BladeId, BladeDef> = {
  katana: { id: "katana", name: "Kiếm Nhập Môn", damage: 1, speed: 1, reach: 1 },
  cleaver: { id: "cleaver", name: "Quỷ Đao", damage: 1.5, speed: 0.78, reach: 1.06 },
  spirit: { id: "spirit", name: "Linh Kiếm Nuốt Tên", damage: 1.28, speed: 1.02, reach: 1.24 },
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
    id: "nhat_thiem", name: "Nhất Thiểm", hint: "Lướt chém xuyên địch", cooldown: 5.5, windup: 0.16, active: 0.16, recovery: 0.26,
    damage: 34, shape: { kind: "lane", length: 6.2, width: 1.7 }, lunge: 5.2, vfx: "vệt lướt và nét mực dài",
  },
  nguyet_luan: {
    id: "nguyet_luan", name: "Nguyệt Luân", hint: "Phóng vầng trăng khuyết", cooldown: 4.5, windup: 0.18, active: 0.1, recovery: 0.28,
    damage: 26, shape: { kind: "lane", length: 11, width: 2.0 }, lunge: 0, vfx: "vầng trăng khuyết bay",
  },
  ta_duong: {
    id: "ta_duong", name: "Tà Dương", hint: "Níu hoàng hôn, địch chậm lại", cooldown: 14, windup: 0.2, active: 0.1, recovery: 0.2,
    damage: 0, shape: { kind: "circle", radius: 14 }, lunge: 0, vfx: "quầng chiều tà làm chậm địch",
  },
  goi_ten: {
    id: "goi_ten", name: "Gọi Tên Người", hint: "Sư phụ thắp đèn giúp ngươi. Nó cũng nghe thấy", cooldown: 16, windup: 0.18, active: 0.1, recovery: 0.2,
    damage: 38, shape: { kind: "circle", radius: 14 }, lunge: 0, vfx: "lửa đèn của Sư phụ",
  },
  thich_hon: {
    id: "thich_hon", name: "Xuyên Hồn Thích", hint: "Đâm thẳng, đẩy lùi", cooldown: 4.5, windup: 0.14, active: 0.14, recovery: 0.28,
    damage: 38, shape: { kind: "lane", length: 4.4, width: 1.3 }, lunge: 3.0, vfx: "Quỷ Đao và mũi mực đỏ",
  },
  van_danh: {
    id: "van_danh", name: "Vạn Danh Trảm", hint: "Bổ xuống, chấn động quanh thân", cooldown: 8, windup: 0.34, active: 0.12, recovery: 0.4,
    damage: 62, shape: { kind: "circle", radius: 4.4, forward: 1.2 }, lunge: 1.0, vfx: "vòng chấn vạn tên",
  },
  thon_danh: {
    id: "thon_danh", name: "Thôn Danh Ảnh", hint: "Hút địch vào rồi xé", cooldown: 9, windup: 0.26, active: 0.2, recovery: 0.34,
    damage: 54, shape: { kind: "circle", radius: 5.4 }, lunge: 0, vfx: "xoáy nuốt tên",
  },
};

/** What a skill does for the ronin now. Only an ally answers his name with fire. */
export function skillHint(id: SkillId, allegiance: Allegiance): string {
  if (id === "goi_ten" && allegiance !== "Ally") return "Không còn ngọn đèn nào đáp lại. Nó thì vẫn nghe thấy";
  return SKILLS[id].hint;
}

/** The one card a soldier's memory makes. All of them share it, so a second theft writes over the first man. */
export const SOLDIER_CARD = "manh-thich-hon";
/** How somebody walks who has been robbed, and how he walks home. `gone`: where the mountain path hides him. */
export const WANDERS = { waits: 0.7, speed: 0.9, home: 1.5, gone: -7.9, fades: -6.3, patience: 12 } as const;
/**
 * Three of the six stone lanterns have room for somebody who does not know where to go. The two at the gate stand in the
 * way down, and at the sixth the master keeps watch.
 */
export const LIGHTS: readonly Vec2[] = [68, 118, 202].map((degrees) => {
  const a = (degrees * Math.PI) / 180;
  return { x: 7.7 * Math.sin(a), z: -7.7 * Math.cos(a) };
});

/** Memory cards created by Parry-Extract. */
export const STOLEN_CARDS: Partial<Record<SkillId, CardSeed>> = {
  thich_hon: {
    id: "manh-thich-hon", name: "Xuyên Hồn Thích", domain: "Combat", skill: "thich_hon", blade: "cleaver",
    text: "Ký ức của một người lính không còn ai nhớ tên.",
  },
  van_danh: {
    id: "manh-van-danh", name: "Vạn Danh Trảm", domain: "Combat", skill: "van_danh", blade: "spirit",
    text: "Mười ngàn cái tên cùng rơi xuống một lưỡi kiếm.",
  },
  thon_danh: {
    id: "manh-thon-danh", name: "Thôn Danh Ảnh", domain: "Combat", skill: "thon_danh", blade: "spirit",
    text: "Cơn đói của nó. Giờ là của ta.",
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
