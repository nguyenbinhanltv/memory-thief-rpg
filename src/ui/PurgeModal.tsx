import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import type { UiState } from "../game/UiBridge";
import { DECAY_LABEL, DOMAIN_LABEL } from "../game/types";
import { AnchorIcon, Cracks, Glyph } from "./Glyph";

interface PurgeProps {
  game: Game;
  purge: NonNullable<UiState["purge"]>;
  purges: number;
}

/** The game over that is not one: choose what to forget. The simulation is stopped behind it. */
export function PurgeModal({ game, purge, purges }: PurgeProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState(() => purge.options.find((o) => !o.card.pinned)!.card.id);
  const preview = purge.options.find((o) => o.card.id === chosen)!;

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  // A browser lets a page refuse to close a dialog once. After that it closes, and the run would hang.
  const stay = () => {
    if (dialog.current?.isConnected && !dialog.current.open) dialog.current.showModal();
  };

  return (
    <dialog className="purge" ref={dialog} onCancel={(event) => event.preventDefault()} onClose={stay} aria-labelledby="purge-title">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          game.confirmPurge(chosen);
        }}
      >
        <header>
          <h1 id="purge-title">Burn a memory to live</h1>
          <p>
            You fell to {purge.cause}. {purges > 0 ? `Memories burned so far: ${purges}.` : "Choose what to forget. It will not come back."}
          </p>
        </header>

        <fieldset>
          <legend>Choose a memory</legend>
          {purge.options.map(({ card }) => (
            <label key={card.id} className="card" data-domain={card.domain} data-decay={card.decay} data-pinned={card.pinned || undefined}>
              <input
                type="radio"
                name="memory"
                value={card.id}
                checked={chosen === card.id}
                disabled={card.pinned}
                autoFocus={chosen === card.id}
                onChange={() => setChosen(card.id)}
              />
              <span className="domain">{DOMAIN_LABEL[card.domain]}</span>
              <Glyph id={card.id} />
              <span className="card-name">{card.name}</span>
              <span className="decay">{card.pinned ? "Anchored" : card.decay !== "Intact" ? DECAY_LABEL[card.decay] : ""}</span>
              {card.decay === "Fractured" && <Cracks />}
              {card.pinned && (
                <span className="pin" aria-hidden="true">
                  <AnchorIcon />
                </span>
              )}
            </label>
          ))}
        </fieldset>

        <section className="price" aria-live="polite">
          <blockquote>{preview.card.text}</blockquote>
          <dl>
            <div>
              <dt>What you lose</dt>
              {preview.body.map((text) => (
                <dd key={text}>{text}</dd>
              ))}
            </div>
            <div>
              <dt>{game.npc.speaker}</dt>
              {preview.mentor.map((text) => (
                <dd key={text}>{text}</dd>
              ))}
            </div>
            <div>
              <dt>What grows weaker</dt>
              <dd>{preview.weakened.length ? `${preview.weakened.join(", ")}.` : "No other memory."}</dd>
            </div>
          </dl>
          <button type="submit" className="primary">
            Burn “{preview.card.name}”
          </button>
        </section>
      </form>
    </dialog>
  );
}
