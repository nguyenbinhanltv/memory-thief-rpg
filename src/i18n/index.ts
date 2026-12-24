import { EN } from "./en";

/**
 * The game is written in Vietnamese, and `en.ts` holds the same words in English. Nothing else knows about
 * languages: rules, tests and the voices work on the Vietnamese text, and only what reaches the screen passes
 * through here. `tests/english.test.ts` fails for every text without an English one.
 */
export type Language = "en" | "vi";

const KEY = "memory-thief:language";

function choose(): Language {
  // Outside a browser there is no player: tests read what was written.
  if (typeof window === "undefined") return "vi";
  const asked = new URLSearchParams(window.location.search).get("lang");
  if (asked === "vi" || asked === "en") return asked;
  try {
    return window.localStorage.getItem(KEY) === "vi" ? "vi" : "en";
  } catch {
    return "en";
  }
}

export const language: Language = choose();

/** Starts the game again in the other language. */
export function speakIn(next: Language): void {
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    // Without storage the address alone carries it.
  }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", next);
  window.location.replace(url);
}

/** A whole text. Whatever is not in the table is shown as it is. */
export function translate(to: Language, text: string, values: readonly unknown[] = []): string {
  const words = values.map((value) => (typeof value === "string" ? translate(to, value) : String(value)));
  const said = to === "en" ? (EN[text] ?? text) : text;
  if (typeof said === "function") return said(...words);
  return words.length ? said.replace(/\{(\d+)\}/g, (_, i: string) => words[Number(i)] ?? "") : said;
}

export const t = (text: string): string => translate(language, text);

/** For texts with something in them: tr`Đã đoạt: ${name}` looks up "Đã đoạt: {0}", and the name as well. */
export function tr(parts: TemplateStringsArray, ...values: unknown[]): string {
  return translate(language, parts.reduce((all, part, i) => `${all}{${i - 1}}${part}`), values);
}
