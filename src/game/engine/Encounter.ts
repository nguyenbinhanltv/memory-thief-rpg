import type { CombatSystem } from "../combat/CombatSystem";
import type { EnemyAI } from "../combat/EnemyAI";
import { decideEnding } from "../narrative/endings";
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

  constructor(combat: CombatSystem, npc: NPCSystem, memory: MemoryEngine, points: SpawnPoints) {
    this.combat = combat;
    this.npc = npc;
    this.memory = memory;
    this.points = points;
    this.mentorAt = { ...points.mentor };
    npc.events.on("engage", () => {
      if (!this.mentorFoe) this.mentorFoe = combat.spawn("mentor", this.mentorAt);
    });
  }

  update(dt: number): void {
    if (this.stage === "ended") return;
    this.time += dt;
    this.npc.update(dt);
    const { player, enemies } = this.combat;
    const quiet = enemies.every((e) => !e.alive);
    switch (this.stage) {
      case "prologue":
        // Crossing the centre of the courtyard starts the fight.
        if (!this.npc.inConversation && player.pos.z < 0.6) this.begin();
        break;
      case "wave":
        if (!quiet) this.rest = 0;
        else if ((this.rest += dt) > (this.wave === 1 ? 1.6 : 3.4)) {
          if (this.wave === 1) this.spawnWave(2);
          else this.startBoss();
        } else if (this.wave === 2 && this.rest - dt === 0) this.npc.bark("waveClear");
        break;
      case "boss":
        if (this.boss && !this.boss.alive) {
          this.npc.bark("bossDown");
          this.enter("aftermath");
        }
        break;
      case "aftermath":
        this.mentorDown();
        // A Stranger is still deciding: wait for him. An Ally or a fallen foe closes the story.
        if (this.npc.state.allegiance === "Stranger" || (this.mentorFoe && this.mentorFoe.alive)) this.rest = 0;
        else if ((this.rest += dt) > 5) this.finish(true);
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
    this.events.emit("ended", {
      ending: decideEnding(this.memory),
      survived,
      time: this.time,
      mentor: this.npc.state.allegiance,
      mentorDefeated: this.npc.state.defeated,
    });
  }

  reset(): void {
    this.stage = "prologue";
    this.wave = 0;
    this.time = 0;
    this.rest = 0;
    this.boss = this.mentorFoe = null;
    this.mentorAt = { ...this.points.mentor };
    this.events.emit("stage", this.stage);
  }

  private mentorDown(): void {
    if (this.mentorFoe && !this.mentorFoe.alive && !this.npc.state.defeated) this.npc.defeat();
  }

  private spawnWave(n: number): void {
    this.wave = n;
    this.rest = 0;
    const [a, b] = this.points.grunts;
    this.combat.spawn("grunt", a);
    if (n > 1) this.combat.spawn("grunt", b);
    this.events.emit("stage", this.stage);
  }

  private enter(stage: Stage): void {
    this.stage = stage;
    this.rest = 0;
    this.npc.setStage(stage);
    this.events.emit("stage", stage);
  }
}
