import { Emitter } from "../engine/Emitter";
import type { MemoryEngine, PurgeEvent } from "../engine/MemoryEngine";
import type { Allegiance, Domain } from "../types";
import { DIALOGUE } from "./dialogue";
import type { Choice, DialogueLine, LineCondition, Trigger } from "./dialogue";

/** Seconds a Stranger waits before he makes up his mind. */
export const HOSTILE_DELAY = 9;

export type Stage = "prologue" | "wave" | "boss" | "aftermath" | "ended";

export interface SpokenLine {
  id: string;
  speaker: string;
  text: string;
  allegiance: Allegiance;
  choices: Choice[];
  /** Conversation (waits for the player) or a bark (fades by itself). */
  mode: "talk" | "bark";
}

export interface NPCState {
  readonly allegiance: Allegiance;
  /** Training hints: only from an Ally whose lessons were never burned. */
  readonly hints: boolean;
  /** Support multipliers granted to the player. */
  readonly buff: { readonly damage: number; readonly guard: number } | null;
  /** Seconds left until Stranger becomes Hostile, or null. */
  readonly turning: number | null;
  /** Hostile and in the fight. */
  readonly engaged: boolean;
  readonly defeated: boolean;
}

export interface NPCEvents {
  change: NPCState;
  line: SpokenLine;
  close: undefined;
  allegiance: { from: Allegiance; to: Allegiance };
  engage: undefined;
}

const SUPPORT = { damage: 1.2, guard: 0.8 } as const;

const START: NPCState = {
  allegiance: "Ally",
  hints: true,
  buff: SUPPORT,
  turning: null,
  engaged: false,
  defeated: false,
};

/**
 * The Mentor's mind. It listens to MemoryEngine purge events and nothing else decides whose side
 * he is on: Bond memories hold the allegiance, Combat memories the lessons, World memories the voice.
 */
export class NPCSystem {
  readonly events = new Emitter<NPCEvents>();
  private readonly memory: MemoryEngine;
  private current: NPCState = START;
  private stage: Stage = "prologue";
  private combatLost = false;
  private lastPurge: PurgeEvent | null = null;
  private talking: DialogueLine | null = null;
  private readonly unsubscribe: () => void;

  constructor(memory: MemoryEngine) {
    this.memory = memory;
    this.unsubscribe = memory.events.on("purge", (event) => this.onPurge(event));
  }

  get state(): NPCState {
    return this.current;
  }

  get inConversation(): boolean {
    return this.talking !== null;
  }

  /** Who the player believes is speaking: the name decays with the Bond card. */
  get speaker(): string {
    const strength = this.memory.bondStrength("name");
    if (strength >= 1) return "Master Evenfall";
    if (strength > 0.5) return "Master Even...";
    if (strength > 0) return "Master ...";
    return "The lantern bearer";
  }

  get worldLost(): number {
    return (["twilight", "reflection", "lantern"] as const).filter((l) => this.memory.layerStrength(l) === 0).length;
  }

  setStage(stage: Stage): void {
    this.stage = stage;
    this.maybeEngage();
  }

  /** Simulation time only: a paused game never turns the Mentor. */
  update(dt: number): void {
    const { turning } = this.current;
    if (turning === null) return;
    if (turning - dt > 0) this.current = { ...this.current, turning: turning - dt };
    else this.setAllegiance("Hostile");
  }

  talk(): boolean {
    const line = this.pick("talk");
    if (!line) return false;
    this.talking = line;
    this.speak(line, "talk");
    return true;
  }

  choose(choiceId: string): void {
    const next = this.talking?.choices?.find((c) => c.id === choiceId)?.goto;
    const line = next ? DIALOGUE.find((l) => l.id === next) : undefined;
    if (!line) return this.closeTalk();
    this.talking = line;
    this.speak(line, "talk");
  }

  closeTalk(): void {
    if (!this.talking) return;
    this.talking = null;
    this.events.emit("close", undefined);
  }

  /** Say the best matching line for a story beat, if there is one. */
  bark(trigger: Trigger): boolean {
    const line = this.pick(trigger);
    if (!line) return false;
    this.talking = null;
    this.speak(line, "bark");
    return true;
  }

  defeat(): void {
    this.patch({ defeated: true, engaged: false });
    this.bark("defeated");
  }

  /** What burning a card would do to the Mentor. Shown before the player confirms. */
  preview(domain: Domain): string[] {
    const { allegiance, hints, buff } = this.current;
    if (this.current.defeated) return ["He is gone. There is no one left to remember or forget."];
    if (domain === "Bond") {
      if (allegiance === "Hostile") return ["He has already turned on you. There is nothing more to lose."];
      if (allegiance === "Stranger") return ["He turns Hostile at once."];
      return [
        "He becomes a Stranger, and soon after, Hostile.",
        ...(buff ? ["You lose his help: 20% more damage dealt, 20% less taken."] : []),
        ...(hints ? ["He no longer calls out when to parry."] : []),
      ];
    }
    if (allegiance !== "Ally") return ["He does not care."];
    if (domain === "Combat") return hints ? ["He is disappointed, and no longer calls out when to parry."] : ["He sighs and says nothing."];
    return ["He speaks less, and his voice grows darker."];
  }

  reset(): void {
    this.current = START;
    this.stage = "prologue";
    this.combatLost = false;
    this.lastPurge = null;
    this.talking = null;
    this.events.emit("change", this.current);
  }

  dispose(): void {
    this.unsubscribe();
    this.events.clear();
  }

  private onPurge(event: PurgeEvent): void {
    this.lastPurge = event;
    const { domain } = event.card;
    if (this.current.defeated) return;
    if (domain === "Combat") {
      this.combatLost = true;
      this.patch({ hints: false });
    }
    if (domain === "Bond") {
      if (this.current.allegiance === "Ally") this.setAllegiance("Stranger");
      else if (this.current.allegiance === "Stranger") this.setAllegiance("Hostile");
      return;
    }
    this.bark("purge");
  }

  private setAllegiance(to: Allegiance): void {
    const from = this.current.allegiance;
    if (from === to) return;
    this.patch({
      allegiance: to,
      hints: to === "Ally" && !this.combatLost,
      buff: to === "Ally" ? SUPPORT : null,
      turning: to === "Stranger" ? HOSTILE_DELAY : null,
    });
    this.events.emit("allegiance", { from, to });
    this.bark(to === "Stranger" ? "turnStranger" : "turnHostile");
    this.maybeEngage();
  }

  /** A hostile Mentor joins the boss fight, or steps in once the boss is gone. */
  private maybeEngage(): void {
    const { allegiance, engaged, defeated } = this.current;
    if (allegiance !== "Hostile" || engaged || defeated) return;
    if (this.stage !== "boss" && this.stage !== "aftermath") return;
    this.patch({ engaged: true });
    this.bark("engage");
    this.events.emit("engage", undefined);
  }

  private speak(line: DialogueLine, mode: SpokenLine["mode"]): void {
    this.events.emit("line", {
      id: line.id,
      speaker: this.speaker,
      text: line.text,
      allegiance: this.current.allegiance,
      choices: mode === "talk" ? (line.choices ?? []) : [],
      mode,
    });
  }

  private pick(trigger: Trigger): DialogueLine | null {
    let best: DialogueLine | null = null;
    for (const line of DIALOGUE) {
      if (line.trigger !== trigger || !this.matches(line.when)) continue;
      if (!best || (line.priority ?? 0) > (best.priority ?? 0)) best = line;
    }
    return best;
  }

  private matches(when: LineCondition | undefined): boolean {
    if (!when) return true;
    const lost = this.worldLost;
    const sides = when.allegiance === undefined ? null : ([] as Allegiance[]).concat(when.allegiance);
    return (
      (!sides || sides.includes(this.current.allegiance)) &&
      (when.burned === undefined || this.lastPurge?.card.domain === when.burned) &&
      (when.burnedCard === undefined || this.lastPurge?.card.id === when.burnedCard) &&
      (when.worldLost === undefined || (lost >= when.worldLost[0] && lost <= when.worldLost[1])) &&
      (when.combatLost === undefined || this.combatLost === when.combatLost) &&
      (when.bossDown === undefined || (this.stage === "aftermath") === when.bossDown)
    );
  }

  private patch(patch: Partial<NPCState>): void {
    this.current = { ...this.current, ...patch };
    this.events.emit("change", this.current);
  }
}
