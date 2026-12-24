import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { Game } from "../game/Game";
import type { Command } from "../game/engine/Input";
import type { UiState } from "../game/UiBridge";
import { TimeRing, useExtractWindow } from "./ExtractRing";
import { press } from "./press";

const ICONS: Record<string, ReactNode> = {
  strike: <path d="M5 19C11 16 17 10 19.5 4" strokeWidth="3" />,
  parry: <path d="M5 5l14 14M19 5L5 19" />,
  dodge: <path d="M5 6l6 6-6 6M13 6l6 6-6 6" />,
  steal: <path d="M12.5 12.5c-1-1.5 1-3 2.5-1.5s.5 5-3 5-6.5-3.5-5-7.5S14 2.5 17.5 5.5s4 9 1 13" />,
  talk: <path d="M4 6h16v10h-8l-4 4v-4H4z" />,
  blade: <path d="M6 20l3-3M7 14l3 3M9.5 15.5L20 4v3.5L11 17" />,
};

interface PadProps {
  game: Game;
  name: string;
  label: string;
  command: Command;
  lit?: boolean;
  children?: ReactNode;
}

function Pad({ game, name, label, command, lit, children }: PadProps) {
  return (
    <button type="button" className={`pad ${name}`} data-lit={lit || undefined} {...press(() => game.press(command))}>
      {children}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {ICONS[name]}
      </svg>
      {label}
    </button>
  );
}

/** The stick under the left thumb and the buttons under the right one. The camera is the bare right half. */
export function TouchControls({ game, state }: { game: Game; state: UiState }) {
  const stick = useRef<HTMLDivElement>(null);
  const pads = useExtractWindow<HTMLDivElement>(game);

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

  return (
    <>
      <div className="stick" ref={stick} aria-hidden="true">
        <i />
        <span>Walk</span>
      </div>
      <div className="pads" ref={pads}>
        {state.blade.count > 1 && <Pad game={game} name="blade" label="Blade" command="blade" />}
        {state.extract?.available ? (
          <Pad game={game} name="steal" label="Steal" command="extract" lit>
            <TimeRing />
          </Pad>
        ) : (
          state.canTalk && <Pad game={game} name="talk" label="Talk" command="extract" lit />
        )}
        <Pad game={game} name="dodge" label="Dodge" command="dodge" />
        <Pad game={game} name="parry" label="Parry" command="parry" lit={state.parryCue !== null && !state.extract} />
        <Pad game={game} name="strike" label="Strike" command="attack" />
      </div>
    </>
  );
}
