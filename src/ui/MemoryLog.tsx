import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import { formatTime } from "../game/engine/MemoryEngine";
import type { LogKind, MemoryState } from "../game/engine/MemoryEngine";
import { DOMAIN_LABEL } from "../game/types";

const KIND: Record<LogKind, string> = { stolen: "Stolen", purged: "Burned", decayed: "Weakened", anchored: "Anchored", released: "Released" };

export function downloadLog(game: Game): void {
  const url = URL.createObjectURL(new Blob([game.exportLog()], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "memory-log.md";
  link.click();
  // Not at once: some phones read the file only after they have asked where to put it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function MemoryLog({ game, memory }: { game: Game; memory: MemoryState }) {
  const close = useRef<HTMLButtonElement>(null);
  const [copy, setCopy] = useState("Copy the text");
  useEffect(() => close.current?.focus(), []);

  return (
    <aside className="drawer" aria-label="Memory log">
      <header>
        <h1>Memory log</h1>
        <button type="button" ref={close} onClick={() => game.toggleLog()}>
          Close <kbd>L</kbd>
        </button>
      </header>
      {memory.log.length === 0 ? (
        <p className="empty">Nothing lost, nothing taken. Every move you steal and every memory you burn is written down here.</p>
      ) : (
        <ol>
          {memory.log.map((entry) => (
            <li key={entry.seq} data-kind={entry.kind}>
              <time>{formatTime(entry.time)}</time>
              <strong>{KIND[entry.kind]}</strong>
              <span>
                {entry.cardName} <small>{DOMAIN_LABEL[entry.domain]}</small>
                <em>{entry.note}</em>
              </span>
            </li>
          ))}
        </ol>
      )}
      <footer>
        <button type="button" onClick={() => downloadLog(game)}>
          Save as a file
        </button>
        <button
          type="button"
          onClick={() => {
            // Inside a frame the browser may refuse.
            navigator.clipboard.writeText(game.exportLog()).then(
              () => setCopy("Copied"),
              () => setCopy("Copying is blocked here"),
            );
          }}
        >
          {copy}
        </button>
      </footer>
    </aside>
  );
}
