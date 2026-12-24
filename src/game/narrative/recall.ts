import type { MemoryCard } from "../engine/MemoryEngine";

/** What is left of a sentence once its memory fades, and once it cracks. Nobody is told that it changed. */
const LEFT: Record<string, { faded: string; cracked: string }> = {
  "nhat-thiem": { faded: "Đường kiếm đầu tiên ta học được, vào một sáng lạnh.", cracked: "Một đường kiếm. Trời lạnh." },
  "nguyet-luan": { faded: "Vầng trăng vỡ. Trên lưỡi kiếm, hay dưới nước?", cracked: "Có gì đó vỡ làm đôi." },
  "hoang-hon": { faded: "Màu trời trên một đỉnh núi, ngày ta đi đâu đó.", cracked: "Một màu. Không nhớ là màu gì." },
  "ten-su-phu": { faded: "Vô T... Người nhặt ta về từ đâu đó.", cracked: "Có người từng nhặt ta về." },
  "ho-soi-trang": { faded: "Mặt nước từng trả lại một khuôn mặt.", cracked: "Một khuôn mặt, không rõ của ai." },
  "den-long": { faded: "Nhiều đèn lắm, và ai đó nắm tay ta.", cracked: "Tay ta còn ấm, không biết vì sao." },
  "loi-the": { faded: "Kiếm này không chém người đã... cho ta.", cracked: "Kiếm này không chém ai đó." },
};

/** A bond taken out of the master's head is his memory of the ronin, not the ronin's of him. */
const HIS: Record<string, string> = {
  "ten-su-phu": "Ta nhặt nó ở bãi tha ma. Nó không khóc, chỉ nắm chặt tay áo ta.",
  "loi-the": "Nó quỳ mà run. Ta bảo: kiếm này, đừng chém ta.",
};

export const FORGOTTEN = "Ngươi không còn nhớ đây là gì.";

/** The sentence on a card, as far as whoever holds it still knows it. */
export function recall(card: Pick<MemoryCard, "id" | "decay" | "origin" | "text" | "given">): string {
  if (card.given) return "Có người khác đang giữ nó thay ngươi.";
  if (card.decay === "Voided") return FORGOTTEN;
  if (card.origin === "stolen") return HIS[card.id] ?? card.text;
  const left = LEFT[card.id];
  if (!left || card.decay === "Intact") return card.text;
  return card.decay === "Faded" ? left.faded : left.cracked;
}
