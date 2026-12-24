import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: 5290, strictPort: true },
  preview: { port: 5291, strictPort: true },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 800,
    // Three.js changes far less often than the game: let browsers keep it cached.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three/ }] } } },
  },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
