import { beatNotes, tempo } from "./score";
import type { Mood } from "./score";
import { SKILL_SOUNDS, SOUNDS } from "./sounds";
import { buildDesk, perform } from "./Soundscape";

export interface Loudness {
  peak: number;
  /** Loudness of the loudest 50 ms. */
  rms: number;
  /** Seconds until it has fallen below a hundredth of its peak. */
  length: number;
  /** Zero crossings per second: a rough brightness. */
  bright: number;
}

const RATE = 44100;

async function render(seconds: number, draw: (ctx: OfflineAudioContext, out: AudioNode) => void): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
  const { effects } = buildDesk(ctx, ctx.destination);
  draw(ctx, effects);
  return (await ctx.startRendering()).getChannelData(0);
}

function weigh(data: Float32Array): Loudness {
  let peak = 0;
  let crossings = 0;
  let rms = 0;
  let sum = 0;
  const window = Math.floor(RATE * 0.05);
  for (let i = 0; i < data.length; i++) {
    const v = data[i]!;
    if (!Number.isFinite(v)) return { peak: Infinity, rms: Infinity, length: 0, bright: 0 };
    peak = Math.max(peak, Math.abs(v));
    if (i && v > 0 !== data[i - 1]! > 0 && Math.abs(v) > 1e-4) crossings += 1;
    sum += v * v;
    if (i >= window) sum -= data[i - window]! ** 2;
    rms = Math.max(rms, Math.sqrt(Math.max(0, sum) / window));
  }
  let end = data.length - 1;
  while (end > 0 && Math.abs(data[end]!) < peak / 100) end -= 1;
  return { peak, rms, length: end / RATE, bright: crossings / Math.max(0.05, end / RATE) };
}

/** Renders every effect and one round of the score without a loudspeaker, and weighs them. */
export async function measureSound(): Promise<{ sounds: Record<string, Loudness>; score: Record<string, Loudness> }> {
  const sounds: Record<string, Loudness> = {};
  for (const [name, make] of [...Object.entries(SOUNDS), ...Object.entries(SKILL_SOUNDS)]) {
    sounds[name] = weigh(await render(5, (ctx, out) => make({ ctx, out, at: 0.02 })));
  }
  const whole: Mood = { sky: 1, lantern: 1, name: 1, fight: 0 };
  const moods: Record<string, Mood> = { whole, fight: { ...whole, fight: 2 }, empty: { sky: 0, lantern: 0, name: 0, fight: 0 } };
  const score: Record<string, Loudness> = {};
  for (const [name, mood] of Object.entries(moods)) {
    const length = 60 / tempo(mood);
    score[name] = weigh(
      await render(16, (ctx, out) => {
        for (let beat = 0; beat * length < 14; beat++) for (const note of beatNotes(beat, mood)) perform({ ctx, out, at: 0.05 + (beat + note.at) * length }, note, length);
      }),
    );
  }
  return { sounds, score };
}
