import { ORBIT, Touch } from "./Touch";
import type { Axes, StickView } from "./Touch";

export type Command =
  | "attack"
  | "parry"
  | "dodge"
  | "extract"
  | "blade"
  | "log"
  | "perf"
  | "pause"
  | "mute"
  | "slot0"
  | "slot1"
  | "slot2"
  | "slot3"
  | "slot4";

const KEYS: Record<string, Command> = {
  KeyJ: "attack",
  KeyK: "parry",
  Space: "dodge",
  ShiftLeft: "dodge",
  KeyE: "extract",
  KeyQ: "blade",
  KeyL: "log",
  Backquote: "perf",
  F3: "perf",
  Escape: "pause",
  KeyM: "mute",
  Digit1: "slot0",
  Digit2: "slot1",
  Digit3: "slot2",
  Digit4: "slot3",
  Digit5: "slot4",
};

const AXES: Record<string, [number, number]> = {
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

export interface InputHooks {
  command(command: Command): void;
  orbit(radians: number): void;
  zoom(factor: number): void;
  /** False in menus, on the title and in a talk: arrows and Space then belong to the page. */
  playing(): boolean;
  /** `F` went down or up: the hand that burns. */
  burning(on: boolean): void;
  /** Where the thumb holds the stick, or null when it lets go. */
  stick(view: StickView | null): void;
}

const typing = (event: Event) =>
  event.target instanceof HTMLElement && event.target.closest("input:not([type=range]), textarea, select, [contenteditable]") !== null;

/** Keyboard, mouse and fingers on the canvas. Returns raw axes; the game turns them to camera space. */
export class Input {
  private readonly held = new Set<string>();
  private readonly abort = new AbortController();
  private readonly touch: Touch;
  /** A thumb cannot hold `F`: it presses a button once, and once more to let go. */
  private burnHeld = false;
  private drag: number | null = null;

  constructor(canvas: HTMLElement, hooks: InputHooks) {
    const { signal } = this.abort;
    this.touch = new Touch(canvas, hooks, signal);
    // Inside a frame the keys belong to the page around it until the game takes them.
    window.addEventListener("pointerdown", () => window.focus(), { signal, capture: true });
    window.addEventListener(
      "keydown",
      (event) => {
        if (typing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
        // A slider wants its arrows and nothing else: Esc, M and L still belong to the game.
        if (event.target instanceof HTMLInputElement && event.code.startsWith("Arrow")) return;
        const command = KEYS[event.code];
        // Focused buttons keep Space for themselves.
        if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;
        if (!hooks.playing() && (event.code === "Space" || event.code.startsWith("Arrow"))) return;
        if (command || AXES[event.code] || event.code.startsWith("Arrow")) event.preventDefault();
        // A key held through a pause keeps repeating: it still counts as held afterwards.
        if (event.repeat && !AXES[event.code]) return;
        this.held.add(event.code);
        if (event.code === "KeyF") hooks.burning(true);
        if (command) hooks.command(command);
      },
      { signal },
    );
    window.addEventListener(
      "keyup",
      (event) => {
        this.held.delete(event.code);
        if (event.code === "KeyF") hooks.burning(false);
      },
      { signal },
    );
    window.addEventListener(
      "blur",
      () => {
        this.held.clear();
        this.touch.clear();
        hooks.burning(false);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        if (event.pointerType !== "mouse") return;
        if (event.button === 0) hooks.command("attack");
        else if (event.button === 2) hooks.command("parry");
        else if (event.button === 1) {
          event.preventDefault();
          this.drag = event.clientX;
          canvas.setPointerCapture(event.pointerId);
        }
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        if (this.drag === null) return;
        hooks.orbit((this.drag - event.clientX) * ORBIT);
        this.drag = event.clientX;
      },
      { signal },
    );
    canvas.addEventListener("pointerup", () => (this.drag = null), { signal });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
    canvas.addEventListener("wheel", (event) => hooks.zoom(event.deltaY > 0 ? 1.06 : 0.94), { signal, passive: true });
  }

  /** x = right, y = forward. */
  axes(): Axes {
    let { x, y } = this.touch.push;
    for (const [code, axis] of Object.entries(AXES)) {
      if (!this.held.has(code)) continue;
      x += axis[0];
      y += axis[1];
    }
    const length = Math.hypot(x, y);
    return length > 1 ? { x: x / length, y: y / length } : { x, y };
  }

  get burning(): boolean {
    return this.burnHeld || this.held.has("KeyF");
  }

  holdBurn(on: boolean): void {
    this.burnHeld = on;
  }

  /** Arrow keys turn the camera while held: -1..1. */
  get turning(): number {
    return (this.held.has("ArrowLeft") ? 1 : 0) - (this.held.has("ArrowRight") ? 1 : 0);
  }

  dispose(): void {
    this.abort.abort();
  }
}
