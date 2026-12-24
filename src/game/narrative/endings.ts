import type { MemoryEngine } from "../engine/MemoryEngine";
import { formatTime } from "../engine/MemoryEngine";
import { ALLEGIANCE_LABEL } from "../types";
import type { Allegiance } from "../types";

export type EndingId = "remembered" | "no-self" | "thief" | "fragment";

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
  fragment: {
    id: "fragment",
    title: "Kẻ Mảnh Vỡ",
    subtitle: "Fragmented Self",
    text: "Ngươi còn nhớ là mình đã quên. Có một cái tên nằm ngay đầu lưỡi, suốt đường xuống núi.",
  },
};

/**
 * Both Bond memories kept: Remembered Self. Every World and Bond memory burned: No-Self.
 * A Bond taken back out of the Mentor's own head: Memory Thief. Anything between is a partial
 * ending, because the rules allow burning only some of them.
 */
export function decideEnding(memory: MemoryEngine): EndingId {
  if (memory.cards().some((c) => c.domain === "Bond" && c.origin === "stolen" && c.decay !== "Voided")) return "thief";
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
}

/** The ending's own words, told about this run and not about runs like it. First match wins. */
export function endingText(memory: MemoryEngine, { ending, survived, mentorDefeated, mentorKnew }: Outcome): string {
  const kept = memory.cards().find((card) => card.pinned);
  if (!survived && kept) return `Ngươi giữ “${kept.name}” đến cùng. Nó ở lại. Ngươi thì không.`;
  if (ending === "fragment" && mentorDefeated) {
    if (mentorKnew) return "Phút cuối, người gọi ngươi là con. Ngươi không hiểu vì sao một tiếng ấy lại nặng hơn cả thanh kiếm.";
    if (memory.bondStrength("name") > 0) {
      return "Ngươi vẫn nhớ tên người. Ngươi chỉ quên lời thề không được chém người. Trên sân còn một chiếc đèn, chưa tắt.";
    }
    return "Một ông lão nằm cạnh chiếc đèn. Ngươi khép mắt cho ông, rồi đứng mãi, không biết vì sao chưa đi.";
  }
  if (ending === "remembered" && memory.allVoided("World")) {
    return "Trời trắng, nước trắng. Ngươi không còn biết đây là đâu. Nhưng có người nắm tay áo ngươi, và ngươi biết tên người ấy.";
  }
  return ENDINGS[ending].text;
}

export interface RunSummary extends Outcome {
  /** What the ending screen and the exported log say. */
  text: string;
  time: number;
  mentor: Allegiance;
}

export function exportRun(memory: MemoryEngine, run: RunSummary | null): string {
  if (!run) return memory.exportMarkdown();
  const ending = ENDINGS[run.ending];
  return memory.exportMarkdown([
    `**Kết cục:** ${ending.title} (${ending.subtitle})${run.survived ? "" : ", gục ngã khi không còn gì để đốt"}`,
    "",
    `> ${run.text}`,
    "",
    `**Thời gian:** ${formatTime(run.time)} · **Số lần đốt:** ${memory.state.purges} · **Sư phụ:** ${ALLEGIANCE_LABEL[run.mentor]}${run.mentorDefeated ? ", đã ngã xuống" : ""}`,
  ]);
}
