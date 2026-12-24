import { t, tr } from "../i18n";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Game } from "../game/Game";
import { createDebugApi } from "../game/snapshot";
import type { UiState } from "../game/UiBridge";
import { DialogueBox } from "./DialogueBox";
import { EndingScreen, FailureScreen, LoadingScreen, PauseMenu, TitleScreen } from "./Screens";
import { RotateScreen, TouchControls } from "./TouchControls";
import { useMedia } from "./useMedia";
import { BurnPrices, ExtractPrompt, FoeName, ParryCue, PleaPrompt, StatusPanel, Toast, TopBar } from "./Hud";
import { MemoryDeck } from "./MemoryDeck";
import { MemoryLog } from "./MemoryLog";
import { PerfOverlay } from "./PerfOverlay";
import { PurgeModal } from "./PurgeModal";

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const touch = useMedia("(pointer: coarse)");

  useEffect(() => {
    let created: Game;
    try {
      created = new Game(host.current!);
    } catch (error) {
      console.error(error);
      setFailure("Trình duyệt này không mở được WebGL 2. Hãy bật tăng tốc phần cứng hoặc thử trình duyệt khác.");
      return;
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
      {failure && <FailureScreen message={failure} />}
    </main>
  );
}

function Overlay({ game, touch }: { game: Game; touch: boolean }) {
  const state = useSyncExternalStore(game.ui.subscribe, game.ui.get);
  const playing = state.phase === "playing" || state.phase === "paused";
  // The fight waits until the phone is turned.
  const upright = useMedia("(orientation: portrait) and (max-width: 700px)") && touch;
  useEffect(() => {
    if (upright && state.phase === "playing") game.setPaused(true);
  }, [game, upright, state.phase]);

  if (upright) return <RotateScreen />;
  return (
    <>
      {state.phase === "loading" && <LoadingScreen progress={state.progress} />}
      {state.phase === "error" && <FailureScreen message={state.error ?? "Lỗi không rõ"} />}
      {state.phase === "title" && <TitleScreen game={game} touch={touch} />}
      {(playing || state.phase === "purge") && <PlayHud game={game} state={state} touch={touch} hidden={state.phase === "purge" || (state.phase === "paused" && !state.logOpen)} covered={state.phase === "paused"} />}
      {state.phase === "paused" && !state.logOpen && <PauseMenu game={game} state={state} touch={touch} />}
      {/* Outside the HUD: a word about a lost picture has to be seen while the HUD is dimmed, and above the menu. */}
      {(playing || state.phase === "purge") && state.toast && !state.witness && <Toast key={state.toast.key} text={state.toast.text} below={state.voice !== null} />}
      {state.phase === "purge" && state.purge && <PurgeModal game={game} purge={state.purge} memory={state.memory} swallowed={state.swallowed} touch={touch} />}
      {state.phase === "ended" && state.summary && <EndingScreen game={game} state={state} summary={state.summary} />}
      {state.logOpen && <MemoryLog game={game} memory={state.memory} />}
      {state.perfOpen && <PerfOverlay game={game} />}
    </>
  );
}

interface PlayHudProps {
  game: Game;
  state: UiState;
  touch: boolean;
  /** Faded out behind the purge dialog and the pause menu. */
  hidden: boolean;
  /** Out of reach, but still visible beside the log. */
  covered: boolean;
}

function PlayHud({ game, state, touch, hidden, covered }: PlayHudProps) {
  return (
    <div className="hud" inert={hidden || covered} data-dim={hidden || undefined} data-witness={state.witness || undefined} data-kneels={state.kneels || undefined}>
      <StatusPanel state={state} />
      <FoeName foe={state.foe} />
      <TopBar game={game} muted={state.sound.muted} />
      {state.parryCue !== null && !state.extract && <ParryCue key={state.parryCue.key} lesson={state.parryCue.lesson} />}
      {state.extract && <ExtractPrompt key={state.extract.key} game={game} extract={state.extract} />}
      {state.plea && <PleaPrompt key={state.plea.key} game={game} />}
      {state.voice && <Toast key={state.voice.key} text={state.voice.text} voice={state.voice.who} high={state.voice.who === "boss" && !state.foe} />}
      <div className="lower">
        {state.calling && state.line?.mode !== "talk" && (
          <p className="talk-prompt calling">
            <kbd>E</kbd> {t("Thưa: “Dạ, con đây.”")}
          </p>
        )}
        {state.canReturn && state.line?.mode !== "talk" && (
          <p className="talk-prompt">
            <kbd>E</kbd> {t("Trả lại đòn cho người lính")}
          </p>
        )}
        {state.canTalk && state.line?.mode !== "talk" && (
          <p className="talk-prompt">
            <kbd>E</kbd> {tr`Nói chuyện với ${state.speaker}`}
          </p>
        )}
        {state.arming && <BurnPrices options={state.arming} memory={state.memory} />}
        {state.line && !state.arming && <DialogueBox game={game} line={state.line} covered={covered} />}
        {state.line?.mode !== "talk" && <MemoryDeck game={game} memory={state.memory} blade={state.blade} touch={touch} swallowed={state.swallowed} allegiance={state.npc.allegiance} />}
      </div>
      {touch && state.line?.mode !== "talk" && <TouchControls game={game} state={state} />}
    </div>
  );
}
