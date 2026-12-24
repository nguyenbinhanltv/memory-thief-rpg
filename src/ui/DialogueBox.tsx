import { useEffect, useRef } from "react";
import type { Game } from "../game/Game";
import type { SpokenLine } from "../game/narrative/NPCSystem";
import { ALLEGIANCE_LABEL } from "../game/types";
import type { Allegiance } from "../game/types";

export function AllegianceBadge({ value }: { value: Allegiance }) {
  return (
    <span className="badge" data-allegiance={value}>
      {ALLEGIANCE_LABEL[value]}
    </span>
  );
}

export function DialogueBox({ game, line }: { game: Game; line: SpokenLine }) {
  const answers = useRef<HTMLUListElement>(null);
  useEffect(() => answers.current?.querySelector("button")?.focus({ preventScroll: true }), [line.id]);

  const step = (event: React.KeyboardEvent) => {
    const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const buttons = [...answers.current!.querySelectorAll("button")];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + by + buttons.length) % buttons.length]?.focus();
  };

  return (
    <section className="dialogue" data-mode={line.mode} data-allegiance={line.allegiance} aria-live="polite" key={line.id}>
      <header>
        <h2>{line.speaker}</h2>
        <AllegianceBadge value={line.allegiance} />
      </header>
      <p id="spoken">{line.text}</p>
      {line.choices.length > 0 && (
        <ul ref={answers} onKeyDown={step} aria-labelledby="spoken">
          {line.choices.map((choice, i) => (
            <li key={choice.id}>
              <button type="button" onClick={() => game.choose(choice.id)}>
                <kbd>{i + 1}</kbd>
                {choice.label}
                {line.choices.length > 1 && i === line.choices.length - 1 && <kbd className="also">E</kbd>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
