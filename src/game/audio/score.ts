/** What the ronin still remembers, as the music sees it. All strengths 0..1. */
export interface Mood {
  /** Twilight: the long tones under everything. */
  sky: number;
  /** The lantern festival: small bells that answer the melody. */
  lantern: number;
  /** His master's name: the last note of every phrase, the one that comes home. */
  name: number;
  /** 0 = nobody left to fight, 1 = soldiers, 2 = the Name Eater. */
  fight: 0 | 1 | 2;
  /** Somebody has just died with his name on his lips. */
  hush?: boolean;
}

export interface Note {
  voice: "pluck" | "bell" | "pad" | "drum" | "rim";
  /** Start inside the beat, 0..1. */
  at: number;
  /** Semitones above D4. */
  pitch: number;
  gain: number;
  /** Length in beats. */
  beats: number;
}

export const PHRASE = 8;

/** Four phrases in a minor pentatonic mode: beat and semitone. The last note of each comes home to D. */
const PHRASES: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 7], [1, 10], [1.5, 12], [3, 10], [4, 7], [5.5, 5], [6, 3], [7, 0]],
  [[0, 12], [1.5, 10], [2, 7], [3.5, 5], [4, 7], [6, 3], [7, 0]],
  [[0, 3], [1, 5], [2, 7], [3, 5], [4, 3], [5, 0], [6, -2], [7, 0]],
  [[0, 15], [1, 12], [2.5, 10], [3, 12], [4.5, 7], [6, 5], [7, 0]],
];
const GROUND: readonly (readonly [number, number])[] = [[-24, -17], [-28, -16], [-19, -12], [-24, -17]];
const BELLS: readonly (readonly [number, number])[] = [[2.25, 24], [2.5, 19], [5.25, 22]];
/** Half beats of a phrase that carry the big drum, for soldiers and for the boss. */
const DRUMS = { 1: [0, 6, 8, 11], 2: [0, 3, 6, 8, 11, 12, 14] } as const;

/** Beats per minute. Danger hurries, but only a little: it is still his walk. */
export const tempo = (mood: Mood): number => 62 + 10 * mood.fight;

/** The notes that start in one beat. Pure: every burned memory takes its own voice out of the music. */
export function beatNotes(beat: number, mood: Mood): Note[] {
  if (mood.hush) return [];
  const index = Math.floor(beat / PHRASE) % PHRASES.length;
  const inPhrase = beat % PHRASE;
  const inside = (at: number) => at >= inPhrase && at < inPhrase + 1;
  const notes: Note[] = [];
  const phrase = PHRASES[index]!;
  // Every other round of the four phrases the strings are quiet, and the courtyard is heard.
  const resting = mood.fight === 0 && Math.floor(beat / PHRASE) % 8 >= 6;
  if (!resting) {
    phrase.forEach(([at, pitch], i) => {
      if (!inside(at)) return;
      const home = i === phrase.length - 1;
      if (home && mood.name <= 0) return;
      notes.push({ voice: "pluck", at: at - inPhrase, pitch, gain: (home ? 0.35 + 0.65 * mood.name : 0.8) * (i % 2 ? 0.8 : 1), beats: home ? 4 : 2 });
    });
  }
  if (mood.lantern > 0) {
    for (const [at, pitch] of BELLS) if (inside(at)) notes.push({ voice: "bell", at: at - inPhrase, pitch, gain: 0.5 * mood.lantern, beats: 3 });
  }
  if (inPhrase === 0 && mood.sky > 0) {
    for (const pitch of GROUND[index]!) notes.push({ voice: "pad", at: 0, pitch, gain: mood.sky, beats: PHRASE });
  }
  if (mood.fight > 0) {
    for (const half of DRUMS[mood.fight as 1 | 2]) {
      if (inside(half / 2)) notes.push({ voice: "drum", at: half / 2 - inPhrase, pitch: -24, gain: half === 0 ? 1 : 0.62, beats: 1 });
    }
    if (mood.fight === 2) notes.push({ voice: "rim", at: 0.75, pitch: 0, gain: 0.4, beats: 0.25 });
  }
  return notes;
}
