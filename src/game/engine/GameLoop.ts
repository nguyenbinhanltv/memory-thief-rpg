export const FIXED_STEP = 1 / 60;
const MAX_FRAME = 0.1;
const MAX_STEPS = 6;
const HIT_STOP_MIN = 0.03;
const HIT_STOP_MAX = 0.06;

export interface LoopHooks {
  /** One deterministic simulation step. */
  fixed(dt: number): void;
  /** Visual update. `simDt` is 0 while paused or in hit-stop, `realDt` never stops. */
  visual(simDt: number, realDt: number, alpha: number): void;
  render(): void;
}

/** Device pixel ratio with the project-wide cap. */
export function cappedPixelRatio(ratio = globalThis.devicePixelRatio ?? 1): number {
  return Math.min(ratio, 2);
}

/**
 * Fixed-timestep simulation on its own requestAnimationFrame. React never drives it and it never
 * drives React: the UI only hears about discrete events.
 */
export class GameLoop {
  paused = false;
  /** Slow motion factor for the simulation. */
  timeScale = 1;
  /** When true the clock only moves through `step()`: used by tests and screenshots. */
  manual = false;
  tick = 0;
  simTime = 0;

  private accumulator = 0;
  private freeze = 0;
  private frame = 0;
  private last = -1;
  private readonly hooks: LoopHooks;

  constructor(hooks: LoopHooks) {
    this.hooks = hooks;
  }

  /** Freeze the simulation for 30-60 ms so a hit reads as contact. */
  hitStop(ms: number): void {
    const seconds = Math.min(HIT_STOP_MAX, Math.max(HIT_STOP_MIN, ms / 1000));
    this.freeze = Math.max(this.freeze, seconds);
  }

  start(): void {
    if (this.frame) return;
    this.last = -1;
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      const dt = this.last < 0 ? FIXED_STEP : (now - this.last) / 1000;
      this.last = now;
      if (!this.manual) this.advance(dt);
      this.hooks.render();
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Advance by a real-time delta. */
  advance(realDt: number): void {
    const dt = Math.min(MAX_FRAME, Math.max(0, realDt));
    let simDt = 0;
    if (!this.paused) {
      const frozen = Math.min(this.freeze, dt);
      this.freeze -= frozen;
      simDt = (dt - frozen) * this.timeScale;
      this.accumulator += simDt;
      let steps = 0;
      while (this.accumulator >= FIXED_STEP - 1e-9 && steps < MAX_STEPS && !this.paused && this.freeze <= 0) {
        this.accumulator -= FIXED_STEP;
        this.tick += 1;
        this.simTime += FIXED_STEP;
        this.hooks.fixed(FIXED_STEP);
        steps += 1;
      }
      // Drop time we could not simulate instead of spiralling.
      if (steps === MAX_STEPS) this.accumulator = Math.min(this.accumulator, FIXED_STEP);
    }
    this.hooks.visual(simDt, dt, Math.min(1, Math.max(0, this.accumulator / FIXED_STEP)));
  }

  /** Deterministic stepping for tests: n fixed frames, one render at the end. */
  step(n = 1): void {
    for (let i = 0; i < n; i++) this.advance(FIXED_STEP);
    this.hooks.render();
  }

  reset(): void {
    this.accumulator = 0;
    this.freeze = 0;
    this.tick = 0;
    this.simTime = 0;
    this.timeScale = 1;
    this.paused = false;
  }
}
