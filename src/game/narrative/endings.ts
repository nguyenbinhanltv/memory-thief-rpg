import type { MemoryEngine } from "../engine/MemoryEngine";
import { formatTime } from "../engine/MemoryEngine";
import { ALLEGIANCE_LABEL } from "../types";
import type { Allegiance } from "../types";

export type EndingId = "remembered" | "no-self" | "fragment";

export interface Ending {
  id: EndingId;
  title: string;
  subtitle: string;
  text: string;
}

export const ENDINGS: Record<EndingId, Ending> = {
  remembered: {
    id: "remembered",
    title: "Remembered Self",
    subtitle: "You kept both bonds.",
    text: "You forgot a few sword cuts and a few evenings. But you know who waits for you at the foot of the mountain, and when he calls your name, you answer.",
  },
  "no-self": {
    id: "no-self",
    title: "No Self",
    subtitle: "You burned the whole world, and everyone in it.",
    text: "No sky, no water, no lantern. No one to call, no one to answer. All that is left on the white page is a sword, and it is hungry.",
  },
  fragment: {
    id: "fragment",
    title: "Fragmented Self",
    subtitle: "You broke a bond to stay alive.",
    text: "You remember that you have forgotten something. All the way down the mountain, a name sits on the tip of your tongue.",
  },
};

/**
 * Both Bond memories kept: Remembered Self. Every World and Bond memory burned: No Self.
 * Anything between is a third, partial ending, because the rules allow burning only some of them.
 */
export function decideEnding(memory: MemoryEngine): EndingId {
  if (memory.bondStrength("name") > 0 && memory.bondStrength("oath") > 0) return "remembered";
  if (memory.allVoided("World") && memory.allVoided("Bond")) return "no-self";
  return "fragment";
}

export interface RunSummary {
  ending: EndingId;
  /** False when the run ended because nothing was left to burn. */
  survived: boolean;
  time: number;
  mentor: Allegiance;
  mentorDefeated: boolean;
}

export function exportRun(memory: MemoryEngine, run: RunSummary | null): string {
  if (!run) return memory.exportMarkdown();
  const ending = ENDINGS[run.ending];
  return memory.exportMarkdown([
    `**Ending:** ${ending.title}. ${ending.subtitle}${run.survived ? "" : " You fell with nothing left to burn."}`,
    "",
    `> ${ending.text}`,
    "",
    `**Time:** ${formatTime(run.time)} · **Memories burned:** ${memory.state.purges} · **Your master:** ${ALLEGIANCE_LABEL[run.mentor]}${run.mentorDefeated ? ", fallen" : ""}`,
  ]);
}
