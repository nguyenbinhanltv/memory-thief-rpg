import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { Game } from "../game/Game";
import { PLEA } from "../game/combat/moves";
import { t } from "../i18n";
import type { UiState } from "../game/UiBridge";
import { press } from "./press";

const ICONS: Record<string, ReactNode> = {
  strike: <path d="M5 19C11 16 17 10 19.5 4" strokeWidth="3" />,
  parry: <path d="M5 5l14 14M19 5L5 19" />,
  dodge: <path d="M5 6l6 6-6 6M13 6l6 6-6 6" />,
  steal: <path d="M12.5 12.5c-1-1.5 1-3 2.5-1.5s.5 5-3 5-6.5-3.5-5-7.5S14 2.5 17.5 5.5s4 9 1 13" />,
  talk: <path d="M4 6h16v10h-8l-4 4v-4H4z" />,
  blade: <path d="M6 20l3-3M7 14l3 3M9.5 15.5L20 4v3.5L11 17" />,
  burn: <path d="M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.4 1 2 1.6 2.2C10.3 8.6 10.6 5.6 12 3z" />,
};

interface PadProps {
  name: string;
  label: string;
  run(): void;
  lit?: boolean;
  pressed?: boolean;
  children?: ReactNode;
}

function Pad({ name, label, run, lit, pressed, children }: PadProps) {
  return (
    <button type="button" className={`pad ${name}`} data-lit={lit || undefined} aria-pressed={pressed} {...press(run)}>
      {children}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {ICONS[name]}
      </svg>
      {t(label)}
    </button>
  );
}

/** The stick under the left thumb and the buttons under the right one. The camera is the bare right half. */
export function TouchControls({ game, state }: { game: Game; state: UiState }) {
  const stick = useRef<HTMLDivElement>(null);
  const pads = useRef<HTMLDivElement>(null);
  const arming = state.arming !== null;

  // The canvas reads the thumb; this only draws it.
  useEffect(
    () =>
      game.ui.onStick((view) => {
        const { style, dataset } = stick.current!;
        if (view) dataset.held = "";
        else delete dataset.held;
        for (const [name, value] of Object.entries({ "--x": view?.x, "--y": view?.y, "--dx": view?.dx, "--dy": view?.dy })) {
          if (value === undefined) style.removeProperty(name);
          else style.setProperty(name, `${value.toFixed(1)}px`);
        }
      }),
    [game],
  );
  useEffect(
    () =>
      game.ui.onHud((frame) => {
        pads.current?.style.setProperty("--left", frame.extract.toFixed(3));
        pads.current?.toggleAttribute("data-deaf", game.ui.get().plea !== null && frame.extract > 1 - PLEA.deaf / PLEA.time);
      }),
    [game],
  );

  return (
    <>
      <div className="stick" ref={stick} aria-hidden="true">
        <i />
        <span>{t("Đi")}</span>
      </div>
      <div className="pads" ref={pads}>
        {state.blade.count > 1 && <Pad name="blade" label="Kiếm" run={() => game.command("blade")} />}
        <Pad name="burn" label="Tự đốt" run={() => game.holdBurn(!arming)} pressed={arming} />
        {state.plea ? (
          <Pad name="steal" label="Trao tên" run={() => game.command("extract")} lit />
        ) : state.extract?.available ? (
          <Pad name="steal" label={state.extract.act} run={() => game.command("extract")} lit>
            <svg className="ring" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="28" className="track" />
              <circle cx="32" cy="32" r="28" className="time" pathLength="1" />
            </svg>
          </Pad>
        ) : state.calling ? (
          <Pad name="talk" label="Thưa" run={() => game.command("extract")} lit />
        ) : state.canReturn ? (
          <Pad name="talk" label="Trả" run={() => game.command("extract")} lit />
        ) : (
          state.canTalk && <Pad name="talk" label="Nói" run={() => game.command("extract")} lit />
        )}
        <Pad name="dodge" label="Né" run={() => game.command("dodge")} />
        <Pad name="parry" label="Đỡ" run={() => game.command("parry")} lit={state.parryCue !== null && !state.extract} />
        <Pad name="strike" label="Chém" run={() => game.command("attack")} />
      </div>
    </>
  );
}

export function RotateScreen() {
  return (
    <div className="screen loading rotate">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="21" y="8" width="22" height="40" rx="4" />
        <path d="M50 30c4 12-4 24-18 26M37 51l-6 5 6 5" />
      </svg>
      <h1>{t("Xoay ngang điện thoại")}</h1>
      <p>{t("Kẻ Đánh Cắp Ký Ức cần cả hai ngón cái của ngươi.")}</p>
    </div>
  );
}
