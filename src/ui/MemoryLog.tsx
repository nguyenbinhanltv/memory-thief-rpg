import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import { formatTime } from "../game/engine/MemoryEngine";
import type { LogKind, MemoryState } from "../game/engine/MemoryEngine";
import { DOMAIN_LABEL } from "../game/types";

const KIND: Record<LogKind, string> = { stolen: "Đoạt", purged: "Đốt", decayed: "Phai", anchored: "Neo", released: "Gỡ" };

export function downloadLog(game: Game): void {
  const url = URL.createObjectURL(new Blob([game.exportLog()], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "so-ky-uc.md";
  link.click();
  URL.revokeObjectURL(url);
}

export function MemoryLog({ game, memory }: { game: Game; memory: MemoryState }) {
  const close = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => close.current?.focus(), []);

  return (
    <aside className="drawer" aria-label="Sổ ký ức">
      <header>
        <h1>Sổ ký ức</h1>
        <button type="button" ref={close} onClick={() => game.toggleLog()}>
          Đóng <kbd>L</kbd>
        </button>
      </header>
      {memory.log.length === 0 ? (
        <p className="empty">Chưa mất gì, cũng chưa lấy gì. Mỗi đòn đoạt được và mỗi ký ức đốt đi sẽ tự ghi vào đây.</p>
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
          Tải tệp Markdown
        </button>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(game.exportLog()).then(() => setCopied(true));
          }}
        >
          {copied ? "Đã chép" : "Chép Markdown"}
        </button>
      </footer>
    </aside>
  );
}
