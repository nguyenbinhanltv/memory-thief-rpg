import { describe, expect, it } from "vitest";
import page from "../index.html?raw";
import headers from "../deploy/security-headers.conf?raw";
import licences from "../public/licenses.txt?raw";
import { ASSET_NAMES } from "../src/game/world/Assets";
import manifest from "../src/models/manifest.json";

const sources = import.meta.glob<string>("../src/**/*.{ts,tsx,css}", { eager: true, query: "?raw", import: "default" });

/** Every package whose code or files end up in dist. */
const shipped = import.meta.glob<string>(
  [
    "../node_modules/{three,react,react-dom}/LICENSE",
    "../node_modules/.pnpm/scheduler@*/node_modules/scheduler/LICENSE",
    "../node_modules/@fontsource/{be-vietnam-pro,phudu}/LICENSE",
  ],
  { eager: true, query: "?raw", import: "default" },
);

describe("What is published", () => {
  it("speaks English only", () => {
    for (const [file, text] of Object.entries({ ...sources, "index.html": page })) {
      expect(text.match(/[\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u01b0\u1ea0-\u1ef9]/), file).toBeNull();
    }
  });

  it("carries the notice of every package in the build, word for word", () => {
    expect(Object.keys(shipped)).toHaveLength(6);
    for (const [file, text] of Object.entries(shipped)) expect(licences.includes(text.replaceAll("\r\n", "\n").trim()), file).toBe(true);
  });

  it("imports no package that is missing from the notices", () => {
    const names = Object.values(sources).flatMap((text) => [...text.matchAll(/(?:from|import) "([^.][^"]*)"/g)].map((m) => m[1]!));
    const packages = new Set(names.map((name) => name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/")));
    expect([...packages].sort()).toEqual(["@fontsource/be-vietnam-pro", "@fontsource/phudu", "react", "react-dom", "three"]);
  });

  it("needs no inline script or style, which the policy forbids", () => {
    expect(headers).toContain("script-src 'self'; style-src 'self';");
    expect(headers).toContain("frame-ancestors 'self' https://alandev.io.vn");
    expect(page).not.toMatch(/<style|style=|<script(?![^>]*\ssrc=)|\son\w+=/);
  });

  it("lists every model the game loads", () => {
    expect(Object.keys(manifest.assets).sort()).toEqual([...ASSET_NAMES].sort());
  });
});
