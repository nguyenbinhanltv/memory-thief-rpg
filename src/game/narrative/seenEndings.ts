import { ENDINGS } from "./endings";
import type { EndingId } from "./endings";

const KEY = "memory-thief:endings";
const LAST = "memory-thief:last";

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
  try {
    localStorage.setItem(LAST, id);
  } catch {
    // As below.
  }
  const seen = seenEndings();
  if (seen.includes(id)) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify([...seen, id]));
  } catch {
    // Private windows may refuse. The ending was still reached.
  }
  return true;
}

/** How the last run in this browser ended, or null for a newcomer. */
export function lastEnding(): EndingId | null {
  try {
    const id = localStorage.getItem(LAST);
    return id !== null && id in ENDINGS ? (id as EndingId) : null;
  } catch {
    return null;
  }
}
