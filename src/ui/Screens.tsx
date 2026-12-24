import { language, speakIn, t, tr } from "../i18n";
import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import { skillHint } from "../game/combat/moves";
import { formatTime, stateLabel } from "../game/engine/MemoryEngine";
import type { MemoryCard } from "../game/engine/MemoryEngine";
import { ENDINGS } from "../game/narrative/endings";
import type { EndingId, RunSummary } from "../game/narrative/endings";
import { recall } from "../game/narrative/recall";
import { lastEnding, seenEndings } from "../game/narrative/seenEndings";
import type { UiState } from "../game/UiBridge";
import { AllegianceBadge } from "./DialogueBox";
import { framed, leaveFrame } from "../game/frame";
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

/** What the parts of a touch screen do. */
const THUMBS: [string, string][] = [
  ["Bên trái", "Kéo để đi"],
  ["Bên phải", "Kéo để nhìn quanh, chụm để phóng"],
  ["Nút", "Chém, đỡ, né. Đỡ xong thì đoạt đòn"],
  ["Ký ức", "Chạm để ra đòn. Bấm “Tự đốt” trước thì đòn mạnh gấp ba"],
];

function Controls({ touch }: { touch: boolean }) {
  if (touch) {
    return (
      <dl className="controls">
        {THUMBS.map(([where, what]) => (
          <div key={where}>
            <dt>{t(where)}</dt>
            <dd>{t(what)}</dd>
          </div>
        ))}
      </dl>
    );
  }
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
          <dd>{t(label)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LoadingScreen({ progress }: { progress: number }) {
  return (
    <div className="screen loading">
      <p role="status">{tr`Đang mài mực... ${Math.round(progress * 100)} %`}</p>
    </div>
  );
}

export function FailureScreen({ message }: { message: string }) {
  return (
    <div className="screen loading" role="alert">
      <h1>{t("Không mở được sân đấu")}</h1>
      <p>{t(message)}</p>
      <button type="button" className="primary" onClick={() => location.reload()}>
        {t("Tải lại")}
      </button>
    </div>
  );
}

/** The endings this browser has reached. The others stay unnamed. */
function EndingsSeen({ latest }: { latest?: EndingId }) {
  const seen = seenEndings();
  if (!seen.length) return null;
  return (
    <section className="seen" aria-label={t("Kết cục đã thấy")}>
      <h2>
        {tr`Kết cục đã thấy: ${seen.length} trên ${Object.keys(ENDINGS).length}`}
      </h2>
      <ul>
        {(Object.keys(ENDINGS) as EndingId[]).map((id) => (
          <li key={id} data-seen={seen.includes(id) || undefined} data-latest={id === latest || undefined}>
            {t(seen.includes(id) ? ENDINGS[id].title : "Chưa thấy")}
          </li>
        ))}
      </ul>
    </section>
  );
}

function LanguageSwitch() {
  return (
    <div className="languages" role="group" aria-label={t("Ngôn ngữ")}>
      {([["en", "English"], ["vi", "Tiếng Việt"]] as const).map(([id, name]) => (
        <button type="button" key={id} lang={id} aria-pressed={language === id} onClick={() => language !== id && speakIn(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export function TitleScreen({ game, touch }: { game: Game; touch: boolean }) {
  return (
    <div className="screen title" data-blank={lastEnding() === "no-self" || undefined}>
      <h1>
        <span>{t("Kẻ Đánh Cắp")}</span>
        <span>{t("Ký Ức")}</span>
      </h1>
      <p className="lede">{t("Ngươi không có máu để đổ. Mỗi lần gục xuống, hãy đốt một ký ức để đứng dậy, rồi xem ai còn nhận ra mình.")}</p>
      <button type="button" className="primary" autoFocus onClick={() => game.start()}>
        {t("Bước vào sân")}
      </button>
      <Controls touch={touch} />
      <EndingsSeen />
      <div className="small">
        <LanguageSwitch />
        <a href="./licenses.txt" target="_blank" rel="noopener">
          {t("Giấy phép")}
        </a>
        {framed && !touch && <span>{t("Esc để rời game")}</span>}
      </div>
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
      <h2 id="carried-title">{t("Ký ức ngươi mang")}</h2>
      <p>
        {anchors > 0
          ? t("Neo Thế Giới giữ một ký ức qua đúng một lần đốt. Ngươi chỉ có một.")
          : rows.some((row) => row.card.pinned)
            ? t("Neo đang giữ một ký ức. Gỡ ra thì đặt lại được chỗ khác.")
            : t("Neo Thế Giới đã tan. Ngươi chỉ có một.")}
      </p>
      <ul>
        {rows.map(({ card, key }) => {
          const burned = card.decay === "Voided";
          const held = state.swallowed.includes(card.id);
          return (
            <li key={card.id} data-decay={card.decay} data-given={card.given} data-pinned={card.pinned || undefined}>
              {key ? <kbd>{key}</kbd> : <span className="dot" aria-hidden="true" />}
              <Glyph id={card.id} />
              <div>
                <strong>{t(card.name)}</strong> <small>{t(held ? "Bị nuốt" : stateLabel(card))}</small>
                <p>{t(card.skill && !burned ? skillHint(card.skill, state.npc.allegiance) : recall(card))}</p>
                {card.skill && !burned && (card.origin === "stolen" || card.decay !== "Intact") && <p className="words">{t(recall(card))}</p>}
              </div>
              {!burned && (anchors > 0 || card.pinned) && (
                <button type="button" aria-pressed={card.pinned} onClick={() => game.togglePin(card.id)}>
                  {t(card.pinned ? "Gỡ neo" : "Neo lại")}
                  <span className="sr-only"> {t(card.name)}</span>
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
      <span>{t("Âm lượng")}</span>
      <input type="range" min={0} max={100} step={5} value={percent} onChange={(e) => game.setVolume(Number(e.target.value) / 100)} />
      <output>{percent} %</output>
    </label>
  );
}

export function PauseMenu({ game, state, touch }: { game: Game; state: UiState; touch: boolean }) {
  // Focus without scrolling: in a low window the heading would be gone before anybody has read it.
  const resume = useRef<HTMLButtonElement>(null);
  useEffect(() => resume.current?.focus({ preventScroll: true }), []);
  return (
    <div className="screen pause" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <h1 id="pause-title">{t("Tạm dừng")}</h1>
      <div className="pause-body">
        <CarriedMemories game={game} state={state} />
        <div>
          <Volume game={game} sound={state.sound} />
          <Controls touch={touch} />
        </div>
      </div>
      <div className="actions">
        <button type="button" className="primary" ref={resume} onClick={() => game.setPaused(false)}>
          {t("Tiếp tục")}
        </button>
        <button type="button" onClick={() => game.restart()}>
          {t("Chơi lại từ đầu")}
        </button>
        {framed && (
          <button type="button" onClick={leaveFrame}>
            {t("Rời game")} {!touch && <kbd>Esc</kbd>}
          </button>
        )}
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
        {t(ending.title)}
      </h1>
      <p className="subtitle">
        {t(ending.subtitle)}
        {summary.survived ? "" : t(". Ngươi gục xuống khi không còn gì để đốt.")}
      </p>
      <p className="lede">{t(summary.text)}</p>
      <ul className="remains">
        {cards.map((card) => (
          <li key={card.id} data-decay={card.decay} data-given={card.given}>
            <Glyph id={card.id} />
            <span>{t(card.name)}</span>
            <small>{t(stateLabel(card))}</small>
          </li>
        ))}
      </ul>
      <p className="facts">
        {tr`Thời gian ${formatTime(summary.time)}, đốt ${state.memory.purges} lần. ${state.speaker}:`} <AllegianceBadge value={summary.mentor} />
        {summary.mentorDefeated ? t(" đã ngã xuống") : ""}
        {/* Nobody is left to carry it on the page of Vô Ngã. */}
        {summary.named && summary.ending !== "no-self" && <>. {t("Tên ngươi: Vãn Quy")}</>}
      </p>
      {state.firstTime && <p className="first-time">{t("Lần đầu ngươi đi tới kết cục này.")}</p>}
      <EndingsSeen latest={summary.ending} />
      <div className="actions">
        <button type="button" className="primary" onClick={() => game.restart()}>
          {t("Chơi lại")}
        </button>
        <button
          type="button"
          onClick={() => {
            downloadLog(game);
            setSaved(true);
          }}
        >
          {t(saved ? "Đã tải sổ ký ức" : "Tải sổ ký ức")}
        </button>
      </div>
    </div>
  );
}
