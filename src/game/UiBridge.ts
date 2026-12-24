import type { BladeId } from "./types";
import type { StickView } from "./engine/Touch";
import type { MemoryState } from "./engine/MemoryEngine";
import type { BurnPreview } from "./narrative/consequences";
import type { RunSummary } from "./narrative/endings";
import type { NPCState, SpokenLine } from "./narrative/NPCSystem";

export type Phase = "loading" | "title" | "playing" | "paused" | "purge" | "ended" | "error";

/** Everything React may show. It changes only on discrete events, never per frame. */
/** Whoever speaks and is not the master. */
export type Voice = "boss" | "soldier";

export interface UiState {
  phase: Phase;
  progress: number;
  error: string | null;
  memory: MemoryState;
  npc: NPCState;
  speaker: string;
  line: SpokenLine | null;
  purge: { cause: string; options: BurnPreview[] } | null;
  /** `act` is the same in one or two words, for a button under a thumb. */
  extract: { key: number; label: string; act: string; available: boolean } | null;
  /** The boss is asking for a name. */
  plea: { key: number } | null;
  /** `lesson` marks the first call ever, which also explains itself. */
  parryCue: { key: number; lesson: boolean } | null;
  /** `F` is held: the price of burning each active card, before it is paid. */
  arming: BurnPreview[] | null;
  /** One hard blow from breaking. */
  frayed: boolean;
  /** Card ids the boss has swallowed. */
  swallowed: readonly string[];
  canTalk: boolean;
  /** A robbed soldier stands within reach, and what was his is still in the deck. */
  canReturn: boolean;
  /** Something has called him by his name twice, and waits for an answer. */
  calling: boolean;
  /** `reading`: he is reading the letters that are left, one after the other. */
  /** The picture belongs to the man on his knees: nothing may lie on the two faces. */
  kneels?: boolean;
  /** `charred`: how many of the erased letters have burned, and will not be read back. */
  foe: { name: string; erased: number; charred?: number; hint: string; reading?: boolean } | null;
  objective: string;
  blade: { id: BladeId; name: string; count: number };
  toast: { key: number; text: string } | null;
  /** What somebody else in the courtyard says. It has its own place, so no notice can wipe out last words. */
  voice: { key: number; text: string; who: Voice } | null;
  sound: { volume: number; muted: boolean };
  /** The master is forgetting: nothing else belongs on the screen. */
  witness: boolean;
  logOpen: boolean;
  perfOpen: boolean;
  summary: RunSummary | null;
  /** The ending on screen had never been reached in this browser. */
  firstTime: boolean;
}

/** Continuous values. Components write them to the DOM directly, without a React render. */
export interface HudFrame {
  /** Remaining cooldown per active slot, 1 -> 0. */
  cooldowns: number[];
  /** The same in whole seconds. */
  seconds: number[];
  /** Slot whose key was just refused, or -1. */
  denied: number;
  /** Remaining extract window, 1 -> 0. */
  extract: number;
}

export interface PerfFrame {
  fps: number;
  frameMs: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  pixelRatio: number;
  tracked: number;
  tick: number;
}

/** One-way street between the game and React: state out through here, commands in through Game. */
export class UiBridge {
  /** How many times React has been told to look again. */
  revision = 0;
  private current: UiState;
  private readonly listeners = new Set<() => void>();
  private readonly hudListeners = new Set<(frame: HudFrame) => void>();
  private readonly perfListeners = new Set<(frame: PerfFrame) => void>();
  private readonly stickListeners = new Set<(view: StickView | null) => void>();

  constructor(initial: UiState) {
    this.current = initial;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly get = (): UiState => this.current;

  set(patch: Partial<UiState>): void {
    let changed = false;
    for (const key of Object.keys(patch) as (keyof UiState)[]) {
      if (!Object.is(patch[key], this.current[key])) changed = true;
    }
    if (!changed) return;
    this.revision += 1;
    this.current = { ...this.current, ...patch };
    for (const listener of [...this.listeners]) listener();
  }

  onHud(listener: (frame: HudFrame) => void): () => void {
    this.hudListeners.add(listener);
    return () => this.hudListeners.delete(listener);
  }

  onPerf(listener: (frame: PerfFrame) => void): () => void {
    this.perfListeners.add(listener);
    return () => this.perfListeners.delete(listener);
  }

  onStick(listener: (view: StickView | null) => void): () => void {
    this.stickListeners.add(listener);
    return () => this.stickListeners.delete(listener);
  }

  get wantsPerf(): boolean {
    return this.perfListeners.size > 0;
  }

  pushHud(frame: HudFrame): void {
    for (const listener of this.hudListeners) listener(frame);
  }

  pushStick(view: StickView | null): void {
    for (const listener of this.stickListeners) listener(view);
  }

  pushPerf(frame: PerfFrame): void {
    for (const listener of this.perfListeners) listener(frame);
  }
}
