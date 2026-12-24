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
  return (
    <section className="dialogue" data-mode={line.mode} data-allegiance={line.allegiance} aria-live="polite" key={line.id}>
      <header>
        <h2>{line.speaker}</h2>
        <AllegianceBadge value={line.allegiance} />
      </header>
      <p>{line.text}</p>
      {line.choices.length > 0 && (
        <ul>
          {line.choices.map((choice, i) => (
            <li key={choice.id}>
              <button type="button" onClick={() => game.choose(choice.id)}>
                <kbd>{i + 1}</kbd>
                {choice.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
