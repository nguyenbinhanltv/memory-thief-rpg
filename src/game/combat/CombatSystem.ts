import type { Body } from "../engine/around";
import { Emitter } from "../engine/Emitter";
import type { MemoryCard, MemoryEngine } from "../engine/MemoryEngine";
import { lastWords } from "../narrative/lastWords";
import type { NPCSystem } from "../narrative/NPCSystem";
import type { SkillId, Vec2 } from "../types";
import { EnemyAI, EXTRACT_WINDOW } from "./EnemyAI";
import type { Reading } from "./EnemyAI";
import { ASH, BLADES, inShape, LIGHTS, MOVES, PLEA, SKILLS, SOLDIER_CARD, STOLEN_CARDS, SWALLOWED_MOVE } from "./moves";
import type { AttackDef, EnemyKind, MoveDef, SkillDef } from "./moves";
import { Player } from "./Player";
import type { MoveIntent } from "./Player";
import { tr } from "../../i18n";

export interface CombatEvents {
  swing: { combo: number; yaw: number };
  /** `blaze`: the memory itself is burning in this cast. `startled`: the boss heard the name too. */
  skill: { skill: SkillDef; yaw: number; strength: number; answered: boolean; blaze: boolean; startled: boolean };
  windup: { enemy: EnemyAI; move: MoveDef };
  strike: { enemy: EnemyAI; move: MoveDef };
  enemyHit: { enemy: EnemyAI; damage: number; killed: boolean; heavy: boolean };
  playerHit: { enemy: EnemyAI; damage: number };
  dodged: { enemy: EnemyAI };
  parry: { enemy: EnemyAI; move: MoveDef };
  /** `kept` is false when the enemy lost the move but the deck had no room for it. */
  extract: { enemy: EnemyAI; move: MoveDef; skill: SkillId; kept: boolean; /** Another memory burned to its end in the same moment. */ ash: boolean };
  extractFailed: { enemy: EnemyAI };
  /** The ronin is one hard blow from breaking, or has caught his breath again. */
  frayed: { on: boolean };
  /** The master knew him, and he lowered the sword. */
  lowered: { enemy: EnemyAI };
  /** A skill key was pressed and nothing can come of it. */
  denied: { index: number; reason: DenyReason; card: MemoryCard | null };
  /** A stolen move was burned and went back to its living owner. */
  recalled: { enemy: EnemyAI; move: MoveDef };
  /** A Bond was stolen back from the Mentor. */
  reclaim: { enemy: EnemyAI; card: MemoryCard };
  brace: { enemy: EnemyAI };
  /** The boss has withdrawn to read his own name, has finished, or was cut off. */
  recite: { enemy: EnemyAI; how: Reading };
  /** Half the boss's name is gone. From here on its hits swallow memories. */
  halved: { enemy: EnemyAI };
  swallow: { enemy: EnemyAI; card: MemoryCard };
  /** A memory caught fire in his belly. Sent before the damage, so his last words can win. */
  innerFire: { enemy: EnemyAI; card: MemoryCard };
  /** He is on his knees and asks for a name. */
  begging: { enemy: EnemyAI };
  /** A memory burned by hand has taken letters out of his name for good. */
  charred: { enemy: EnemyAI; card: MemoryCard };
  /** Still no answer. He looks at what has fallen from him. */
  pleading: { enemy: EnemyAI };
  /** `kept`: how whole the name still was, 0..1. */
  given: { enemy: EnemyAI; card: MemoryCard; kept: number };
  /** The ronin has put a stolen memory back into the hand it came from. */
  returned: { enemy: EnemyAI; card: MemoryCard };
  /** A robbed soldier knows again who he is, however he got it back. */
  home: { enemy: EnemyAI };
  /** Somebody called the master's name, and an old pupil stopped to listen. */
  startled: { enemy: EnemyAI };
  /** A swallowed memory came back: torn out by an extract, or freed by the boss's death. */
  regurgitate: { enemy: EnemyAI; cards: MemoryCard[]; torn: boolean };
  spawn: { enemy: EnemyAI };
  lethal: { cause: string };
  projectile: Projectile;
}

export type DenyReason = "empty" | "burned" | "held" | "cooling" | "anchored";

export interface Projectile {
  readonly pos: Vec2;
  readonly prev: Vec2;
  readonly yaw: number;
  readonly speed: number;
  life: number;
  readonly damage: number;
  readonly struck: Set<EnemyAI>;
}

/** He was given the name, was cut down while he asked, was left to ask until he remembered, or saw it burn. */
export type PleaAnswer = "given" | "refused" | "waited" | "burned";

export interface ExtractState {
  enemy: EnemyAI;
  left: number;
  /** He offered to end it when his blow was parried. Cuts that land after that do not take it back. */
  mercy?: boolean;
}

/** Walkable radius: just inside the ring of stone lanterns. */
const LIMIT = 8.3;
const SKILL_BUFFER = 0.28;
/** Composure at which the ronin is about to break, and at which he is out of danger again. */
/** What a skill is worth when its memory is thrown into the fire with it. */
export const BLAZE = 3;
const AFTERGLOW = 0.9;
const FRAY = 45;
const WHOLE = 75;
/** The Mentor guards what he remembers until half his strength is gone. */
export const RECLAIM_BELOW = 0.5;
/** The boss can hold this many of the ronin's memories at once. */
export const BELLY = 2;
/** What a memory does when the ronin burns it inside the boss. */
export const INNER_FIRE = 150;
/** An arm's length and a step. */
const GIVES_WITHIN = 2.2;
/** Seconds. The `E` that has just taken it, pressed once too often, does not give it back. */
const GIVES_AFTER = 3;
/** Out through the gate, and on: nobody who waits in it stands on the very place he is going to. */
const HOME: Vec2 = { x: 0, z: -11 };
const REGEN_DELAY = 6;
const REGEN = 4;
const ATTACK_GAP = 0.25;

/**
 * Every rule of the fight, with no rendering. The ronin has no health bar: `composure` is a hidden
 * thread that frays with each wound, mends slowly, and asks for a memory when it snaps.
 */
export class CombatSystem {
  readonly events = new Emitter<CombatEvents>();
  readonly player: Player;
  readonly enemies: EnemyAI[] = [];
  readonly projectiles: Projectile[] = [];
  readonly cooldowns = new Map<SkillId, number>();
  composure = 100;
  extractState: ExtractState | null = null;
  slowed = 0;
  /** Card ids the boss has swallowed, oldest first. They exist, but cannot be used. */
  readonly swallowed: string[] = [];
  private readonly memory: MemoryEngine;
  private readonly npc: NPCSystem;
  private readonly random: () => number;
  private readonly later: { left: number; run: () => void }[] = [];
  frayed = false;
  /** The boss has heard the master's name. From now on it is what he hungers for. */
  heardName = false;
  /** What the boss got for an answer when he asked for a name. `null`: he never asked. */
  answer: PleaAnswer | null = null;
  /** The ronin has answered to his own name. The boss need not be halved to eat what he knows. */
  answered = false;
  private waiting: { index: number; left: number; burn: boolean } | null = null;
  /** Card being burned by the cast in progress. */
  private blaze: string | null = null;
  /** Counts on through every run, so that the next run meets other people. Never drawn from the seeded numbers. */
  faces = 0;
  /** Lanterns that somebody has chosen. */
  private readonly posts = new Set<Vec2>();
  /** Where the master stands while he is nobody's enemy. */
  bystander: Vec2 | null = null;
  /** Soldiers who have their memory back. */
  sentHome = 0;
  /** Cards already thrown into the fire. Their glow is still in the air, but they cannot pay twice. */
  private readonly spent = new Set<string>();
  private sinceHit = 99;
  private sinceAttack = 99;

  constructor(memory: MemoryEngine, npc: NPCSystem, random: () => number) {
    this.memory = memory;
    this.npc = npc;
    this.random = random;
    this.player = new Player({
      strike: (attack, combo) => this.playerStrike(attack, combo),
      skill: (skill) => this.playerSkill(skill),
    });
    memory.events.on("steal", ({ replaced }) => replaced && this.forgetSwallowed(replaced.id));
    // Before the master hears of it: a fire in the boss's belly may be the end of him.
    memory.events.on("purge", ({ card, willing }) => {
      this.burnInside(card, willing);
      const { plea } = this;
      if (plea && card.bond === "name") this.endPlea(plea, "burned");
      // A move thrown into the fire by choice is gone for both of them. Only a fall hands it back.
      const owner = willing ? null : this.ownerOf(card);
      const move = card.skill && owner?.recall(card.skill);
      if (owner && move) this.handBack(owner, move);
    }, true);
  }

  private forgetSwallowed(id: string): void {
    const at = this.swallowed.indexOf(id);
    if (at < 0) return;
    this.swallowed.splice(at, 1);
    this.arm();
  }

  /** The boss fights with exactly what is in his belly now. */
  private arm(): void {
    const boss = this.enemies.find((e) => e.def.kind === "boss");
    if (!boss) return;
    boss.borrowed.clear();
    for (const id of this.swallowed) {
      const move = this.moveIn(this.memory.find(id));
      if (move) boss.borrowed.add(move);
    }
  }

  private moveIn(card: MemoryCard | null) {
    return card?.skill ? SWALLOWED_MOVE[card.skill] : undefined;
  }

  get target(): EnemyAI | null {
    let best: EnemyAI | null = null;
    let score = 10.5;
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.state === "spawn" || enemy.state === "fading") continue;
      const dx = enemy.pos.x - this.player.pos.x;
      const dz = enemy.pos.z - this.player.pos.z;
      // Someone about to strike, or open to an extract, deserves the focus.
      const value =
        Math.hypot(dx, dz) - (enemy === this.extractState?.enemy ? 6 : enemy.attacking ? 1.2 : 0);
      if (value < score) [best, score] = [enemy, value];
    }
    return best;
  }

  /** 0 = whole, 1 = about to snap. */
  get wound(): number {
    return 1 - this.composure / 100;
  }

  spawn(kind: EnemyKind, at: Vec2): EnemyAI {
    const enemy = new EnemyAI(kind, at, {
      windup: (e, move) => this.events.emit("windup", { enemy: e, move }),
      strike: (e, move) => this.enemyStrike(e, move),
      brace: (e) => this.events.emit("brace", { enemy: e }),
      recite: (e, how) => this.events.emit("recite", { enemy: e, how }),
    });
    if (kind === "grunt") enemy.face = this.faces++;
    this.enemies.push(enemy);
    this.events.emit("spawn", { enemy });
    return enemy;
  }

  update(dt: number, intent: MoveIntent): void {
    this.sinceHit += dt;
    this.sinceAttack += dt;
    this.slowed = Math.max(0, this.slowed - dt);
    for (const [id, left] of this.cooldowns) {
      if (left - dt > 0) this.cooldowns.set(id, left - dt);
      else this.cooldowns.delete(id);
    }
    if (this.sinceHit > REGEN_DELAY) {
      // Calm comes from the pond. Without that memory no wound closes by itself.
      this.composure = Math.min(100, this.composure + REGEN * this.memory.layerStrength("reflection") * dt);
    }

    if (this.waiting) {
      this.waiting.left -= dt;
      const { index, left, burn } = this.waiting;
      if (burn ? this.player.canAct && this.sacrifice(index) : this.useSlot(index)) this.waiting = null;
      else if (left <= 0) {
        this.waiting = null;
        const card = this.memory.state.active[index] ?? null;
        // In the middle of a cut the key is simply too early. Only a cooldown deserves an answer.
        if (!burn && card?.skill && this.cooldowns.has(card.skill)) this.events.emit("denied", { index, reason: "cooling", card });
      }
    }

    if (this.frayed && this.composure >= WHOLE) this.setFrayed(false);

    const target = this.target;
    const aim = target ? this.yawTo(target.pos) : null;
    const gap = target ? this.distanceTo(target) - target.def.radius : Infinity;
    this.player.update(dt, intent, aim, gap);

    // Hit before the cut landed: the memory was not spent.
    if (this.blaze && this.player.state !== "skill") this.blaze = null;

    if (this.extractState) {
      this.extractState.left -= dt;
      if (this.extractState.left <= 0 || !this.extractState.enemy.alive) this.extractState = null;
    }

    const pace = this.slowed > 0 ? 0.42 : 1;
    // Nobody who only wants to pass walks through anybody, or pushes him along.
    const crowd: Body[] = [[this.player.pos, 1.1]];
    if (this.bystander) crowd.push([this.bystander, 1.1]);
    for (const e of this.enemies) if ((e.alive && e.state !== "fading") || e.state === "pupil") crowd.push([e.pos, e.def.radius + 0.65]);
    for (const enemy of this.enemies) {
      const busy = this.enemies.some((other) => other !== enemy && other.attacking);
      if (enemy.attacking) this.sinceAttack = 0;
      enemy.update(dt, {
        target: this.player.pos,
        random: this.random,
        mayAttack: !busy && this.sinceAttack > ATTACK_GAP && this.player.state !== "kneel",
        pace,
        crowd,
      });
    }
    const { plea } = this;
    if (plea && plea.time >= PLEA.again && plea.time - dt < PLEA.again) this.events.emit("pleading", { enemy: plea });
    if (plea && plea.time >= PLEA.time) this.endPlea(plea, "waited");
    this.collide();
    this.fly(dt);
    for (let i = this.later.length - 1; i >= 0; i--) {
      const task = this.later[i]!;
      task.left -= dt;
      if (task.left <= 0) {
        this.later.splice(i, 1);
        task.run();
      }
    }
  }

  /** A skill key was pressed. Too early in a cut, it waits for its moment like the other keys do. */
  pressSlot(index: number): void {
    if (this.deaf) return;
    if (this.useSlot(index)) return;
    const card = this.memory.state.active[index] ?? null;
    const reason: DenyReason | null = !card?.skill
      ? "empty"
      : card.decay === "Voided"
        ? "burned"
        : this.swallowed.includes(card.id)
          ? "held"
          : null;
    if (reason) this.events.emit("denied", { index, reason, card });
    else this.waiting = { index, left: SKILL_BUFFER, burn: false };
  }

  /**
   * Burn a memory by choice: one last cast at three times its strength, and then it is gone. A
   * swallowed memory burns where it is. Nothing is healed: this is not how you survive, it is how you win.
   */
  sacrifice(index: number): boolean {
    const card = this.memory.state.active[index] ?? null;
    if (!card?.skill || card.decay === "Voided" || card.pinned) {
      this.events.emit("denied", { index, reason: !card?.skill ? "empty" : card.pinned ? "anchored" : "burned", card });
      return false;
    }
    if (this.spent.has(card.id)) return false;
    if (this.swallowed.includes(card.id)) return this.memory.purge(card.id, true) !== null;
    const target = this.mark(card.skill);
    if (!this.player.useSkill(card.skill, target ? this.yawTo(target.pos) : null)) {
      this.waiting = { index, left: SKILL_BUFFER, burn: true };
      return false;
    }
    this.blaze = card.id;
    return true;
  }

  /** Would stealing this move push a living memory out? The one that burns right now is ash by then. */
  forgets(skill: SkillId): MemoryCard | null {
    const id = STOLEN_CARDS[skill]?.id;
    if (!id) return null;
    const ash = new Set([...this.spent].filter((spent) => this.memory.find(spent)?.skill !== "goi_ten"));
    const card = this.memory.state.active[this.memory.slotFor(id, ash)];
    return card && card.id !== id && card.decay !== "Voided" && !ash.has(card.id) ? card : null;
  }

  /** A memory is on fire right now. The story waits for what its loss does. */
  get burning(): boolean {
    return this.blaze !== null || this.spent.size > 0;
  }

  /** The glow has faded: the memory goes, whatever was done to save it in the meantime. */
  private consume(id: string): void {
    if (!this.spent.delete(id)) return;
    if (this.memory.find(id)?.pinned) this.memory.togglePin(id);
    this.memory.purge(id, true);
  }

  /** Whatever still glows is already spent: it turns to ash before the deck changes. Only a called name keeps its glow, so that he has time to answer. */
  private burnOut(): boolean {
    const before = this.memory.state.purges;
    for (const id of [...this.spent]) if (this.memory.find(id)?.skill !== "goi_ten") this.consume(id);
    return this.memory.state.purges > before;
  }

  /** Use the memory in an active slot (0-4). */
  useSlot(index: number): boolean {
    const card = this.memory.state.active[index];
    if (!card?.skill || card.decay === "Voided" || this.cooldowns.has(card.skill) || this.swallowed.includes(card.id) || this.spent.has(card.id)) return false;
    const target = this.mark(card.skill);
    if (!this.player.useSkill(card.skill, target ? this.yawTo(target.pos) : null)) return false;
    this.cooldowns.set(card.skill, SKILLS[card.skill].cooldown);
    return true;
  }

  /** What a parry on this enemy would give back, if it has swallowed something. */
  get inBelly(): MemoryCard | null {
    // Parry your own stroke and exactly that memory comes back. Otherwise the last one he took.
    const parried = this.extractState?.enemy.move?.id;
    const cards = this.swallowed.map((id) => this.memory.find(id));
    return cards.find((card) => parried && this.moveIn(card) === parried) ?? cards.at(-1) ?? null;
  }

  /** The living enemy a stolen card was taken from. */
  ownerOf(card: MemoryCard): EnemyAI | null {
    if (card.origin !== "stolen" || !card.skill) return null;
    const his = (e: EnemyAI) => e.alive || (e.state === "empty" && e.face === card.voice);
    return this.enemies.find((e) => his(e) && [...e.stolen].some((id) => MOVES[id].steals === card.skill)) ?? null;
  }

  private handBack(owner: EnemyAI, move: MoveDef): void {
    this.events.emit("recalled", { enemy: owner, move });
    if (owner.state !== "empty") return;
    this.sentHome += 1;
    owner.goHome(HOME);
    this.events.emit("home", { enemy: owner });
  }

  /** How many are left who do not know whom they are waiting for. */
  get abandoned(): number {
    return this.enemies.filter((e) => e.state === "empty").length;
  }

  /** The robbed soldier within reach whose memory the ronin still carries. Nobody gives anything back in a fight. */
  get returnable(): EnemyAI | null {
    if (this.enemies.some((e) => e.alive)) return null;
    const card = this.memory.find(SOLDIER_CARD);
    if (!card || card.decay === "Voided" || this.spent.has(card.id) || this.swallowed.includes(card.id)) return null;
    return this.enemies.find((e) => e.state === "empty" && e.time > GIVES_AFTER && e.face === card.voice && this.distanceTo(e) < GIVES_WITHIN) ?? null;
  }

  /** [E] beside him. It is his. */
  giveBack(): boolean {
    const enemy = this.returnable;
    const card = enemy && this.memory.putBack(SOLDIER_CARD);
    if (!card) return false;
    this.player.extract(this.yawTo(enemy.pos));
    if (!this.blades().includes(this.player.blade.id)) this.player.blade = BLADES.katana;
    this.events.emit("returned", { enemy, card });
    const move = enemy.recall(card.skill!);
    if (move) this.handBack(enemy, move);
    return true;
  }

  /** The burned Bond that a parry on this enemy would open, if any. */
  reclaimable(enemy: EnemyAI): MemoryCard | null {
    if (enemy.def.kind !== "mentor" || enemy.hp > enemy.def.hp * RECLAIM_BELOW) return null;
    return this.memory.lostBond();
  }

  /** Three parries, and nobody cut him down: he knows whose guard it is, and the sword can be lowered. */
  yields(enemy: EnemyAI): boolean {
    if (this.extractState?.enemy === enemy && this.extractState.mercy) return true;
    return enemy.def.kind === "mentor" && this.npc.recognised && !this.reclaimable(enemy);
  }

  /** The sword goes down, and with it every move taken from somebody else. */
  private lower(enemy: EnemyAI): void {
    this.burnOut();
    for (const card of this.memory.letGo()) {
      this.forgetSwallowed(card.id);
      const owner = this.ownerOf(card);
      const move = card.skill && owner?.recall(card.skill);
      if (owner && move) this.handBack(owner, move);
    }
    this.player.blade = BLADES.katana;
    enemy.leave();
    this.npc.recognise();
    this.events.emit("lowered", { enemy });
  }

  /** The boss on his knees, asking for a name. */
  get plea(): EnemyAI | null {
    return this.enemies.find((e) => e.state === "begging") ?? null;
  }

  /** He has only just gone down. No key counts yet: a stroke that begins now would land when he can hear it. */
  get deaf(): boolean {
    const { plea } = this;
    return plea !== null && plea.time < PLEA.deaf;
  }

  /** Would this blow end him, and is there still a name to ask for? Only somebody whose master stands beside him has one to give. */
  private begs(enemy: EnemyAI, damage: number): boolean {
    if (enemy.def.kind !== "boss" || enemy.state === "begging" || enemy.hp > damage || this.npc.state.allegiance !== "Ally") return false;
    return this.memory.cards().some((card) => card.bond === "name" && card.decay !== "Voided" && !this.spent.has(card.id));
  }

  /** He dies without the name: cut down, or at the end of his breath, or because it burned before his eyes. */
  private endPlea(enemy: EnemyAI, answer: PleaAnswer): void {
    enemy.time = Math.max(enemy.time, PLEA.deaf);
    this.answer = answer;
    this.damageEnemy(enemy, enemy.def.hp, 0, false);
  }

  /** [E] while he asks. It is handed over, not burned. */
  private give(enemy: EnemyAI): boolean {
    if (enemy.time < PLEA.deaf) return false;
    // What is already on fire cannot be handed to anybody.
    const name = this.memory.cards().find((card) => card.bond === "name" && !this.spent.has(card.id));
    const card = name && this.memory.give(name.id);
    if (!card) return false;
    this.answer = "given";
    this.player.extract(this.yawTo(enemy.pos));
    enemy.receive();
    this.npc.receive();
    this.events.emit("given", { enemy, card, kept: this.memory.strength(name) });
    return true;
  }

  /** [E] inside the window: take the move. Returns false when there is nothing to take. */
  tryExtract(): boolean {
    const { plea } = this;
    if (plea) return this.give(plea);
    const open = this.extractState;
    if (!open) return false;
    const mine = this.inBelly;
    const mercy = this.yields(open.enemy);
    this.extractState = null;
    this.player.extract(this.yawTo(open.enemy.pos));
    const bond = mercy ? null : this.reclaimable(open.enemy);
    const card = bond && this.memory.reclaim(bond.id);
    if (card) {
      open.enemy.leave();
      this.npc.hollowOut();
      this.events.emit("reclaim", { enemy: open.enemy, card });
      return true;
    }
    if (mercy) {
      this.lower(open.enemy);
      return true;
    }
    if (open.enemy.def.kind === "boss" && mine) {
      // Your own memory comes first, before anything of his.
      this.forgetSwallowed(mine.id);
      if (mine.skill) this.cooldowns.delete(mine.skill);
      this.events.emit("regurgitate", { enemy: open.enemy, cards: [mine], torn: true });
      return true;
    }
    const taken = open.enemy.extract();
    if (!taken) {
      this.events.emit("extractFailed", { enemy: open.enemy });
      return false;
    }
    const ash = this.burnOut();
    const seed = STOLEN_CARDS[taken.skill];
    const { def, face } = open.enemy;
    const theirs = seed && def.kind === "grunt" ? { ...seed, text: lastWords(face), voice: face } : seed;
    const kept = theirs !== undefined && this.memory.steal(theirs) !== null;
    if (kept) {
      this.cooldowns.delete(taken.skill);
      if (theirs.blade) this.player.blade = BLADES[theirs.blade];
    }
    this.events.emit("extract", { enemy: open.enemy, ...taken, kept, ash });
    if (def.kind === "grunt") this.hollow(open.enemy);
    return true;
  }

  /** He has nothing left to fight for. The nearest light that nobody stands at is as good as anywhere. */
  private hollow(enemy: EnemyAI): void {
    const taken = (at: Vec2) => this.enemies.some((e) => e !== enemy && e.state === "empty" && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < 2);
    const far = (at: Vec2) => Math.hypot(at.x - enemy.pos.x, at.z - enemy.pos.z);
    const free = LIGHTS.filter((at) => !this.posts.has(at) && !taken(at)).sort((a, b) => far(a) - far(b))[0] ?? LIGHTS[0]!;
    this.posts.add(free);
    enemy.empty(free);
  }

  /** Blades available now: the starter plus the ones held by living stolen memories. */
  blades(): (keyof typeof BLADES)[] {
    const list: (keyof typeof BLADES)[] = ["katana"];
    for (const card of this.memory.state.active) {
      if (card?.blade && card.decay !== "Voided" && !list.includes(card.blade)) list.push(card.blade);
    }
    return list;
  }

  /** A stolen blade is only as strong as the memory that holds it. */
  get bladePower(): number {
    const { id, damage } = this.player.blade;
    if (id === "katana") return damage;
    const carriers = this.memory.state.active.filter((card) => card?.blade === id);
    return 1 + (damage - 1) * Math.max(0, ...carriers.map((card) => this.memory.strength(card)));
  }

  cycleBlade(): void {
    const list = this.blades();
    this.player.blade = BLADES[list[(list.indexOf(this.player.blade.id) + 1) % list.length]!];
  }

  /** Once in a run: the boss was called by that voice too, and he has not forgotten how to stop for it. */
  private startle(): boolean {
    if (this.heardName) return false;
    const boss = this.enemies.find((e) => e.def.kind === "boss" && e.alive && e.state !== "spawn" && e.state !== "stagger" && e.state !== "fading");
    if (!boss) return false;
    this.heardName = true;
    boss.falter();
    this.events.emit("startled", { enemy: boss });
    return true;
  }

  private setFrayed(on: boolean): void {
    if (on === this.frayed) return;
    this.frayed = on;
    this.events.emit("frayed", { on });
  }

  /** After a memory burned: whole again, with room to breathe. */
  recover(): void {
    this.setFrayed(false);
    // A key pressed before the fall must not fire by itself after it.
    this.waiting = null;
    this.blaze = null;
    this.composure = 100;
    this.sinceHit = 0;
    this.extractState = null;
    this.player.stand(2.4);
    if (!this.blades().includes(this.player.blade.id)) this.player.blade = BLADES.katana;
    for (const enemy of this.enemies) {
      const dx = enemy.pos.x - this.player.pos.x;
      const dz = enemy.pos.z - this.player.pos.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 7) enemy.interrupt(Math.atan2(dx, dz), 12 - distance);
    }
  }

  /** Everyone stands still: the ending screen shows a picture, not a walk cycle. */
  settle(): void {
    this.player.vel.x = this.player.vel.z = 0;
    Object.assign(this.player.prev, this.player.pos);
    this.player.prevYaw = this.player.yaw;
    for (const enemy of this.enemies) {
      Object.assign(enemy.prev, enemy.pos);
      enemy.prevYaw = enemy.yaw;
      enemy.speedNow = 0;
    }
  }

  reset(at: Vec2, yaw: number): void {
    this.enemies.length = 0;
    this.posts.clear();
    this.sentHome = 0;
    this.bystander = null;
    this.projectiles.length = 0;
    this.later.length = 0;
    this.swallowed.length = 0;
    this.cooldowns.clear();
    this.composure = 100;
    this.setFrayed(false);
    this.extractState = null;
    this.waiting = null;
    this.blaze = null;
    this.heardName = false;
    this.answer = null;
    this.answered = false;
    this.spent.clear();
    this.slowed = 0;
    this.sinceHit = this.sinceAttack = 99;
    this.player.reset(at, yaw);
  }

  private yawTo(point: Vec2): number {
    return Math.atan2(point.x - this.player.pos.x, point.z - this.player.pos.z);
  }

  /** A memory goes to the one who is reading when it can get to him, whoever stands nearer. */
  private mark(id: SkillId): EnemyAI | null {
    const { shape, lunge } = SKILLS[id];
    const reach = shape.kind === "lane" ? shape.length + lunge : shape.radius;
    return this.enemies.find((e) => e.state === "recite" && this.distanceTo(e) - e.def.radius < reach) ?? this.target;
  }

  private distanceTo(enemy: EnemyAI): number {
    return Math.hypot(enemy.pos.x - this.player.pos.x, enemy.pos.z - this.player.pos.z);
  }

  /** `inner`: it burns inside him, wherever he is. */
  private damageEnemy(enemy: EnemyAI, amount: number, knock: number, heavy: boolean, inner = false): void {
    if (!enemy.alive || enemy.state === "spawn" || (enemy.state === "fading" && !inner)) return;
    const support = this.npc.state.buff?.damage ?? 1;
    const open = enemy.state === "stagger" ? 1.35 : 1;
    // A fire asks nobody for help.
    const damage = inner ? amount : amount * support * open;
    if (enemy.state === "begging") {
      // A key that was already being mashed is no answer.
      if (enemy.time < PLEA.deaf) return;
      this.answer ??= "refused";
    } else if (this.begs(enemy, damage)) {
      enemy.beg();
      this.extractState = null;
      // Whatever was waiting for its moment was meant for somebody who could still fight.
      this.waiting = null;
      this.events.emit("enemyHit", { enemy, damage, killed: false, heavy });
      this.spill(enemy);
      this.events.emit("begging", { enemy });
      return;
    }
    const whole = !enemy.enraged;
    const killed = enemy.hit(damage, this.yawTo(enemy.pos), knock, inner);
    this.events.emit("enemyHit", { enemy, damage, killed, heavy });
    if (killed && enemy.def.kind === "boss") this.spill(enemy);
    else if (whole && enemy.enraged) this.events.emit("halved", { enemy });
  }

  /** A hit from the halved boss swallows one living skill, the ronin's own lessons first. */
  private swallow(enemy: EnemyAI): void {
    if (enemy.def.kind !== "boss" || !(enemy.enraged || this.answered) || this.swallowed.length >= BELLY) return;
    const food = this.memory.state.active.filter(
      (card) => card?.skill && card.decay !== "Voided" && !card.pinned && !this.swallowed.includes(card.id) && !this.spent.has(card.id),
    ) as MemoryCard[];
    if (!food.length) return;
    const own = food.filter((card) => card.domain === "Combat");
    const name = this.heardName ? food.filter((card) => card.skill === "goi_ten") : [];
    const pick = name.length ? name : own.length ? own : food;
    const card = pick[Math.floor(this.random() * pick.length)]!;
    this.swallowed.push(card.id);
    this.arm();
    enemy.digest();
    this.events.emit("swallow", { enemy, card });
  }

  /** The boss who would lose two letters for good if this memory were burned by hand now. Other people's memories do nothing to him. */
  feeds(card: MemoryCard): EnemyAI | null {
    if (card.origin !== "own") return null;
    return this.enemies.find((e) => e.def.kind === "boss" && e.alive && e.state !== "spawn" && e.state !== "begging") ?? null;
  }

  /** Whatever he has swallowed goes back to whom it belongs to. */
  private spill(enemy: EnemyAI): void {
    const cards = this.swallowed.splice(0).map((id) => this.memory.find(id)).filter((card) => card !== null);
    this.arm();
    if (cards.length) this.events.emit("regurgitate", { enemy, cards, torn: false });
  }

  /** Burning a memory the boss has swallowed burns him too, and one that is burned by hand burns him wherever it is. */
  private burnInside(card: MemoryCard, willing: boolean): void {
    const inside = this.swallowed.includes(card.id);
    if (inside) this.forgetSwallowed(card.id);
    const fed = willing ? this.feeds(card) : null;
    const boss = fed ?? (inside ? this.enemies.find((e) => e.alive && e.def.kind === "boss") : null);
    if (!boss) return;
    if (inside) this.events.emit("innerFire", { enemy: boss, card });
    if (fed) {
      fed.ash += 1;
      this.events.emit("charred", { enemy: fed, card });
    }
    this.damageEnemy(boss, fed ? ASH.damage : INNER_FIRE, 0, true, true);
    if (!inside) return;
    // He was in the middle of using it: the stroke burns out of his hands.
    const move = this.moveIn(card);
    if (boss.attacking && boss.move?.id === move && !boss.availableMoves().includes(move!)) boss.falter();
  }

  private playerStrike(attack: AttackDef, combo: number): void {
    const { player } = this;
    this.events.emit("swing", { combo, yaw: player.yaw });
    const reach = player.blade.reach;
    const shape = attack.shape.kind === "arc" ? { ...attack.shape, radius: attack.shape.radius * reach } : attack.shape;
    for (const enemy of [...this.enemies]) {
      // To a man on his knees the raised sword is the answer, from wherever it is raised.
      if (enemy.state === "begging" || inShape(player.pos, player.yaw, shape, enemy.pos, enemy.def.radius)) {
        this.damageEnemy(enemy, attack.damage * this.bladePower, combo === 2 ? 5 : 2.4, combo === 2);
      }
    }
  }

  private playerSkill(skill: SkillDef): void {
    const { player } = this;
    const card = this.memory.cards().find((c) => c.skill === skill.id);
    const blaze = card !== undefined && this.blaze === card.id;
    this.blaze = null;
    const strength = blaze ? 1 : Math.max(0.33, this.memory.strength(card));
    const damage = skill.damage * (0.55 + 0.45 * strength) * (blaze ? BLAZE : 1);
    // It is spent when the cut has landed, so whoever was called still has time to answer.
    if (blaze) {
      this.spent.add(card.id);
      this.later.push({ left: AFTERGLOW, run: () => this.consume(card.id) });
    }
    const origin = { ...player.pos };
    const yaw = player.yaw;
    const answered = skill.id !== "goi_ten" || this.npc.state.allegiance === "Ally";
    const startled = skill.id === "goi_ten" && this.startle();
    this.events.emit("skill", { skill, yaw, strength, answered, blaze, startled });
    const sweep = (knock: number) => {
      for (const enemy of [...this.enemies]) {
        if (inShape(origin, yaw, skill.shape, enemy.pos, enemy.def.radius)) this.damageEnemy(enemy, damage, knock, true);
      }
    };
    switch (skill.id) {
      case "nguyet_luan": {
        const bolt: Projectile = { pos: origin, prev: { ...origin }, yaw, speed: 15, life: 0.8, damage, struck: new Set() };
        this.projectiles.push(bolt);
        this.events.emit("projectile", bolt);
        break;
      }
      case "ta_duong":
        this.slowed = (2 + 2 * strength) * (blaze ? BLAZE : 1);
        break;
      case "goi_ten": {
        if (!answered) break;
        this.composure = Math.min(100, this.composure + 40 * strength);
        const target = this.target;
        // The lamp does not strike a man on his knees.
        if (target && target.state !== "begging") this.later.push({ left: 0.35, run: () => this.damageEnemy(target, damage, 3, true) });
        break;
      }
      case "thon_danh":
        for (const enemy of this.enemies) {
          const distance = this.distanceTo(enemy);
          if (!enemy.alive || distance > 7) continue;
          const pull = (enemy.def.kind === "boss" ? 0.35 : 1) * Math.max(0, distance - 1.6) * 6.4;
          enemy.interrupt(this.yawTo(enemy.pos) + Math.PI, enemy.def.kind === "boss" ? 0 : pull);
        }
        this.later.push({ left: 0.42, run: () => sweep(4) });
        break;
      case "nhat_thiem": {
        const struck = new Set(this.enemies.filter((e) => inShape(origin, yaw, skill.shape, e.pos, e.def.radius)));
        sweep(4);
        // The dash carries the edge: whoever only the end of it reaches is cut there, unless a blow has stopped it.
        this.later.push({
          left: skill.active,
          run: () => {
            if (player.state !== "skill") return;
            for (const e of [...this.enemies]) {
              if (!struck.has(e) && inShape(player.pos, yaw, skill.shape, e.pos, e.def.radius)) this.damageEnemy(e, damage, 4, true);
            }
          },
        });
        break;
      }
      default:
        sweep(skill.id === "thich_hon" ? 7 : 4);
    }
  }

  private enemyStrike(enemy: EnemyAI, move: MoveDef): void {
    this.events.emit("strike", { enemy, move });
    const { player } = this;
    if (player.state === "kneel" || !inShape(enemy.pos, enemy.yaw, move.shape, player.pos, player.radius)) return;
    if (player.parrying && move.parryable) {
      player.parryLanded = true;
      player.safe = Math.max(player.safe, 0.35);
      enemy.parried();
      const open: ExtractState = { enemy, left: EXTRACT_WINDOW };
      this.extractState = open;
      // The story counts the echo inside this event.
      this.events.emit("parry", { enemy, move });
      open.mercy = this.yields(enemy);
      return;
    }
    if (player.invulnerable) {
      this.events.emit("dodged", { enemy });
      return;
    }
    const damage = move.damage * (this.npc.state.buff?.guard ?? 1);
    this.composure = Math.max(0, this.composure - damage);
    this.sinceHit = 0;
    player.hurt(enemy.yaw, 5.5);
    this.events.emit("playerHit", { enemy, damage });
    if (this.composure <= 0) {
      // A memory that is already burning cannot be offered again as the price of standing up.
      for (const id of [...this.spent]) this.consume(id);
      player.kneel();
      const who = enemy.def.kind === "mentor" ? this.npc.speaker : enemy.def.name;
      this.events.emit("lethal", { cause: enemy.borrowed.has(move.id) && !move.steals ? tr`${move.name} của chính ngươi, trong tay ${who}` : tr`${move.name} của ${who}` });
    } else {
      this.swallow(enemy);
      if (this.composure <= FRAY) this.setFrayed(true);
    }
  }

  private fly(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const bolt = this.projectiles[i]!;
      bolt.life -= dt;
      Object.assign(bolt.prev, bolt.pos);
      bolt.pos.x += Math.sin(bolt.yaw) * bolt.speed * dt;
      bolt.pos.z += Math.cos(bolt.yaw) * bolt.speed * dt;
      for (const enemy of [...this.enemies]) {
        // While he fades there is nobody to be struck. He may stand in its way again in a moment.
        if (bolt.struck.has(enemy) || enemy.state === "fading") continue;
        if (Math.hypot(enemy.pos.x - bolt.pos.x, enemy.pos.z - bolt.pos.z) < enemy.def.radius + 1) {
          bolt.struck.add(enemy);
          this.damageEnemy(enemy, bolt.damage, 3, true);
        }
      }
      if (bolt.life <= 0) this.projectiles.splice(i, 1);
    }
  }

  private collide(): void {
    const { player } = this;
    const push = (a: Vec2, b: Vec2, gap: number, share: number) => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= gap || d < 1e-4) return;
      const k = (gap - d) / d;
      a.x -= dx * k * share;
      a.z -= dz * k * share;
      b.x += dx * k * (1 - share);
      b.z += dz * k * (1 - share);
    };
    const passing = player.state === "dodge" || (player.state === "skill" && player.skill?.id === "nhat_thiem");
    const alive = this.enemies.filter((e) => e.alive && e.state !== "fading");
    // The falling boss stays solid until he has burned away: nobody stands inside his robe.
    const falling = this.enemies.find((e) => (e.state === "dead" || e.state === "pupil") && e.def.kind === "boss");
    if (falling && !passing) push(player.pos, falling.pos, player.radius + falling.def.radius, 1);
    // Whoever stands there and does not know why does not step aside either.
    const lost = this.enemies.filter((e) => e.state === "empty");
    for (const enemy of lost) {
      if (!passing) push(player.pos, enemy.pos, player.radius + enemy.def.radius, 1);
      for (const other of alive) push(other.pos, enemy.pos, other.def.radius + enemy.def.radius, 1);
    }
    alive.forEach((enemy, i) => {
      if (!passing) push(player.pos, enemy.pos, player.radius + enemy.def.radius, enemy.def.kind === "boss" ? 0.95 : 0.6);
      for (const other of alive.slice(i + 1)) push(enemy.pos, other.pos, enemy.def.radius + other.def.radius + 0.3, 0.5);
    });
    for (const body of [player, ...this.enemies]) {
      const d = Math.hypot(body.pos.x, body.pos.z);
      const limit = LIMIT - (body === player ? 0 : 0.2);
      if (d > limit) {
        body.pos.x *= limit / d;
        body.pos.z *= limit / d;
      }
    }
  }
}
