import { parseSync } from "vite";
import { describe, expect, it } from "vitest";
import { language, translate } from "../src/i18n";
import { EN } from "../src/i18n/en";

// The game is written in Vietnamese and read in English by default. This finds every Vietnamese text
// in the source that has no English yet, so a new line can never reach a player untranslated.

const sources = import.meta.glob<string>(["../src/**/*.{ts,tsx}", "!../src/i18n/**"], { query: "?raw", import: "default", eager: true });
const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

/** Names of the languages themselves, what only the Vietnamese version uses, a letter on the board over the gate, and a name that is only heard. */
const ALONE = new Set(["Tiếng Việt", "Kẻ Đánh Cắp Ký Ức", "Â", "Vãn Quy"]);

interface Found {
  file: string;
  text: string;
  vietnamese: boolean;
  /** A sentence put together from parts: it needs the tag tr`…`, or the parts could not be found again. */
  untagged?: boolean;
}

interface Node {
  type: string;
  [key: string]: unknown;
}

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as Node).type === "string";

function texts([file, source]: [string, string]): Found[] {
  const found: Found[] = [];
  const add = (text: string, untagged = false) => {
    const vietnamese = VIETNAMESE.test(text) && !ALONE.has(text);
    if (text) found.push({ file, text, vietnamese, ...(untagged && vietnamese && { untagged }) });
  };
  const walk = (node: Node, tag?: string): void => {
    if (node.type === "Literal" && typeof node.value === "string") add(node.value);
    if (node.type === "JSXText") add((node.value as string).trim(), true);
    if (node.type === "TemplateLiteral") {
      const parts = (node.quasis as { value: { cooked: string } }[]).map((quasi) => quasi.value.cooked);
      add(parts.reduce((all, part, i) => `${all}{${i - 1}}${part}`), parts.length > 1 && tag !== "tr");
    }
    const name = node.type === "TaggedTemplateExpression" ? ((node.tag as Node).name as string) : undefined;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.filter(isNode).forEach((child) => walk(child));
      else if (isNode(value)) walk(value, name);
    }
  };
  const { program, errors } = parseSync(file, source);
  expect(errors).toEqual([]);
  walk(program as unknown as Node);
  return found;
}

const all = Object.entries(sources).flatMap(texts);

describe("English", () => {
  it("finds the texts of the game", () => {
    expect(all.filter((found) => found.vietnamese).length).toBeGreaterThan(200);
    expect(all.map((found) => found.text)).toContain("Đốt một ký ức để sống");
  });

  it("has a line for every Vietnamese text in the source", () => {
    expect(all.filter(({ text, vietnamese }) => vietnamese && !(text in EN)).map(({ file, text }) => `${file}: ${text}`)).toEqual([]);
  });

  it("takes every sentence made of parts through tr`…`, and every JSX text through t()", () => {
    expect(all.filter((found) => found.untagged).map(({ file, text }) => `${file}: ${text}`)).toEqual([]);
  });

  it("keeps no line that the game no longer says", () => {
    const said = new Set(all.map((found) => found.text));
    expect(Object.keys(EN).filter((text) => !said.has(text))).toEqual([]);
  });

  it("leaves no Vietnamese in the English lines, and no part out", () => {
    for (const [vietnamese, english] of Object.entries(EN)) {
      const parts = [...vietnamese.matchAll(/\{\d\}/g)].map((_, i) => `part${i}`);
      const line = typeof english === "function" ? english(...parts) : english;
      expect(line, vietnamese).not.toMatch(VIETNAMESE);
      expect(line.trim(), vietnamese).not.toBe("");
    }
  });

  it("puts the parts in, and translates those that are texts themselves", () => {
    expect(translate("en", "Đốt “{0}”", ["Tuyết Hành"])).toBe("Burn “Snowstep”");
    expect(translate("vi", "Đốt “{0}”", ["Tuyết Hành"])).toBe("Đốt “Tuyết Hành”");
  });

  it("puts one article before whoever dealt the blow", () => {
    const blow = (who: string) => translate("en", "{0} của {1}", ["Trượng Hồi", who]);
    expect(blow("Người cầm đèn")).toBe("the lantern bearer's Staff Sweep");
    expect(blow("Sư phụ Vô Trần")).toBe("Master Evenfall's Staff Sweep");
    expect(blow("Kẻ Nuốt Tên")).toBe("the Name Eater's Staff Sweep");
  });

  it("stays out of the way of the other tests", () => {
    expect(language).toBe("vi");
  });
});
