import { Vector3 } from "three";
import type { MoveId } from "../combat/moves";
import type { SkillId, Vec2 } from "../types";
import type { Tone, Vfx } from "./Vfx";

/** Where a stroke starts and which way it goes. */
interface Hand {
  vfx: Vfx;
  /** Chest height of whoever makes the cut. */
  at: Vector3;
  yaw: number;
  shake(amount: number): void;
}

interface EnemyHand extends Hand {
  /** The move came out of the ronin's own memory. */
  borrowed: boolean;
}

/** The colour each skill leaves behind, on the cut and when it is stolen. */
export const SKILL_TONE: Record<SkillId, Tone> = {
  nhat_thiem: "moon",
  nguyet_luan: "moon",
  ta_duong: "dusk",
  goi_ten: "lamp",
  thich_hon: "cinnabar",
  van_danh: "spirit",
  thon_danh: "spirit",
};

const ahead = ({ at, yaw }: Hand, distance: number) => new Vector3(at.x + Math.sin(yaw) * distance, 0, at.z + Math.cos(yaw) * distance);

/** One entry per move: an enemy that hurts without a stroke does not compile. */
export const MOVE_STROKES: Record<MoveId, (hand: EnemyHand) => void> = {
  g_chop: ({ vfx, at, yaw }) => vfx.slash(at, yaw, { radius: 2.3, roll: 1.3, tone: "cinnabar", life: 0.4 }),
  g_lunge: ({ vfx, at, yaw, borrowed }) => vfx.streak(at, yaw, 4.6, 0.9, borrowed ? "eaten" : "cinnabar", 0.45),
  // Your own stroke comes back at you, with bites taken out of it.
  s_thiem: ({ vfx, at, yaw, shake }) => {
    vfx.streak(at, yaw, 6.6, 1.5, "eaten", 0.75, 0.5);
    vfx.streak(at, yaw, 6.2, 0.8, "ink", 0.8, 1.3);
    shake(0.4);
  },
  s_nguyet: ({ vfx, at, yaw, shake }) => {
    vfx.slash(at, yaw, { radius: 2.9, mirror: true, roll: 0.3, tone: "eaten", life: 0.6 });
    // The whole lane hurts at once, so the stroke is already there when it does.
    vfx.streak(at, yaw, 11, 1.9, "eaten", 0.8, 0.12, { from: 0.26 });
    shake(0.3);
  },
  b_sweep: ({ vfx, at, yaw }) => vfx.slash(at, yaw, { radius: 3.8, wide: true, roll: -0.12, tone: "spirit", life: 0.5 }),
  b_back: ({ vfx, at, yaw }) => vfx.slash(at, yaw, { radius: 3.8, wide: true, mirror: true, roll: 0.12, tone: "spirit", life: 0.5 }),
  b_slam: (hand) => {
    const { vfx, at, yaw, shake } = hand;
    const front = ahead(hand, 2.1);
    vfx.slash(at, yaw, { radius: 3.4, roll: 1.45, tone: "spirit", life: 0.6 });
    vfx.ring(front, 4.6, "spirit", 0.9);
    vfx.ring(front, 3.2, "ink", 1.1);
    vfx.spray(front, 50, "spirit", 5);
    shake(0.85);
  },
  b_devour: ({ vfx, at, yaw, shake }) => {
    vfx.streak(at, yaw, 7.6, 2.2, "spirit", 0.6);
    vfx.streak(at, yaw, 7.0, 1.2, "ink", 0.8, 1.2);
    vfx.vortex(at, 2.4, "spirit", 0.7);
    shake(0.4);
  },
  m_staff: ({ vfx, at, yaw }) => vfx.slash(at, yaw, { radius: 2.7, tone: "lamp", life: 0.45, roll: -0.15 }),
  m_thrust: ({ vfx, at, yaw }) => vfx.streak(at, yaw, 3.8, 0.7, "lamp", 0.4),
  m_flare: ({ vfx, at, shake }) => {
    vfx.ring(at, 3.8, "lamp", 0.8);
    vfx.spray(at, 40, "lamp", 4.5);
    shake(0.5);
  },
};

/** The ronin's skills. Calling the master is not a cut of his own: see `lampFire`. */
export const SKILL_STROKES: Record<Exclude<SkillId, "goi_ten">, (hand: Hand) => void> = {
  nhat_thiem: ({ vfx, at, yaw, shake }) => {
    vfx.streak(at, yaw, 6.6, 0.95, "moon", 0.6, 0.5);
    vfx.streak(at, yaw, 6.2, 0.5, "cinnabar", 0.72, 1.3);
    shake(0.25);
  },
  nguyet_luan: ({ vfx, at, yaw }) => vfx.slash(at, yaw, { radius: 1.9, mirror: true, roll: 0.3, tone: "moon", life: 0.4 }),
  ta_duong: ({ vfx, at }) => {
    vfx.ring(at, 11, "dusk", 1.5);
    vfx.vortex(at, 4, "dusk", 1.4);
  },
  thich_hon: ({ vfx, at, yaw }) => {
    vfx.streak(at, yaw, 4.8, 0.95, "cinnabar", 0.5);
    vfx.streak(at, yaw, 4.8, 0.7, "dusk", 0.42, 1.57);
  },
  van_danh: (hand) => {
    const { vfx, at, yaw, shake } = hand;
    const front = ahead(hand, 1.4);
    vfx.slash(at, yaw, { radius: 2.9, roll: 1.4, tone: "spirit", life: 0.6 });
    vfx.ring(front, 4.8, "spirit", 0.9);
    vfx.ring(front, 3.0, "ink", 0.7);
    vfx.spray(front, 50, "spirit", 5.5);
    shake(0.8);
  },
  thon_danh: ({ vfx, at, yaw, shake }) => {
    vfx.vortex(at, 5.6, "spirit", 1.0);
    vfx.slash(at, yaw, { radius: 3.2, wide: true, tone: "spirit", life: 0.7 });
    vfx.slash(at, yaw + Math.PI, { radius: 3.2, wide: true, tone: "spirit", life: 0.7 });
    shake(0.45);
  },
};

/** The master answers: fire from his lamp down onto the chest of whoever is in front of the ronin. */
export function lampFire(vfx: Vfx, lamp: Vector3, target: Vec2 | null): void {
  vfx.splat(lamp, 1.1, "lamp", 0.6);
  if (target) {
    const dx = target.x - lamp.x;
    const dz = target.z - lamp.z;
    const flat = Math.hypot(dx, dz);
    const down = lamp.y - 1.3;
    vfx.streak(lamp, Math.atan2(dx, dz), Math.hypot(flat, down), 0.9, "lamp", 0.75, 0.9, { pitch: Math.atan2(down, flat) });
  }
  vfx.spray(lamp, 50, "lamp", 3, { homing: true });
}
