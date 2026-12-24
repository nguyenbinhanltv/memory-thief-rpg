/** Frames per second that count as slow, and as comfortable. */
const SLOW = 42;
const SMOOTH = 55;
const STEPS = 4;
/** Two seconds in a row, so a shader compile or a background tab does not count. */
const SLOW_SPANS = 4;
const SMOOTH_SPANS = 40;
const RELAPSE = 8;

/**
 * Trades resolution for frame rate in steps of 10 %, never below 60 %, and gives it back when the
 * machine has room again. Fed once per half second with the measured frame rate.
 */
export class Resolution {
  private step = 0;
  private slow = 0;
  private smooth = 0;
  /** Fewer steps than this proved too many pixels. */
  private least = 0;
  private sinceUp = Infinity;
  /** Resolution was not what held it back: a 30 Hz screen, or a slow processor. */
  private pointless = 0;
  /** Frame rate before the first step down. */
  private before = 0;
  /** Frame rate at the lowest scale while full resolution is on trial, 0 otherwise. */
  private trial = 0;
  /** The trial was lost: this machine needs the lowest scale in its worst moments. */
  private proven = false;

  get scale(): number {
    return 1 - this.step / 10;
  }

  /** Returns true when the scale has changed. */
  sample(fps: number): boolean {
    // Judged at that rate. When the machine gets much slower, the question is open again.
    if (this.pointless && fps >= this.pointless * 0.9) {
      this.slow = 0;
      return false;
    }
    this.sinceUp += 1;
    if (fps >= SLOW) this.trial = 0;
    this.slow = fps < SLOW ? this.slow + 1 : 0;
    this.smooth = fps >= SMOOTH ? this.smooth + 1 : 0;
    if (this.slow >= SLOW_SPANS) {
      this.slow = 0;
      if (this.trial) {
        // Same scene, two seconds apart: did the pixels matter?
        this.proven = this.trial >= fps * 1.1;
        this.pointless = this.proven ? 0 : fps;
        this.trial = 0;
        if (this.proven) this.step = STEPS;
        return this.proven;
      }
      if (this.step === STEPS) {
        // Already clearly faster than full resolution was: nothing to try.
        if (this.proven || fps >= this.before * 1.1) return false;
        this.trial = fps;
        this.step = 0;
        return true;
      }
      this.pointless = 0;
      if (this.step === 0) this.before = Math.max(this.before, fps);
      this.step += 1;
      if (this.sinceUp <= RELAPSE) this.least = this.step;
      return true;
    }
    if (this.smooth >= SMOOTH_SPANS && this.step > this.least) {
      this.smooth = 0;
      this.sinceUp = 0;
      this.step -= 1;
      return true;
    }
    return false;
  }

  /** A new run is a new chance: the other program may be gone. */
  reset(): void {
    this.slow = this.smooth = this.least = 0;
    this.sinceUp = Infinity;
    this.pointless = this.trial = 0;
    // In the middle of a descent the old frame rate is still the one to beat.
    if (this.step === 0) this.before = 0;
    this.proven = false;
  }
}
