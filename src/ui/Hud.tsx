import { useEffect, useRef } from "react";
import type { Game } from "../game/Game";
import type { MemoryState } from "../game/engine/MemoryEngine";
import type { BurnPreview } from "../game/narrative/consequences";
import type { UiState, Voice } from "../game/UiBridge";
import { AllegianceBadge } from "./DialogueBox";

export function StatusPanel({ state }: { state: UiState }) {
  const { npc, speaker, objective } = state;
  return (
    <div className="status">
      <p className="objective">{objective}</p>
      <p className="mentor">
        {speaker} <AllegianceBadge value={npc.allegiance} />
      </p>
      <p className="support">
        {npc.defeated
          ? "Đã ngã xuống"
          : npc.known
            ? "Người nhớ ngươi. Không còn trợ lực."
          : npc.hollow
            ? "Không còn nhớ ngươi là ai"
          : npc.buff
            ? `Trợ lực: sát thương +20%, giảm đòn 20%${npc.hints ? ", nhắc đỡ đòn" : ""}`
            : npc.allegiance === "Stranger"
              ? "Không còn trợ lực. Người ấy đang nhìn thanh kiếm của ngươi."
              : "Không còn trợ lực"}
      </p>
      {state.frayed && (
        <p className="frayed">
          Mực đang khép lại.{" "}
          {state.memory.passive.some((card) => card?.layer === "reflection" && card.decay !== "Voided")
            ? "Tránh đòn 6 giây để vết thương tự lành."
            : "Không còn hồ để tự lành."}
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
    <div className="foe" role="status" data-reading={foe.reading || undefined} aria-label={`${foe.name}, đã xóa ${foe.erased} trên ${total} chữ`}>
      <p className="foe-name" aria-hidden="true" key={foe.name}>
        {foe.name.split(" ").map((word, w) => (
          <span className="word" key={w}>
            {[...word].map((letter, l) => {
              index += 1;
              // Erased from the end, so the name reads shorter and shorter.
              return (
                <span key={l} data-erased={index >= total - foe.erased || undefined} style={{ "--read": index / Math.max(1, total - foe.erased) } as React.CSSProperties}>
                  {letter}
                </span>
              );
            })}
          </span>
        ))}
      </p>
      <p className="foe-hint">{foe.hint}</p>
    </div>
  );
}

export function TopBar({ game, muted }: { game: Game; muted: boolean }) {
  const act = (run: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    run();
  };
  return (
    <nav className="topbar" aria-label="Công cụ">
      <button type="button" onClick={act(() => game.toggleLog())}>
        Sổ ký ức <kbd>L</kbd>
      </button>
      <button type="button" data-off={muted || undefined} onClick={act(() => game.setMuted(!muted))}>
        {muted ? "Bật tiếng" : "Tắt tiếng"} <kbd>M</kbd>
      </button>
      <button type="button" onClick={act(() => game.togglePerf())}>
        Hiệu năng <kbd>`</kbd>
      </button>
      <button type="button" onClick={act(() => game.setPaused(true))}>
        Tạm dừng <kbd>Esc</kbd>
      </button>
    </nav>
  );
}

export function ParryCue({ lesson }: { lesson: boolean }) {
  return (
    <p className="cue parry-cue" role="status">
      <kbd>K</kbd> Đỡ!
      {lesson && <small>Bấm khi lưỡi đao vừa lóe</small>}
    </p>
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
      <p>{extract.available ? extract.label : "Không còn đòn để đoạt"}</p>
    </div>
  );
}

/** `F` is held. What each memory gives in one last cast, and what goes with it. */
export function BurnPrices({ options, memory }: { options: BurnPreview[]; memory: MemoryState }) {
  const anchored = [...memory.active, ...memory.passive].find((card) => card?.pinned);
  return (
    <section className="prices" aria-label="Giá của việc tự đốt">
      <h2>Tự tay đốt: đòn cuối mạnh gấp ba, rồi mất hẳn</h2>
      {anchored && <p>Đốt gì thì neo trên “{anchored.name}” cũng tan theo.</p>}
      <ul>
        {options.map(({ card, fate, mentor, weakened }) => (
          <li key={card.id} data-pinned={card.pinned || undefined}>
            <kbd>{memory.active.findIndex((c) => c?.id === card.id) + 1}</kbd>
            <strong>{card.name}</strong>
            <span>
              {card.pinned ? "Đang neo, không đốt được." : `${[...fate, mentor[0]].join(" ")}${weakened.length ? ` Phai theo: ${weakened.map((w) => w.name).join(", ")}.` : ""}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** `below` leaves the first line to somebody who is speaking. */
export function Toast({ text, voice, below }: { text: string; voice?: Voice; below?: boolean }) {
  return (
    <p className="toast" role="status" data-voice={voice} data-below={below || undefined}>
      {voice && <span className="sr-only">{voice === "boss" ? "Kẻ Nuốt Tên: " : "Kẻ Vô Danh: "}</span>}
      {text}
    </p>
  );
}
