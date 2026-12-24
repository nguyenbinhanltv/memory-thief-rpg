import type { MoveId } from "../combat/moves";
import type { Allegiance, SkillId } from "../types";

export const JOINTS = [
  "hips",
  "torso",
  "head",
  "arm_upper_L",
  "arm_lower_L",
  "arm_upper_R",
  "arm_lower_R",
  "leg_upper_L",
  "leg_lower_L",
  "leg_upper_R",
  "leg_lower_R",
  "weapon_grip",
] as const;

export type Joint = (typeof JOINTS)[number];

/** Degrees in YXZ order: -x raises an arm or thigh forward, +y turns to the character's left. */
type Angles = readonly [number, number, number];
export type Pose = Partial<Record<Joint, Angles>> & { lift?: number };

/** Keys sit on the action phase: 0..1 windup, 1..2 active, 2..3 recovery. The base pose fills 0 and 3. */
export type Clip = readonly (readonly [number, Pose])[];

export type BaseId = "ronin" | "grunt" | "boss" | "mentor";

export const BASE: Record<BaseId, Pose> = {
  ronin: {
    torso: [6, -16, 0], head: [-2, 14, 0], arm_upper_R: [-34, 6, -10], arm_lower_R: [-58, 0, 0], weapon_grip: [48, 0, 0],
    arm_upper_L: [-14, 0, 14], arm_lower_L: [-52, -18, 0], leg_upper_L: [-20, 10, 4], leg_lower_L: [24, 0, 0],
    leg_upper_R: [12, -16, -5], leg_lower_R: [20, 0, 0], lift: -0.045,
  },
  grunt: {
    torso: [8, -10, 0], head: [-6, 8, 0], arm_upper_R: [-20, -8, -14], arm_lower_R: [-48, 0, 0], weapon_grip: [44, 0, 0],
    arm_upper_L: [-12, 0, 16], arm_lower_L: [-50, 0, 0], leg_upper_L: [-20, 8, 6], leg_lower_L: [28, 0, 0],
    leg_upper_R: [10, -12, -6], leg_lower_R: [22, 0, 0], lift: -0.06,
  },
  boss: {
    torso: [4, -8, 0], head: [6, 6, 0], arm_upper_R: [-16, -10, -20], arm_lower_R: [-40, 0, 0], weapon_grip: [62, 0, 0],
    arm_upper_L: [-24, 0, 26], arm_lower_L: [-58, -20, 0],
  },
  mentor: {
    torso: [4, 0, 0], head: [2, 0, 0], arm_upper_R: [-30, -10, -14], arm_lower_R: [-52, 0, 0], weapon_grip: [82, 0, 8],
    arm_upper_L: [-8, 0, 8], arm_lower_L: [-34, -26, 0],
  },
};

/** The Mentor's body says whose side he is on before the badge does. Laid over BASE.mentor. */
export const MENTOR_STANCE: Record<Allegiance | "hollow", Pose> = {
  // Leaning in, left palm offered
  Ally: { torso: [8, 0, 0], head: [8, 0, 0], arm_upper_L: [-38, -8, 10], arm_lower_L: [-58, -18, 0] },
  // Turned away, face still on the ronin, the staff upright between them
  Stranger: {
    hips: [0, -34, 0], torso: [-2, -8, 0], head: [2, 38, 0], arm_upper_L: [-2, 0, 4], arm_lower_L: [-8, 0, 0],
    arm_upper_R: [-58, 16, 0], arm_lower_R: [-30, 0, 0], weapon_grip: [88, 0, 0],
  },
  // Staff levelled at the ronin
  Hostile: {
    torso: [16, -24, 0], head: [-10, 22, 0], arm_upper_R: [-72, -24, -8], arm_lower_R: [-18, 0, 0], weapon_grip: [122, 0, 0],
    arm_upper_L: [-20, 0, 26], arm_lower_L: [-70, -20, 0], lift: -0.05,
  },
  // An old man who has lost the thread
  hollow: { torso: [13, 6, 0], head: [16, -12, 9], arm_upper_L: [-4, 0, 4], arm_lower_L: [-16, 0, 0] },
};

const LUNGE_LEGS: Pose = {
  leg_upper_L: [-58, 4, 2], leg_lower_L: [52, 0, 0], leg_upper_R: [36, -10, -4], leg_lower_R: [14, 0, 0],
};

const overhead = (lean: number, reach: number): Clip => [
  [0.85, {
    torso: [-lean * 0.5, -8, 0], head: [8, 4, 0], arm_upper_R: [-164, 6, 0], arm_lower_R: [-52, 0, 0], weapon_grip: [20, 0, 0],
    arm_upper_L: [-156, -10, 0], arm_lower_L: [-62, 0, 0], lift: 0.02,
  }],
  [1.7, {
    torso: [lean, 4, 0], head: [-10, 0, 0], arm_upper_R: [-52, 14, 0], arm_lower_R: [-10, 0, 0], weapon_grip: [reach, 0, 0],
    arm_upper_L: [-46, -22, 0], arm_lower_L: [-28, 0, 0], ...LUNGE_LEGS, lift: -0.17,
  }],
  [2.35, {
    torso: [lean * 0.8, 4, 0], arm_upper_R: [-42, 12, 0], arm_lower_R: [-16, 0, 0], weapon_grip: [reach, 0, 0],
    arm_upper_L: [-34, -16, 0], arm_lower_L: [-34, 0, 0], ...LUNGE_LEGS, lift: -0.13,
  }],
];

/** Cut from the character's right to the left. */
const sweepLeft = (turn: number): Clip => [
  [0.85, {
    hips: [0, -turn * 0.4, 0], torso: [6, -turn, 0], head: [0, turn * 0.7, 0], arm_upper_R: [-72, -62, -8],
    arm_lower_R: [-58, 0, 0], weapon_grip: [26, 0, 0], arm_upper_L: [-34, 10, 10], arm_lower_L: [-60, 0, 0], lift: -0.06,
  }],
  [1.75, {
    hips: [0, turn * 0.4, 0], torso: [14, turn, 0], head: [-4, -turn * 0.6, 0], arm_upper_R: [-68, 54, 0],
    arm_lower_R: [-8, 0, 0], weapon_grip: [78, 0, 0], arm_upper_L: [16, 0, 34], arm_lower_L: [-30, 0, 0], lift: -0.12,
    leg_upper_L: [-38, 4, 2], leg_lower_L: [36, 0, 0], leg_upper_R: [24, -10, -4], leg_lower_R: [14, 0, 0],
  }],
  [2.3, {
    torso: [10, turn * 0.8, 0], arm_upper_R: [-52, 62, 0], arm_lower_R: [-22, 0, 0], weapon_grip: [70, 0, 0], lift: -0.08,
  }],
];

/** Cut from left to right, rising. */
const sweepRight = (turn: number): Clip => [
  [0.85, {
    hips: [0, turn * 0.4, 0], torso: [12, turn, 0], head: [-2, -turn * 0.7, 0], arm_upper_R: [-46, 66, 0],
    arm_lower_R: [-72, 0, 0], weapon_grip: [50, 0, 0], arm_upper_L: [-20, 20, 10], lift: -0.12,
  }],
  [1.75, {
    hips: [0, -turn * 0.4, 0], torso: [0, -turn, 0], head: [0, turn * 0.7, 0], arm_upper_R: [-96, -70, -10],
    arm_lower_R: [-8, 0, 0], weapon_grip: [76, 0, 0], arm_upper_L: [20, 0, 30], arm_lower_L: [-40, 0, 0], lift: -0.03,
  }],
  [2.3, { torso: [2, -turn * 0.8, 0], arm_upper_R: [-92, -78, -10], arm_lower_R: [-20, 0, 0], weapon_grip: [66, 0, 0] }],
];

const thrust: Clip = [
  [0.85, {
    hips: [0, -20, 0], torso: [10, -46, 0], head: [-4, 52, 0], arm_upper_R: [32, -8, -16], arm_lower_R: [-104, 0, 0],
    weapon_grip: [88, 0, 0], arm_upper_L: [-78, -8, 0], arm_lower_L: [-14, 0, 0], lift: -0.16,
    leg_upper_L: [-40, 6, 2], leg_lower_L: [56, 0, 0], leg_upper_R: [18, -14, -4], leg_lower_R: [42, 0, 0],
  }],
  [1.5, {
    hips: [0, 14, 0], torso: [26, 34, 0], head: [-18, -34, 0], arm_upper_R: [-92, -10, 0], arm_lower_R: [-4, 0, 0],
    weapon_grip: [98, 0, 0], arm_upper_L: [36, 0, 24], arm_lower_L: [-24, 0, 0], ...LUNGE_LEGS, lift: -0.22,
  }],
  [2.4, {
    torso: [22, 28, 0], arm_upper_R: [-80, -8, 0], arm_lower_R: [-14, 0, 0], weapon_grip: [96, 0, 0], ...LUNGE_LEGS, lift: -0.18,
  }],
];

const draw: Clip = [
  [0.8, {
    hips: [0, 26, 0], torso: [30, 48, 0], head: [-22, -52, 0], arm_upper_R: [-48, 64, 0], arm_lower_R: [-84, 0, 0],
    weapon_grip: [100, 0, 0], arm_upper_L: [-6, 0, 10], arm_lower_L: [-70, -30, 0], lift: -0.27,
    leg_upper_L: [-62, 6, 4], leg_lower_L: [84, 0, 0], leg_upper_R: [8, -18, -6], leg_lower_R: [66, 0, 0],
  }],
  [1.45, {
    hips: [0, -14, 0], torso: [18, -40, 0], head: [-8, 40, 0], arm_upper_R: [-84, -78, -8], arm_lower_R: [-4, 0, 0],
    weapon_grip: [84, 0, 0], arm_upper_L: [30, 0, 26], arm_lower_L: [-40, 0, 0], ...LUNGE_LEGS, lift: -0.24,
  }],
  [2.5, {
    torso: [14, -34, 0], arm_upper_R: [-78, -80, -8], arm_lower_R: [-10, 0, 0], weapon_grip: [80, 0, 0], ...LUNGE_LEGS, lift: -0.2,
  }],
];

const cast: Clip = [
  [0.9, {
    torso: [-4, 24, 0], head: [-8, -18, 0], arm_upper_L: [-128, 0, 12], arm_lower_L: [-28, 0, 0],
    arm_upper_R: [16, 0, -22], arm_lower_R: [-24, 0, 0], weapon_grip: [70, 0, 0],
  }],
  [2.4, {
    torso: [-8, 28, 0], head: [-14, -20, 0], arm_upper_L: [-150, 0, 16], arm_lower_L: [-8, 0, 0],
    arm_upper_R: [20, 0, -26], arm_lower_R: [-18, 0, 0], weapon_grip: [74, 0, 0],
  }],
];

const vortex: Clip = [
  [0.9, {
    torso: [-10, -20, 0], arm_upper_R: [-150, -10, -8], arm_lower_R: [-20, 0, 0], weapon_grip: [30, 0, 0],
    arm_upper_L: [-70, 40, 10], arm_lower_L: [-30, 0, 0],
  }],
  [1.8, {
    torso: [30, 10, 0], head: [-16, 0, 0], arm_upper_R: [-58, 18, 0], arm_lower_R: [-20, 0, 0], weapon_grip: [10, 0, 0],
    arm_upper_L: [-86, -20, 16], arm_lower_L: [-6, 0, 0], lift: -0.3,
    leg_upper_L: [-70, 6, 4], leg_lower_L: [92, 0, 0], leg_upper_R: [4, -14, -6], leg_lower_R: [78, 0, 0],
  }],
  [2.5, {
    torso: [26, 8, 0], arm_upper_R: [-56, 16, 0], arm_lower_R: [-22, 0, 0], weapon_grip: [12, 0, 0], arm_upper_L: [-80, -20, 14], lift: -0.26,
    leg_upper_L: [-64, 6, 4], leg_lower_L: [84, 0, 0], leg_upper_R: [4, -14, -6], leg_lower_R: [70, 0, 0],
  }],
];

export const PLAYER_CLIPS = {
  slash1: sweepLeft(42),
  slash2: sweepRight(40),
  slash3: overhead(34, 80),
} as const;

export const SKILL_CLIPS: Record<SkillId, Clip> = {
  nhat_thiem: draw,
  nguyet_luan: sweepRight(50),
  ta_duong: cast,
  goi_ten: cast,
  thich_hon: thrust,
  van_danh: overhead(44, 82),
  thon_danh: vortex,
};

const UPRIGHT: Pose = {
  hips: [0, 0, 0], arm_upper_L: [-3, 0, 4], arm_lower_L: [-9, 0, 0], arm_upper_R: [4, 0, -5], arm_lower_R: [-12, 0, 0], weapon_grip: [160, 0, 0],
  leg_upper_L: [-3, 6, 3], leg_lower_L: [5, 0, 0], leg_upper_R: [2, -6, -3], leg_lower_R: [4, 0, 0], lift: 0,
};
/** Somebody who has been robbed, on his way to the light and in front of it, and the same man on his way home. */
export const LOST_STANCE = {
  // The point of the blade trails just over the stone, whichever way he leans.
  walks: { ...UPRIGHT, weapon_grip: [148, 0, 0], torso: [15, 0, 0], head: [22, 0, 4] },
  stands: { ...UPRIGHT, weapon_grip: [156, 0, 0], torso: [5, 0, 0], head: [-9, 0, 6] },
  home: { ...UPRIGHT, torso: [1, 0, 0], head: [-3, 0, 0], arm_upper_L: [-10, 0, 5], arm_lower_L: [-18, 0, 0] },
} satisfies Record<string, Pose>;

export const HELD = {
  /** The boss on his knees, both hands open. */
  beg: {
    hips: [0, 0, 0], torso: [12, 0, 0], head: [-34, 0, 0], arm_upper_L: [-34, -10, 10], arm_lower_L: [-58, 0, 0], arm_upper_R: [-34, 10, -10], arm_lower_R: [-58, 0, 0],
    weapon_grip: [96, 0, 0], lift: -1.02,
  },
  /** Nobody gave him one. The hands are down, and he looks at the stone. */
  bow: {
    hips: [0, 0, 0], torso: [30, 0, 0], head: [28, 0, 0], arm_upper_L: [-26, -6, 8], arm_lower_L: [-14, 0, 0], arm_upper_R: [-26, 6, -8], arm_lower_R: [-14, 0, 0],
    weapon_grip: [96, 0, 0], lift: -1.04,
  },
  /** Standing as pupils stand, sword down, head bowed. */
  pupil: {
    hips: [0, 0, 0], torso: [9, 0, 0], head: [16, 0, 0], arm_upper_L: [-10, -6, 6], arm_lower_L: [-26, -20, 0], arm_upper_R: [-6, 6, -6], arm_lower_R: [-12, 0, 0],
    weapon_grip: [150, 0, 0], leg_upper_L: [0, 6, 3], leg_lower_L: [4, 0, 0], leg_upper_R: [0, -6, -3], leg_lower_R: [4, 0, 0], lift: 0,
  },
  parry: {
    torso: [2, -24, 0], head: [0, 20, 0], arm_upper_R: [-66, 34, 0], arm_lower_R: [-62, 0, 22], weapon_grip: [12, 0, 0],
    arm_upper_L: [-60, -26, 0], arm_lower_L: [-66, 0, 0], lift: -0.11, leg_upper_L: [-34, 8, 4], leg_lower_L: [44, 0, 0],
    leg_upper_R: [18, -16, -5], leg_lower_R: [32, 0, 0],
  },
  dodge: {
    hips: [14, 0, 0], torso: [28, -14, 0], head: [-26, 8, 0], arm_upper_R: [26, 0, -28], arm_lower_R: [-40, 0, 0], weapon_grip: [70, 0, 0],
    arm_upper_L: [30, 0, 28], arm_lower_L: [-50, 0, 0], leg_upper_L: [-66, 0, 2], leg_lower_L: [70, 0, 0],
    leg_upper_R: [34, 0, -2], leg_lower_R: [46, 0, 0], lift: -0.24,
  },
  extract: {
    hips: [0, -14, 0], torso: [16, -34, 0], head: [-8, 36, 0], arm_upper_L: [-92, 18, 0], arm_lower_L: [-4, 0, 0],
    arm_upper_R: [30, 0, -24], arm_lower_R: [-46, 0, 0], weapon_grip: [70, 0, 0], ...LUNGE_LEGS, lift: -0.16,
  },
  hurt: {
    torso: [-20, 18, 6], head: [-14, 10, 0], arm_upper_R: [10, -20, -34], arm_lower_R: [-40, 0, 0], arm_upper_L: [-20, 0, 40],
    arm_lower_L: [-60, 0, 0], lift: -0.08,
  },
  kneel: {
    torso: [34, 6, 0], head: [22, 0, 0], arm_upper_R: [-52, 10, -4], arm_lower_R: [-34, 0, 0], weapon_grip: [4, 0, 0],
    arm_upper_L: [-30, 0, 8], arm_lower_L: [-40, 0, 0], leg_upper_L: [-86, 4, 4], leg_lower_L: [96, 0, 0],
    leg_upper_R: [2, -8, -4], leg_lower_R: [98, 0, 0], lift: -0.43,
  },
  /** Both hands before the face, as if his name were written in them. */
  read: {
    torso: [10, 0, 0], head: [24, 0, 0], arm_upper_L: [-58, -26, 0], arm_lower_L: [-78, 0, 0], arm_upper_R: [-58, 26, 0], arm_lower_R: [-78, 0, 0],
    weapon_grip: [120, 0, 0],
  },
  stagger: {
    torso: [-24, 26, 8], head: [-18, 12, 6], arm_upper_R: [-60, -70, -40], arm_lower_R: [-30, 0, 0], weapon_grip: [20, 0, 0],
    arm_upper_L: [-10, 0, 52], arm_lower_L: [-34, 0, 0], leg_upper_L: [-30, 0, 6], leg_lower_L: [48, 0, 0],
    leg_upper_R: [22, -8, -8], leg_lower_R: [40, 0, 0], lift: -0.15,
  },
} satisfies Record<string, Pose>;

const staffSweep: Clip = [
  [0.85, {
    torso: [4, -46, 0], head: [0, 40, 0], arm_upper_R: [-76, -56, -8], arm_lower_R: [-34, 0, 0], weapon_grip: [150, 0, 0],
    arm_upper_L: [-60, -30, 0], arm_lower_L: [-50, 0, 0],
  }],
  [1.8, {
    torso: [12, 46, 0], head: [0, -36, 0], arm_upper_R: [-74, 52, 0], arm_lower_R: [-10, 0, 0], weapon_grip: [168, 0, 0],
    arm_upper_L: [-10, 0, 34], arm_lower_L: [-30, 0, 0],
  }],
  [2.4, { torso: [10, 38, 0], arm_upper_R: [-60, 56, 0], arm_lower_R: [-24, 0, 0], weapon_grip: [150, 0, 0] }],
];

const staffThrust: Clip = [
  [0.85, {
    torso: [4, -40, 0], head: [0, 40, 0], arm_upper_R: [24, -10, -14], arm_lower_R: [-104, 0, 0], weapon_grip: [172, 0, 0],
    arm_upper_L: [-80, -10, 0], arm_lower_L: [-12, 0, 0],
  }],
  [1.5, {
    torso: [22, 32, 0], head: [-10, -30, 0], arm_upper_R: [-90, -8, 0], arm_lower_R: [-6, 0, 0], weapon_grip: [178, 0, 0],
    arm_upper_L: [24, 0, 22], arm_lower_L: [-30, 0, 0],
  }],
];

const flare: Clip = [
  [0.85, {
    torso: [-12, 0, 0], head: [-14, 0, 0], arm_upper_R: [-152, 0, -8], arm_lower_R: [-14, 0, 0], weapon_grip: [166, 0, 0],
    arm_upper_L: [-120, 0, 22], arm_lower_L: [-20, 0, 0],
  }],
  [1.6, {
    torso: [26, 0, 0], head: [-10, 0, 0], arm_upper_R: [-52, 0, 0], arm_lower_R: [-18, 0, 0], weapon_grip: [70, 0, 0],
    arm_upper_L: [-50, 0, 40], arm_lower_L: [-14, 0, 0], lift: -0.08,
  }],
];

const chop: Clip = [
  [0.85, {
    torso: [-10, -26, 0], head: [6, 22, 0], arm_upper_R: [-154, -14, -10], arm_lower_R: [-54, 0, 0], weapon_grip: [16, 0, 0],
    arm_upper_L: [-40, 0, 20], arm_lower_L: [-60, 0, 0], lift: 0,
  }],
  [1.7, {
    torso: [36, 26, 0], head: [-18, -20, 0], arm_upper_R: [-44, 30, 0], arm_lower_R: [-8, 0, 0], weapon_grip: [76, 0, 0],
    arm_upper_L: [30, 0, 30], arm_lower_L: [-30, 0, 0], ...LUNGE_LEGS, lift: -0.18,
  }],
  [2.5, { torso: [34, 24, 0], arm_upper_R: [-36, 28, 0], arm_lower_R: [-14, 0, 0], weapon_grip: [74, 0, 0], ...LUNGE_LEGS, lift: -0.16 }],
];

export const MOVE_CLIPS: Record<MoveId, Clip> = {
  g_chop: chop,
  g_lunge: thrust,
  b_sweep: sweepLeft(52),
  b_back: sweepRight(50),
  b_slam: overhead(38, 80),
  b_devour: thrust,
  // The same strokes the ronin makes with them
  s_thiem: draw,
  s_nguyet: sweepRight(50),
  m_staff: staffSweep,
  m_thrust: staffThrust,
  m_flare: flare,
};
