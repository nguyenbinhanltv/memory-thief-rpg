import { useState } from "react";
import type { Game } from "../game/Game";
import { formatTime } from "../game/engine/MemoryEngine";
import { ENDINGS } from "../game/narrative/endings";
import type { RunSummary } from "../game/narrative/endings";
import { DECAY_LABEL } from "../game/types";
import { framed, leaveFrame } from "../game/frame";
import type { UiState } from "../game/UiBridge";
import { AllegianceBadge } from "./DialogueBox";
import { Glyph } from "./Glyph";
import { downloadLog } from "./MemoryLog";

const KEYS: [string[], string][] = [
  [["W", "A", "S", "D"], "Move"],
  [["J"], "Strike (or left mouse)"],
  [["K"], "Parry (or right mouse)"],
  [["E"], "Steal a move after a parry. Talk"],
  [["Space"], "Dodge"],
  [["1", "5"], "Use a skill memory"],
  [["Q"], "Change blade"],
  [["←", "→"], "Turn the camera (or middle mouse)"],
];

const THUMBS: [string, string][] = [
  ["Left side", "Drag to walk"],
  ["Right side", "Drag to look, pinch to zoom"],
  ["Buttons", "Strike, parry, dodge. Parry, then steal the move"],
  ["Memories", "Tap one to use its skill"],
];

function Controls({ touch }: { touch: boolean }) {
  if (touch) {
    return (
      <dl className="controls">
        {THUMBS.map(([where, label]) => (
          <div key={where}>
            <dt>{where}</dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className="controls">
      {KEYS.map(([keys, label]) => (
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

export function Problem({ text }: { text: string }) {
  return (
    <div className="screen loading">
      <h1>The courtyard did not open</h1>
      <p>{text}</p>
      <button type="button" className="primary" onClick={() => location.reload()}>
        Try again
      </button>
    </div>
  );
}

export function LoadingScreen({ state }: { state: UiState }) {
  if (state.phase === "error") return <Problem text={state.error ?? ""} />;
  return (
    <div className="screen loading">
      <p role="status">Grinding ink... {Math.round(state.progress * 100)}%</p>
    </div>
  );
}

export function RotateScreen() {
  return (
    <div className="screen loading rotate">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="21" y="8" width="22" height="40" rx="4" />
        <path d="M50 30c4 12-4 24-18 26M37 51l-6 5 6 5" />
      </svg>
      <h1>Turn your phone sideways</h1>
      <p>Memory Thief needs both of your thumbs.</p>
    </div>
  );
}

export function TitleScreen({ game, touch }: { game: Game; touch: boolean }) {
  return (
    <div className="screen title">
      <h1>
        <span>Memory</span> <span>Thief</span>
      </h1>
      <p className="lede">
        You have no health bar. When a blow would kill you, you burn one of your memories to live. What you burn is gone: a skill, a
        colour, a friend.
      </p>
      <button type="button" className="primary" autoFocus onClick={() => game.start()}>
        Play
      </button>
      <Controls touch={touch} />
      <p className="small">
        <a href="./licenses.txt" target="_blank" rel="noopener">
          Third-party licences
        </a>
        {framed && !touch && <span>Esc leaves the game</span>}
      </p>
    </div>
  );
}

export function PauseMenu({ game, touch }: { game: Game; touch: boolean }) {
  return (
    <div className="screen pause" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <h1 id="pause-title">Paused</h1>
      <Controls touch={touch} />
      <div className="actions">
        <button type="button" className="primary" autoFocus onClick={() => game.setPaused(false)}>
          Continue
        </button>
        <button type="button" onClick={() => game.restart()}>
          Start over
        </button>
        {framed && (
          <button type="button" onClick={leaveFrame}>
            Leave the game {!touch && <kbd>Esc</kbd>}
          </button>
        )}
      </div>
    </div>
  );
}

export function EndingScreen({ game, state, summary }: { game: Game; state: UiState; summary: RunSummary }) {
  const ending = ENDINGS[summary.ending];
  const [saved, setSaved] = useState(false);
  const cards = [...state.memory.active, ...state.memory.passive].filter((card) => card !== null);
  return (
    <div className="screen ending" data-ending={summary.ending}>
      <h1>{ending.title}</h1>
      <p className="subtitle">
        {ending.subtitle}
        {summary.survived ? "" : " You fell with nothing left to burn."}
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
        Time {formatTime(summary.time)}. Memories burned: {state.memory.purges}. {state.speaker}: <AllegianceBadge value={summary.mentor} />
        {summary.mentorDefeated ? ", fallen" : ""}
      </p>
      <div className="actions">
        <button type="button" className="primary" autoFocus onClick={() => game.restart()}>
          Play again
        </button>
        <button
          type="button"
          onClick={() => {
            downloadLog(game);
            setSaved(true);
          }}
        >
          {saved ? "Memory log saved" : "Save the memory log"}
        </button>
      </div>
    </div>
  );
}
