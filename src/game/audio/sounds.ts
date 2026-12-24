import type { SkillId } from "../types";
import { speak, THROATS } from "./speech";
import { breath, crackle, metal, pluck, tone } from "./synth";
import type { Voice } from "./synth";

const D = 146.83;
const note = (semitones: number) => D * 2 ** (semitones / 12);
const BLADE = [1, 1.72, 2.41, 3.67, 5.13];
const GONG = [1, 1.48, 1.93, 2.57, 3.11, 4.2];

/** Every effect in the game. No samples: each is a few strokes of the same brushes. */
export const SOUNDS = {
  swing: (v: Voice) => breath(v, { from: 700, to: 3200, life: 0.16, gain: 0.52, attack: 0.03 }),
  heavySwing: (v: Voice) => {
    breath(v, { from: 420, to: 2300, life: 0.26, gain: 0.42, attack: 0.05 });
    tone(v, { from: 150, to: 70, life: 0.2, gain: 0.16 });
  },
  hit: (v: Voice) => {
    tone(v, { from: 170, to: 58, life: 0.16, gain: 0.5 });
    breath(v, { from: 2600, to: 700, life: 0.09, gain: 0.34, attack: 0.002 });
  },
  heavyHit: (v: Voice) => {
    tone(v, { from: 140, to: 42, life: 0.3, gain: 0.7 });
    breath(v, { from: 3200, to: 420, life: 0.18, gain: 0.42, attack: 0.002 });
  },
  hurt: (v: Voice) => {
    tone(v, { from: 110, to: 38, life: 0.34, gain: 0.7 });
    breath(v, { from: 900, to: 180, life: 0.24, gain: 0.34, attack: 0.004, q: 0.8 });
  },
  dodge: (v: Voice) => breath(v, { from: 380, to: 1300, life: 0.24, gain: 0.34, attack: 0.07, q: 0.9 }),
  /** The blade that is about to fall. High and small, so it cuts through a fight. */
  glint: (v: Voice) => metal(v, 2350, [1, 2.01], 0.22, 0.13),
  parry: (v: Voice) => {
    metal(v, 640, BLADE, 1.1, 0.34);
    breath(v, { from: 5200, to: 2400, life: 0.06, gain: 0.5, attack: 0.001, q: 0.7 });
    tone(v, { from: 210, to: 90, life: 0.16, gain: 0.36 });
  },
  /** Something is pulled out by the root. */
  extract: (v: Voice) => {
    breath(v, { from: 240, to: 4200, life: 0.5, gain: 0.34, attack: 0.44, q: 2.4 });
    [0, 7, 12, 15].forEach((s, i) => pluck(v, note(12 + s), 0.32, 1.6, 0.46 + i * 0.055));
  },
  nothing: (v: Voice) => tone(v, { from: 180, to: 130, life: 0.14, gain: 0.22, type: "triangle" }),
  /** The hand reaches for a stroke it no longer knows. */
  dry: (v: Voice) => breath(v, { from: 2200, to: 900, life: 0.3, gain: 0.42, attack: 0.02, q: 5 }),
  swallow: (v: Voice) => {
    tone(v, { from: 92, to: 41, life: 0.9, gain: 0.42, attack: 0.05, type: "sawtooth" });
    breath(v, { from: 1800, to: 130, life: 0.8, gain: 0.34, attack: 0.05, q: 3 });
  },
  tornBack: (v: Voice) => {
    breath(v, { from: 160, to: 2600, life: 0.42, gain: 0.36, attack: 0.34, q: 2.4 });
    [12, 7].forEach((s, i) => pluck(v, note(12 + s), 0.36, 1.8, 0.4 + i * 0.08));
  },
  burn: (v: Voice) => {
    breath(v, { from: 260, to: 700, life: 1.5, gain: 0.36, attack: 0.25, q: 0.7 });
    crackle(v, 26, 1.4, 0.34);
    tone(v, { from: 73, to: 55, life: 1.6, gain: 0.3, attack: 0.2 });
  },
  /** The world slows and everything but the heart goes away. */
  fall: (v: Voice) => {
    for (const delay of [0, 0.26]) tone(v, { from: 62, to: 40, life: 0.24, gain: delay ? 0.5 : 0.72, delay });
    breath(v, { from: 900, to: 90, life: 1.1, gain: 0.2, attack: 0.04, q: 0.6 });
  },
  heart: (v: Voice) => {
    tone(v, { from: 58, to: 42, life: 0.18, gain: 0.42 });
    tone(v, { from: 54, to: 40, life: 0.2, gain: 0.28, delay: 0.2 });
  },
  soldier: (v: Voice) => {
    breath(v, { from: 120, to: 900, life: 0.9, gain: 0.2, attack: 0.5, q: 1.4 });
    tone(v, { from: 98, to: 92, life: 0.9, gain: 0.16, attack: 0.3, type: "triangle" });
  },
  boss: (v: Voice) => {
    metal(v, 61, GONG, 3.6, 0.5);
    breath(v, { from: 90, to: 420, life: 1.6, gain: 0.4, attack: 0.9, q: 0.8 });
  },
  /** He melts, and stands somewhere else. */
  vanish: (v: Voice) => {
    breath(v, { from: 2600, to: 180, life: 0.45, gain: 0.34, attack: 0.02, q: 2 });
    breath(v, { from: 160, to: 1500, life: 0.4, gain: 0.3, attack: 0.3, delay: 0.42, q: 2 });
  },
  /** Ink that lets go of a shape. */
  dissolve: (v: Voice) => {
    breath(v, { from: 3600, to: 500, life: 1.1, gain: 0.2, attack: 0.05, q: 0.9 });
    crackle(v, 9, 0.9, 0.16, 0.1);
  },
  /** Eleven wooden names on a bronze ring, let go over stone: the blow, the hop, and the ring that will not lie still. */
  names: (v: Voice) => {
    for (const [delay, gain] of [[0, 0.5], [0.34, 0.26], [0.47, 0.17], [0.56, 0.12], [0.62, 0.08]] as const) {
      metal(v, 392, [1, 2.32, 4.1], 0.7, gain * 0.5, delay);
      breath(v, { from: 1500, to: 620, life: 0.06, gain, attack: 0.001, delay, q: 2.2 });
      tone(v, { from: 230, to: 150, life: 0.07, gain: gain * 0.7, delay, type: "triangle" });
    }
  },
  /** All the names leave at once. */
  bossFalls: (v: Voice) => {
    metal(v, 73, GONG, 4, 0.42);
    [24, 19, 15, 12, 7, 3].forEach((s, i) => pluck(v, note(s), 0.24, 2.2, 0.25 + i * 0.17));
    breath(v, { from: 500, to: 5200, life: 2.4, gain: 0.18, attack: 1.2, q: 1 });
  },
  turned: (v: Voice) => {
    tone(v, { from: 117, to: 110, life: 1.8, gain: 0.19, attack: 0.05, type: "triangle" });
    tone(v, { from: 124, to: 116, life: 1.8, gain: 0.17, attack: 0.05, type: "triangle" });
    breath(v, { from: 2400, to: 300, life: 0.5, gain: 0.2, attack: 0.004 });
  },
  home: (v: Voice) => [0, 7, 12].forEach((s, i) => pluck(v, note(s), 0.4, 2.3, i * 0.14)),
  step: (v: Voice) => breath(v, { from: 420, to: 180, life: 0.08, gain: 0.55, attack: 0.004, q: 0.9 }),
} as const satisfies Record<string, (voice: Voice) => void>;

export type Sound = keyof typeof SOUNDS;

export const SKILL_SOUNDS: Record<SkillId, (voice: Voice) => void> = {
  nhat_thiem: (v) => {
    breath(v, { from: 900, to: 6200, life: 0.24, gain: 0.5, attack: 0.02, q: 1.6 });
    metal(v, 1320, [1, 1.52], 0.7, 0.13, 0.05);
  },
  nguyet_luan: (v) => {
    metal(v, 880, [1, 1.5, 2.01, 3.02], 1.3, 0.2);
    breath(v, { from: 1800, to: 4200, life: 0.6, gain: 0.2, attack: 0.05, q: 4 });
  },
  ta_duong: (v) => {
    metal(v, 98, GONG, 2.6, 0.4);
    tone(v, { from: 294, to: 220, life: 1.8, gain: 0.14, attack: 0.3, type: "triangle" });
  },
  goi_ten: (v) => {
    metal(v, 587, [1, 2.76, 5.4], 1.9, 0.26);
    speak(v, "Vô Trần", THROATS.ronin);
  },
  thich_hon: (v) => {
    breath(v, { from: 3800, to: 700, life: 0.2, gain: 0.46, attack: 0.008, q: 1.4 });
    tone(v, { from: 230, to: 60, life: 0.22, gain: 0.42 });
  },
  van_danh: (v) => {
    tone(v, { from: 96, to: 30, life: 0.8, gain: 0.8 });
    metal(v, 82, GONG, 1.6, 0.24);
    breath(v, { from: 1600, to: 120, life: 0.6, gain: 0.42, attack: 0.003, q: 0.7 });
  },
  thon_danh: (v) => {
    breath(v, { from: 3400, to: 140, life: 0.5, gain: 0.44, attack: 0.3, q: 3 });
    tone(v, { from: 52, to: 120, life: 0.5, gain: 0.4, attack: 0.3 });
    breath(v, { from: 500, to: 3600, life: 0.26, gain: 0.44, attack: 0.01, delay: 0.42 });
  },
};
