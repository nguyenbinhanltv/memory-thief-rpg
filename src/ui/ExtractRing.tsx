import { useEffect, useRef } from "react";
import type { Game } from "../game/Game";

/** Writes what is left of the extract window to `--left` on an element, without a React render. */
export function useExtractWindow<T extends HTMLElement>(game: Game) {
  const ref = useRef<T>(null);
  useEffect(() => game.ui.onHud((frame) => ref.current?.style.setProperty("--left", frame.extract.toFixed(3))), [game]);
  return ref;
}

export function TimeRing() {
  return (
    <svg className="ring" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" className="track" />
      <circle cx="32" cy="32" r="28" className="time" pathLength="1" />
    </svg>
  );
}
