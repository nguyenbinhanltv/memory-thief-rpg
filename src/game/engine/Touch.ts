/** Radians per pixel, for the middle mouse button and for a finger. */
export const ORBIT = 0.006;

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

interface TouchHooks {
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

/** Fingers on the canvas. Left half: a stick appears under the thumb. Right half: one turns the camera, two pinch. */
export class Touch {
  push: Axes = { x: 0, y: 0 };
  private thumb: { id: number; x: number; y: number } | null = null;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private readonly hooks: TouchHooks;

  constructor(canvas: HTMLElement, hooks: TouchHooks, signal: AbortSignal) {
    this.hooks = hooks;
    const finger = (run: (event: PointerEvent) => void) => (event: PointerEvent) => {
      if (event.pointerType !== "mouse") run(event);
    };
    canvas.addEventListener("pointerdown", finger((event) => this.down(event, canvas.clientWidth)), { signal });
    canvas.addEventListener("pointermove", finger((event) => this.slide(event)), { signal });
    canvas.addEventListener("pointerup", finger((event) => this.lift(event.pointerId)), { signal });
    canvas.addEventListener("pointercancel", finger((event) => this.lift(event.pointerId)), { signal });
  }

  clear(): void {
    this.fingers.clear();
    if (this.thumb) this.lift(this.thumb.id);
  }

  private down({ pointerId, clientX, clientY }: PointerEvent, width: number): void {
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
