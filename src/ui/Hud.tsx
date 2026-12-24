import { useEffect, useRef } from "react";
import type { Game } from "../game/Game";
import type { UiState } from "../game/UiBridge";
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
          ? "He has fallen"
          : npc.buff
            ? `He helps you: you deal 20% more and take 20% less.${npc.hints ? " He calls out when to parry." : ""}`
            : npc.allegiance === "Stranger"
              ? "He no longer helps you. He is looking at your sword."
              : "He no longer helps you."}
      </p>
    </div>
  );
}

/** The boss has no health bar: its name is unwritten letter by letter. */
export function FoeName({ foe }: { foe: UiState["foe"] }) {
  if (!foe) return null;
  let index = -1;
  const total = foe.name.replaceAll(" ", "").length;
  return (
    <div className="foe" role="status" aria-label={`${foe.name}, ${foe.erased} of ${total} letters erased`}>
      <p className="foe-name" aria-hidden="true">
        {foe.name.split(" ").map((word, w) => (
          <span className="word" key={w}>
            {[...word].map((letter, l) => {
              index += 1;
              // Erased from the end, so the name reads shorter and shorter.
              return (
                <span key={l} data-erased={index >= total - foe.erased || undefined}>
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

export function TopBar({ game }: { game: Game }) {
  const act = (run: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    run();
  };
  return (
    <nav className="topbar" aria-label="Menu">
      <button type="button" onClick={act(() => game.toggleLog())}>
        Memory log <kbd>L</kbd>
      </button>
      <button type="button" onClick={act(() => game.togglePerf())}>
        Debug <kbd>`</kbd>
      </button>
      <button type="button" onClick={act(() => game.setPaused(true))}>
        Pause <kbd>Esc</kbd>
      </button>
    </nav>
  );
}

export function ParryCue() {
  return (
    <p className="cue parry-cue" role="status">
      <kbd>K</kbd> Parry!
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
      <p>{extract.available ? `Steal ${extract.move}` : "Nothing left to steal"}</p>
    </div>
  );
}

export function Toast({ text }: { text: string }) {
  return (
    <p className="toast" role="status">
      {text}
    </p>
  );
}
