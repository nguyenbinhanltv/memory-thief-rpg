import { BLADES, SKILLS } from "../combat/moves";
import type { MemoryCard, MemoryEngine } from "../engine/MemoryEngine";
import type { Decay, WorldLayer } from "../types";
import type { NPCSystem } from "./NPCSystem";
import { recall } from "./recall";
import { tr } from "../../i18n";

export interface BurnPreview {
  card: MemoryCard;
  /** Where it goes instead, when somebody else has a claim on it. */
  fate: string[];
  /** What leaves the scene: skill, blade, light, colour. */
  body: string[];
  /** What the Mentor will do. */
  mentor: string[];
  /** Cards that decay one step with it. */
  weakened: { id: string; name: string; to: Decay; text: string }[];
}

/** Where a card is in the fight, when that changes its price. */
export interface BurnFate {
  /** The living enemy a stolen card goes back to. */
  owner?: string | null;
  /** The enemy that has swallowed it. */
  inside?: string | null;
  /** The owner is a robbed soldier who stands at a lantern. With his move he gets his way home back. */
  home?: boolean;
  /** The boss stands there, and this fire would take letters out of his name for good. */
  feeds?: boolean;
}

const LAYER_LOSS: Record<WorldLayer, string[]> = {
  twilight: ["Bầu trời mất màu, cảnh vật ngả về mực và giấy."],
  reflection: ["Mặt hồ thôi phản chiếu.", "Tâm không còn tự lành sau mỗi vết thương."],
  lantern: ["Đèn đá quanh sân tắt, hoa đăng trên hồ tắt theo từng ngọn.", "Vệt báo đòn dưới đất hiện muộn và mờ."],
};

/** What a second, third or fourth theft of the same move would still bring. This burn is counted. */
const AGAIN = ["", "Đoạt lại lần nữa cũng chỉ còn mảnh phai.", "Đoạt lại lần nữa cũng chỉ còn mảnh vỡ.", "Đốt lần này là hết: không đoạt lại được nữa."];

/**
 * The exact price of burning one card, computed from the same rules that will apply it.
 */
export function previewBurn(card: MemoryCard, memory: MemoryEngine, npc: NPCSystem, fate: BurnFate = {}): BurnPreview {
  const body: string[] = [];
  if (card.skill) {
    const slot = memory.state.active.findIndex((c) => c?.id === card.id);
    const skill = SKILLS[card.skill];
    body.push(tr`Mất kỹ năng ${skill.name}${slot >= 0 ? tr` (phím ${slot + 1})` : ""}: ${skill.vfx}.`);
  }
  const again = AGAIN[Math.min(3, memory.burns(card.id) + 1)]!;
  const back = !fate.owner ? [] : fate.home ? ["Người lính nhớ ra mình là ai, và về nhà."] : [tr`${fate.owner} lấy lại đòn này.`, again];
  body.push(...back);
  if (fate.inside) body.push(tr`Nó cháy trong bụng ${fate.inside}.`);
  if (card.voice !== undefined && !fate.owner) body.push("Không còn ai nhớ người lính ấy nữa.");
  const twin = memory.state.active.some((c) => c && c.id !== card.id && c.blade === card.blade && c.decay !== "Voided");
  if (card.blade && !twin) body.push(tr`${BLADES[card.blade].name} tan khỏi tay.`);
  if (card.domain === "Combat") body.push("Vệt chém thường mỏng và nhạt đi.");
  if (card.bond === "oath" && npc.state.allegiance === "Ally" && memory.bondStrength("name") > 0) {
    body.push("Gọi Tên Người không còn được đáp lời.");
  }
  if (card.layer) body.push(...LAYER_LOSS[card.layer]);
  // The pond is also where the moon was seen, and who sits on it.
  if (card.layer === "reflection") body.push(memory.layerStrength("twilight") > 0 ? "Người ngồi dưới gốc đa trên trăng cũng đi mất." : "Màu trời cuối cùng còn trong nước cũng mất.");
  if (card.bond === "oath") body.push("Áo choàng tông môn cháy thành tro.");
  if (card.bond === "name") body.push("Khung thoại không còn hiện tên người.");
  // An anchor melts in the next fire, whatever burns in it.
  const anchored = memory.cards().find((c) => c.pinned && c.id !== card.id);
  if (anchored) body.push(tr`Neo trên “${anchored.name}” tan theo.`);
  return {
    card,
    fate: [
      ...back,
      ...(card.skill === "goi_ten" && npc.state.allegiance !== "Ally" ? ["Gọi cũng không ai thưa."] : []),
      ...(fate.inside ? [tr`Không ra đòn: nó cháy trong bụng ${fate.inside}.`] : []),
      ...(fate.feeds ? ["Xóa hẳn hai chữ trong tên nó."] : []),
    ],
    body,
    mentor: npc.preview(card),
    weakened: memory.weakenedBy(card.id).map((other) => {
      const to: Decay = other.decay === "Intact" ? "Faded" : "Fractured";
      return { id: other.id, name: other.name, to, text: recall({ ...other, decay: to }) };
    }),
  };
}
