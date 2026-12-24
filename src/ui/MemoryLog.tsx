import { language, t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import { formatTime } from "../game/engine/MemoryEngine";
import type { LogKind, MemoryState } from "../game/engine/MemoryEngine";
import { DOMAIN_LABEL } from "../game/types";

const KIND: Record<LogKind, string> = { given: "Trao", stolen: "Đoạt", purged: "Đốt", decayed: "Phai", anchored: "Neo", released: "Gỡ", returned: "Trả" };

export function downloadLog(game: Game): void {
  const url = URL.createObjectURL(new Blob([game.exportLog()], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = language === "vi" ? "so-ky-uc.md" : "memory-log.md";
  link.click();
  URL.revokeObjectURL(url);
}

export function MemoryLog({ game, memory }: { game: Game; memory: MemoryState }) {
  const close = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => close.current?.focus(), []);

  return (
    <aside className="drawer" aria-label={t("Sổ ký ức")}>
      <header>
        <h1>{t("Sổ ký ức")}</h1>
        <button type="button" ref={close} onClick={() => game.toggleLog()}>
          {t("Đóng")} <kbd>L</kbd>
        </button>
      </header>
      {memory.log.length === 0 ? (
        <p className="empty">{t("Chưa mất gì, cũng chưa lấy gì. Mỗi đòn đoạt được và mỗi ký ức đốt đi sẽ tự ghi vào đây.")}</p>
      ) : (
        <ol>
          {memory.log.map((entry) => (
            <li key={entry.seq} data-kind={entry.kind}>
              <time>{formatTime(entry.time)}</time>
              <strong>{t(KIND[entry.kind])}</strong>
              <span>
                {t(entry.cardName)} <small>{t(DOMAIN_LABEL[entry.domain])}</small>
                <em>{t(entry.note)}</em>
              </span>
            </li>
          ))}
        </ol>
      )}
      <footer>
        <button type="button" onClick={() => downloadLog(game)}>
          {t("Tải tệp Markdown")}
        </button>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(game.exportLog()).then(() => setCopied(true));
          }}
        >
          {t(copied ? "Đã chép" : "Chép Markdown")}
        </button>
      </footer>
    </aside>
  );
}
