export type Command =
  | "attack"
  | "parry"
  | "dodge"
  | "extract"
  | "blade"
  | "log"
  | "perf"
  | "pause"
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
  Escape: "pause",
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

const TURNS = ["ArrowLeft", "ArrowRight"];

/** Radians per pixel, for the middle mouse button and for a finger. */
const ORBIT = 0.006;

/** Thumb travel that counts as a full push, and the part of it that counts as rest. */
export const STICK_RADIUS = 52;
const STICK_REST = 0.18;

export interface Axes {
  /** Right. */
  x: number;
  /** Forward. */
  y: number;
}

/** Where the stick stands on the screen, for drawing it. */
export interface StickView {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface InputHooks {
  command(command: Command): void;
  /** Does the game use this key now? If not, the page keeps it. */
  wants(command: Command | "move"): boolean;
  orbit(radians: number): void;
  zoom(factor: number): void;
  stick(view: StickView | null): void;
}

/** Thumb travel in pixels to the axes the keys give: a full push is a held key, half a push a slow walk. */
export function stickAxes(dx: number, dy: number): Axes {
  const travel = Math.hypot(dx, dy);
  const push = Math.min(1, (travel / STICK_RADIUS - STICK_REST) / (0.9 - STICK_REST));
  return push > 0 ? { x: (dx / travel) * push, y: (-dy / travel) * push } : { x: 0, y: 0 };
}

const typing = (event: Event) =>
  event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]") !== null;

/**
 * Keyboard, mouse and fingers on the canvas. All three end in the same commands and the same axes, so
 * the rules cannot tell them apart. Returns raw axes; the game turns them to camera space.
 */
export class Input {
  private readonly held = new Set<string>();
  private readonly abort = new AbortController();
  private readonly hooks: InputHooks;
  private drag: number | null = null;
  private thumb: { id: number; x: number; y: number } | null = null;
  private push: Axes = { x: 0, y: 0 };
  /** Fingers on the right half: one turns the camera, two pinch. */
  private readonly fingers = new Map<number, { x: number; y: number }>();

  constructor(canvas: HTMLElement, hooks: InputHooks) {
    this.hooks = hooks;
    const { signal } = this.abort;
    window.addEventListener(
      "keydown",
      (event) => {
        if (typing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
        // Focused buttons keep Space for themselves.
        if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;
        const command = KEYS[event.code];
        const steers = AXES[event.code] !== undefined || TURNS.includes(event.code);
        if (steers) this.held.add(event.code);
        if (!(command ? hooks.wants(command) : steers && hooks.wants("move"))) return;
        event.preventDefault();
        if (command && !event.repeat) this.press(command);
      },
      { signal },
    );
    window.addEventListener("keyup", (event) => this.held.delete(event.code), { signal });
    window.addEventListener("blur", () => this.clear(), { signal });
    // Inside a frame the keys belong to the page around it until the game takes them.
    window.addEventListener("pointerdown", () => window.focus(), { signal, capture: true });
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        if (event.pointerType !== "mouse") return this.touch(event, canvas.clientWidth);
        if (event.button === 0) this.press("attack");
        else if (event.button === 2) this.press("parry");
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
        if (event.pointerType !== "mouse") return this.slide(event);
        if (this.drag === null) return;
        hooks.orbit((this.drag - event.clientX) * ORBIT);
        this.drag = event.clientX;
      },
      { signal },
    );
    for (const end of ["pointerup", "pointercancel"] as const) {
      canvas.addEventListener(
        end,
        (event) => {
          if (event.pointerType === "mouse") this.drag = null;
          else this.lift(event.pointerId);
        },
        { signal },
      );
    }
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
    canvas.addEventListener("wheel", (event) => hooks.zoom(event.deltaY > 0 ? 1.06 : 0.94), { signal, passive: true });
  }

  /** The one way in for commands: keys, mouse buttons and the buttons on a touch screen. */
  press(command: Command): void {
    this.hooks.command(command);
  }

  /** x = right, y = forward. */
  axes(): Axes {
    let { x, y } = this.push;
    for (const [code, axis] of Object.entries(AXES)) {
      if (!this.held.has(code)) continue;
      x += axis[0];
      y += axis[1];
    }
    const length = Math.hypot(x, y);
    return length > 1 ? { x: x / length, y: y / length } : { x, y };
  }

  /** Arrow keys turn the camera while held: -1..1. */
  get turning(): number {
    return (this.held.has("ArrowLeft") ? 1 : 0) - (this.held.has("ArrowRight") ? 1 : 0);
  }

  clear(): void {
    this.held.clear();
    this.fingers.clear();
    if (this.thumb) this.lift(this.thumb.id);
  }

  dispose(): void {
    this.abort.abort();
  }

  /** Left half: the stick appears under the thumb. Right half: the camera. */
  private touch({ pointerId, clientX, clientY }: PointerEvent, width: number): void {
    if (clientX < width / 2 && !this.thumb) {
      this.thumb = { id: pointerId, x: clientX, y: clientY };
      this.hooks.stick({ x: clientX, y: clientY, dx: 0, dy: 0 });
    } else if (this.fingers.size < 2) this.fingers.set(pointerId, { x: clientX, y: clientY });
  }

  private slide({ pointerId, clientX: x, clientY: y }: PointerEvent): void {
    if (this.thumb?.id === pointerId) {
      const dx = x - this.thumb.x;
      const dy = y - this.thumb.y;
      this.push = stickAxes(dx, dy);
      const over = Math.max(1, Math.hypot(dx, dy) / STICK_RADIUS);
      this.hooks.stick({ x: this.thumb.x, y: this.thumb.y, dx: dx / over, dy: dy / over });
      return;
    }
    const finger = this.fingers.get(pointerId);
    if (!finger) return;
    const other = [...this.fingers].find(([id]) => id !== pointerId)?.[1];
    if (other) {
      const before = Math.hypot(finger.x - other.x, finger.y - other.y);
      const after = Math.hypot(x - other.x, y - other.y);
      if (before > 0 && after > 0) this.hooks.zoom(before / after);
    } else this.hooks.orbit((finger.x - x) * ORBIT);
    finger.x = x;
    finger.y = y;
  }

  private lift(pointerId: number): void {
    this.fingers.delete(pointerId);
    if (this.thumb?.id !== pointerId) return;
    this.thumb = null;
    this.push = { x: 0, y: 0 };
    this.hooks.stick(null);
  }
}
