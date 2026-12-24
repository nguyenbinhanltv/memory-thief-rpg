import { t } from "../i18n";
import { useEffect, useRef } from "react";
import type { Game } from "../game/Game";
import type { SpokenLine } from "../game/narrative/NPCSystem";
import { ALLEGIANCE_LABEL } from "../game/types";
import type { Allegiance } from "../game/types";

export function AllegianceBadge({ value }: { value: Allegiance }) {
  return (
    <span className="badge" data-allegiance={value}>
      {t(ALLEGIANCE_LABEL[value])}
    </span>
  );
}

export function DialogueBox({ game, line, covered }: { game: Game; line: SpokenLine; covered: boolean }) {
  const answers = useRef<HTMLUListElement>(null);
  // Again when the log or the pause menu goes away: an inert HUD has dropped the focus.
  useEffect(() => {
    if (!covered) answers.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [line.id, covered]);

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
        <h2>{t(line.speaker)}</h2>
        <AllegianceBadge value={line.allegiance} />
      </header>
      <p id="spoken">{t(line.text)}</p>
      {line.choices.length > 0 && (
        <ul ref={answers} onKeyDown={step} aria-labelledby="spoken">
          {line.choices.map((choice, i) => (
            <li key={choice.id}>
              <button type="button" onClick={() => game.choose(choice.id)}>
                <kbd>{i + 1}</kbd>
                {t(choice.label)}
                {line.choices.length > 1 && i === line.choices.length - 1 && <kbd className="also">E</kbd>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
