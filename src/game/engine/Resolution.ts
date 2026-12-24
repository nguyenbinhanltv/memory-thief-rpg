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
  /** Frame rate before the first step down. */
  private before = 0;
  /** Fewer steps than this proved too many pixels. */
  private least = 0;
  private sinceUp = Infinity;
  /** Resolution was not what held it back: a 30 Hz screen, or a slow processor. */
  private pointless = false;

  get scale(): number {
    return 1 - this.step / 10;
  }

  /** Returns true when the scale has changed. */
  sample(fps: number): boolean {
    if (this.pointless) return false;
    this.sinceUp += 1;
    this.slow = fps < SLOW ? this.slow + 1 : 0;
    this.smooth = fps >= SMOOTH ? this.smooth + 1 : 0;
    if (this.slow >= SLOW_SPANS) {
      this.slow = 0;
      if (this.step === STEPS) {
        // One step alone proves nothing: a screen locked to 60 Hz stays at 30 until a frame fits.
        if (fps >= this.before * 1.1) return false;
        this.pointless = true;
        this.step = 0;
        return true;
      }
      if (this.step === 0) this.before = fps;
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
    this.pointless = false;
  }
}
