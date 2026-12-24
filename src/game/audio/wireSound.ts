import type { CombatSystem } from "../combat/CombatSystem";
import type { Encounter } from "../engine/Encounter";
import type { MemoryEngine } from "../engine/MemoryEngine";
import type { NPCSystem } from "../narrative/NPCSystem";
import { WITNESS } from "../narrative/witness";
import type { Soundscape } from "./Soundscape";
import { CALL, THROATS } from "./speech";

interface Sources {
  combat: CombatSystem;
  memory: MemoryEngine;
  npc: NPCSystem;
  encounter: Encounter;
}

/** A bark has to be over before its box closes. */
const LONGEST_BARK = 5;

/** While the picture is his face: the lamp goes out, he looks, and only then he speaks. */
const { dark: DARK, word: WORD } = WITNESS;

/**
 * How long the master holds a line back: whoever speaks last silences everybody else. `left`: what is still being said.
 * `homeward`: a soldier has just begun the half of his sentence that he could not finish for a long time.
 */
export function waitsFor(id: string, left: number, { forgetting = false, homeward = false } = {}): number {
  // Only his own face when he recognises somebody is worth more.
  if (homeward && !id.startsWith("known")) return Math.min(3.1, left);
  if (id.startsWith("steal-")) return Math.min(2.4, left);
  // The call, the pupil who heard it too, and then the master.
  if (id.startsWith("both-")) return CALL + 0.85;
  if (id.startsWith("called-")) return CALL;
  if (/^(hollow-)?down/.test(id)) return 1.2;
  return forgetting ? WORD : 0;
}

/** Which event makes which sound. Nothing here can change the game. */
export function wireSound(sound: Soundscape, { combat, memory, npc, encounter }: Sources, forgetting: () => boolean): void {
  const c = combat.events;
  c.on("swing", ({ combo }) => sound.play(combo === 2 ? "heavySwing" : "swing"));
  c.on("skill", ({ skill, blaze }) => {
    sound.skill(skill.id);
    if (blaze) sound.play("burn");
  });
  c.on("enemyHit", ({ enemy, killed, heavy }) => {
    sound.play(heavy || killed ? "heavyHit" : "hit");
    if (killed) sound.play(enemy.def.kind === "boss" ? "bossFalls" : "dissolve");
  });
  c.on("strike", ({ move }) => sound.play(move.damage >= 45 ? "heavySwing" : "swing"));
  c.on("playerHit", () => sound.play("hurt"));
  c.on("dodged", () => sound.play("dodge"));
  c.on("parry", () => sound.play("parry"));
  c.on("extract", () => sound.play("extract"));
  c.on("extractFailed", () => sound.play("nothing"));
  c.on("reclaim", () => sound.play("extract"));
  c.on("lowered", () => sound.play("home"));
  let homeward = false;
  c.on("home", () => {
    sound.play("home");
    homeward = true;
  });
  c.on("denied", ({ reason }) => sound.play(reason === "burned" ? "dry" : "nothing"));
  c.on("swallow", () => sound.play("swallow"));
  c.on("recalled", () => sound.play("swallow"));
  c.on("regurgitate", ({ torn }) => torn && sound.play("tornBack"));
  c.on("innerFire", () => sound.play("burn"));
  c.on("recite", ({ how }) => (how === "gone" || how === "broken") && sound.play(how === "gone" ? "vanish" : "heavyHit"));
  c.on("halved", () => sound.play("boss"));
  c.on("spawn", ({ enemy }) => sound.play(enemy.def.kind === "boss" ? "boss" : enemy.def.kind === "mentor" ? "turned" : "soldier"));
  c.on("lethal", () => sound.play("fall"));
  memory.events.on("purge", ({ willing }) => willing || sound.play("burn"));
  npc.events.on("close", () => sound.silence());
  npc.events.on("line", ({ id, text, mode, allegiance }) => {
    if (forgetting() && !id.startsWith("turn-")) return;
    // Whoever has forgotten his name hears a stranger: the words are there, the melody is not.
    const range = allegiance === "Ally" ? 1 : 0.3 + 0.7 * memory.bondStrength("name");
    // One after the other: the call, the pupil who heard it too, the master. And over the dead, the one note first.
    // He lets the soldier finish: what was taken is said first, and then what he thinks of it.
    const wait = waitsFor(id, sound.left, { forgetting: forgetting(), homeward });
    homeward = false;
    sound.say(text, { ...THROATS.master, range }, mode === "bark" ? LONGEST_BARK - wait : undefined, wait);
  });
  npc.events.on("allegiance", ({ to }) => {
    // Over the dead boss this waits, together with the picture and the question.
    if (to !== "Ally" && npc.hushed) return;
    sound.play(to === "Ally" ? "home" : "turned", forgetting() ? DARK : 0);
  });
  encounter.events.on("ended", ({ survived, ending }) => {
    // Every box closes with the run.
    sound.silence();
    if (survived && ending !== "no-self") sound.play("home");
  });
}
