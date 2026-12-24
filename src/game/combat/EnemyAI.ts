import { around } from "../engine/around";
import type { Body } from "../engine/around";
import type { SkillId, Vec2 } from "../types";
import { ASH, angleDelta, BOSS_PHASE_TWO, ENEMIES, MOVES, RECITE, STANDS_UP, WANDERS } from "./moves";
import type { EnemyDef, EnemyKind, MoveDef, MoveId } from "./moves";

export type EnemyState =
  | "spawn"
  | "approach"
  | "windup"
  | "active"
  | "recover"
  | "stagger"
  | "hurt"
  /** The boss lets go of his shape, and then reads his own name far away. */
  | "fading"
  | "recite"
  | "dead"
  | "left"
  /** The boss on his knees, and after somebody gave him a name. */
  | "begging"
  | "pupil"
  /** A soldier whose move was stolen. He no longer knows why he is standing here. */
  | "empty"
  /** He has it back, and there is somewhere he has to be. */
  | "home";

export interface AIContext {
  target: Vec2;
  random: () => number;
  /** The director allows one new attack at a time. */
  mayAttack: boolean;
  /** 1 = normal speed. The Tà Dương skill lowers it. */
  pace: number;
  /** Whom somebody with no more part in this has to walk round. */
  crowd?: readonly Body[];
}

export interface AIEvents {
  windup?(enemy: EnemyAI, move: MoveDef): void;
  strike?(enemy: EnemyAI, move: MoveDef): void;
  /** A light enemy stops flinching and answers. */
  brace?(enemy: EnemyAI): void;
  recite?(enemy: EnemyAI, how: Reading): void;
}

/** He melts away, starts to read somewhere else, and finishes or does not. */
export type Reading = "gone" | "start" | "done" | "broken";

export const SPAWN_TIME = 1.4;
export const EXTRACT_WINDOW = 1.2;
/** Flinches a light enemy takes before it braces, and how long it then stands its ground. */
const FLINCH_LIMIT = 2;
const POISE_TIME = 1.2;

/**
 * Telegraphed melee AI without any rendering: approach, wind up, strike, recover. A parry drops it
 * into `stagger` for the extract window; extracting removes the parried move for good.
 */
/** Nobody to fight, for whatever reason. */
const GONE = new Set<EnemyState>(["dead", "left", "pupil", "empty", "home"]);

export class EnemyAI {
  readonly def: EnemyDef;
  readonly pos: Vec2;
  readonly prev: Vec2;
  yaw = 0;
  prevYaw = 0;
  hp: number;
  state: EnemyState = "spawn";
  /** Seconds in the current state. */
  time = 0;
  move: MoveDef | null = null;
  readonly stolen = new Set<MoveId>();
  /** Soldiers only: which of them he is. It decides what he still remembers. */
  face = 0;
  /** Moves of the ronin's own that he can use while he holds the memory. */
  readonly borrowed = new Set<MoveId>();
  /** Scales the current move's windup (boss phase two). */
  windupTime = 0;
  /** Ground speed, for the walk cycle. */
  speedNow = 0;
  private readonly cooldowns = new Map<MoveId, number>();
  private readonly events: AIEvents;
  private think = 0.6;
  private orbit = 1;
  private hurtFor = 0;
  private pace = 1;
  private flinches = 0;
  private poise = 0;
  /** Nothing in reach is ready, but something shorter is: walk in instead of circling. */
  private closing = false;
  /** How many memories have been burned against him. What they took out of his name stays out. */
  ash = 0;
  /** How often he has read his name in this fight. */
  readings = 0;
  /** Damage since the last reading, and what this one may still give back. */
  private worn = 0;
  private mend = 0;
  /** He has eaten since: the next cut sends him off to read, however little he has lost. */
  private fed = false;
  /** Seconds he still tastes what he has eaten. He says what it was, and only then goes off to read. */
  private chew = 0;
  private broken = false;
  /** He was called by nobody: when he is there he stands open for a moment, looking round. */
  unsure = false;
  /** Where somebody goes who has no more part in this. */
  private post: Vec2 | null = null;
  private knockX = 0;
  private knockZ = 0;

  constructor(kind: EnemyKind, at: Vec2, events: AIEvents = {}) {
    this.def = ENEMIES[kind];
    this.hp = this.def.hp;
    this.pos = { ...at };
    this.prev = { ...at };
    this.events = events;
  }

  get alive(): boolean {
    return !GONE.has(this.state);
  }

  /** All the strength he can still have. */
  private get most(): number {
    return this.def.hp - ASH.damage * this.ash;
  }

  /** Half his name was gone at some point. Reading gives strength back, but not that. */
  get enraged(): boolean {
    if (this.def.kind === "boss" && this.hp <= this.def.hp * BOSS_PHASE_TWO.at) this.broken = true;
    return this.broken;
  }

  get attacking(): boolean {
    return this.state === "windup" || this.state === "active";
  }

  /** Real seconds until the current strike lands, or null. Slowed enemies give more warning, not less. */
  get strikeIn(): number | null {
    return this.state === "windup" ? (this.windupTime - this.time) / this.pace : null;
  }

  /** 0..1 windup, 1..2 active, 2..3 recovery: drives poses and telegraphs. */
  get phase(): number {
    if (!this.move) return 0;
    if (this.state === "windup") return Math.min(1, this.time / this.windupTime);
    if (this.state === "active") return 1 + Math.min(1, this.time / this.move.active);
    if (this.state === "recover") return 2 + Math.min(1, this.time / this.move.recovery);
    return 0;
  }

  availableMoves(): MoveId[] {
    return [...new Set([...this.ownMoves(), ...this.borrowed])];
  }

  private ownMoves(): MoveId[] {
    return this.def.moves.filter((id) => !this.stolen.has(id));
  }

  /** Moves of his own that still carry a skill fragment. */
  fragments(): MoveDef[] {
    return this.ownMoves()
      .map((id) => MOVES[id])
      .filter((move) => move.steals);
  }

  update(dt: number, ctx: AIContext): void {
    this.prev.x = this.pos.x;
    this.prev.z = this.pos.z;
    this.prevYaw = this.yaw;
    this.speedNow = 0;
    if (!this.alive) {
      this.time += dt;
      if (this.post && (this.state === "empty" || this.state === "home")) this.wander(this.post, dt, ctx.crowd ?? []);
      return;
    }
    this.pace = ctx.pace;
    this.chew = Math.max(0, this.chew - dt);
    const step = dt * (this.state === "stagger" || this.state === "begging" ? 1 : ctx.pace);
    this.time += step;
    this.poise = Math.max(0, this.poise - step);
    for (const [id, left] of this.cooldowns) this.cooldowns.set(id, left - step);
    this.pos.x += this.knockX * dt;
    this.pos.z += this.knockZ * dt;
    const damp = Math.exp(-dt * 7);
    this.knockX *= damp;
    this.knockZ *= damp;

    const dx = ctx.target.x - this.pos.x;
    const dz = ctx.target.z - this.pos.z;
    const distance = Math.hypot(dx, dz);
    const facing = Math.atan2(dx, dz);

    switch (this.state) {
      case "spawn":
        this.yaw = facing;
        if (this.time >= SPAWN_TIME) this.enter("approach");
        else break;
        // Nobody has told him where to look.
        if (this.unsure) this.falter();
        break;
      case "approach":
        this.turn(facing, step, 5);
        this.walk(step, distance, facing);
        this.think -= step;
        if (this.think <= 0 && ctx.mayAttack) this.choose(distance, ctx.random);
        break;
      case "windup":
        // Tracks the target early in the windup, then commits.
        if (this.time < this.windupTime * 0.62) this.turn(facing, step, 4.2);
        if (this.time >= this.windupTime) {
          this.enter("active");
          this.events.strike?.(this, this.move!);
        }
        break;
      case "fading":
        if (this.time < RECITE.gone) break;
        Object.assign(this.pos, this.farFrom(ctx.target));
        Object.assign(this.prev, this.pos);
        this.knockX = this.knockZ = 0;
        this.yaw = this.prevYaw = Math.atan2(ctx.target.x - this.pos.x, ctx.target.z - this.pos.z);
        this.enter("recite");
        this.events.recite?.(this, "start");
        break;
      case "recite": {
        this.turn(facing, step, 5);
        const back = Math.max(0, Math.min(this.mend, (RECITE.heal / RECITE.time) * step, this.most - this.hp));
        this.mend -= back;
        this.hp += back;
        if (this.time < RECITE.time) break;
        this.events.recite?.(this, "done");
        this.rest(ctx.random);
        this.think = 0;
        // Whatever he ate he tries out first.
        const taste = [...this.borrowed].map((id) => MOVES[id]).find((m) => (this.cooldowns.get(m.id) ?? 0) <= 0 && distance <= m.range[1] + this.def.radius);
        if (taste) this.begin(taste);
        break;
      }
      case "active": {
        const move = this.move!;
        const speed = move.lunge / move.active;
        // Do not run through the target.
        if (distance > this.def.radius + 0.9) {
          this.pos.x += Math.sin(this.yaw) * speed * step;
          this.pos.z += Math.cos(this.yaw) * speed * step;
        }
        if (this.time >= move.active) {
          if (move.chain && !this.stolen.has(move.chain)) this.begin(MOVES[move.chain]);
          else this.enter("recover");
        }
        break;
      }
      case "recover":
        if (this.time >= this.move!.recovery) this.rest(ctx.random);
        break;
      case "stagger":
        if (this.time >= EXTRACT_WINDOW) this.rest(ctx.random);
        break;
      case "begging":
        this.turn(facing, step, 3);
        break;
      case "hurt":
        if (this.time >= this.hurtFor) this.rest(ctx.random);
        break;
    }
  }

  /** The player parried the current strike. */
  parried(): void {
    this.enter("stagger");
    this.push(this.yaw + Math.PI, 2.6);
  }

  /** Take one fragment: the parried move first, otherwise any the enemy still has. */
  extract(): { move: MoveDef; skill: SkillId } | null {
    if (this.state !== "stagger") return null;
    const options = this.fragments();
    const move = options.find((m) => m.id === this.move?.id) ?? options[0];
    if (!move?.steals) return null;
    this.stolen.add(move.id);
    return { move, skill: move.steals };
  }

  /** Get a stolen move back: the thief burned it. */
  recall(skill: SkillId): MoveDef | null {
    for (const id of this.stolen) {
      if (MOVES[id].steals !== skill) continue;
      this.stolen.delete(id);
      return MOVES[id];
    }
    return null;
  }

  /** Returns true when this hit killed the enemy. */
  hit(damage: number, fromYaw: number, knock: number, inner = false): boolean {
    // There is nobody there to cut. A fire in his belly goes where he goes.
    if (!this.alive || (this.state === "fading" && !inner)) return false;
    this.hp = Math.max(0, this.hp - damage);
    this.push(fromYaw, this.def.kind === "boss" ? knock * 0.25 : knock);
    if (this.hp <= 0) {
      this.enter("dead");
      return true;
    }
    if (this.state === "recite") this.cutOff();
    else if (this.def.kind === "boss") {
      // He reads to get back what the sword took. For a fire there is nothing to read.
      if (!inner) this.worn += damage;
      if ((this.worn >= RECITE.after || this.fed) && this.readings < RECITE.most && this.chew <= 0 && (this.state === "approach" || this.state === "recover")) this.fade();
    }
    // Light enemies flinch out of anything but a committed strike, until they have had enough.
    if (this.def.kind === "grunt" && this.poise <= 0 && (this.state === "approach" || this.state === "recover")) {
      this.flinches += 1;
      this.hurtFor = 0.28;
      this.enter("hurt");
    }
    return false;
  }

  /** Something stops him dead: open to blows, but nobody parried, so there is nothing to take. */
  falter(): void {
    if (!this.alive || this.state === "spawn" || this.state === "stagger" || this.state === "fading" || this.state === "begging") return;
    this.move = null;
    this.enter("stagger");
  }

  /** At his last letter he would rather have one name than live. */
  beg(): void {
    this.hp = 1;
    this.move = null;
    this.knockX = this.knockZ = 0;
    this.enter("begging");
  }

  /** Somebody gave him one. He is nobody's enemy any more. */
  receive(): void {
    this.enter("pupil");
  }

  /** Robbed. The blade goes down, and he walks to the nearest light. */
  empty(post: Vec2): void {
    this.move = null;
    this.knockX = this.knockZ = 0;
    this.post = post;
    this.enter("empty");
  }

  /** What was taken from him is his again. */
  goHome(way: Vec2): void {
    this.post = way;
    this.enter("home");
  }

  private wander(goal: Vec2, dt: number, crowd: readonly Body[]): void {
    // He needs a moment to notice that nothing holds him, or that something is there again.
    if (this.time < WANDERS.waits) return;
    const home = this.state === "home";
    // Somebody who will not let him through does not keep him for ever.
    const clear = home && this.time > WANDERS.patience ? goal : around(this.pos, goal, crowd);
    this.walkTo(clear, home ? WANDERS.home : WANDERS.speed, dt, Math.atan2(goal.x, goal.z));
    if (home && this.pos.z < WANDERS.gone) this.enter("left");
  }

  private walkTo(goal: Vec2, speed: number, dt: number, rest: number): void {
    const dx = goal.x - this.pos.x;
    const dz = goal.z - this.pos.z;
    const distance = Math.hypot(dx, dz);
    const walks = distance > 0.15;
    this.speedNow = walks ? Math.min(speed, distance * 2) : 0;
    if (walks) {
      this.pos.x += (dx / distance) * this.speedNow * dt;
      this.pos.z += (dz / distance) * this.speedNow * dt;
    }
    this.turn(walks ? Math.atan2(dx, dz) : rest, dt, 3);
  }

  /** He is nobody's enemy, and there is a lamp to go after. He gets up first. */
  follow(goal: Vec2, eyes: Vec2, dt: number): void {
    if (this.state !== "pupil" || this.time < STANDS_UP + 0.6) return;
    this.walkTo(goal, 1.5, dt, Math.atan2(eyes.x - this.pos.x, eyes.z - this.pos.z));
  }

  /** Walk out of the fight without dying. */
  leave(): void {
    this.move = null;
    this.enter("left");
  }

  /** Mercy after a purge: drop the attack and step back. */
  interrupt(fromYaw: number, knock: number): void {
    if (!this.alive || this.state === "spawn" || this.state === "fading" || this.state === "begging") return;
    if (this.state === "recite") return this.cutOff();
    // An open extract window survives being thrown around.
    if (this.state === "stagger") return this.push(fromYaw, knock);
    this.hurtFor = 0.7;
    this.enter("hurt");
    this.push(fromYaw, knock);
  }

  /** Test hook: start a given move now. */
  force(id: MoveId): void {
    if (this.alive) this.begin(MOVES[id]);
  }

  /** A memory went down. He wants to be alone with it for a moment, and then he tries it out. */
  digest(): void {
    this.fed = true;
    this.chew = 2.4;
  }

  private fade(): void {
    this.mend = Math.min(RECITE.heal, this.worn);
    this.worn = 0;
    this.fed = false;
    this.readings += 1;
    this.move = null;
    this.enter("fading");
    this.events.recite?.(this, "gone");
  }

  /** Somebody would not let him finish. */
  private cutOff(): void {
    this.events.recite?.(this, "broken");
    this.falter();
  }

  /** The place on the stones furthest from the ronin, on his own side when there is a choice: he should stay in the picture. */
  private farFrom(target: Vec2): Vec2 {
    const away = Math.atan2(this.pos.x - target.x, this.pos.z - target.z);
    let best = { x: this.pos.x, z: this.pos.z };
    let room = -1;
    for (let i = 0; i < 12; i++) {
      const a = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55;
      const at = { x: target.x + Math.sin(a) * RECITE.reach, z: target.z + Math.cos(a) * RECITE.reach };
      const shrink = Math.min(1, RECITE.edge / Math.hypot(at.x, at.z));
      at.x *= shrink;
      at.z *= shrink;
      const gap = Math.hypot(at.x - target.x, at.z - target.z);
      if (gap > room + 0.4) [best, room] = [at, gap];
    }
    return best;
  }

  private push(yaw: number, speed: number): void {
    this.knockX += Math.sin(yaw) * speed;
    this.knockZ += Math.cos(yaw) * speed;
  }

  private enter(state: EnemyState): void {
    this.state = state;
    this.time = 0;
  }

  private rest(random: () => number): void {
    this.closing = false;
    this.move = null;
    this.enter("approach");
    this.think = 0.12 + random() * (this.enraged ? 0.25 : 0.6);
    if (random() < 0.5) this.orbit = -this.orbit;
    if (this.flinches >= FLINCH_LIMIT) {
      this.flinches = 0;
      this.poise = POISE_TIME;
      this.think = 0;
      this.events.brace?.(this);
    }
  }

  private begin(move: MoveDef): void {
    this.closing = false;
    this.move = move;
    this.windupTime = move.windup * (this.enraged ? BOSS_PHASE_TWO.windup : 1);
    this.cooldowns.set(move.id, move.cooldown * (this.enraged ? BOSS_PHASE_TWO.cooldown : 1) + move.windup);
    this.enter("windup");
    this.events.windup?.(this, move);
  }

  private choose(distance: number, random: () => number): void {
    const options = this.availableMoves()
      .map((id) => MOVES[id])
      .filter((m) => (this.cooldowns.get(m.id) ?? 0) <= 0 && distance >= m.range[0] && distance <= m.range[1] + this.def.radius);
    const total = options.reduce((sum, m) => sum + m.weight, 0);
    let pick = random() * total;
    for (const move of options) {
      pick -= move.weight;
      if (pick <= 0) return this.begin(move);
    }
    this.think = 0.15;
    this.closing = this.availableMoves().some((id) => {
      const move = MOVES[id];
      return move.weight > 0 && (this.cooldowns.get(id) ?? 0) <= 0 && distance > move.range[1] + this.def.radius;
    });
  }

  private walk(dt: number, distance: number, facing: number): void {
    // Close in when an attack is due, otherwise circle at spacing distance.
    const want = this.closing || this.think <= 0 ? 1.7 + this.def.radius : this.def.spacing;
    const radial = Math.max(-1, Math.min(1, (distance - want) / 0.8));
    const tangent = Math.abs(radial) < 0.8 ? 0.42 * this.orbit : 0;
    const vx = Math.sin(facing) * radial + Math.cos(facing) * tangent;
    const vz = Math.cos(facing) * radial - Math.sin(facing) * tangent;
    this.pos.x += vx * this.def.speed * dt;
    this.pos.z += vz * this.def.speed * dt;
    this.speedNow = Math.hypot(vx, vz) * this.def.speed;
  }

  private turn(to: number, dt: number, rate: number): void {
    const d = angleDelta(this.yaw, to);
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }
}
