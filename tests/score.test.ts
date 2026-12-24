import { describe, expect, it } from "vitest";
import { beatNotes, PHRASE } from "../src/game/audio/score";
import type { Mood, Note } from "../src/game/audio/score";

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
