import { BLADES, SKILLS } from "../combat/moves";
import type { MemoryCard, MemoryEngine } from "../engine/MemoryEngine";
import type { WorldLayer } from "../types";
import type { NPCSystem } from "./NPCSystem";

export interface BurnPreview {
  card: MemoryCard;
  /** What leaves the scene: skill, blade, light, colour. */
  body: string[];
  /** What the Mentor will do. */
  mentor: string[];
  /** Cards that decay one step with it. */
  weakened: string[];
}

const LAYER_LOSS: Record<WorldLayer, string> = {
  twilight: "The sky loses its colour. The world turns to ink and paper.",
  reflection: "The pond stops reflecting.",
  lantern: "The stone lanterns go dark.",
};

/** The exact price of burning one card, computed from the same rules that will apply it. */
export function previewBurn(card: MemoryCard, memory: MemoryEngine, npc: NPCSystem): BurnPreview {
  const body: string[] = [];
  if (card.skill) {
    const slot = memory.state.active.findIndex((c) => c?.id === card.id);
    const skill = SKILLS[card.skill];
    body.push(`The skill ${skill.name}${slot >= 0 ? ` (slot ${slot + 1})` : ""}: ${skill.vfx}.`);
  }
  if (card.blade) body.push(`The ${BLADES[card.blade].name} turns to dust in your hand.`);
  if (card.domain === "Combat") body.push("Your plain sword cuts grow thin and pale.");
  if (card.layer) body.push(LAYER_LOSS[card.layer]);
  if (card.bond === "oath") body.push("Your cloak burns to ash.");
  if (card.bond === "name") body.push("You can no longer read his name when he speaks.");
  return {
    card,
    body,
    mentor: npc.preview(card.domain),
    weakened: memory.weakenedBy(card.id).map((c) => c.name),
  };
}
