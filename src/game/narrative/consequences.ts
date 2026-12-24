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
  twilight: "Bầu trời mất màu, cảnh vật ngả về mực và giấy.",
  reflection: "Mặt hồ thôi phản chiếu.",
  lantern: "Đèn đá quanh sân tắt.",
};

/**
 * The exact price of burning one card, computed from the same rules that will apply it.
 * `owner` is the living enemy a stolen card would go back to.
 */
export function previewBurn(card: MemoryCard, memory: MemoryEngine, npc: NPCSystem, owner: string | null): BurnPreview {
  const body: string[] = [];
  if (card.skill) {
    const slot = memory.state.active.findIndex((c) => c?.id === card.id);
    const skill = SKILLS[card.skill];
    body.push(`Mất kỹ năng ${skill.name}${slot >= 0 ? ` (phím ${slot + 1})` : ""}: ${skill.vfx}.`);
  }
  if (owner) body.push(`${owner} lấy lại đòn này.`);
  if (card.blade) body.push(`${BLADES[card.blade].name} tan khỏi tay.`);
  if (card.domain === "Combat") body.push("Vệt chém thường mỏng và nhạt đi.");
  if (card.bond === "oath" && npc.state.allegiance === "Ally" && memory.bondStrength("name") > 0) {
    body.push("Gọi Tên Người không còn được đáp lời.");
  }
  if (card.layer) body.push(LAYER_LOSS[card.layer]);
  if (card.bond === "oath") body.push("Áo choàng tông môn cháy thành tro.");
  if (card.bond === "name") body.push("Khung thoại không còn hiện tên người.");
  return {
    card,
    body,
    mentor: npc.preview(card),
    weakened: memory.weakenedBy(card.id).map((c) => c.name),
  };
}
