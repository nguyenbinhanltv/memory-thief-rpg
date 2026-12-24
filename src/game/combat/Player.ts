import type { SkillId, Vec2 } from "../types";
import { angleDelta, BLADES, COMBO, SKILLS } from "./moves";
import type { AttackDef, BladeDef, SkillDef } from "./moves";

export type PlayerState = "move" | "attack" | "skill" | "parry" | "dodge" | "extract" | "hurt" | "kneel";
export type PlayerAction = "attack" | "parry" | "dodge";

export interface MoveIntent {
  /** World-space direction, length 0..1. */
  x: number;
  z: number;
}

export const PARRY_WINDOW = 0.26;
const PARRY_TOTAL = 0.46;
const DODGE_TIME = 0.42;
const DODGE_SAFE = 0.3;
const DODGE_DISTANCE = 3.5;
const EXTRACT_TIME = 0.5;
const HURT_TIME = 0.34;
const RUN_SPEED = 4.6;
const BUFFER = 0.22;

export interface PlayerHooks {
  /** An attack or skill reached its active phase. */
  strike(attack: AttackDef, combo: number): void;
  skill(skill: SkillDef): void;
}

/** The ronin's body: movement, combo, parry and dodge timing. No rendering, no React. */
export class Player {
  readonly pos: Vec2 = { x: 0, z: 0 };
  readonly prev: Vec2 = { x: 0, z: 0 };
  readonly vel: Vec2 = { x: 0, z: 0 };
  readonly radius = 0.4;
  yaw = Math.PI;
  /** Facing at the start of the tick, for drawing between two of them. */
  prevYaw = Math.PI;
  state: PlayerState = "move";
  time = 0;
  /** Index of the next cut in the chain. */
  combo = 0;
  /** Index of the cut being made now. */
  swingIndex = 0;
  blade: BladeDef = BLADES.katana;
  attack: AttackDef | null = null;
  skill: SkillDef | null = null;
  /** Seconds of invulnerability left. */
  safe = 0;
  /** Set when the last parry connected: the recovery is cancelled. */
  parryLanded = false;
  private readonly hooks: PlayerHooks;
  private buffered: { action: PlayerAction; left: number } | null = null;
  private struck = false;
  private dodgeX = 0;
  private dodgeZ = 0;
  private dodgeRest = 0;
  private comboLeft = 0;

  constructor(hooks: PlayerHooks) {
    this.hooks = hooks;
  }

  get parrying(): boolean {
    return this.state === "parry" && this.time <= PARRY_WINDOW;
  }

  get invulnerable(): boolean {
    return this.safe > 0 || (this.state === "dodge" && this.time < DODGE_SAFE);
  }

  /** Same 0..3 phase scale as the enemies. */
  get phase(): number {
    const def = this.state === "skill" ? this.skill : this.state === "attack" ? this.attack : null;
    if (!def) return 0;
    const rate = this.state === "attack" ? this.blade.speed : 1;
    const t = this.time * rate;
    if (t < def.windup) return t / def.windup;
    if (t < def.windup + def.active) return 1 + (t - def.windup) / def.active;
    return Math.min(3, 2 + (t - def.windup - def.active) / def.recovery);
  }

  get canAct(): boolean {
    if (this.state === "move") return true;
    if (this.state === "parry") return this.parryLanded;
    // Late recovery cancels keep the controls responsive.
    return (this.state === "attack" || this.state === "skill") && this.phase >= 2.35;
  }

  press(action: PlayerAction): void {
    this.buffered = { action, left: BUFFER };
  }

  useSkill(id: SkillId, faceYaw: number | null): boolean {
    // A move that was just torn out may be thrown straight back.
    const fromTheft = this.state === "extract" && this.time > 0.18;
    if (!this.canAct && !fromTheft && !(this.state === "attack" && this.phase >= 2)) return false;
    this.skill = SKILLS[id];
    this.enter("skill");
    if (faceYaw !== null) this.yaw = faceYaw;
    return true;
  }

  extract(faceYaw: number): void {
    this.yaw = faceYaw;
    this.enter("extract");
  }

  hurt(fromYaw: number, knock: number): void {
    this.enter("hurt");
    this.buffered = null;
    this.vel.x = Math.sin(fromYaw) * knock;
    this.vel.z = Math.cos(fromYaw) * knock;
  }

  kneel(): void {
    this.enter("kneel");
    this.vel.x = this.vel.z = 0;
  }

  stand(safeFor: number): void {
    this.enter("move");
    this.safe = safeFor;
  }

  /** `aim` is the yaw towards the soft-locked enemy, or null. */
  update(dt: number, intent: MoveIntent, aim: number | null, targetDistance: number): void {
    this.prev.x = this.pos.x;
    this.prev.z = this.pos.z;
    this.prevYaw = this.yaw;
    this.time += dt;
    this.safe = Math.max(0, this.safe - dt);
    this.dodgeRest = Math.max(0, this.dodgeRest - dt);
    this.comboLeft = Math.max(0, this.comboLeft - dt);
    if (this.comboLeft === 0 && this.state !== "attack") this.combo = 0;

    if (this.buffered) {
      this.buffered.left -= dt;
      if (this.tryBuffered(this.buffered.action, intent, aim)) this.buffered = null;
      else if (this.buffered.left <= 0) this.buffered = null;
    }

    switch (this.state) {
      case "move":
        this.run(dt, intent, aim);
        break;
      case "attack":
      case "skill":
        this.swing(dt, targetDistance);
        break;
      case "parry":
        this.brake(dt, 16);
        if (this.time >= PARRY_TOTAL || (this.parryLanded && this.time > 0.12)) this.enter("move");
        break;
      case "dodge": {
        const t = Math.min(1, this.time / DODGE_TIME);
        const speed = (DODGE_DISTANCE / DODGE_TIME) * 1.7 * (1 - t) ** 0.7;
        this.vel.x = this.dodgeX * speed;
        this.vel.z = this.dodgeZ * speed;
        if (this.time >= DODGE_TIME) {
          this.enter("move");
          this.dodgeRest = 0.12;
        }
        break;
      }
      case "extract":
        this.brake(dt, 14);
        if (this.time >= EXTRACT_TIME) this.enter("move");
        break;
      case "hurt":
        this.brake(dt, 7);
        if (this.time >= HURT_TIME) this.enter("move");
        break;
      case "kneel":
        this.brake(dt, 20);
        break;
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
  }

  reset(at: Vec2, yaw: number): void {
    this.pos.x = this.prev.x = at.x;
    this.pos.z = this.prev.z = at.z;
    this.vel.x = this.vel.z = 0;
    this.yaw = this.prevYaw = yaw;
    this.safe = 0;
    this.combo = 0;
    this.buffered = null;
    this.blade = BLADES.katana;
    this.enter("move");
  }

  private enter(state: PlayerState): void {
    this.state = state;
    this.time = 0;
    this.struck = false;
    this.parryLanded = false;
  }

  private tryBuffered(action: PlayerAction, intent: MoveIntent, aim: number | null): boolean {
    if (action === "dodge") {
      // A dodge may cancel anything except being hit or an already active cut.
      const committed = (this.state === "attack" || this.state === "skill") && this.phase < 2 && this.struck;
      if (this.state === "hurt" || this.state === "kneel" || this.state === "dodge" || committed || this.dodgeRest > 0) return false;
      const length = Math.hypot(intent.x, intent.z);
      this.dodgeX = length > 0.1 ? intent.x / length : -Math.sin(this.yaw);
      this.dodgeZ = length > 0.1 ? intent.z / length : -Math.cos(this.yaw);
      if (length > 0.1) this.yaw = Math.atan2(this.dodgeX, this.dodgeZ);
      this.enter("dodge");
      return true;
    }
    if (action === "parry") {
      const windup = (this.state === "attack" || this.state === "skill") && this.phase < 1;
      if (!this.canAct && !windup) return false;
      if (aim !== null) this.yaw = aim;
      this.enter("parry");
      return true;
    }
    const chaining = this.state === "attack" && this.phase >= 2.2;
    if (!this.canAct && !chaining) return false;
    if (aim !== null) this.yaw = aim;
    else if (Math.hypot(intent.x, intent.z) > 0.1) this.yaw = Math.atan2(intent.x, intent.z);
    const index = this.comboLeft > 0 || chaining ? this.combo : 0;
    this.attack = COMBO[index]!;
    this.enter("attack");
    this.combo = this.swingIndex = index;
    return true;
  }

  private swing(dt: number, targetDistance: number): void {
    const def = (this.state === "skill" ? this.skill : this.attack)!;
    const phase = this.phase;
    if (phase >= 1 && phase < 2) {
      // Step into the cut, but stop at the target unless the skill passes through it.
      const through = this.state === "skill" && this.skill!.id === "nhat_thiem";
      const speed = through || targetDistance > 1.25 ? def.lunge / def.active : 0;
      this.vel.x = Math.sin(this.yaw) * speed;
      this.vel.z = Math.cos(this.yaw) * speed;
    } else this.brake(dt, 18);
    if (phase >= 1 && !this.struck) {
      this.struck = true;
      if (this.state === "skill") this.hooks.skill(this.skill!);
      else {
        this.hooks.strike(this.attack!, this.combo);
        this.combo = (this.combo + 1) % COMBO.length;
      }
    }
    if (phase >= 3) {
      this.comboLeft = 0.35;
      this.enter("move");
    }
  }

  private run(dt: number, intent: MoveIntent, aim: number | null): void {
    const length = Math.min(1, Math.hypot(intent.x, intent.z));
    const k = 1 - Math.exp(-dt * 13);
    this.vel.x += (intent.x * RUN_SPEED - this.vel.x) * k;
    this.vel.z += (intent.z * RUN_SPEED - this.vel.z) * k;
    const want = aim ?? (length > 0.1 ? Math.atan2(intent.x, intent.z) : null);
    if (want !== null) this.yaw += angleDelta(this.yaw, want) * (1 - Math.exp(-dt * 12));
  }

  private brake(dt: number, rate: number): void {
    const k = Math.exp(-dt * rate);
    this.vel.x *= k;
    this.vel.z *= k;
  }
}
