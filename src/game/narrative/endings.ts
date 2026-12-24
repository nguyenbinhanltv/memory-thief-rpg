import type { MemoryEngine } from "../engine/MemoryEngine";
import { formatTime } from "../engine/MemoryEngine";
import { ALLEGIANCE_LABEL } from "../types";
import type { Allegiance } from "../types";
import { carriedWords } from "./lastWords";
import { t, tr } from "../../i18n";

export type EndingId = "given" | "remembered" | "known" | "no-self" | "thief" | "fragment";

export interface Ending {
  id: EndingId;
  title: string;
  subtitle: string;
  text: string;
}

export const ENDINGS: Record<EndingId, Ending> = {
  remembered: {
    id: "remembered",
    title: "Còn Nhớ Mình",
    subtitle: "Remembered Self",
    text: "Ngươi quên vài đường kiếm, quên vài buổi chiều. Nhưng ngươi còn biết ai cầm đèn đi trước mình, và ngươi thưa khi người ấy gọi tên.",
  },
  known: {
    id: "known",
    title: "Còn Người Nhớ",
    subtitle: "Someone Remembers",
    text: "Người nhớ ngươi. Ngươi không còn nhớ người. Suốt đường xuống núi, ông lão cầm đèn kể về một đứa trẻ nhặt được ở bãi tha ma, và ngươi hỏi: rồi đứa bé ấy sau ra sao?",
  },
  "no-self": {
    id: "no-self",
    title: "Vô Ngã",
    subtitle: "No-Self",
    text: "Không trời, không nước, không đèn. Không ai để gọi, không ai để thưa. Trên trang giấy trắng chỉ còn một thanh kiếm, và nó thấy đói.",
  },
  thief: {
    id: "thief",
    title: "Kẻ Đánh Cắp Ký Ức",
    subtitle: "Memory Thief",
    text: "Ngươi nhớ người. Người không còn nhớ ngươi. Suốt đường xuống núi, ngươi kể lại từng chuyện cho chính người đã dạy ngươi, và lần nào người cũng cười như mới nghe lần đầu.",
  },
  given: {
    id: "given",
    title: "Nhường Tên",
    subtitle: "The Name Given Away",
    text: "Tuyết Hành gọi được tên người. Ngươi thì không. Ba người cùng xuống núi, và suốt đường ngươi cứ hỏi nhỏ hắn: ông lão cầm đèn kia tên là gì?",
  },
  fragment: {
    id: "fragment",
    title: "Kẻ Mảnh Vỡ",
    subtitle: "Fragmented Self",
    text: "Ngươi còn nhớ là mình đã quên. Có một cái tên nằm ngay đầu lưỡi, suốt đường xuống núi.",
  },
};

/**
 * Both Bond memories kept: Remembered Self. Every World and Bond memory burned: No-Self.
 * A Bond taken back out of the Mentor's own head: Memory Thief. Its mirror, when he knew the ronin and
 * the sword was lowered (`known`): Someone Remembers. The name handed to the other pupil: The Name Given Away. Anything between is a partial
 * ending, because the rules allow burning only some of them.
 */
export function decideEnding(memory: MemoryEngine, known = false): EndingId {
  if (known && memory.gave) return "given";
  if (memory.cards().some((c) => c.domain === "Bond" && c.origin === "stolen" && c.decay !== "Voided")) return "thief";
  if (known) return "known";
  if (memory.bondStrength("name") > 0 && memory.bondStrength("oath") > 0) return "remembered";
  if (memory.allVoided("World") && memory.allVoided("Bond")) return "no-self";
  return "fragment";
}

interface Outcome {
  ending: EndingId;
  /** False when the run ended because nothing was left to burn. */
  survived: boolean;
  mentorDefeated: boolean;
  /** He recognised the ronin before he fell. */
  mentorKnew: boolean;
  /** How many of his own memories he burned by hand to bring the boss down. */
  fires?: number;
  /** A robbed soldier found his way home, or one still stands at a lantern, or more than one. */
  soldiers?: "home" | "lost" | "several";
  /** The master told him again what he had burned. */
  told?: boolean;
}

const TOLD = " Dọc đường người kể lại cho ngươi nghe chuyện ấy. Ngươi nghe như chuyện của ai khác, mà vẫn thấy ấm.";

const SOLDIERS = {
  home: "Đâu đó dưới núi, một người lính đã nhớ ra đường về.",
  lost: "Trên sân còn một người lính đứng bên cây đèn đá. Hắn không biết mình đang đợi ai.",
  several: "Trên sân còn mấy người lính, mỗi người đứng bên một cây đèn đá. Không ai biết mình đang đợi ai.",
};

/** The ending's own words, and the dead man's, if the ronin still carries one of them down the mountain. */
export function endingText(memory: MemoryEngine, outcome: Outcome): string {
  const text = ownWords(memory, outcome);
  const carried = memory.cards().find((card) => card.voice !== undefined && card.decay !== "Voided");
  const room = outcome.survived && !outcome.told && !outcome.mentorDefeated && (outcome.ending === "remembered" || outcome.ending === "known" || outcome.ending === "fragment");
  if (!room) return text;
  if (carried) return tr`${text} ${carriedWords(carried.voice!)}`;
  return outcome.soldiers ? tr`${text} ${SOLDIERS[outcome.soldiers]}` : text;
}

/** Told about this run and not about runs like it. First match wins. */
function ownWords(memory: MemoryEngine, { ending, survived, mentorDefeated, mentorKnew, told, fires = 0 }: Outcome): string {
  const burned = memory.state.log.filter((entry) => entry.kind === "purged");
  const kept = memory.cards().find((card) => card.pinned);
  if (!survived && kept) return tr`Ngươi giữ “${kept.name}” đến cùng. Nó ở lại. Ngươi thì không.`;
  if (!survived && ending === "no-self") {
    return "Không còn gì để đốt. Sáng mai dưới cổng núi có thêm một Kẻ Vô Danh, tay cầm thanh kiếm không nhớ là của ai.";
  }
  // Only while somebody is still standing there, and only when the name is gone.
  if (fires >= 3 && survived && ending === "fragment" && memory.bondStrength("name") === 0) {
    return "Ngươi thắng nhanh lắm. Ngươi qua cổng, cố nhớ mình đã thắng vì ai.";
  }
  if (ending === "given" && memory.cards().some((card) => card.given && !card.whole)) {
    return "Tuyết Hành chỉ nhớ được nửa cái tên. Ngươi thì không nhớ gì. Ba người cùng xuống núi, và hai người cứ hỏi nhỏ nhau: nửa kia là gì?";
  }
  if (ending === "known" && memory.bondStrength("name") > 0) {
    return "Ngươi quên mình đã thề gì. Người thì nhớ, cả giọng run hôm ấy. Người bảo thế là đủ cho hai người.";
  }
  if (ending === "thief" && memory.bondStrength("name") === 0) {
    return "Ngươi lấy lại được lời thề, rồi đốt nốt cái tên. Hai người lạ cùng xuống núi, giữa họ có một lời hứa không ai nhớ là của ai.";
  }
  if (ending === "fragment" && mentorDefeated) {
    if (mentorKnew && memory.bondStrength("name") === 0) return "Phút cuối, người gọi ngươi là con. Ngươi không hiểu vì sao một tiếng ấy lại nặng hơn cả thanh kiếm.";
    if (mentorKnew) return "Phút cuối, người gọi ngươi là con. Ngươi nhớ tên người. Ngươi chỉ quên lời thề không được chém người.";
    if (memory.bondStrength("name") > 0) {
      return "Ngươi vẫn nhớ tên người. Ngươi chỉ quên lời thề không được chém người. Trên sân còn một chiếc đèn, chưa tắt.";
    }
    return "Một ông lão nằm cạnh chiếc đèn. Ngươi khép mắt cho ông rồi xuống núi, cứ ngoái lại mãi mà không biết vì sao.";
  }
  if (ending === "remembered" && fires >= 3 && survived) {
    return "Ngươi thắng nhanh lắm. Người gọi, ngươi vẫn thưa. Nhưng người hỏi con đánh thế nào, và ngươi không kể lại được.";
  }
  if (ending === "remembered" && memory.allVoided("World")) {
    return "Trời trắng, nước trắng. Ngươi không còn biết đây là đâu. Nhưng có người nắm tay áo ngươi, và ngươi biết tên người ấy.";
  }
  if (ending === "remembered") {
    // The log, not the deck: a burned card may have lost its slot to a stolen one.
    if (!burned.length) return "Ngươi không đốt gì cả. Vết nào ngươi cũng nhớ, vết nào cũng đau, và vết nào cũng là của ngươi.";
    const lost = [
      burned.some((e) => e.domain === "Combat") && "quên vài đường kiếm",
      burned.some((e) => e.cardId === "hoang-hon") && "quên một buổi chiều",
      burned.some((e) => e.cardId === "ho-soi-trang") && "quên một mặt hồ",
      burned.some((e) => e.cardId === "den-long") && "quên một đêm hội",
    ].filter((what) => what !== false);
    return tr`Ngươi ${lost.map((what) => t(what)).join(", ")}. Nhưng ngươi còn biết ai cầm đèn đi trước mình, và ngươi thưa khi người ấy gọi tên.${told ? TOLD : ""}`;
  }
  return ENDINGS[ending].text;
}

export interface RunSummary extends Outcome {
  /** What the ending screen and the exported log say. */
  text: string;
  time: number;
  mentor: Allegiance;
  /** It called him by his name, he answered, and it has given the name back. */
  named?: boolean;
}

export function exportRun(memory: MemoryEngine, run: RunSummary | null): string {
  if (!run) return memory.exportMarkdown();
  const ending = ENDINGS[run.ending];
  return memory.exportMarkdown([
    tr`**Kết cục:** ${ending.title} (${ending.subtitle})${run.survived ? "" : ", gục ngã khi không còn gì để đốt"}`,
    "",
    tr`> ${run.text}`,
    "",
    ...(run.named ? ["**Tên:** Vãn Quy", ""] : []),
    tr`**Thời gian:** ${formatTime(run.time)} · **Số lần đốt:** ${memory.state.purges} · **Sư phụ:** ${ALLEGIANCE_LABEL[run.mentor]}${run.mentorDefeated ? ", đã ngã xuống" : ""}`,
  ]);
}
