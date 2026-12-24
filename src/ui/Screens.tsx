import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import { formatTime } from "../game/engine/MemoryEngine";
import { ENDINGS } from "../game/narrative/endings";
import type { RunSummary } from "../game/narrative/endings";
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
  [["Q"], "Đổi kiếm"],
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

export function LoadingScreen({ state }: { state: UiState }) {
  return (
    <div className="screen loading">
      {state.phase === "error" ? (
        <>
          <h1>Không mở được sân đấu</h1>
          <p>{state.error}</p>
          <button type="button" className="primary" onClick={() => location.reload()}>
            Tải lại
          </button>
        </>
      ) : (
        <p role="status">Đang mài mực... {Math.round(state.progress * 100)}%</p>
      )}
    </div>
  );
}

export function TitleScreen({ game }: { game: Game }) {
  return (
    <div className="screen title">
      <h1>
        <span>Kẻ Đánh Cắp</span>
        <span>Ký Ức</span>
      </h1>
      <p className="lede">Ngươi không có máu để đổ. Mỗi lần gục xuống, hãy đốt một ký ức để đứng dậy, rồi xem ai còn nhận ra mình.</p>
      <button type="button" className="primary" autoFocus onClick={() => game.start()}>
        Bước vào sân
      </button>
      <Controls />
    </div>
  );
}

export function PauseMenu({ game }: { game: Game }) {
  return (
    <div className="screen pause" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <h1 id="pause-title">Tạm dừng</h1>
      <Controls />
      <div className="actions">
        <button type="button" className="primary" autoFocus onClick={() => game.setPaused(false)}>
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
      <p className="lede">{ending.text}</p>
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
