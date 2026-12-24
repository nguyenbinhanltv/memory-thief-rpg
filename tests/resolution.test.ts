import { describe, expect, it } from "vitest";
import { Resolution } from "../src/game/engine/Resolution";

/** Feeds `spans` half seconds of a machine whose frame rate depends on the scale. */
function run(resolution: Resolution, spans: number, fps: (scale: number, span: number) => number): number[] {
  const scales: number[] = [];
  for (let i = 0; i < spans; i++) {
    resolution.sample(fps(resolution.scale, i));
    scales.push(+resolution.scale.toFixed(1));
  }
  return scales;
}

describe("Resolution", () => {
  it("finds the scale a slow GPU can hold, and stays there", () => {
    const resolution = new Resolution();
    const scales = run(resolution, 400, (scale) => Math.min(60, 26 / scale ** 2));
    expect(scales.at(-1)).toBe(0.7);
    // It may try once to go back up. It must not go up and down for ever.
    const changes = scales.filter((s, i) => i > 0 && s !== scales[i - 1]).length;
    expect(changes).toBeLessThanOrEqual(6);
  });

  it("does not blur the picture for a 30 Hz screen", () => {
    const resolution = new Resolution();
    expect(run(resolution, 60, () => 30).at(-1)).toBe(1);
  });

  it("is patient with a screen that jumps from 30 to 60", () => {
    const resolution = new Resolution();
    expect(run(resolution, 30, (scale) => (scale > 0.65 ? 30 : 60)).at(-1)).toBe(0.6);
  });

  it("gives the pixels back after one bad moment", () => {
    const resolution = new Resolution();
    const scales = run(resolution, 120, (_, span) => (span < 4 ? 20 : 60));
    expect(Math.min(...scales)).toBe(0.9);
    expect(scales.at(-1)).toBe(1);
  });

  it("judges both scales in the same scene, and asks again when the machine slows down", () => {
    const vsync = (ms: number) => 60 / Math.ceil(ms / (1000 / 60) - 1e-6);
    const resolution = new Resolution();
    // A boss who costs more than the courtyard, on a screen that locks to 60, 30 and 20.
    const scales = run(resolution, 200, (scale, span) => vsync((10.5 + 20.5 * scale ** 2) * (span > 60 ? 1.12 : 1)));
    expect(scales.at(-1)).toBe(0.6);
  });

  it("follows a load that doubles in the middle of a run", () => {
    const resolution = new Resolution();
    const fps = (scale: number, span: number) => Math.min(60, 1000 / ((4 + 14 * scale ** 2) * (span > 60 && span < 160 ? 2 : 1)));
    const scales = run(resolution, 420, fps);
    expect(scales[50]).toBe(1);
    expect(Math.min(...scales.slice(80, 160))).toBeLessThan(0.9);
    expect(scales.at(-1)).toBeGreaterThan(0.8);
  });

  it("finds its way back when a new run begins in the middle of a descent", () => {
    for (const spans of [2, 6, 10, 14, 18, 19]) {
      const resolution = new Resolution();
      run(resolution, spans, () => 30);
      resolution.reset();
      expect(run(resolution, 80, () => 30).at(-1), `after ${spans}`).toBe(1);
    }
  });

  it("tries again in a new run", () => {
    const resolution = new Resolution();
    run(resolution, 60, () => 30);
    resolution.reset();
    expect(run(resolution, 4, () => 30).at(-1)).toBe(0.9);
  });
});
