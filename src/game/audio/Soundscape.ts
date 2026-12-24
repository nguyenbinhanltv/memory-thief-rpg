import type { SkillId } from "../types";
import { beatNotes, tempo } from "./score";
import type { Mood, Note } from "./score";
import { SKILL_SOUNDS, SOUNDS } from "./sounds";
import type { Sound } from "./sounds";
import { speak, syllables } from "./speech";
import type { Throat } from "./speech";
import { looped, metal, pluck, tone } from "./synth";
import type { Voice } from "./synth";

const VOLUME_KEY = "memory-thief:volume";
const MUTE_KEY = "memory-thief:muted";
/** Notes are placed this far ahead of the clock, so a slow frame never makes the music stumble. */
const AHEAD = 0.35;
const D4 = 293.66;

export interface Scene extends Mood {
  /** The pond: without it the courtyard has no echo and no water. */
  pond: number;
  frayed: boolean;
  /** 1 = normal time. Slow motion takes the light out of the sound. */
  pace: number;
  /** The clock stands behind a menu. */
  halted: boolean;
  /** The title and the endings are quiet. */
  playing: boolean;
}

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // A private window: the choice lasts as long as the page.
  }
};

/** Plays one note of the score. Shared with the offline measurements. */
export function perform(voice: Voice, note: Note, beat: number): void {
  const frequency = D4 * 2 ** (note.pitch / 12);
  switch (note.voice) {
    case "pluck":
      return pluck(voice, frequency, 0.34 * note.gain, note.beats * beat);
    case "bell":
      return metal(voice, frequency, [1, 2.76, 5.4], 1.8, 0.075 * note.gain);
    case "pad":
      for (const detune of [0.997, 1.004]) tone(voice, { from: frequency * detune, life: note.beats * beat * 1.15, gain: 0.05 * note.gain, attack: beat * 2, hold: beat * 5.5, type: "triangle" });
      return;
    case "drum":
      return tone(voice, { from: 112, to: 46, life: 0.42, gain: 0.5 * note.gain });
    case "rim":
      return metal(voice, 410, [1, 1.9], 0.07, 0.12 * note.gain);
  }
}

/**
 * All sound, synthesised. It hears the same events as the picture and reads the same memories: burn
 * the pond and the echo goes, burn the lanterns and the bells go, burn the name and no phrase ever
 * comes home again. Nothing exists before the first key press, as browsers demand.
 */
export class Soundscape {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private veil!: BiquadFilterNode;
  private effects!: GainNode;
  private music!: GainNode;
  private echo!: GainNode;
  private water!: GainNode;
  private wind!: GainNode;
  private nextBeat = 0;
  private beat = 0;
  private nextHeart = 0;
  private readonly recent = new Map<string, number>();
  /** The clock stands behind a menu: nothing but `update` may wake the sound. */
  private halted = false;
  private voices!: GainNode;
  /** Lines being spoken or waiting for their turn, so that the next one can cut every one of them short. */
  private lines: { bus: GainNode; until: number; pitch: number }[] = [];
  private hushed = false;
  private level: number;
  private silent: boolean;

  constructor() {
    const saved = Number(read(VOLUME_KEY) ?? "0.7");
    this.level = Number.isFinite(saved) ? Math.min(1, Math.max(0, saved)) : 0.7;
    // The slider at zero is as silent as the key.
    this.silent = read(MUTE_KEY) === "1" || this.level === 0;
  }

  /** For checks: "none" before the first key press. */
  get state(): AudioContextState | "none" {
    return this.ctx?.state ?? "none";
  }

  /** Is a line being spoken, or about to be? */
  get talking(): boolean {
    return this.left > 0;
  }

  /** Seconds until whoever is speaking has finished. */
  get left(): number {
    return this.ctx ? Math.max(0, ...this.lines.map((line) => line.until - this.ctx!.currentTime)) : 0;
  }

  get volume(): number {
    return this.level;
  }

  set volume(value: number) {
    this.level = Math.min(1, Math.max(0, value));
    write(VOLUME_KEY, this.level.toFixed(2));
    this.applyLevel();
  }

  get muted(): boolean {
    return this.silent;
  }

  set muted(on: boolean) {
    this.silent = on;
    write(MUTE_KEY, on ? "1" : "0");
    this.applyLevel();
  }

  /** Call from a click or a key: browsers allow sound from there on. */
  unlock(): void {
    if (!this.ctx && typeof AudioContext !== "undefined") this.build(new AudioContext({ latencyHint: "interactive" }));
    if (this.ctx?.state === "suspended" && !this.halted) void this.ctx.resume();
  }

  play(name: Sound, wait = 0): void {
    this.sound(name, SOUNDS[name], wait);
  }

  skill(id: SkillId): void {
    this.sound(id, SKILL_SOUNDS[id]);
  }

  /**
   * Stops every line `wait` seconds from now: its box has closed, or somebody else has the floor. With a `pitch`
   * only the lines of whoever speaks there.
   */
  silence(wait = 0, pitch?: number): void {
    const now = this.ctx?.currentTime ?? 0;
    this.lines = this.lines.filter((line) => line.until > now);
    for (const line of this.lines) {
      if (pitch !== undefined && line.pitch !== pitch) continue;
      line.bus.gain.setTargetAtTime(0, now + wait, 0.02);
      line.until = Math.min(line.until, now + wait);
    }
  }

  /**
   * Speaks a line in the tones it is written with, `wait` seconds from now. Whoever speaks next has the floor.
   * Behind a menu the clock stands still, so the line begins when the game goes on, like its box.
   */
  say(text: string, throat: Throat, longest = Infinity, wait = 0): void {
    const { ctx } = this;
    const said = syllables(text, throat.pace);
    // Whoever has nothing left to say breaks off his own sentence, and nobody else's.
    if (!said.length) return this.silence(0, throat.pitch);
    // Muted or not, whoever spoke before has lost it.
    this.silence(wait);
    if (!ctx || this.silent) return;
    const length = said.at(-1)!.at + said.at(-1)!.life;
    const bus = ctx.createGain();
    bus.connect(this.voices);
    const pace = throat.pace * Math.min(1, longest / length);
    const at = ctx.currentTime + wait + 0.03;
    this.lines.push({ bus, pitch: throat.pitch, until: at + speak({ ctx, out: bus, at }, text, { ...throat, pace }) });
  }

  /** Once per frame, in real time. */
  update(scene: Scene): void {
    this.halted = scene.halted;
    const { ctx } = this;
    if (!ctx) return;
    if (scene.halted || document.hidden) {
      if (ctx.state === "running") void ctx.suspend();
      return;
    }
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    const glide = (param: AudioParam, value: number, time = 0.4) => param.setTargetAtTime(value, now, time);
    glide(this.veil.frequency, scene.pace < 0.9 ? 520 : 16000, scene.pace < 0.9 ? 0.06 : 0.35);
    glide(this.echo.gain, 0.34 * scene.pond);
    glide(this.water.gain, 0.05 * scene.pond);
    glide(this.wind.gain, 0.05 + 0.05 * (1 - scene.sky));
    if (scene.hush) glide(this.music.gain, 0, 0.08);
    else glide(this.music.gain, this.talking ? 0.34 : scene.playing ? 0.62 : 0.4, this.talking ? 0.08 : 0.4);

    if (scene.frayed && now >= this.nextHeart) {
      this.nextHeart = now + 1.05;
      this.play("heart");
    }
    const length = 60 / tempo(scene);
    if (scene.hush && !this.hushed) {
      // The chord that still sounds dies with him. It must not come back when the music does.
      this.music.gain.setTargetAtTime(0, now, 0.08);
      this.music = ctx.createGain();
      this.music.gain.value = 0;
      this.music.connect(this.veil);
      this.music.connect(this.echo);
    }
    if (this.hushed && !scene.hush) {
      // The first note after the silence is the one his name stands for. Without the name nothing comes, for longer.
      this.beat = 0;
      this.nextBeat = now + (scene.name > 0 ? 2 * length : 2);
      if (scene.name > 0) pluck({ ctx, out: this.effects, at: now + 0.05 }, D4, 0.4 * scene.name, 2.3);
    }
    this.hushed = scene.hush === true;
    if (this.nextBeat < now) this.nextBeat = now + 0.05;
    while (this.nextBeat < now + AHEAD) {
      for (const note of beatNotes(this.beat, scene)) {
        perform({ ctx, out: this.music, at: this.nextBeat + note.at * length }, note, length);
      }
      this.nextBeat += length;
      this.beat += 1;
    }
  }

  /** A new run starts the music from its first note. */
  reset(): void {
    this.silence();
    this.beat = 0;
    this.nextHeart = 0;
    this.hushed = false;
    this.recent.clear();
  }

  dispose(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
    void this.ctx?.close();
    this.ctx = null;
  }

  /** Frames stop in a hidden tab, so `update` cannot do this. Waking up again is left to the first frame. */
  private readonly onVisibility = () => {
    if (document.hidden) void this.ctx?.suspend();
  };

  private sound(key: string, make: (voice: Voice) => void, wait = 0): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== "running" || this.silent) return;
    const now = ctx.currentTime;
    // One cut that lands on three people is one sound.
    if (now - (this.recent.get(key) ?? -1) < 0.045) return;
    this.recent.set(key, now);
    make({ ctx, out: this.effects, at: now + wait });
  }

  private applyLevel(): void {
    if (this.ctx) this.master.gain.setTargetAtTime(this.silent ? 0 : this.level * this.level, this.ctx.currentTime, 0.03);
  }

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    const { master, effects, music, echo, veil, voices } = buildDesk(ctx, ctx.destination);
    Object.assign(this, { master, effects, music, echo, veil, voices });
    master.gain.value = 0;
    this.applyLevel();
    this.wind = this.bed(ctx, "bandpass", 320, 0.6, 0.11);
    this.water = this.bed(ctx, "bandpass", 1150, 2.2, 0.31);
    this.nextBeat = ctx.currentTime + 0.4;
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /** Endless filtered noise that breathes. */
  private bed(ctx: AudioContext, type: BiquadFilterType, frequency: number, q: number, rate: number): GainNode {
    const source = looped(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const drift = ctx.createOscillator();
    const depth = ctx.createGain();
    drift.frequency.value = rate;
    depth.gain.value = frequency * 0.45;
    drift.connect(depth).connect(filter.frequency);
    const level = ctx.createGain();
    level.gain.value = 0;
    source.connect(filter).connect(level).connect(this.veil);
    source.start();
    drift.start();
    return level;
  }
}

/** Mixer: effects and music, an echo across the water, the veil of slow motion, and a limiter. */
export function buildDesk(ctx: BaseAudioContext, destination: AudioNode) {
  const master = ctx.createGain();
  const veil = ctx.createBiquadFilter();
  veil.type = "lowpass";
  veil.frequency.value = 16000;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 10;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.18;
  veil.connect(limiter).connect(master).connect(destination);
  const effects = ctx.createGain();
  const music = ctx.createGain();
  effects.gain.value = 0.9;
  music.gain.value = 0.62;
  effects.connect(veil);
  music.connect(veil);
  const echo = ctx.createGain();
  const delay = ctx.createDelay(1);
  const damp = ctx.createBiquadFilter();
  const back = ctx.createGain();
  echo.gain.value = 0.34;
  delay.delayTime.value = 0.37;
  damp.type = "lowpass";
  damp.frequency.value = 2100;
  back.gain.value = 0.42;
  // Voices pass by the veil: in slow motion the line that matters most stays clear.
  const voices = ctx.createGain();
  voices.connect(limiter);
  voices.connect(echo);
  effects.connect(echo);
  music.connect(echo);
  echo.connect(delay).connect(damp).connect(veil);
  damp.connect(back).connect(delay);
  return { master, effects, music, echo, veil, voices };
}
