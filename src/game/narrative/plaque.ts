/**
 * The name of the mountain over the gate: THANH VÂN. One letter falls with every memory of his own the ronin loses, in
 * an order that leaves words behind: THAN, charcoal or a sigh, after four. AN, peace, after six. And then nothing.
 * `falls` is how many he has to have lost for this letter to be gone.
 */
export const PLAQUE: readonly { letter: string; word: number; falls: number }[] = [
  { letter: "T", word: 0, falls: 5 },
  { letter: "H", word: 0, falls: 6 },
  { letter: "A", word: 0, falls: 7 },
  { letter: "N", word: 0, falls: 7 },
  { letter: "H", word: 0, falls: 1 },
  { letter: "V", word: 1, falls: 3 },
  { letter: "Â", word: 1, falls: 4 },
  { letter: "N", word: 1, falls: 2 },
];

export const letterGone = (index: number, lost: number): boolean => lost >= PLAQUE[index]!.falls;

/** What can still be read when `lost` memories are gone. */
export const plaqueReads = (lost: number): string => PLAQUE.map(({ letter }, i) => (letterGone(i, lost) ? "" : letter)).join("");
