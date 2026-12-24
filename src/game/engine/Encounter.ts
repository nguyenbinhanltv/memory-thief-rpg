import type { CombatSystem } from "../combat/CombatSystem";
import { PLEA } from "../combat/moves";
import type { EnemyAI } from "../combat/EnemyAI";
import { decideEnding, endingText } from "../narrative/endings";
import type { RunSummary } from "../narrative/endings";
import type { NPCSystem, Stage } from "../narrative/NPCSystem";
import type { Vec2 } from "../types";
import { around } from "./around";
import { Emitter } from "./Emitter";
import type { MemoryEngine } from "./MemoryEngine";

export interface EncounterEvents {
  stage: Stage;
  /** The gate stands open, or somebody has a reason to stay after all. */
  way: boolean;
  /** Something under the gate has said the ronin's name, for the first, second or third time. */
  calls: number;
  ended: RunSummary;
}

export interface SpawnPoints {
  player: Vec2;
  mentor: Vec2;
  boss: Vec2;
  grunts: [Vec2, Vec2];
}

/** Seconds a player who goes nowhere is left alone with what is left. Then the story closes without him. */
export const FAREWELL = 25;
/**
 * The way down: between the two northern stone lanterns, where the stone ends in front of the gate. `stand`: seconds
 * somebody has to mean it, `linger`: and somebody who was already standing there when it opened,
 * `wait`: and somebody who has overtaken the master and his lamp. `ahead`: where the master waits with his lamp, `behind`: his other pupil.
 */
export const WAY = { z: -7.6, half: 2.6, stand: 0.5, linger: 4, wait: 6, ahead: { x: 1.3, z: -6.9 }, behind: { x: -2.3, z: -5.7 }, near: 3.5 } as const;
/** Nobody speaks for this long after the boss's last words. */
export const EULOGY = 3.6;
/** The master waits this long after the last soldier, and the boss a while longer. */
const BREATH = 1.8;
const BOSS_COMES = 8.9;
/** When it calls, in the same silence, and not before the master has said not to answer. From the second call on there may be an answer, but not from a key that was still being mashed. */
export const CALLS = [4.9, 6.3, 7.7] as const;
export const CALL_DEAF = 0.8;
/** Seconds a soldier has for the rest of his sentence. Nothing calls, comes or can be answered while he speaks, nor while the master says his word about it. */
const GIFT = 4.2;
/** Whoever was busy with a soldier gets this long to answer before the boss is there. */
const ANSWERS_WITHIN = 2;
/** Whoever walks on towards the gate in this silence has given his answer too. */
const NORTH = -3;
/** The first word about a burned evening is about the ronin. This much later he looks down. */
const LOOKS = 6;
/** Long enough to read and hear a line of his before the next one may follow. */
const HEARD = 3.2;
/** How much later the second soldier of a pair arrives, when he does. */
const STRAGGLE = 1.8;

/** The order of the vertical slice: talk, two waves, the boss, whatever the Mentor became, an ending. */
export class Encounter {
  readonly events = new Emitter<EncounterEvents>();
  stage: Stage = "prologue";
  wave = 0;
  time = 0;
  boss: EnemyAI | null = null;
  mentorFoe: EnemyAI | null = null;
  /** Where the Mentor stands. The view and the AI share it. */
  mentorAt: Vec2;
  private readonly combat: CombatSystem;
  private readonly npc: NPCSystem;
  private readonly memory: MemoryEngine;
  private readonly points: SpawnPoints;
  private rest = 0;

  private deal = 0;
  /** Seconds since the master last said anything. */
  private sinceLine = 99;
  /** Seconds of silence left over the dead boss. */
  private eulogy = 0;
  /** He had something else to say first. His word for the dead is still to come. */
  private owed = false;
  /** Nothing holds the ronin here any more: whoever walks to the gate goes down the mountain. */
  way = false;
  /** He was not standing there already when it opened, or he has left the spot since. */
  private free = false;
  private stood = 0;
  private spot: Vec2 = { x: 0, z: 0 };
  /** The master has had his word at the gate. */
  private led = false;
  /** Seconds until the master looks at the water: the evening has burned, and it is still down there. */
  private look: number | null = null;
  /** What he still wants to say about a soldier. Each of the two only once. */
  private due: "emptied" | "returned" | "unanswered" | null = null;
  private readonly spoken = new Set<string>();
  /** How often it has called, and the seconds since the second time. */
  calls = 0;
  private since = 0;
  private gift = 0;
  /** The ronin has stood on this side of the courtyard since the last soldier. */
  private south = false;
  /** When he warned that the halved boss swallows memories, and whether something else took the place of it before it was read. */
  private warned = -99;
  private unread = false;
  /** Once more is enough. */
  private repeated = false;
  /** Seconds the boss has been asking for a name. */
  private asked = 0;
  /** Seconds until the master greets the pupil who has come back. */
  private welcome = 0;
  /** Seconds until the late one of the pair arrives. */
  private straggler: number | null = null;
  /** The master has seen the boss use one of his lessons. */
  private lessonLost = false;

  constructor(combat: CombatSystem, npc: NPCSystem, memory: MemoryEngine, points: SpawnPoints) {
    this.combat = combat;
    this.npc = npc;
    this.memory = memory;
    this.points = points;
    this.mentorAt = { ...points.mentor };
    combat.events.on("parry", ({ enemy }) => {
      if (enemy === this.mentorFoe) npc.echo();
    });
    // Silence begins with the blow and not a tick later: whatever burned to strike it is no longer his to discuss.
    combat.events.on("enemyHit", ({ enemy, killed }) => {
      if (killed && enemy === this.boss) npc.hushed = combat.enemies.every((e) => !e.alive);
    });
    combat.events.on("begging", () => (npc.pleading = true));
    combat.events.on("extract", ({ enemy }) => enemy.def.kind === "grunt" && (this.due = "emptied"));
    combat.events.on("returned", () => {
      this.due = "returned";
      // The soldier speaks first.
      this.sinceLine = 0;
      this.gift = GIFT;
      this.since = 0;
      if (this.calls >= 2) this.rest = Math.min(this.rest, BOSS_COMES - ANSWERS_WITHIN);
      // Time for him to walk home.
      if (this.stage === "aftermath") this.rest = 0;
    });
    combat.events.on("frayed", ({ on }) => on && npc.bark("frayed"));
    npc.events.on("line", ({ id }) => {
      this.sinceLine = 0;
      if (id.startsWith("half-")) {
        this.warned = this.time;
        this.unread = false;
      } else if (this.time - this.warned < HEARD && !this.repeated) this.unread = this.repeated = true;
    });
    memory.events.on("purge", ({ card }) => {
      if (card.layer === "twilight") this.look = LOOKS;
    });
    combat.events.on("halved", () => npc.bark("bossHalf"));
    combat.events.on("recite", ({ enemy, how }) => {
      if (how === "start" && enemy.readings === 1) npc.bark("recite");
    });
    combat.events.on("windup", ({ move }) => {
      if (this.lessonLost || (move.id !== "s_thiem" && move.id !== "s_nguyet")) return;
      this.lessonLost = true;
      npc.bark("borrowed");
    });
    npc.events.on("engage", () => {
      if (!this.mentorFoe) this.mentorFoe = combat.spawn("mentor", this.mentorAt);
    });
  }

  /** The master is about to greet the other pupil. */
  get welcoming(): boolean {
    return this.welcome > 0;
  }

  get hushed(): boolean {
    return this.eulogy > 0 && this.combat.enemies.every((e) => !e.alive);
  }

  update(dt: number): void {
    if (this.stage === "ended") return;
    this.time += dt;
    this.sinceLine += dt;
    // Nobody changes sides or draws a staff over a dying man.
    if (this.eulogy <= 0) this.npc.update(dt);
    this.lookDown(dt);
    this.remark();
    this.combat.bystander = this.mentorFoe?.alive || this.npc.state.defeated ? null : this.mentorAt;
    const { player, enemies } = this.combat;
    const quiet = enemies.every((e) => !e.alive);
    // Nothing arrives and nothing ends while somebody is talking.
    const calm = this.npc.inConversation ? 0 : dt;
    switch (this.stage) {
      case "prologue":
        // Crossing the centre of the courtyard starts the fight.
        if (!this.npc.inConversation && player.pos.z < 0.6) this.begin();
        break;
      case "wave": {
        if (this.straggler !== null) {
          this.rest = 0;
          if ((this.straggler -= dt) <= 0) {
            this.straggler = null;
            this.combat.spawn("grunt", this.places()[1]);
          }
          break;
        }
        if (!quiet) {
          this.rest = 0;
          break;
        }
        // He may still be talking about what burned to win. The next word waits for that, and the boss with it.
        const talks = this.wave === 2 && this.rest < BREATH && this.rest + calm >= BREATH && this.sinceLine < HEARD;
        this.gift = Math.max(0, this.gift - calm);
        const still = talks || this.gift > 0 ? 0 : calm;
        this.rest += still;
        if (this.wave === 2) this.listen(still, player.pos.z);
        else if (this.rest > 1.6) this.spawnWave(2);
        break;
      }
      case "boss":
        if (this.unread && this.sinceLine >= HEARD && this.boss?.alive && this.boss.state !== "begging") this.npc.bark("bossHalf");
        if (this.boss?.state === "begging") {
          const before = this.asked;
          this.asked += dt;
          if (before < PLEA.master && this.asked >= PLEA.master) this.npc.bark("plea");
        }
        if (this.boss?.state === "pupil") {
          // Nobody has died. There is nothing to be silent about.
          this.npc.pleading = false;
          this.stage = "aftermath";
          this.rest = 0;
          this.welcome = PLEA.welcome;
          this.npc.setStage("aftermath");
          this.events.emit("stage", this.stage);
        } else if (this.boss && !this.boss.alive) {
          this.stage = "aftermath";
          this.rest = 0;
          this.npc.plea = this.combat.answer;
          this.npc.pleading = false;
          this.eulogy = EULOGY;
          this.npc.hushed = this.hushed;
          this.events.emit("stage", this.stage);
        }
        break;
      case "aftermath":
        this.mentorDown();
        if (this.welcome > 0 && (this.welcome -= dt) <= 0) this.npc.bark("given");
        if (this.eulogy > 0) {
          // Recognised, or emptied, in the meantime? Those words are worth more than any about the dead.
          const reunion = (this.npc.state.known || this.npc.state.hollow) && this.sinceLine < HEARD + 1;
          if ((this.eulogy = Math.max(this.eulogy - dt, reunion ? dt : 0)) > 0) break;
          this.owed = this.npc.breakSilence();
          this.npc.setStage("aftermath");
        }
        // Not in the middle of a duel, and not after a talk, when the story is about to close.
        if (this.owed && (this.npc.inConversation || this.npc.state.engaged)) this.owed = false;
        else if (this.owed && this.sinceLine > HEARD + 1) {
          this.owed = false;
          this.npc.bark("bossDown");
        }
        this.goDown(dt, calm, quiet);
        break;
    }
    if (this.stage === "boss") this.mentorDown();
  }

  private lookDown(dt: number): void {
    if (this.look === null || this.npc.inConversation || this.npc.hushed || this.npc.pleading || this.welcome > 0) return;
    if ((this.look = Math.max(0, this.look - dt)) > 0 || this.sinceLine < HEARD) return;
    this.look = null;
    this.npc.bark("water");
  }

  /** A word about the soldier, once whatever came first has been read. */
  private remark(): void {
    const { due } = this;
    // What he says about the theft itself waits for the soldier, and this waits for that.
    if (!due || this.sinceLine <= (due === "emptied" ? HEARD + 1.9 : HEARD) || this.npc.inConversation || this.npc.hushed || this.npc.pleading) return;
    this.due = null;
    if (this.spoken.has(due)) return;
    this.spoken.add(due);
    if (this.npc.bark(due) && due === "returned" && this.stage === "wave") this.gift = Math.max(this.gift, HEARD);
  }

  /** Nobody is thrown out of the story. It ends where the ronin walks out of it. */
  private goDown(dt: number, calm: number, quiet: boolean): void {
    const { state } = this.npc;
    // A Stranger who is still deciding holds the story open, and so does an enemy who still stands.
    if (!quiet || state.turning !== null || (state.allegiance === "Hostile" && !state.defeated)) {
      this.rest = 0;
      return this.open(false);
    }
    const { pos } = this.combat.player;
    // Measured on the ground: whoever leans against something solid is not walking.
    const walked = Math.hypot(pos.x - this.spot.x, pos.z - this.spot.z) > 0.5 * dt;
    this.spot = { ...pos };
    const there = pos.z < WAY.z && Math.abs(pos.x) < WAY.half;
    if (!this.way && this.welcome <= 0 && !this.owed && this.sinceLine > HEARD) {
      this.free = !there;
      this.open(true);
    }
    if (!there) this.free = true;
    if (this.way) this.lead(dt, pos, there);
    this.stood = there && this.way && calm > 0 ? this.stood + dt : 0;
    // Time does not run out for somebody who is on his feet, or has just been talking.
    if (this.npc.inConversation) this.rest = Math.min(this.rest, FAREWELL - 8);
    this.rest = walked ? 0 : this.rest + calm;
    // The last thing he says up here is heard to its end, and nobody goes down before the lantern has got there.
    const heard = this.sinceLine > HEARD - 0.8;
    const comes = !this.led && state.allegiance === "Ally" && !state.defeated;
    const enough = comes ? WAY.wait : this.free ? WAY.stand : WAY.linger;
    if ((this.stood > enough || this.rest > FAREWELL) && heard && !this.combat.burning && calm > 0) this.finish(true);
  }

  /** The master goes ahead with the lamp, and his other pupil comes after. */
  private lead(dt: number, pos: Vec2, there: boolean): void {
    const { mentorAt, npc, boss } = this;
    if (boss?.state === "pupil" && !npc.inConversation) boss.follow(around(boss.pos, WAY.behind, [[pos, boss.def.radius + 0.7]]), pos, dt);
    if (this.led || npc.inConversation || npc.state.allegiance !== "Ally" || npc.state.defeated) return;
    if (Math.hypot(mentorAt.x - WAY.ahead.x, mentorAt.z - WAY.ahead.z) > 1.3) return;
    // Whoever already stands in the gate always gets his word.
    if (!there && Math.hypot(mentorAt.x - pos.x, mentorAt.z - pos.z) > WAY.near) return;
    this.led = true;
    npc.bark("way");
  }

  private open(way: boolean): void {
    if (way === this.way) return;
    this.way = way;
    this.events.emit("way", way);
  }

  begin(): void {
    if (this.stage !== "prologue") return;
    this.enter("wave");
    this.spawnWave(1);
  }

  /** The silence after the last soldier. It is not empty. */
  private listen(still: number, z: number): void {
    if (still <= 0) return;
    const { rest } = this;
    const passed = (at: number) => rest >= at && rest - still < at;
    if (passed(BREATH)) this.npc.bark("waveClear");
    if (this.calls >= 2) this.since += still;
    if (this.calls < CALLS.length && passed(CALLS[this.calls]!)) {
      this.calls += 1;
      this.events.emit("calls", this.calls);
    }
    if (rest >= BREATH && z > NORTH) this.south = true;
    const goes = this.south && z < NORTH;
    if (rest > BOSS_COMES || goes) this.startBoss(this.calls > 0 ? "silence" : undefined);
  }

  /** It has called twice, and nobody has said yes yet. */
  get calling(): boolean {
    return this.stage === "wave" && this.calls >= 2 && this.gift <= 0;
  }

  /** [E] while it calls. The master has said not to. */
  answer(): boolean {
    if (!this.calling || this.since < CALL_DEAF || this.npc.inConversation) return false;
    this.startBoss("answer");
    return true;
  }

  /** Without a word it is simply there. `heard`: what the ronin did when it called him. */
  startBoss(heard?: "silence" | "answer"): void {
    if (this.stage === "boss") return;
    this.boss = this.combat.spawn("boss", this.points.boss);
    this.combat.answered = this.npc.answered = heard === "answer";
    // It has come for somebody who said nothing. It has to look for him first.
    this.boss.unsure = heard === "silence";
    if (heard === "silence") this.due ??= "unanswered";
    if (heard !== "answer" || !this.npc.bark("answered")) this.npc.bark("bossIntro");
    this.enter("boss");
  }

  finish(survived: boolean): void {
    if (this.stage === "ended") return;
    this.enter("ended");
    const outcome = {
      ending: decideEnding(this.memory, this.npc.state.known && survived),
      survived,
      mentorDefeated: this.npc.state.defeated,
      mentorKnew: this.npc.recognised,
      told: this.npc.told,
      fires: this.boss?.ash ?? 0,
      soldiers: this.combat.sentHome ? ("home" as const) : this.combat.abandoned > 1 ? ("several" as const) : this.combat.abandoned ? ("lost" as const) : undefined,
    };
    this.events.emit("ended", {
      ...outcome,
      text: endingText(this.memory, outcome),
      time: this.time,
      mentor: this.npc.state.allegiance,
      named: this.npc.answered && this.boss?.alive === false,
    });
  }

  /** `deal` 0-3 picks who stands where, and whether the second soldier of a pair comes late. */
  reset(deal = 0): void {
    this.deal = deal;
    this.eulogy = 0;
    this.owed = false;
    this.asked = this.welcome = 0;
    this.way = this.free = this.led = false;
    this.stood = 0;
    this.look = this.due = null;
    this.spoken.clear();
    this.calls = this.since = this.gift = 0;
    this.south = false;
    this.unread = this.repeated = false;
    this.warned = -99;
    this.sinceLine = 99;
    this.straggler = null;
    this.lessonLost = false;
    this.stage = "prologue";
    this.wave = 0;
    this.time = 0;
    this.rest = 0;
    this.boss = this.mentorFoe = null;
    this.mentorAt = { ...this.points.mentor };
    this.events.emit("stage", this.stage);
  }

  private mentorDown(): void {
    if (this.mentorFoe?.state === "dead" && !this.npc.state.defeated) this.npc.defeat();
  }

  private places(): [Vec2, Vec2] {
    const [a, b] = this.points.grunts;
    return this.deal % 2 ? [b, a] : [a, b];
  }

  private spawnWave(n: number): void {
    this.wave = n;
    this.rest = 0;
    const [first, second] = this.places();
    this.combat.spawn("grunt", first);
    if (n > 1 && this.deal >= 2) this.straggler = STRAGGLE;
    else if (n > 1) this.combat.spawn("grunt", second);
    this.events.emit("stage", this.stage);
  }

  private enter(stage: Stage): void {
    this.stage = stage;
    this.rest = 0;
    this.npc.setStage(stage);
    this.events.emit("stage", stage);
  }
}
