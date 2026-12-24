import { t, tr } from "../i18n";
import { useEffect, useRef, useState } from "react";
import type { Game } from "../game/Game";
import type { MemoryState } from "../game/engine/MemoryEngine";
import type { UiState } from "../game/UiBridge";
import { recall } from "../game/narrative/recall";
import { DECAY_LABEL, DOMAIN_LABEL } from "../game/types";
import { AnchorIcon, Cracks, Glyph } from "./Glyph";

interface PurgeProps {
  game: Game;
  purge: NonNullable<UiState["purge"]>;
  memory: MemoryState;
  swallowed: readonly string[];
  touch: boolean;
}

/** The game over that is not one: choose what to forget. The simulation is stopped behind it. */
export function PurgeModal({ game, purge, memory, swallowed, touch }: PurgeProps) {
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

  // The courtyard behind the dialog shows what would be gone.
  useEffect(() => game.imagine(chosen), [game, chosen]);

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
          <h1 id="purge-title">{t("Đốt một ký ức để sống")}</h1>
          <p>
            {tr`Ngươi gục trước ${purge.cause}.`} {memory.purges > 0 ? tr`Đã đốt ${memory.purges} lần.` : t("Đây là lần đầu.")}
          </p>
        </header>

        <fieldset>
          <legend>{t("Chọn ký ức")}</legend>
          {purge.options.map(({ card }) => {
            const slot = memory.active.findIndex((c) => c?.id === card.id);
            const held = swallowed.includes(card.id);
            const fades = preview.weakened.find((w) => w.id === card.id);
            const status = card.pinned
              ? "Đang neo"
              : held
                ? "Bị nuốt"
                : fades
                  ? tr`→ ${DECAY_LABEL[fades.to]}`
                  : card.decay !== "Intact"
                    ? DECAY_LABEL[card.decay]
                    : card.origin === "stolen"
                      ? "Đoạt được"
                      : "";
            return (
            <label
              key={card.id}
              className="card"
              data-domain={card.domain}
              data-decay={card.decay}
              data-pinned={card.pinned || undefined}
              data-held={held || undefined}
              data-stolen={card.origin === "stolen" || undefined}
              data-fading={fades !== undefined || undefined}
            >
              <input
                type="radio"
                name="memory"
                value={card.id}
                checked={chosen === card.id}
                disabled={card.pinned}
                autoFocus={chosen === card.id}
                onChange={() => setChosen(card.id)}
              />
              {slot >= 0 && <kbd>{slot + 1}</kbd>}
              <span className="domain">{t(DOMAIN_LABEL[card.domain])}</span>
              <Glyph id={card.id} />
              <span className="card-name">{t(card.name)}</span>
              <span className="decay">{t(status)}</span>
              {card.decay === "Fractured" && <Cracks />}
              {card.pinned && (
                <span className="pin" aria-hidden="true">
                  <AnchorIcon />
                </span>
              )}
            </label>
            );
          })}
        </fieldset>

        <section className="price" aria-live="polite">
          <blockquote>{t(recall(preview.card))}</blockquote>
          <dl>
            <div>
              <dt>{t("Thân kiếm và cảnh vật")}</dt>
              {preview.body.map((text) => (
                <dd key={text}>{t(text)}</dd>
              ))}
            </div>
            <div>
              <dt>{t(game.npc.speaker)}</dt>
              {preview.mentor.map((text) => (
                <dd key={text}>{t(text)}</dd>
              ))}
            </div>
            <div>
              <dt>{tr`Phai theo, vì cùng là ký ức ${DOMAIN_LABEL[preview.card.domain]}`}</dt>
              {preview.weakened.map((w) => (
                <dd key={w.id}>{tr`${w.name}: “${w.text}”`}</dd>
              ))}
              {preview.weakened.length === 0 && <dd>{t("Không ký ức nào khác.")}</dd>}
            </div>
          </dl>
          <button type="submit" className="primary" disabled={!armed}>
            {tr`Đốt “${preview.card.name}”`}
          </button>
          {memory.purges > 0 && memory.byHand === 0 ? (
            <p className="tip">{t(touch ? "Lần sau khỏi đợi gục: bấm Tự đốt rồi chạm một ký ức, đòn cuối của nó mạnh gấp ba." : "Lần sau khỏi đợi gục: giữ F rồi bấm số, tự tay đốt thì đòn cuối mạnh gấp ba.")}</p>
          ) : (
            memory.anchors > 0 && <p className="tip">{t("Ngươi còn Neo Thế Giới. Đặt nó trong màn tạm dừng (Esc) để giữ một ký ức qua lần đốt sau.")}</p>
          )}
        </section>
      </form>
    </dialog>
  );
}
