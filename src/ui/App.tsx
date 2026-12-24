import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Game } from "../game/Game";
import { createDebugApi } from "../game/snapshot";
import { PlayHud } from "./Hud";
import { EndingScreen, LoadingScreen, PauseMenu, Problem, RotateScreen, TitleScreen } from "./Screens";
import { MemoryLog } from "./MemoryLog";
import { PerfOverlay } from "./PerfOverlay";
import { PurgeModal } from "./PurgeModal";
import { useMedia } from "./useMedia";

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [broken, setBroken] = useState(false);
  const touch = useMedia("(pointer: coarse)");

  useEffect(() => {
    let created: Game;
    try {
      created = new Game(host.current!);
    } catch {
      return setBroken(true);
    }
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
    <main className="app" data-touch={touch || undefined}>
      <div className="viewport" ref={host} />
      {game && <Overlay game={game} touch={touch} />}
      {broken && <Problem text="This browser has no WebGL 2, or it is switched off. The game needs it to draw." />}
    </main>
  );
}

function Overlay({ game, touch }: { game: Game; touch: boolean }) {
  const state = useSyncExternalStore(game.ui.subscribe, game.ui.get);
  const { phase } = state;
  const upright = useMedia("(orientation: portrait) and (max-width: 700px)") && touch;
  const playing = phase === "playing" || phase === "paused";

  // The fight waits until the phone is turned.
  useEffect(() => {
    if (upright && phase === "playing") game.setPaused(true);
  }, [game, upright, phase]);

  if (upright) return <RotateScreen />;
  return (
    <>
      {(phase === "loading" || phase === "error") && <LoadingScreen state={state} />}
      {phase === "title" && <TitleScreen game={game} touch={touch} />}
      {(playing || phase === "purge") && <PlayHud game={game} state={state} touch={touch} hidden={phase === "purge"} />}
      {phase === "paused" && !state.logOpen && <PauseMenu game={game} touch={touch} />}
      {phase === "purge" && state.purge && <PurgeModal game={game} purge={state.purge} purges={state.memory.purges} />}
      {phase === "ended" && state.summary && <EndingScreen game={game} state={state} summary={state.summary} />}
      {state.logOpen && <MemoryLog game={game} memory={state.memory} />}
      {state.perfOpen && <PerfOverlay game={game} />}
    </>
  );
}
