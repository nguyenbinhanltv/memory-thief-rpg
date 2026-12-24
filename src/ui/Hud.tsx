import { useState } from "react";
import type { Game } from "../game/Game";
import type { UiState } from "../game/UiBridge";
import { AllegianceBadge, DialogueBox } from "./DialogueBox";
import { TimeRing, useExtractWindow } from "./ExtractRing";
import { Anchor, Blade, QuietMemories, SkillMemories } from "./MemoryDeck";
import { press } from "./press";
import { TouchControls } from "./TouchControls";
import { useMedia } from "./useMedia";

interface HudProps {
  game: Game;
  state: UiState;
  touch: boolean;
  /** Behind the purge dialog. */
  hidden: boolean;
}

export function PlayHud({ game, state, touch, hidden }: HudProps) {
  const short = useMedia("(max-height: 560px)");
  const [anchoring, setAnchoring] = useState(false);
  const { memory, line } = state;
  const talking = line?.mode === "talk";
  // Thumbs need the lower corners, and a low screen has no room above the deck.
  const compact = touch || short;
  const deck = {
    game,
    memory,
    anchoring: anchoring && !hidden,
    onAnchor: (id: string) => {
      game.togglePin(id);
      setAnchoring(false);
    },
  };
  const anchor = <Anchor {...deck} onToggle={() => setAnchoring((on) => !on)} />;

  return (
    <div className="hud" inert={hidden} data-dim={hidden || undefined} data-compact={compact || undefined}>
      <div className="corner">
        {/* A conversation needs the room, and says who speaks by itself. */}
        {!(compact && talking) && <StatusPanel state={state} />}
        {compact && !talking && (
          <div className="quiet">
            <QuietMemories {...deck} />
            {anchor}
          </div>
        )}
      </div>
      <div className="headline">
        <FoeName foe={state.foe} />
        {/* Not both at once over the fight: what the Mentor says waits for the short word to go. */}
        {compact && line && !talking && !state.toast && <DialogueBox game={game} line={line} />}
        {state.toast && <Toast key={state.toast.key} text={state.toast.text} />}
      </div>
      <TopBar game={game} />
      {state.parryCue !== null && !state.extract && <ParryCue key={state.parryCue} />}
      {state.extract && <ExtractPrompt key={state.extract.key} game={game} extract={state.extract} />}
      <div className="lower">
        {state.canTalk && !line && !touch && (
          <p className="talk-prompt">
            <kbd>E</kbd> Talk to {state.speaker}
          </p>
        )}
        {line && (talking || !compact) && <DialogueBox game={game} line={line} />}
        {!talking && (
          <section className="deck" aria-label="Your memories">
            {!compact && (
              <div className="deck-group">
                <h2>Quiet memories</h2>
                <QuietMemories {...deck} />
              </div>
            )}
            <div className="deck-group">
              {!compact && <h2>Skill memories</h2>}
              <SkillMemories {...deck} />
            </div>
            {!compact && (
              <div className="deck-side">
                {anchor}
                <Blade game={game} blade={state.blade} />
              </div>
            )}
          </section>
        )}
      </div>
      {touch && !talking && <TouchControls game={game} state={state} />}
    </div>
  );
}

function StatusPanel({ state }: { state: UiState }) {
  const { npc, speaker, objective, memory } = state;
  const lives = [...memory.active, ...memory.passive].filter((card) => card && card.decay !== "Voided").length;
  return (
    <div className="status">
      <p className="objective">{objective}</p>
      <p className="lives" data-few={lives < 3 || undefined}>
        {lives === 0 ? "Nothing left to burn" : `${lives} ${lives === 1 ? "memory" : "memories"} left to burn`}
      </p>
      <p className="mentor">
        {speaker} <AllegianceBadge value={npc.allegiance} />
      </p>
      <p className="support">
        {npc.defeated
          ? "He has fallen."
          : npc.buff
            ? "He helps you: hit 20% harder, take 20% less."
            : npc.allegiance === "Stranger"
              ? "He no longer helps you. He is looking at your sword."
              : "He no longer helps you."}
      </p>
    </div>
  );
}

/** The boss has no health bar either: its name is unwritten letter by letter. */
function FoeName({ foe }: { foe: UiState["foe"] }) {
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

function TopBar({ game }: { game: Game }) {
  return (
    <nav className="topbar" aria-label="Menu">
      <button type="button" {...press(() => game.press("log"))}>
        Memory log <kbd>L</kbd>
      </button>
      <button type="button" {...press(() => game.press("pause"))}>
        Pause <kbd>Esc</kbd>
      </button>
    </nav>
  );
}

function ParryCue() {
  return (
    <p className="cue parry-cue" role="status">
      <kbd>K</kbd> Parry!
    </p>
  );
}

function ExtractPrompt({ game, extract }: { game: Game; extract: NonNullable<UiState["extract"]> }) {
  const ref = useExtractWindow<HTMLDivElement>(game);
  return (
    <div className="cue extract" role="status" ref={ref} data-empty={!extract.available || undefined}>
      <TimeRing />
      <kbd>E</kbd>
      <p>{extract.available ? `Steal ${extract.move}` : "Nothing left to steal"}</p>
    </div>
  );
}

function Toast({ text }: { text: string }) {
  return (
    <p className="toast" role="status">
      {text}
    </p>
  );
}
