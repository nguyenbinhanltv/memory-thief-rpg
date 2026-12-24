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
  // The dialog opens in the middle of a fight: a mashed click must not choose for the player.
  const [armed, setArmed] = useState(false);
  const preview = purge.options.find((o) => o.card.id === chosen)!;

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const timer = setTimeout(() => setArmed(true), 450);
    return () => {
      clearTimeout(timer);
      node.close();
    };
  }, []);

  // Browsers let a second Escape close any dialog. This one has no way out but through.
  const reopen = () => {
    const node = dialog.current;
    if (node?.isConnected && game.ui.get().phase === "purge") node.showModal();
  };

  return (
    <dialog
      className="purge"
      ref={dialog}
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => event.key === "Escape" && event.preventDefault()}
      onClose={reopen}
      aria-labelledby="purge-title"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (armed) game.confirmPurge(chosen);
        }}
      >
        <header>
          <h1 id="purge-title">Đốt một ký ức để sống</h1>
          <p>
            Ngươi gục trước {purge.cause}. {purges > 0 ? `Đã đốt ${purges} lần.` : "Đây là lần đầu."}
          </p>
        </header>

        <fieldset>
          <legend>Chọn ký ức</legend>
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
              <span className="decay">{card.pinned ? "Đang neo" : card.decay !== "Intact" ? DECAY_LABEL[card.decay] : ""}</span>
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
              <dt>Thân kiếm và cảnh vật</dt>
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
              <dt>Phai theo</dt>
              <dd>{preview.weakened.length ? preview.weakened.join(", ") : "Không ký ức nào khác."}</dd>
            </div>
          </dl>
          <button type="submit" className="primary" disabled={!armed}>
            Đốt “{preview.card.name}”
          </button>
        </section>
      </form>
    </dialog>
  );
}
