import { useEffect, useRef } from "react";
import type { Game } from "../game/Game";
import type { Command } from "../game/engine/Input";
import type { MemoryCard, MemoryState } from "../game/engine/MemoryEngine";
import { SKILLS } from "../game/combat/moves";
import type { UiState } from "../game/UiBridge";
import { DECAY_LABEL, DOMAIN_LABEL } from "../game/types";
import { AnchorIcon, Cracks, Glyph } from "./Glyph";
import { press } from "./press";

interface DeckProps {
  game: Game;
  memory: MemoryState;
  /** The next card touched takes the anchor. */
  anchoring: boolean;
  onAnchor(id: string): void;
}

export function QuietMemories({ memory, anchoring, onAnchor }: DeckProps) {
  return (
    <ol className="cards" data-quiet>
      {memory.passive.map((card, i) => (
        <Slot key={i} card={card} small act={card && anchoring ? { label: `Anchor ${card.name}`, run: () => onAnchor(card.id) } : null} />
      ))}
    </ol>
  );
}

export function SkillMemories({ game, memory, anchoring, onAnchor }: DeckProps) {
  const list = useRef<HTMLOListElement>(null);

  // Cooldowns are continuous: write them straight to the DOM.
  useEffect(
    () =>
      game.ui.onHud(({ cooldowns }) => {
        const slots = list.current?.children;
        if (!slots) return;
        cooldowns.forEach((left, i) => {
          const slot = slots[i] as HTMLElement | undefined;
          slot?.style.setProperty("--cool", left.toFixed(3));
          slot?.toggleAttribute("data-cooling", left > 0);
        });
      }),
    [game],
  );

  const act = (card: MemoryCard | null, i: number) => {
    if (!card) return null;
    if (anchoring) return { label: `Anchor ${card.name}`, run: () => onAnchor(card.id) };
    return card.skill ? { label: `Use ${SKILLS[card.skill].name}`, run: () => game.press(`slot${i}` as Command) } : null;
  };

  return (
    <ol className="cards" ref={list}>
      {memory.active.map((card, i) => (
        <Slot key={i} card={card} hotkey={i + 1} act={act(card, i)} />
      ))}
    </ol>
  );
}

/** Spend the one anchor: press it, then the memory it should protect. */
export function Anchor({ game, memory, anchoring, onToggle }: DeckProps & { onToggle(): void }) {
  const pinned = [...memory.active, ...memory.passive].find((card) => card?.pinned);
  if (pinned) {
    return (
      <button type="button" className="anchor" aria-pressed="true" title="Take it back" {...press(() => game.togglePin(pinned.id))}>
        <AnchorIcon />
        <span>{pinned.name} is safe</span>
      </button>
    );
  }
  if (memory.anchors === 0) {
    return (
      <p className="anchor" data-spent>
        <AnchorIcon />
        <span>Anchor used</span>
      </p>
    );
  }
  return (
    <button type="button" className="anchor" aria-pressed={anchoring} {...press(onToggle)}>
      <AnchorIcon />
      <span>{anchoring ? "Choose a memory" : "Protect one memory"}</span>
    </button>
  );
}

export function Blade({ game, blade }: { game: Game; blade: UiState["blade"] }) {
  if (blade.count < 2) return <p className="blade">{blade.name}</p>;
  return (
    <button type="button" className="blade" title="Change blade" {...press(() => game.press("blade"))}>
      <kbd>Q</kbd>
      {blade.name}
    </button>
  );
}

interface SlotProps {
  card: MemoryCard | null;
  hotkey?: number;
  small?: boolean;
  act: { label: string; run(): void } | null;
}

function Slot({ card, hotkey, small, act }: SlotProps) {
  if (!card) {
    return (
      <li className="card" data-empty data-small={small || undefined}>
        {hotkey && <kbd>{hotkey}</kbd>}
        <span className="card-name">Empty: steal a move</span>
      </li>
    );
  }
  const burned = card.decay === "Voided";
  const skill = card.skill ? SKILLS[card.skill] : null;
  return (
    <li
      // A new card in the slot must not inherit the old one's burn animation.
      key={card.id}
      className="card"
      data-domain={card.domain}
      data-decay={card.decay}
      data-pinned={card.pinned || undefined}
      data-stolen={card.origin === "stolen" || undefined}
      data-small={small || undefined}
      data-card={card.id}
      title={`${card.text}${skill && !burned ? `\n${skill.hint}` : ""}`}
    >
      {hotkey && skill && !burned && <kbd>{hotkey}</kbd>}
      <span className="domain">{DOMAIN_LABEL[card.domain]}</span>
      <Glyph id={card.id} />
      <span className="card-name">{card.name}</span>
      <span className="decay">{burned || card.decay !== "Intact" ? DECAY_LABEL[card.decay] : ""}</span>
      {card.decay === "Fractured" && <Cracks />}
      {card.pinned && (
        <span className="pin" aria-hidden="true">
          <AnchorIcon />
        </span>
      )}
      {act && !burned && <button type="button" className="card-act" aria-label={act.label} {...press(act.run)} />}
    </li>
  );
}
