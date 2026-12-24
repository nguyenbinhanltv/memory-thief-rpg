import { describe, expect, it } from "vitest";
import { beatNotes, PHRASE } from "../src/game/audio/score";
import type { Mood, Note } from "../src/game/audio/score";
import { CONTOUR, syllables } from "../src/game/audio/speech";
import type { Soundscape } from "../src/game/audio/Soundscape";
import { wireSound } from "../src/game/audio/wireSound";
import { STOLEN_CARDS } from "../src/game/combat/moves";
import { DIALOGUE } from "../src/game/narrative/dialogue";
import { createRun } from "./helpers";

const whole: Mood = { sky: 1, lantern: 1, name: 1, fight: 0 };
const round = (mood: Mood, phrases = 4): Note[] => Array.from({ length: PHRASE * phrases }, (_, beat) => beatNotes(beat, mood)).flat();
const voices = (mood: Mood) => new Set(round(mood).map((note) => note.voice));

describe("The score", () => {
  it("loses one voice with each memory", () => {
    expect(voices(whole)).toEqual(new Set(["pluck", "bell", "pad"]));
    expect(voices({ ...whole, lantern: 0 })).toEqual(new Set(["pluck", "pad"]));
    expect(voices({ ...whole, sky: 0 })).toEqual(new Set(["pluck", "bell"]));
  });

  it("comes home at the end of every phrase, until the name is burned", () => {
    const homes = (mood: Mood) => round(mood).filter((note) => note.voice === "pluck" && note.pitch === 0 && note.beats === 4);
    expect(homes(whole)).toHaveLength(4);
    expect(homes({ ...whole, name: 0.33 })[0]!.gain).toBeLessThan(homes(whole)[0]!.gain);
    expect(homes({ ...whole, name: 0 })).toHaveLength(0);
    // The rest of the melody goes on without it.
    expect(round({ ...whole, name: 0 }).filter((note) => note.voice === "pluck").length).toBeGreaterThan(20);
  });

  it("beats harder for the boss than for his soldiers, and leaves the courtyard some silence", () => {
    const drums = (fight: 0 | 1 | 2) => round({ ...whole, fight }).filter((note) => note.voice === "drum").length;
    expect(drums(0)).toBe(0);
    expect(drums(2)).toBeGreaterThan(drums(1));
    const last = Array.from({ length: PHRASE }, (_, i) => beatNotes(PHRASE * 7 + i, whole)).flat();
    expect(last.some((note) => note.voice === "pluck")).toBe(false);
  });

  it("starts every note inside its own beat", () => {
    for (const note of round({ ...whole, fight: 2 }, 8)) {
      expect(note.at).toBeGreaterThanOrEqual(0);
      expect(note.at).toBeLessThan(1);
    }
  });
});

describe("Silence", () => {
  it("is complete while somebody dies with his name on his lips", () => {
    expect(Array.from({ length: 64 }, (_, beat) => beatNotes(beat, { ...whole, fight: 2, hush: true })).flat()).toEqual([]);
  });
});

describe("The one-string voice", () => {
  it("reads the tones out of the writing", () => {
    expect(syllables("Tuyết Hành. À.").map((s) => s.tone)).toEqual(["sac", "huyen", "huyen"]);
    expect(syllables("Nửa ngã nặng ta").map((s) => s.tone)).toEqual(["hoi", "nga", "nang", "ngang"]);
    expect(syllables("...")).toEqual([]);
    // The name of a key is not spoken.
    expect(syllables("đỡ [K]")).toHaveLength(1);
  });

  it("has a syllable for every word of the script", () => {
    for (const { id, text } of DIALOGUE) {
      const words = text.replace(/\[.*?\]/g, "").match(/[\p{L}\p{M}]+/gu)?.length ?? 0;
      expect(syllables(text), id).toHaveLength(words);
    }
  });

  it("rises and falls the way the marks say", () => {
    const end = (tone: keyof typeof CONTOUR) => CONTOUR[tone].at(-1)![1] - CONTOUR[tone][0]![1];
    expect(end("ngang")).toBe(0);
    expect(end("sac")).toBeGreaterThan(3);
    expect(end("huyen")).toBeLessThan(-2);
    expect(end("nga")).toBeGreaterThan(end("sac"));
    expect(end("nang")).toBeLessThan(end("huyen"));
  });
});

describe("Who has the floor", () => {
  function waits(prepare: (run: ReturnType<typeof createRun>) => void, left = 0) {
    const run = createRun();
    const said: { text: string; wait: number }[] = [];
    const sound = { play() {}, skill() {}, silence() {}, left, say: (text: string, _throat: unknown, _longest: unknown, wait = 0) => said.push({ text, wait }) };
    wireSound(sound as unknown as Soundscape, run, () => false);
    prepare(run);
    return said;
  }

  it("is the one note over the dead, before any master speaks", () => {
    const after = (hollow: boolean) =>
      waits(({ npc }) => {
        if (hollow) npc.hollowOut();
        npc.bark("bossDown");
      }).at(-1)!;
    expect(after(false).wait).toBe(1.2);
    expect(after(true).wait).toBe(1.2);
    expect(after(true).text).not.toBe(after(false).text);
  });

  it("is the soldier's until he has said what was taken from him", () => {
    const steal = (left: number) => waits(({ memory, npc }) => (memory.steal(STOLEN_CARDS.thich_hon!), npc.bark("steal")), left).at(-1)!.wait;
    expect(steal(0)).toBe(0);
    expect(steal(1.7)).toBe(1.7);
    expect(steal(9)).toBe(2.4);
  });
});
