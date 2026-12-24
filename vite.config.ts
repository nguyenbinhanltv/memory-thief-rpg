// @ts-expect-error -- the project does without @types/node
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** The production headers, read from the file that nginx includes. */
const headers = Object.fromEntries(
  [...readFileSync(new URL("deploy/security-headers.conf", import.meta.url), "utf8").matchAll(/^add_header (\S+) "(.*)" always;$/gm)].map(
    ([, name, value]) => [name!, value!],
  ),
);

/** Shader source is a string to the minifier, so its comments would ship. Take them out of the build. */
const plainShaders: Plugin = {
  name: "plain-shaders",
  apply: "build",
  enforce: "pre",
  transform(code, id) {
    if (!/\/src\/.*\.ts$/.test(id) || !code.includes("/* glsl */")) return null;
    return code.replace(/\/\* glsl \*\/ `[^`]*`/g, (shader) =>
      shader
        .slice("/* glsl */ ".length)
        .replace(/\/\/.*$/gm, "")
        .replace(/^\s+|\s+$/gm, (gap) => (gap.includes("\n") ? "\n" : "")),
    );
  },
};

export default defineConfig({
  base: "./",
  plugins: [plainShaders, react()],
  server: { port: 5290, strictPort: true },
  preview: { port: 5291, strictPort: true, headers },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 800,
    sourcemap: false,
    // Every file under dist/assets carries a hash, and nothing is inlined: the policy has no data: fonts.
    assetsInlineLimit: 0,
    // Browsers that need Vite's polyfill cannot run the game anyway.
    modulePreload: { polyfill: false },
    // Three.js changes far less often than the game: let browsers keep it cached.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three/ }] } } },
  },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
