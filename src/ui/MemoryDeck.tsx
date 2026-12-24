import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import type { MemoryCard, MemoryState } from "../game/engine/MemoryEngine";
import { skillHint } from "../game/combat/moves";
import { recall } from "../game/narrative/recall";
import type { UiState } from "../game/UiBridge";
import { DECAY_LABEL, DOMAIN_LABEL } from "../game/types";
import type { Allegiance } from "../game/types";
import { AnchorIcon, Cracks, Glyph } from "./Glyph";

interface DeckProps {
  game: Game;
  memory: MemoryState;
  blade: UiState["blade"];
  swallowed: UiState["swallowed"];
  allegiance: Allegiance;
}

export function MemoryDeck({ game, memory, blade, swallowed, allegiance }: DeckProps) {
  const active = useRef<HTMLOListElement>(null);

  // Cooldowns are continuous: write them straight to the DOM.
  useEffect(
    () =>
      game.ui.onHud(({ cooldowns, seconds, denied }) => {
        const slots = active.current?.children;
        if (!slots) return;
        cooldowns.forEach((left, i) => {
          const slot = slots[i] as HTMLElement | undefined;
          slot?.style.setProperty("--cool", left.toFixed(3));
          slot?.toggleAttribute("data-denied", denied === i);
          if (left > 0) slot?.setAttribute("data-cooling", String(seconds[i]));
          else slot?.removeAttribute("data-cooling");
        });
      }),
    [game],
  );

  return (
    <section className="deck" aria-label="Bộ ký ức">
      <div className="deck-group">
        <h2>Ký ức nền</h2>
        <ol>
          {memory.passive.map((card, i) => (
            <Slot key={i} card={card} small canPin={memory.anchors > 0} allegiance={allegiance} onPin={(id) => game.togglePin(id)} />
          ))}
        </ol>
      </div>
      <div className="deck-group">
        <h2>Ký ức đang mang</h2>
        <ol ref={active}>
          {memory.active.map((card, i) => (
            <Slot key={i} card={card} hotkey={i + 1} held={card !== null && swallowed.includes(card.id)} canPin={memory.anchors > 0} allegiance={allegiance} onPin={(id) => game.togglePin(id)} />
          ))}
        </ol>
      </div>
      <div className="deck-side">
        <p className="anchor-count" data-spent={memory.anchors === 0 || undefined}>
          <AnchorIcon />
          {memory.anchors > 0 ? "Còn 1 Neo Thế Giới" : "Neo đã dùng"}
        </p>
        <p className="blade">
          {blade.count > 1 && <kbd>Q</kbd>}
          {blade.name}
        </p>
      </div>
    </section>
  );
}

interface SlotProps {
  card: MemoryCard | null;
  hotkey?: number;
  small?: boolean;
  /** Swallowed by the boss: still yours, but out of reach. */
  held?: boolean;
  canPin: boolean;
  allegiance: Allegiance;
  onPin(id: string): void;
}

function Slot({ card, hotkey, small, held, canPin, allegiance, onPin }: SlotProps) {
  if (!card) {
    return (
      <li className="card" data-empty data-small={small || undefined}>
        {hotkey && <kbd>{hotkey}</kbd>}
        <span className="card-name">Ô trống: đoạt một đòn</span>
      </li>
    );
  }
  // A new card in the slot must not inherit the old one's burn.
  return <Filled key={card.id} card={card} hotkey={hotkey} small={small} held={held} canPin={canPin} allegiance={allegiance} onPin={onPin} />;
}

function Filled({ card, hotkey, small, held, canPin, allegiance, onPin }: SlotProps & { card: MemoryCard }) {
  const burned = card.decay === "Voided";
  // Only the moment of burning is animated. A deck that comes back after a talk stays cold.
  const [cold, setCold] = useState(burned);
  if (cold && !burned) setCold(false);
  const skill = card.skill ? skillHint(card.skill, allegiance) : null;
  return (
    <li
      className="card"
      data-burning={(burned && !cold) || undefined}
      data-domain={card.domain}
      data-decay={card.decay}
      data-pinned={card.pinned || undefined}
      data-stolen={card.origin === "stolen" || undefined}
      data-small={small || undefined}
      data-held={held || undefined}
      data-card={card.id}
      title={burned ? undefined : `${recall(card)}${skill ? `\n${skill}` : ""}`}
    >
      {hotkey && skill && !burned && <kbd>{hotkey}</kbd>}
      <span className="domain">{DOMAIN_LABEL[card.domain]}</span>
      <Glyph id={card.id} />
      <span className="card-name">{card.name}</span>
      <span className="decay">{held ? "Bị nuốt" : burned || card.decay !== "Intact" ? DECAY_LABEL[card.decay] : ""}</span>
      {card.decay === "Fractured" && <Cracks />}
      {!burned && (canPin || card.pinned) && (
        <button
          type="button"
          className="pin"
          aria-pressed={card.pinned}
          aria-label={card.pinned ? `Gỡ neo khỏi ${card.name}` : `Neo ${card.name}`}
          onClick={(event) => {
            onPin(card.id);
            // Give the keyboard back to the game.
            event.currentTarget.blur();
          }}
        >
          <AnchorIcon />
        </button>
      )}
    </li>
  );
}
