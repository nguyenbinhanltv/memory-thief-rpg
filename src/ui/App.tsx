import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Game } from "../game/Game";
import { createDebugApi } from "../game/snapshot";
import type { UiState } from "../game/UiBridge";
import { DialogueBox } from "./DialogueBox";
import { EndingScreen, LoadingScreen, PauseMenu, TitleScreen } from "./Screens";
import { ExtractPrompt, FoeName, ParryCue, StatusPanel, Toast, TopBar } from "./Hud";
import { MemoryDeck } from "./MemoryDeck";
import { MemoryLog } from "./MemoryLog";
import { PerfOverlay } from "./PerfOverlay";
import { PurgeModal } from "./PurgeModal";

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);

  useEffect(() => {
    const created = new Game(host.current!);
    const api = createDebugApi(created);
    window.__MEMORY_THIEF__ = api;
    setGame(created);
    void created.load();
    return () => {
      if (window.__MEMORY_THIEF__ === api) delete window.__MEMORY_THIEF__;
      created.dispose();
    };
  }, []);

  return (
    <main className="app">
      <div className="viewport" ref={host} />
      {game && <Overlay game={game} />}
    </main>
  );
}

function Overlay({ game }: { game: Game }) {
  const state = useSyncExternalStore(game.ui.subscribe, game.ui.get);
  const playing = state.phase === "playing" || state.phase === "paused";
  return (
    <>
      {(state.phase === "loading" || state.phase === "error") && <LoadingScreen state={state} />}
      {state.phase === "title" && <TitleScreen game={game} />}
      {(playing || state.phase === "purge") && <PlayHud game={game} state={state} hidden={state.phase === "purge" || (state.phase === "paused" && !state.logOpen)} covered={state.phase === "paused"} />}
      {state.phase === "paused" && !state.logOpen && <PauseMenu game={game} state={state} />}
      {state.phase === "purge" && state.purge && <PurgeModal game={game} purge={state.purge} purges={state.memory.purges} />}
      {state.phase === "ended" && state.summary && <EndingScreen game={game} state={state} summary={state.summary} />}
      {state.logOpen && <MemoryLog game={game} memory={state.memory} />}
      {state.perfOpen && <PerfOverlay game={game} />}
    </>
  );
}

interface PlayHudProps {
  game: Game;
  state: UiState;
  /** Faded out behind the purge dialog and the pause menu. */
  hidden: boolean;
  /** Out of reach, but still visible beside the log. */
  covered: boolean;
}

function PlayHud({ game, state, hidden, covered }: PlayHudProps) {
  return (
    <div className="hud" inert={hidden || covered} data-dim={hidden || undefined}>
      <StatusPanel state={state} />
      <FoeName foe={state.foe} />
      <TopBar game={game} />
      {state.parryCue !== null && !state.extract && <ParryCue key={state.parryCue} />}
      {state.extract && <ExtractPrompt key={state.extract.key} game={game} extract={state.extract} />}
      {state.toast && <Toast key={state.toast.key} text={state.toast.text} />}
      <div className="lower">
        {state.canTalk && state.line?.mode !== "talk" && (
          <p className="talk-prompt">
            <kbd>E</kbd> Nói chuyện với {state.speaker}
          </p>
        )}
        {state.line && <DialogueBox game={game} line={state.line} />}
        {state.line?.mode !== "talk" && <MemoryDeck game={game} memory={state.memory} blade={state.blade} swallowed={state.swallowed} />}
      </div>
    </div>
  );
}
