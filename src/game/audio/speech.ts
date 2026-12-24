import type { Voice } from "./synth";

/**
 * Nobody in this game has a recorded voice. Vietnamese carries its melody in the writing: every mark is a
 * tone, and the đàn bầu, a zither with one string, is known for bending exactly like that speech.
 */

export type ToneName = "ngang" | "huyen" | "sac" | "hoi" | "nga" | "nang";

const MARK: Record<string, ToneName> = { "\u0300": "huyen", "\u0301": "sac", "\u0309": "hoi", "\u0303": "nga", "\u0323": "nang" };

/** The six tones as a one-string zither bends them: [time 0..1, semitones] from the voice's middle. */
export const CONTOUR: Record<ToneName, readonly (readonly [number, number])[]> = {
  ngang: [[0, 4], [1, 4]],
  huyen: [[0, 1], [1, -3]],
  sac: [[0, 3], [0.35, 4], [1, 9]],
  hoi: [[0, 0], [0.55, -4], [1, 1]],
  nga: [[0, 3], [0.45, 2], [0.55, 6], [1, 10]],
  nang: [[0, 0], [0.55, -5], [1, -5]],
};

export interface Syllable {
  tone: ToneName;
  /** Seconds after the first syllable. */
  at: number;
  life: number;
}

/** Reads a line the way a mouth would. No sound without a letter: "..." is a rest. */
export function syllables(text: string, pace = 0.19): Syllable[] {
  const out: Syllable[] = [];
  let at = 0;
  for (const token of text.replace(/\[.*?\]/g, "").match(/[\p{L}\p{M}]+|\.{2,}|[.,!?:]/gu) ?? []) {
    if (!/\p{L}/u.test(token)) {
      at += token.length > 1 ? 0.42 : token === "," ? 0.12 : 0.26;
      continue;
    }
    const mark = [...token.normalize("NFD")].find((c) => c in MARK);
    const tone = mark ? MARK[mark]! : "ngang";
    const stopped = /(?:c|ch|p|t)$/i.test(token) || tone === "nang";
    out.push({ tone, at, life: pace * (stopped ? 0.62 : 1.05) });
    at += pace;
  }
  return out;
}

export interface Throat {
  /** Middle of the voice in Hz. */
  pitch: number;
  /** 1 = every tone in full, 0 = one flat note. */
  range: number;
  gain: number;
  type: OscillatorType;
  pace: number;
}

export const THROATS = {
  /** Range follows how much of his name the ronin still holds. */
  master: { pitch: 165, range: 1, gain: 1.15, type: "triangle", pace: 0.19 },
  /** He has swallowed his names, tones and all: one flat note. */
  boss: { pitch: 82, range: 0, gain: 1.05, type: "sawtooth", pace: 0.24 },
  soldier: { pitch: 124, range: 1, gain: 0.7, type: "triangle", pace: 0.2 },
  /** The only word the ronin says aloud. */
  ronin: { pitch: 220, range: 1, gain: 0.9, type: "triangle", pace: 0.34 },
} as const satisfies Record<string, Throat>;

/** Seconds the ronin needs to call the master's name, before anybody can answer. */
export const CALL = 0.75;

/** Speaks a line and returns how long it takes. */
export function speak({ ctx, out, at }: Voice, text: string, { pitch, range, gain, type, pace }: Throat): number {
  const said = syllables(text, pace);
  for (const { tone, at: t, life } of said) {
    const start = at + t;
    const osc = ctx.createOscillator();
    osc.type = type;
    const f = (s: number) => pitch * 2 ** ((s * range) / 12);
    CONTOUR[tone].forEach(([k, s], i) => (i ? osc.frequency.exponentialRampToValueAtTime(f(s), start + k * life) : osc.frequency.setValueAtTime(f(s), start)));
    const mouth = ctx.createBiquadFilter();
    mouth.type = "bandpass";
    mouth.frequency.value = pitch * 4.2;
    mouth.Q.value = 0.8;
    const level = ctx.createGain();
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    if (tone === "nga") {
      level.gain.exponentialRampToValueAtTime(gain * 0.12, start + life * 0.5);
      level.gain.exponentialRampToValueAtTime(gain * 0.8, start + life * 0.62);
    }
    level.gain.exponentialRampToValueAtTime(0.0001, start + life + 0.06);
    osc.connect(mouth).connect(level).connect(out);
    osc.start(start);
    osc.stop(start + life + 0.08);
  }
  return said.length ? said.at(-1)!.at + said.at(-1)!.life : 0;
}
