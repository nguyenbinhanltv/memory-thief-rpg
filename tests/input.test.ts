import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Input, STICK_RADIUS, stickAxes } from "../src/game/engine/Input";
import type { Command, InputHooks } from "../src/game/engine/Input";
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
let hooks: { orbit: ReturnType<typeof vi.fn>; zoom: ReturnType<typeof vi.fn>; stick: ReturnType<typeof vi.fn> };

beforeEach(() => {
  page = Object.assign(new EventTarget(), { focus: vi.fn() });
  vi.stubGlobal("window", page);
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("HTMLButtonElement", FakeButton);
  canvas = new FakeElement();
  playing = true;
  heard = [];
  hooks = { orbit: vi.fn(), zoom: vi.fn(), stick: vi.fn() };
  input = new Input(canvas as unknown as HTMLElement, { command: (c) => heard.push(c), wants: () => playing, ...hooks } as InputHooks);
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
    expect(Math.hypot(...Object.values(stickAxes(400, 300)))).toBeCloseTo(1, 10);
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

  it("stops when the game clears the input, for example on pause", () => {
    finger("pointerdown", 1, 100, 300);
    finger("pointermove", 1, 100, 200);
    input.clear();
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

describe("Keys and buttons", () => {
  it("send a button on the screen down the same way as its key", () => {
    key("keydown", "KeyK");
    input.press("parry");
    expect(heard).toEqual(["parry", "parry"]);
  });

  it("takes only the keys the game uses now", () => {
    expect(key("keydown", "Space").defaultPrevented).toBe(true);
    expect(key("keydown", "ArrowLeft").defaultPrevented).toBe(true);
    for (const code of ["ArrowUp", "ArrowDown", "Tab", "F3", "F5", "PageDown"]) expect(key("keydown", code).defaultPrevented).toBe(false);
    expect(key("keydown", "KeyL", { metaKey: true }).defaultPrevented).toBe(false);
    playing = false;
    heard = [];
    for (const code of ["Space", "KeyW", "ArrowLeft"]) expect(key("keydown", code).defaultPrevented).toBe(false);
    expect(heard).toEqual([]);
  });

  it("does not repeat a held key, but keeps it from the page", () => {
    key("keydown", "KeyJ");
    expect(key("keydown", "KeyJ", { repeat: true }).defaultPrevented).toBe(true);
    expect(heard).toEqual(["attack"]);
  });

  it("asks for the keyboard when it is clicked", () => {
    page.dispatchEvent(new Event("pointerdown"));
    expect(page.focus).toHaveBeenCalled();
  });
});
