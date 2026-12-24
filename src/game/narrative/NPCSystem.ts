import { Emitter } from "../engine/Emitter";
import type { PleaAnswer } from "../combat/CombatSystem";
import type { MemoryCard, MemoryEngine, PurgeEvent } from "../engine/MemoryEngine";
import type { Allegiance, BondKind } from "../types";
import { DIALOGUE } from "./dialogue";
import type { Choice, DialogueLine, LineCondition, Trigger } from "./dialogue";
import type { EndingId } from "./endings";

/** Seconds a Stranger waits before he makes up his mind. */
export const HOSTILE_DELAY = 9;
/** The line that turns him Hostile gets its own moment before he steps into the fight. */
export const TURN_BEAT = 3.2;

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
  /** The ronin stole the Mentor's memory of him: no anger left, and no recognition. */
  readonly hollow: boolean;
  /** He recognised the ronin and the sword was lowered. He remembers for both of them. */
  readonly known: boolean;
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
  hollow: false,
  known: false,
};

/**
 * The Mentor's mind. It listens to MemoryEngine purge events and nothing else decides whose side
 * he is on: Bond memories hold the allegiance, Combat memories the lessons, World memories the voice.
 */
export class NPCSystem {
  readonly events = new Emitter<NPCEvents>();
  private readonly memory: MemoryEngine;
  private current: NPCState = START;
  /** How the run before this one ended. He does not know why it weighs on him. */
  last: EndingId | null = null;
  private stage: Stage = "prologue";
  private combatLost = false;
  /** How many of his own lessons have been burned. */
  private lessons = 0;
  /** Times he has been parried in his own duel. */
  private echoes = 0;
  /** Memories the ronin burned by his own hand. */
  private willing = 0;
  /** The Bond the ronin has just held over the fire, and whether the master has ever remarked on it. */
  private weighed: BondKind | null = null;
  private remarked = false;
  private lastPurge: PurgeEvent | null = null;
  private lastPin: MemoryCard | null = null;
  /** Cards he has already seen under the anchor. He says it once. */
  private readonly noticed = new Set<string>();
  /** Lines marked `once` that have been answered. */
  private readonly said = new Set<string>();
  /** The ronin admitted that he did not remember, and was told. */
  told = false;
  /** Somebody has just died with his name on his lips. What the master has to say about anything else can wait. */
  hushed = false;
  private held: Trigger | null = null;
  private heldPurge: PurgeEvent | null = null;
  /** What became of the boss's question for a name. */
  plea: PleaAnswer | null = null;
  /** The boss is asking for a name. What burned to bring him to his knees can wait for ever. */
  pleading = false;
  /** The ronin has said yes to whatever called him from under the gate. */
  answered = false;
  /** He has just warned that half of the boss's name is gone. What burned to do it can wait. */
  private warning = false;
  private talking: DialogueLine | null = null;
  private drawIn: number | null = null;
  private readonly unsubscribe: () => void;

  constructor(memory: MemoryEngine) {
    this.memory = memory;
    const stops = [
      memory.events.on("purge", (event) => this.onPurge(event)),
      memory.events.on("pin", ({ card, pinned }) => {
        if (!pinned || this.noticed.has(card.id) || this.talking) return;
        this.noticed.add(card.id);
        this.lastPin = card;
        this.bark("pin");
      }),
    ];
    this.unsubscribe = () => stops.forEach((stop) => stop());
  }

  get state(): NPCState {
    return this.current;
  }

  /** Three parries were enough for him to know whose guard it was. */
  get recognised(): boolean {
    return this.echoes >= 3;
  }

  get inConversation(): boolean {
    return this.talking !== null;
  }

  /** He has asked something, and nobody has answered yet. */
  get asking(): boolean {
    return this.talking?.once === true;
  }

  /** Who the player believes is speaking: the name decays with the Bond card. */
  get speaker(): string {
    const strength = this.memory.bondStrength("name");
    if (strength >= 1) return "Sư phụ Vô Trần";
    if (strength > 0.5) return "Sư phụ Vô T...";
    if (strength > 0) return "Sư phụ ...";
    return "Người cầm đèn";
  }

  private get thefts(): number {
    return this.memory.state.log.filter((entry) => entry.kind === "stolen").length;
  }

  get worldLost(): number {
    return (["twilight", "reflection", "lantern"] as const).filter((l) => this.memory.layerStrength(l) === 0).length;
  }

  setStage(stage: Stage): void {
    this.stage = stage;
    // His line over the dead gets its own beat, whatever he was about to do.
    if (stage === "aftermath" && this.drawIn !== null) this.drawIn = TURN_BEAT;
    else this.maybeEngage();
    const { turning } = this.current;
    if (stage === "aftermath" && turning !== null) this.current = { ...this.current, turning: Math.max(turning, TURN_BEAT) };
  }

  /** Simulation time only: a paused game never turns the Mentor. */
  update(dt: number): void {
    this.warning = false;
    // Nobody changes sides in the middle of a sentence.
    if (this.talking) return;
    const { turning } = this.current;
    if (turning !== null) {
      if (turning - dt > 0) this.current = { ...this.current, turning: turning - dt };
      else this.setAllegiance("Hostile");
    } else if (this.drawIn !== null && (this.drawIn -= dt) <= 0) this.maybeEngage();
  }

  talk(): boolean {
    const line = this.pick("talk");
    if (!line) return false;
    this.talking = line;
    this.speak(line, "talk");
    return true;
  }

  choose(choiceId: string): void {
    // Asked and not answered, a question can be asked again.
    if (this.talking?.once && choiceId !== "leave") this.said.add(this.talking.id);
    const chosen = this.talking?.choices?.find((c) => c.id === choiceId);
    const line = chosen?.about ? this.pick(chosen.about) : DIALOGUE.find((l) => l.id === chosen?.goto);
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
    if (this.current.defeated && trigger !== "defeated") return false;
    if (this.hushed) {
      // A turn weighs more than whatever else burned in the meantime, and so does the fire that caused it.
      const turns = trigger === "turnStranger" || trigger === "turnHostile" || trigger === "defeated";
      if (turns || (trigger === "purge" && (this.held === null || this.held === "purge"))) {
        this.held = trigger;
        this.heldPurge = this.lastPurge;
      }
      return false;
    }
    if ((this.pleading || this.warning) && trigger === "purge") return false;
    const line = this.pick(trigger);
    if (!line) return false;
    this.talking = null;
    this.warning = trigger === "bossHalf";
    this.speak(line, "bark");
    return true;
  }

  /** The silence is over. What happened in the meantime comes first, then a word for the dead. */
  breakSilence(): boolean {
    this.hushed = false;
    const { held } = this;
    this.held = null;
    if (held && this.heldPurge) this.lastPurge = this.heldPurge;
    this.heldPurge = null;
    if (held && this.bark(held)) return true;
    this.bark("bossDown");
    return false;
  }

  /** The ronin parried him with a guard he once taught. */
  echo(): void {
    this.echoes += 1;
    this.bark("echo");
  }

  defeat(): void {
    this.patch({ defeated: true, engaged: false });
    this.bark("defeated");
  }

  /** His memory of the ronin is gone: he stops fighting because he no longer knows whom. */
  hollowOut(): void {
    const from = this.current.allegiance;
    this.drawIn = null;
    this.patch({ allegiance: "Stranger", hints: false, buff: null, turning: null, engaged: false, hollow: true });
    this.events.emit("allegiance", { from, to: "Stranger" });
    this.bark("hollow");
  }

  /** The sword is down and he knows who held it. Nothing the ronin forgets can turn him again. */
  recognise(): void {
    const from = this.current.allegiance;
    this.drawIn = null;
    this.patch({ allegiance: "Ally", hints: false, buff: null, turning: null, engaged: false, known: true });
    this.events.emit("allegiance", { from, to: "Ally" });
    this.bark("known");
  }

  /** The ronin has given his name to the other pupil. He saw it, and nothing that burns can turn him any more. */
  receive(): void {
    const from = this.current.allegiance;
    this.drawIn = null;
    this.plea = "given";
    this.patch({ allegiance: "Ally", hints: false, buff: null, turning: null, engaged: false, known: true });
    if (from !== "Ally") this.events.emit("allegiance", { from, to: "Ally" });
  }

  /** What burning a card would do to the Mentor. Shown before the player confirms. */
  preview({ domain, origin }: Pick<MemoryCard, "domain" | "origin">): string[] {
    const { allegiance, hints, buff } = this.current;
    if (this.current.defeated) return ["Người ấy không còn ở đây để nhớ hay quên."];
    if (this.current.hollow) return ["Người không còn nhớ ngươi để mà giận."];
    if (this.current.known && domain === "Bond") return ["Người nhớ thay ngươi rồi."];
    if (domain === "Bond") {
      if (allegiance === "Hostile") return ["Người ấy đã chĩa đèn vào ngươi. Không còn gì để mất thêm."];
      if (allegiance === "Stranger") return ["Người lạ → Thù địch ngay lập tức."];
      return [
        "Đồng minh → Người lạ, rồi thành Thù địch.",
        ...(buff ? ["Mất trợ lực: sát thương +20%, giảm đòn 20%."] : []),
        ...(hints ? ["Mất lời nhắc đỡ đòn."] : []),
      ];
    }
    if (allegiance === "Hostile") return ["Người ấy đứng nhìn ngươi cháy."];
    if (allegiance === "Stranger") return ["Người ấy lùi lại một bước."];
    if (domain === "Combat" && origin === "stolen") return ["Sư phụ không trách. Đòn ấy không phải người dạy."];
    if (domain === "Combat") return hints ? ["Sư phụ thất vọng: mất lời nhắc đỡ đòn."] : ["Sư phụ thở dài, không nhắc nữa."];
    return ["Sư phụ nói ít đi, giọng tối hơn."];
  }

  reset(): void {
    this.current = START;
    this.stage = "prologue";
    this.combatLost = false;
    this.lessons = 0;
    this.echoes = 0;
    this.willing = 0;
    this.weighed = null;
    this.remarked = false;
    this.lastPurge = null;
    this.lastPin = null;
    this.noticed.clear();
    this.said.clear();
    this.told = false;
    this.hushed = false;
    this.held = null;
    this.heldPurge = null;
    this.plea = null;
    this.pleading = this.warning = this.answered = false;
    this.drawIn = null;
    this.talking = null;
    this.events.emit("change", this.current);
  }

  dispose(): void {
    this.unsubscribe();
    this.events.clear();
  }

  /** Called right before the fire: a Bond he thought about long enough to be seen. The master says so once. */
  weigh(bond: BondKind | null): void {
    this.weighed = this.remarked ? null : bond;
  }

  private onPurge(event: PurgeEvent): void {
    this.lastPurge = event;
    if (event.card.bond) this.weighed = null;
    // Throwing away what was never his is no fault in his eyes.
    if (event.willing && event.card.origin === "own") this.willing += 1;
    const { domain, origin } = event.card;
    if (this.current.defeated) return;
    // A stolen move was never his lesson: burning it costs neither his hints nor his patience.
    if (domain === "Combat" && origin === "own") {
      this.lessons += 1;
      this.combatLost = true;
      this.patch({ hints: false });
    }
    if (this.current.hollow) return;
    if (domain === "Bond" && !this.current.known) {
      if (this.current.allegiance === "Ally") this.setAllegiance("Stranger");
      else if (this.current.allegiance === "Stranger") this.setAllegiance("Hostile");
      else this.bark("purge");
      return;
    }
    this.bark("purge");
    this.weighed = null;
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
    if (to === "Hostile") this.drawIn = TURN_BEAT;
  }

  /** A hostile Mentor joins the boss fight, or steps in once the boss is gone. */
  private maybeEngage(): void {
    this.drawIn = null;
    const { allegiance, engaged, defeated } = this.current;
    if (allegiance !== "Hostile" || engaged || defeated) return;
    if (this.stage !== "boss" && this.stage !== "aftermath") return;
    this.patch({ engaged: true });
    this.bark("engage");
    this.events.emit("engage", undefined);
  }

  private speak(line: DialogueLine, mode: SpokenLine["mode"]): void {
    if (line.id.startsWith("told-")) this.told = true;
    if (line.when?.weighed) this.remarked = true;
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
      if (line.trigger !== trigger || this.said.has(line.id) || !this.matches(line.when, trigger === "pin" ? this.lastPin : this.lastPurge?.card)) continue;
      if (!best || (line.priority ?? 0) > (best.priority ?? 0)) best = line;
    }
    return best;
  }

  /** `card` is what the line is about: the one that burned, or the one that was anchored. */
  private matches(when: LineCondition | undefined, card: MemoryCard | null | undefined): boolean {
    if (!when) return !this.current.hollow;
    const lost = this.worldLost;
    const sides = when.allegiance === undefined ? null : ([] as Allegiance[]).concat(when.allegiance);
    return (
      (!sides || sides.includes(this.current.allegiance)) &&
      (when.burned === undefined || this.lastPurge?.card.domain === when.burned) &&
      (when.origin === undefined || card?.origin === when.origin) &&
      (when.pinned === undefined || card?.domain === when.pinned) &&
      (when.pinnedCard === undefined || card?.id === when.pinnedCard) &&
      (when.echoes === undefined || (this.echoes >= when.echoes[0] && this.echoes <= when.echoes[1])) &&
      (when.thefts === undefined || (this.thefts >= when.thefts[0] && this.thefts <= when.thefts[1])) &&
      (when.pond === undefined || this.memory.layerStrength("reflection") > 0 === when.pond) &&
      (when.duskLost === undefined || (this.memory.layerStrength("twilight") === 0) === when.duskLost) &&
      (when.willing === undefined ||
        (this.lastPurge?.willing === true && this.willing >= when.willing[0] && this.willing <= when.willing[1])) &&
      (when.weighed === undefined || when.weighed === this.weighed) &&
      (when.plea === undefined || when.plea === this.plea) &&
      (when.answered === undefined || when.answered === this.answered) &&
      (when.lessons === undefined || (this.lessons >= when.lessons[0] && this.lessons <= when.lessons[1])) &&
      (when.burnedCard === undefined || this.lastPurge?.card.id === when.burnedCard) &&
      (when.worldLost === undefined || (lost >= when.worldLost[0] && lost <= when.worldLost[1])) &&
      (when.lost === undefined || (this.memory.lost >= when.lost[0] && this.memory.lost <= when.lost[1])) &&
      (when.combatLost === undefined || this.combatLost === when.combatLost) &&
      (when.hollow ?? false) === this.current.hollow &&
      (when.known === undefined || when.known === this.current.known) &&
      (when.last === undefined || when.last === this.last) &&
      (when.name === undefined || when.name === this.memory.bondStrength("name") > 0) &&
      (when.bossDown === undefined || (this.stage === "aftermath") === when.bossDown)
    );
  }

  private patch(patch: Partial<NPCState>): void {
    this.current = { ...this.current, ...patch };
    this.events.emit("change", this.current);
  }
}
