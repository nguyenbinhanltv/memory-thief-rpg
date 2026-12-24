import { CombatSystem } from "../src/game/combat/CombatSystem";
import { Encounter, WAY } from "../src/game/engine/Encounter";
import { MemoryEngine } from "../src/game/engine/MemoryEngine";
import { createRandom } from "../src/game/engine/random";
import type { RunSummary } from "../src/game/narrative/endings";
import { NPCSystem } from "../src/game/narrative/NPCSystem";

export const POINTS = {
  player: { x: 0, z: 4.2 },
  mentor: { x: -3.3, z: 1.2 },
  boss: { x: 0, z: -6.2 },
  grunts: [
    { x: -2.6, z: -3.4 },
    { x: 2.8, z: -4.2 },
  ] as [{ x: number; z: number }, { x: number; z: number }],
};

/** The whole game without a renderer. */
export function createRun(seed = 1) {
  const memory = new MemoryEngine();
  const npc = new NPCSystem(memory);
  const random = createRandom(seed);
  const combat = new CombatSystem(memory, npc, random);
  const encounter = new Encounter(combat, npc, memory, POINTS);
  combat.reset(POINTS.player, Math.PI);
  return { memory, npc, combat, encounter, random };
}

export interface BotSkill {
  /** Chance to parry a strike that is about to land. */
  parry: number;
  extract: boolean;
  /** When it throws its memories: now and then (default), never, or only at a boss who is reading. */
  skills?: "never" | "reading";
  /** What it does when the boss asks for a name. Without a habit it goes on hitting, like somebody who has not noticed. */
  plea?: "give" | "wait";
  /** Says yes when something calls him from under the gate. */
  answers?: boolean;
  /** Goes nowhere when the way down is open, and waits for the story to close by itself. */
  stays?: boolean;
  /** Memories it throws into the fire by hand as soon as the boss stands there. */
  fires?: string[];
  /** Picks the card to burn from the burnable list. */
  burn?: (ids: string[]) => string;
}

/** Plays a run to the end with simple habits and returns what happened. */
export function play(seed: number, bot: BotSkill, maxSeconds = 600, watch?: (run: ReturnType<typeof createRun>) => void) {
  const run = createRun(seed);
  watch?.(run);
  const { memory, combat, encounter, random } = run;
  const dt = 1 / 60;
  let summary: RunSummary | null = null;
  let parries = 0;
  let extracts = 0;
  encounter.events.on("ended", (s) => (summary = s));
  combat.events.on("parry", () => (parries += 1));
  combat.events.on("extract", () => (extracts += 1));
  combat.events.on("lethal", ({ cause }) => {
    if (!memory.requestPurge(cause)) return encounter.finish(false);
    const ids = memory.burnable().map((c) => c.id);
    memory.purge(bot.burn ? bot.burn(ids) : ids[0]!);
    combat.recover();
  });
  encounter.begin();
  let decided: unknown = null;
  let willParry = false;
  let led = false;
  for (let t = 0; t < maxSeconds && !summary; t += dt) {
    const { player } = combat;
    const target = combat.target;
    let intent = { x: 0, z: 0 };
    const { plea } = combat;
    if (plea && bot.plea === "give" && plea.time > 2) combat.tryExtract();
    if (combat.extractState && bot.extract && combat.extractState.left < 0.9) combat.tryExtract();
    if (bot.answers) encounter.answer();
    const { boss } = encounter;
    if (bot.fires && boss?.alive && boss.state !== "spawn") {
      const index = memory.state.active.findIndex((c) => c && bot.fires!.includes(c.id) && c.decay !== "Voided");
      if (index >= 0 && player.canAct) combat.sacrifice(index);
    }
    const threat = combat.enemies.find((e) => e.state === "windup");
    if (threat) {
      if (decided !== threat.move) {
        decided = threat.move;
        willParry = random() < bot.parry;
      }
      if (willParry && threat.strikeIn! < 0.14) player.press("parry");
    } else decided = null;
    // Somebody who has just seen him vanish needs a moment to see where he went.
    const lost = target?.state === "recite" && target.time < 0.35;
    if (target && !lost && !(plea && bot.plea) && !(threat && threat.strikeIn! < 0.45)) {
      const dx = target.pos.x - player.pos.x;
      const dz = target.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.1 + target.def.radius) intent = { x: dx / d, z: dz / d };
      else player.press("attack");
      const now = bot.skills === undefined || (bot.skills === "reading" && target.state === "recite");
      // Whoever saves something for that moment throws the master's two lessons: they are fast enough.
      if (now && bot.skills) for (const i of [1, 0]) combat.useSlot(i);
      else if (now) for (let i = 0; i < 5; i++) if (random() < 0.02) combat.useSlot(i);
    }
    if (encounter.way && !bot.stays) {
      const d = Math.hypot(player.pos.x, player.pos.z + 8.3) || 1;
      intent = { x: -player.pos.x / d, z: -(player.pos.z + 8.3) / d };
    }
    // His view walks him there. He starts beside the ronin.
    if (encounter.way && run.npc.state.allegiance === "Ally") {
      const { mentorAt } = encounter;
      if (!led) Object.assign(mentorAt, { x: player.pos.x + 1.4, z: player.pos.z + 1.3 });
      led = true;
      const [dx, dz] = [WAY.ahead.x - mentorAt.x, WAY.ahead.z - mentorAt.z];
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        mentorAt.x += (dx / d) * Math.min(2.8 * dt, d);
        mentorAt.z += (dz / d) * Math.min(2.8 * dt, d);
      }
    }
    combat.update(dt, intent);
    encounter.update(dt);
  }
  return { ...run, summary: summary as RunSummary | null, parries, extracts };
}
