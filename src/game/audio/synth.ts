import { createRandom } from "../engine/random";

/** Everything is built from these five shapes. They take any context, so a sound can be measured offline. */
export interface Voice {
  readonly ctx: BaseAudioContext;
  readonly out: AudioNode;
  readonly at: number;
}

interface Store {
  noise: AudioBuffer;
  strings: Map<number, AudioBuffer>;
}

const stores = new WeakMap<BaseAudioContext, Store>();

function store(ctx: BaseAudioContext): Store {
  let found = stores.get(ctx);
  if (!found) {
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const random = createRandom(4242);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    stores.set(ctx, (found = { noise, strings: new Map() }));
  }
  return found;
}

export function looped(ctx: BaseAudioContext): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = store(ctx).noise;
  source.loop = true;
  return source;
}

/** Quick rise, a rest at the top if there is one, exponential fall to silence. */
function shape(ctx: BaseAudioContext, at: number, attack: number, life: number, gain: number, hold = 0): GainNode {
  const node = ctx.createGain();
  node.gain.setValueAtTime(0.0001, at);
  node.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + attack);
  if (hold) node.gain.setValueAtTime(Math.max(0.0002, gain), at + attack + hold);
  node.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + hold + 0.01, life));
  return node;
}

interface ToneOptions {
  from: number;
  to?: number;
  life: number;
  gain: number;
  attack?: number;
  delay?: number;
  /** Seconds at full strength before it fades. */
  hold?: number;
  type?: OscillatorType;
}

export function tone({ ctx, out, at }: Voice, { from, to = from, life, gain, attack = 0.004, delay = 0, hold = 0, type = "sine" }: ToneOptions): void {
  const start = at + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + life);
  const level = shape(ctx, start, attack, life, gain, hold);
  osc.connect(level).connect(out);
  osc.start(start);
  osc.stop(start + life + 0.02);
}

interface BreathOptions extends ToneOptions {
  q?: number;
  filter?: BiquadFilterType;
}

/** Noise through a moving filter: blades, cloth, fire, ink. */
export function breath({ ctx, out, at }: Voice, { from, to = from, life, gain, attack = 0.01, delay = 0, q = 1.2, filter = "bandpass" }: BreathOptions): void {
  const start = at + delay;
  const source = looped(ctx);
  const band = ctx.createBiquadFilter();
  band.type = filter;
  band.Q.value = q;
  band.frequency.setValueAtTime(from, start);
  band.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + life);
  const level = shape(ctx, start, attack, life, gain);
  source.connect(band).connect(level).connect(out);
  // A different piece of the same noise each time.
  source.start(start, (start * 7.31) % 1.7);
  source.stop(start + life + 0.02);
}

/** Struck metal: partials that do not belong to one note. */
export function metal(voice: Voice, base: number, ratios: readonly number[], life: number, gain: number, delay = 0): void {
  ratios.forEach((ratio, i) => tone(voice, { from: base * ratio, to: base * ratio * 0.997, life: life / (1 + i * 0.45), gain: gain / (1 + i * 0.7), attack: 0.002, delay }));
}

/** One plucked string (Karplus-Strong), computed once per pitch. */
export function pluck({ ctx, out, at }: Voice, frequency: number, gain: number, life: number, delay = 0): void {
  const { strings } = store(ctx);
  const key = Math.round(frequency * 10);
  let buffer = strings.get(key);
  if (!buffer) {
    const rate = ctx.sampleRate;
    const period = rate / frequency;
    const size = Math.max(2, Math.floor(period));
    const ring = new Float32Array(size);
    const random = createRandom(key);
    for (let i = 0; i < size; i++) ring[i] = (random() * 2 - 1) * (i < size * 0.5 ? 1 : 0.6);
    buffer = ctx.createBuffer(1, Math.floor(rate * 2.4), rate);
    const data = buffer.getChannelData(0);
    // The ring holds whole samples, and the averaging below looks 0.48 of one ahead. The playback rate makes up for both.
    for (let i = 0; i < data.length; i++) {
      const j = i % size;
      const next = ring[(j + 1) % size]!;
      data[i] = ring[j]!;
      ring[j] = (ring[j]! * 0.52 + next * 0.48) * 0.9965;
    }
    strings.set(key, buffer);
  }
  const start = at + delay;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = (frequency * (Math.max(2, Math.floor(ctx.sampleRate / frequency)) - 0.48)) / ctx.sampleRate;
  const level = shape(ctx, start, 0.003, Math.min(life, 2.3), gain);
  const body = ctx.createBiquadFilter();
  body.type = "lowpass";
  body.frequency.value = Math.min(6000, frequency * 7);
  source.connect(body).connect(level).connect(out);
  source.start(start);
  source.stop(start + Math.min(life, 2.3) + 0.02);
}

/** Dry grains: fire that has found something to eat. */
export function crackle(voice: Voice, count: number, life: number, gain: number, delay = 0): void {
  const random = createRandom(count * 31 + 7);
  for (let i = 0; i < count; i++) {
    const t = delay + life * random() ** 1.4;
    breath(voice, { from: 1400 + 4200 * random(), life: 0.012 + 0.03 * random(), gain: gain * (0.3 + 0.7 * random()), attack: 0.001, delay: t, q: 3 });
  }
}
