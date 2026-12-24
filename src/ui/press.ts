import type { MouseEvent, PointerEvent, TouchEvent } from "react";

/**
 * For buttons used during a fight. They act on touch down, like a key: while one thumb holds the
 * stick, a tap of the other never becomes a click. Keyboards and screen readers still send one.
 */
export function press(run: () => void) {
  return {
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.button === 0) run();
    },
    onTouchEnd(event: TouchEvent) {
      // Or the late click lands on whatever has opened under the finger.
      if (event.cancelable) event.preventDefault();
    },
    onClick(event: MouseEvent<HTMLButtonElement>) {
      if (event.detail === 0) run();
      // Give the keyboard back to the game.
      event.currentTarget.blur();
    },
  };
}
