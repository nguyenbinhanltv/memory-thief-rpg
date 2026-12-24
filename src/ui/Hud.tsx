import { PLEA } from "../game/combat/moves";
import { t, tr } from "../i18n";
import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import type { MemoryState } from "../game/engine/MemoryEngine";
import type { BurnPreview } from "../game/narrative/consequences";
import type { UiState, Voice } from "../game/UiBridge";
import { AllegianceBadge } from "./DialogueBox";
import { press } from "./press";

export function StatusPanel({ state }: { state: UiState }) {
  const { npc, speaker, objective } = state;
  return (
    <div className="status">
      <p className="objective">{t(objective)}</p>
      <p className="mentor">
        {t(speaker)} <AllegianceBadge value={npc.allegiance} />
      </p>
      <p className="support">
        {npc.defeated
          ? t("Đã ngã xuống")
          : npc.known
            ? t("Người nhớ ngươi. Không còn trợ lực.")
          : npc.hollow
            ? t("Không còn nhớ ngươi là ai")
          : npc.buff
            ? tr`Trợ lực: sát thương +20%, giảm đòn 20%${npc.hints ? ", nhắc đỡ đòn" : ""}`
            : npc.allegiance === "Stranger"
              ? t("Không còn trợ lực. Người ấy đang nhìn thanh kiếm của ngươi.")
              : t("Không còn trợ lực")}
      </p>
      {state.frayed && (
        <p className="frayed">
          {t("Mực đang khép lại.")}{" "}
          <span>
            {state.memory.passive.some((card) => card?.layer === "reflection" && card.decay !== "Voided")
              ? t("Tránh đòn 6 giây để vết thương tự lành.")
              : t("Không còn hồ để tự lành.")}
          </span>
        </p>
      )}
    </div>
  );
}

/** The boss has no health bar: its name is unwritten letter by letter. */
export function FoeName({ foe }: { foe: UiState["foe"] }) {
  if (!foe) return null;
  let index = -1;
  const total = foe.name.replaceAll(" ", "").length;
  return (
    <div className="foe" role="status" data-reading={foe.reading || undefined} aria-label={tr`${foe.name}, đã xóa ${foe.erased} trên ${total} chữ`}>
      <p className="foe-name" aria-hidden="true" key={foe.name}>
        {foe.name.split(" ").map((word, w) => (
          <span className="word" key={w}>
            {[...word].map((letter, l) => {
              index += 1;
              // Erased from the end, so the name reads shorter and shorter.
              return (
                <span key={l} data-erased={index >= total - foe.erased || undefined} data-charred={index >= total - (foe.charred ?? 0) || undefined} style={{ "--read": index / Math.max(1, total - foe.erased) } as React.CSSProperties}>
                  {letter}
                </span>
              );
            })}
          </span>
        ))}
      </p>
      <p className="foe-hint">{t(foe.hint)}</p>
    </div>
  );
}

export function TopBar({ game, muted }: { game: Game; muted: boolean }) {
  const act = (run: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    run();
  };
  return (
    <nav className="topbar" aria-label={t("Công cụ")}>
      <button type="button" onClick={act(() => game.toggleLog())}>
        {t("Sổ ký ức")} <kbd>L</kbd>
      </button>
      <button type="button" data-off={muted || undefined} onClick={act(() => game.setMuted(!muted))}>
        {t(muted ? "Bật tiếng" : "Tắt tiếng")} <kbd>M</kbd>
      </button>
      <button type="button" className="debug" onClick={act(() => game.togglePerf())}>
        {t("Hiệu năng")} <kbd>`</kbd>
      </button>
      <button type="button" onClick={act(() => game.setPaused(true))}>
        {t("Tạm dừng")} <kbd>Esc</kbd>
      </button>
    </nav>
  );
}

export function ParryCue({ lesson }: { lesson: boolean }) {
  return (
    <p className="cue parry-cue" role="status">
      <kbd>K</kbd> {t("Đỡ!")}
      {lesson && <small>{t("Bấm khi lưỡi đao vừa lóe")}</small>}
    </p>
  );
}

/** He asks for a name. Both answers are dim at first: a key that was already being mashed is no answer. */
export function PleaPrompt({ game }: { game: Game }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      game.ui.onHud((frame) => {
        ref.current?.style.setProperty("--left", frame.extract.toFixed(3));
        // By his clock and not by ours: it runs slowly here, and not at all behind a menu.
        ref.current?.toggleAttribute("data-deaf", frame.extract > 1 - PLEA.deaf / PLEA.time);
      }),
    [game],
  );
  return (
    <div className="cue extract plea" role="status" ref={ref} data-deaf="" onContextMenu={(event) => event.preventDefault()}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" className="track" />
        <circle cx="32" cy="32" r="28" className="time" pathLength="1" />
      </svg>
      <ul>
        <li>
          <button type="button" tabIndex={-1} {...press(() => game.command("extract"))}>
            <kbd>E</kbd> {t("Trao “Tên Sư Phụ” cho nó")}
          </button>
        </li>
        <li>
          <button type="button" tabIndex={-1} {...press(() => game.command("attack"))}>
            <kbd>J</kbd> {t("Không. Kết thúc cho nó")}
          </button>
        </li>
      </ul>
    </div>
  );
}

export function ExtractPrompt({ game, extract }: { game: Game; extract: NonNullable<UiState["extract"]> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => game.ui.onHud((frame) => ref.current?.style.setProperty("--left", frame.extract.toFixed(3))), [game]);
  return (
    <div className="cue extract" role="status" ref={ref} data-empty={!extract.available || undefined}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" className="track" />
        <circle cx="32" cy="32" r="28" className="time" pathLength="1" />
      </svg>
      <kbd>E</kbd>
      <p>{t(extract.available ? extract.label : "Không còn đòn để đoạt")}</p>
    </div>
  );
}

/** `F` is held. What each memory gives in one last cast, and what goes with it. */
export function BurnPrices({ options, memory }: { options: BurnPreview[]; memory: MemoryState }) {
  const anchored = [...memory.active, ...memory.passive].find((card) => card?.pinned);
  return (
    <section className="prices" aria-label={t("Giá của việc tự đốt")}>
      <h2>{t("Tự tay đốt: đòn cuối mạnh gấp ba, rồi mất hẳn")}</h2>
      {anchored && <p>{tr`Đốt gì thì neo trên “${anchored.name}” cũng tan theo.`}</p>}
      <ul>
        {options.map(({ card, fate, mentor, weakened }) => (
          <li key={card.id} data-pinned={card.pinned || undefined}>
            <kbd>{memory.active.findIndex((c) => c?.id === card.id) + 1}</kbd>
            <strong>{t(card.name)}</strong>
            <span>
              {card.pinned ? t("Đang neo, không đốt được.") : [...fate, mentor[0]!].map(t).join(" ") + (weakened.length ? tr` Phai theo: ${weakened.map((w) => t(w.name)).join(", ")}.` : "")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** `below` leaves the first line to somebody who is speaking. */
export function Toast({ text, voice, below, high }: { text: string; voice?: Voice; below?: boolean; high?: boolean }) {
  // Where a line begins it stays: the bar goes while his last words are still being read.
  const [top] = useState(high);
  return (
    <p className="toast" role="status" data-voice={voice} data-below={below || undefined} data-high={top || undefined}>
      {voice && <span className="sr-only">{t(voice === "boss" ? "Kẻ Nuốt Tên" : "Kẻ Vô Danh")}: </span>}
      {t(text)}
    </p>
  );
}
