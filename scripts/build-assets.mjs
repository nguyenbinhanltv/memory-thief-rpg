// Finds Blender and runs scripts/blender/build_assets.py headless.
// Order: BLENDER_PATH, `blender` on PATH, then the usual install folders (newest first).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function findBlender() {
  const works = (bin) => spawnSync(bin, ["--version"], { encoding: "utf8" }).status === 0;
  if (process.env.BLENDER_PATH) return process.env.BLENDER_PATH;
  if (works("blender")) return "blender";
  const found = [];
  const windows = "C:/Program Files/Blender Foundation";
  if (existsSync(windows)) {
    const versions = readdirSync(windows).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    for (const v of versions) found.push(join(windows, v, "blender.exe"));
  }
  found.push("/Applications/Blender.app/Contents/MacOS/Blender", "/snap/bin/blender");
  return found.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const blender = findBlender();
  if (!blender) {
    const kept = existsSync(join(root, "public/assets/manifest.json"));
    console.error("Blender was not found. Install it or set BLENDER_PATH.");
    console.error(kept ? "The committed assets in public/assets are untouched, so the game still builds." : "No assets exist yet.");
    process.exit(kept ? 0 : 1);
  }
  console.log(`[assets] using ${blender}`);
  const script = join(root, "scripts/blender/build_assets.py");
  const run = spawnSync(
    blender,
    ["--background", "--factory-startup", "--python-exit-code", "1", "--python", script, "--", ...process.argv.slice(2)],
    { stdio: "inherit" },
  );
  process.exit(run.status ?? 1);
}
