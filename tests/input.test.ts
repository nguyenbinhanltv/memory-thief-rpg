import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Input } from "../src/game/engine/Input";
import type { Command, InputHooks } from "../src/game/engine/Input";
import { STICK_RADIUS, stickAxes } from "../src/game/engine/Touch";
import { createRun } from "./helpers";

class FakeElement extends EventTarget {
  clientWidth = 844;
  setPointerCapture() {}
  closest() {
    return null;
  }
}
class FakeButton extends FakeElement {}

let page: EventTarget & { focus: ReturnType<typeof vi.fn> };
let canvas: FakeElement;
let input: Input;
let playing: boolean;
let heard: Command[];
let hooks: { orbit: ReturnType<typeof vi.fn>; zoom: ReturnType<typeof vi.fn>; stick: ReturnType<typeof vi.fn>; burning: ReturnType<typeof vi.fn> };

beforeEach(() => {
  page = Object.assign(new EventTarget(), { focus: vi.fn() });
  vi.stubGlobal("window", page);
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("HTMLButtonElement", FakeButton);
  vi.stubGlobal("HTMLInputElement", class extends FakeElement {});
  canvas = new FakeElement();
  playing = true;
  heard = [];
  hooks = { orbit: vi.fn(), zoom: vi.fn(), stick: vi.fn(), burning: vi.fn() };
  input = new Input(canvas as unknown as HTMLElement, { command: (c: Command) => heard.push(c), playing: () => playing, ...hooks } as unknown as InputHooks);
});
afterEach(() => {
  input.dispose();
  vi.unstubAllGlobals();
});

const key = (type: "keydown" | "keyup", code: string, more = {}) => {
  const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat: false, ...more });
  page.dispatchEvent(event);
  return event;
};
const finger = (type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel", pointerId: number, clientX = 0, clientY = 0) =>
  canvas.dispatchEvent(Object.assign(new Event(type), { pointerType: "touch", button: 0, pointerId, clientX, clientY }));

describe("Touch stick", () => {
  it("gives the axes of the keys at a full push, in all eight directions", () => {
    const keys: Record<string, [number, number]> = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
    for (const held of [["KeyW"], ["KeyW", "KeyD"], ["KeyD"], ["KeyD", "KeyS"], ["KeyS"], ["KeyS", "KeyA"], ["KeyA"], ["KeyA", "KeyW"]]) {
      for (const code of held) key("keydown", code);
      const byKeys = input.axes();
      for (const code of held) key("keyup", code);
      expect(input.axes()).toEqual({ x: 0, y: 0 });

      const dx = held.reduce((sum, code) => sum + keys[code]![0], 0) * STICK_RADIUS;
      const dy = held.reduce((sum, code) => sum + keys[code]![1], 0) * STICK_RADIUS;
      finger("pointerdown", 1, 120, 250);
      finger("pointermove", 1, 120 + dx, 250 + dy);
      const byThumb = input.axes();
      finger("pointerup", 1);
      expect(byThumb.x).toBeCloseTo(byKeys.x, 10);
      expect(byThumb.y).toBeCloseTo(byKeys.y, 10);
      expect(input.axes()).toEqual({ x: 0, y: 0 });
    }
  });

  it("walks the ronin along the same path as the keys", () => {
    const walk = (press: () => void, release: () => void) => {
      const { combat } = createRun();
      press();
      for (let i = 0; i < 90; i++) {
        const { x, y } = input.axes();
        combat.update(1 / 60, { x, z: -y });
      }
      release();
      return combat.player.pos;
    };
    const keys = walk(
      () => ["KeyW", "KeyA"].forEach((code) => key("keydown", code)),
      () => ["KeyW", "KeyA"].forEach((code) => key("keyup", code)),
    );
    const thumb = walk(
      () => {
        finger("pointerdown", 1, 100, 300);
        finger("pointermove", 1, 100 - 80, 300 - 80);
      },
      () => finger("pointerup", 1),
    );
    expect(keys.z).toBeLessThan(0);
    expect(thumb.x).toBeCloseTo(keys.x, 10);
    expect(thumb.z).toBeCloseTo(keys.z, 10);
  });

  it("rests near the centre, walks slowly in between and never runs faster than a key", () => {
    expect(stickAxes(4, -4)).toEqual({ x: 0, y: 0 });
    const half = stickAxes(0, -STICK_RADIUS / 2).y;
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.7);
    expect(Math.hypot(...Object.values(stickAxes(400, 300)) as [number, number])).toBeCloseTo(1, 10);
  });

  it("stands where the thumb lands, and lets go when the system takes the finger away", () => {
    finger("pointerdown", 7, 200, 180);
    expect(hooks.stick).toHaveBeenLastCalledWith({ x: 200, y: 180, dx: 0, dy: 0 });
    finger("pointermove", 7, 200 + STICK_RADIUS * 3, 180);
    expect(hooks.stick).toHaveBeenLastCalledWith({ x: 200, y: 180, dx: STICK_RADIUS, dy: 0 });
    finger("pointercancel", 7);
    expect(hooks.stick).toHaveBeenLastCalledWith(null);
    expect(input.axes()).toEqual({ x: 0, y: 0 });
  });

  it("stops when the window loses the keyboard", () => {
    finger("pointerdown", 1, 100, 300);
    finger("pointermove", 1, 100, 200);
    page.dispatchEvent(new Event("blur"));
    finger("pointermove", 1, 100, 100);
    expect(input.axes()).toEqual({ x: 0, y: 0 });
  });
});

describe("Camera fingers", () => {
  it("turns with one finger on the right half, while the thumb still walks", () => {
    finger("pointerdown", 1, 100, 300);
    finger("pointermove", 1, 100, 200);
    finger("pointerdown", 2, 600, 200);
    finger("pointermove", 2, 650, 220);
    expect(hooks.orbit).toHaveBeenCalledExactlyOnceWith(-50 * 0.006);
    expect(input.axes().y).toBeCloseTo(1, 10);
    expect(heard).toEqual([]);
  });

  it("zooms in when two fingers spread, and does not turn meanwhile", () => {
    finger("pointerdown", 1, 500, 200);
    finger("pointerdown", 2, 600, 200);
    finger("pointermove", 2, 700, 200);
    expect(hooks.zoom).toHaveBeenCalledExactlyOnceWith(0.5);
    expect(hooks.orbit).not.toHaveBeenCalled();
  });
});

describe("The burning hand", () => {
  it("is a held key, or a button pressed once", () => {
    key("keydown", "KeyF");
    expect(input.burning).toBe(true);
    key("keyup", "KeyF");
    expect(input.burning).toBe(false);
    input.holdBurn(true);
    expect(input.burning).toBe(true);
    input.holdBurn(false);
    expect(input.burning).toBe(false);
  });
});

describe("Keyboard", () => {
  it("does not repeat a held key", () => {
    key("keydown", "KeyJ");
    key("keydown", "KeyJ", { repeat: true });
    expect(heard).toEqual(["attack"]);
  });

  it("is asked for when the game is clicked, for example inside a frame", () => {
    page.dispatchEvent(new Event("pointerdown"));
    expect(page.focus).toHaveBeenCalled();
  });
});
