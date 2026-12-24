import { ENDINGS } from "./endings";
import type { EndingId } from "./endings";

const KEY = "memory-thief:endings";

/** Endings reached in this browser. Storage can be missing or full: the game never depends on it. */
export function seenEndings(): EndingId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? (Object.keys(ENDINGS) as EndingId[]).filter((id) => saved.includes(id)) : [];
  } catch {
    return [];
  }
}

/** Remembers an ending. Returns true the first time it is reached. */
export function rememberEnding(id: EndingId): boolean {
  const seen = seenEndings();
  if (seen.includes(id)) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify([...seen, id]));
  } catch {
    // Private windows may refuse. The ending was still reached.
  }
  return true;
}
