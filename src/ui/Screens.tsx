import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import { skillHint } from "../game/combat/moves";
import { formatTime } from "../game/engine/MemoryEngine";
import type { MemoryCard } from "../game/engine/MemoryEngine";
import { ENDINGS } from "../game/narrative/endings";
import type { EndingId, RunSummary } from "../game/narrative/endings";
import { recall } from "../game/narrative/recall";
import { lastEnding, seenEndings } from "../game/narrative/seenEndings";
import { DECAY_LABEL } from "../game/types";
import type { UiState } from "../game/UiBridge";
import { AllegianceBadge } from "./DialogueBox";
import { Glyph } from "./Glyph";
import { downloadLog } from "./MemoryLog";

const CONTROLS: [string[], string][] = [
  [["W", "A", "S", "D"], "Di chuyển"],
  [["J"], "Chém (hoặc chuột trái)"],
  [["K"], "Đỡ đòn (hoặc chuột phải)"],
  [["E"], "Đoạt đòn sau khi đỡ, nói chuyện"],
  [["Space"], "Lướt né"],
  [["1", "5"], "Dùng ký ức đang mang"],
  [["F"], "Giữ rồi bấm 1–5: tự tay đốt ký ức, đòn mạnh gấp ba"],
  [["Q"], "Đổi kiếm"],
  [["M"], "Bật, tắt tiếng"],
  [["←", "→"], "Xoay góc nhìn (hoặc kéo chuột giữa)"],
];

function Controls() {
  return (
    <dl className="controls">
      {CONTROLS.map(([keys, label]) => (
        <div key={label}>
          <dt>
            {keys.map((key, i) => (
              <span key={key}>
                {i > 0 && keys[0] === "1" ? "–" : ""}
                <kbd>{key}</kbd>
              </span>
            ))}
          </dt>
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LoadingScreen({ progress }: { progress: number }) {
  return (
    <div className="screen loading">
      <p role="status">Đang mài mực... {Math.round(progress * 100)} %</p>
    </div>
  );
}

export function FailureScreen({ message }: { message: string }) {
  return (
    <div className="screen loading" role="alert">
      <h1>Không mở được sân đấu</h1>
      <p>{message}</p>
      <button type="button" className="primary" onClick={() => location.reload()}>
        Tải lại
      </button>
    </div>
  );
}

/** The endings this browser has reached. The others stay unnamed. */
function EndingsSeen({ latest }: { latest?: EndingId }) {
  const seen = seenEndings();
  if (!seen.length) return null;
  return (
    <section className="seen" aria-label="Kết cục đã thấy">
      <h2>
        Kết cục đã thấy: {seen.length} trên {Object.keys(ENDINGS).length}
      </h2>
      <ul>
        {(Object.keys(ENDINGS) as EndingId[]).map((id) => (
          <li key={id} data-seen={seen.includes(id) || undefined} data-latest={id === latest || undefined}>
            {seen.includes(id) ? ENDINGS[id].title : "Chưa thấy"}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TitleScreen({ game }: { game: Game }) {
  return (
    <div className="screen title" data-blank={lastEnding() === "no-self" || undefined}>
      <h1>
        <span>Kẻ Đánh Cắp</span>
        <span>Ký Ức</span>
      </h1>
      <p className="lede">Ngươi không có máu để đổ. Mỗi lần gục xuống, hãy đốt một ký ức để đứng dậy, rồi xem ai còn nhận ra mình.</p>
      <button type="button" className="primary" autoFocus onClick={() => game.start()}>
        Bước vào sân
      </button>
      <Controls />
      <EndingsSeen />
    </div>
  );
}

function CarriedMemories({ game, state }: { game: Game; state: UiState }) {
  const { active, passive, anchors } = state.memory;
  const rows = [
    ...active.map((card, i) => ({ card, key: i + 1 })),
    ...passive.map((card) => ({ card, key: null })),
  ].filter((row): row is { card: MemoryCard; key: number | null } => row.card !== null);
  return (
    <section className="carried" aria-labelledby="carried-title">
      <h2 id="carried-title">Ký ức ngươi mang</h2>
      <p>
        {anchors > 0
          ? "Neo Thế Giới giữ một ký ức qua đúng một lần đốt. Ngươi chỉ có một."
          : rows.some((row) => row.card.pinned)
            ? "Neo đang giữ một ký ức. Gỡ ra thì đặt lại được chỗ khác."
            : "Neo Thế Giới đã tan. Ngươi chỉ có một."}
      </p>
      <ul>
        {rows.map(({ card, key }) => {
          const burned = card.decay === "Voided";
          const held = state.swallowed.includes(card.id);
          return (
            <li key={card.id} data-decay={card.decay} data-pinned={card.pinned || undefined}>
              {key ? <kbd>{key}</kbd> : <span className="dot" aria-hidden="true" />}
              <Glyph id={card.id} />
              <div>
                <strong>{card.name}</strong> <small>{held ? "Bị nuốt" : DECAY_LABEL[card.decay]}</small>
                <p>{card.skill && !burned ? skillHint(card.skill, state.npc.allegiance) : recall(card)}</p>
                {card.skill && !burned && (card.origin === "stolen" || card.decay !== "Intact") && <p className="words">{recall(card)}</p>}
              </div>
              {!burned && (anchors > 0 || card.pinned) && (
                <button type="button" aria-pressed={card.pinned} onClick={() => game.togglePin(card.id)}>
                  {card.pinned ? "Gỡ neo" : "Neo lại"}
                  <span className="sr-only"> {card.name}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Volume({ game, sound }: { game: Game; sound: UiState["sound"] }) {
  const percent = sound.muted ? 0 : Math.round(sound.volume * 100);
  return (
    <label className="volume">
      <span>Âm lượng</span>
      <input type="range" min={0} max={100} step={5} value={percent} onChange={(e) => game.setVolume(Number(e.target.value) / 100)} />
      <output>{percent} %</output>
    </label>
  );
}

export function PauseMenu({ game, state }: { game: Game; state: UiState }) {
  // Focus without scrolling: in a low window the heading would be gone before anybody has read it.
  const resume = useRef<HTMLButtonElement>(null);
  useEffect(() => resume.current?.focus({ preventScroll: true }), []);
  return (
    <div className="screen pause" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <h1 id="pause-title">Tạm dừng</h1>
      <div className="pause-body">
        <CarriedMemories game={game} state={state} />
        <div>
          <Volume game={game} sound={state.sound} />
          <Controls />
        </div>
      </div>
      <div className="actions">
        <button type="button" className="primary" ref={resume} onClick={() => game.setPaused(false)}>
          Tiếp tục
        </button>
        <button type="button" onClick={() => game.restart()}>
          Chơi lại từ đầu
        </button>
      </div>
    </div>
  );
}

export function EndingScreen({ game, state, summary }: { game: Game; state: UiState; summary: RunSummary }) {
  const ending = ENDINGS[summary.ending];
  const [saved, setSaved] = useState(false);
  // Focus the title, not a button: Space is the dodge key and is probably still being pressed.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const cards = [...state.memory.active, ...state.memory.passive].filter((card) => card !== null);
  return (
    <div className="screen ending" data-ending={summary.ending}>
      <h1 ref={heading} tabIndex={-1}>
        {ending.title}
      </h1>
      <p className="subtitle">
        {ending.subtitle}
        {summary.survived ? "" : ". Ngươi gục xuống khi không còn gì để đốt."}
      </p>
      <p className="lede">{summary.text}</p>
      <ul className="remains">
        {cards.map((card) => (
          <li key={card.id} data-decay={card.decay}>
            <Glyph id={card.id} />
            <span>{card.name}</span>
            <small>{DECAY_LABEL[card.decay]}</small>
          </li>
        ))}
      </ul>
      <p className="facts">
        Thời gian {formatTime(summary.time)}, đốt {state.memory.purges} lần. {state.speaker}: <AllegianceBadge value={summary.mentor} />
        {summary.mentorDefeated ? " đã ngã xuống" : ""}
      </p>
      {state.firstTime && <p className="first-time">Lần đầu ngươi đi tới kết cục này.</p>}
      <EndingsSeen latest={summary.ending} />
      <div className="actions">
        <button type="button" className="primary" onClick={() => game.restart()}>
          Chơi lại
        </button>
        <button
          type="button"
          onClick={() => {
            downloadLog(game);
            setSaved(true);
          }}
        >
          {saved ? "Đã tải sổ ký ức" : "Tải sổ ký ức"}
        </button>
      </div>
    </div>
  );
}
