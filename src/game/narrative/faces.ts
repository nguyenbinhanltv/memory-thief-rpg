const KEY = "memory-thief:faces";

/** How many soldiers have come in this browser. The next one is somebody else, on the next visit too. */
export function savedFaces(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveFaces(n: number): void {
  try {
    localStorage.setItem(KEY, String(n));
  } catch {
    // Private windows may refuse. The same three will come again, and that is all.
  }
}
