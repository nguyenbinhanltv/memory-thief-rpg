import type { CombatSystem } from "../combat/CombatSystem";
import { PLEA } from "../combat/moves";
import type { EnemyAI } from "../combat/EnemyAI";
import { decideEnding, endingText } from "../narrative/endings";
import type { RunSummary } from "../narrative/endings";
import type { NPCSystem, Stage } from "../narrative/NPCSystem";
import type { Vec2 } from "../types";
import { Emitter } from "./Emitter";
import type { MemoryEngine } from "./MemoryEngine";

export interface EncounterEvents {
  stage: Stage;
  ended: RunSummary;
}

export interface SpawnPoints {
  player: Vec2;
  mentor: Vec2;
  boss: Vec2;
  grunts: [Vec2, Vec2];
}

/** Seconds between the last blow and the ending screen. */
export const FAREWELL = 9;
/** Nobody speaks for this long after the boss's last words. */
export const EULOGY = 3.6;
/** The master waits this long after the last soldier, and the boss a while longer. */
const BREATH = 1.8;
const BOSS_COMES = 5.2;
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
    combat.events.on("frayed", ({ on }) => on && npc.bark("frayed"));
    npc.events.on("line", () => (this.sinceLine = 0));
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
        const still = talks ? 0 : calm;
        if ((this.rest += still) > (this.wave === 1 ? 1.6 : BOSS_COMES)) {
          if (this.wave === 1) this.spawnWave(2);
          else this.startBoss();
        } else if (this.wave === 2 && still > 0 && this.rest >= BREATH && this.rest - still < BREATH) this.npc.bark("waveClear");
        break;
      }
      case "boss":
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
        // A Stranger who is still deciding holds the story open, and so does an enemy who still stands.
        if (this.npc.state.turning !== null || (this.npc.state.allegiance === "Hostile" && !this.npc.state.defeated)) this.rest = 0;
        // A question left open by a second tap of `E` leaves time to ask for it again.
        else if (this.npc.asking) this.rest = Math.min(this.rest, FAREWELL - 4);
        // Time to walk over and talk. After a talk the story closes shortly.
        else if (this.npc.inConversation) this.rest = Math.max(this.rest, FAREWELL - 1.5);
        else if ((this.rest += calm) > (this.npc.state.defeated ? FAREWELL - 4 : FAREWELL) && !this.combat.burning) this.finish(true);
        break;
    }
    if (this.stage === "boss") this.mentorDown();
  }

  begin(): void {
    if (this.stage !== "prologue") return;
    this.enter("wave");
    this.spawnWave(1);
  }

  startBoss(): void {
    if (this.stage === "boss") return;
    this.boss = this.combat.spawn("boss", this.points.boss);
    this.npc.bark("bossIntro");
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
    };
    this.events.emit("ended", {
      ...outcome,
      text: endingText(this.memory, outcome),
      time: this.time,
      mentor: this.npc.state.allegiance,
    });
  }

  /** `deal` 0-3 picks who stands where, and whether the second soldier of a pair comes late. */
  reset(deal = 0): void {
    this.deal = deal;
    this.eulogy = 0;
    this.owed = false;
    this.asked = this.welcome = 0;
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
