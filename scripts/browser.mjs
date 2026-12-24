// Shared Playwright setup: serves dist/ with Vite preview and opens a silent headless Chromium.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Prefer the real GPU; Chromium falls back to SwiftShader by itself when there is none. */
const GPU_ARGS = {
  win32: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
  darwin: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
  linux: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
};

/** The headers nginx sends, as [name, value]. */
export const policy = () =>
  [...readFileSync(join(root, "deploy/security-headers.conf"), "utf8").matchAll(/^add_header (\S+) "(.*)" always;$/gm)].map(([, name, value]) => [name, value]);

/** Prints each expectation as it is checked. `finish` writes the report and ends with exit code 1 if one failed. */
export function reporter() {
  const results = [];
  return {
    check(name, ok, detail = "") {
      results.push({ name, ok: Boolean(ok), detail });
      console.log(`${ok ? "  ok  " : " FAIL "} ${name}${detail === "" ? "" : `  (${detail})`}`);
    },
    finish(file, problems) {
      const failed = results.filter((r) => !r.ok);
      writeFileSync(file, `${JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results, problems }, null, 2)}\n`);
      console.log(`\n${results.length - failed.length}/${results.length} checks passed. Report and screenshots: ${dirname(file)}`);
      process.exit(failed.length ? 1 : 0);
    },
  };
}

/** Playwright's own Chromium, or the installed Google Chrome when it has not been downloaded. */
async function launch() {
  const args = ["--mute-audio", ...(GPU_ARGS[process.platform] ?? GPU_ARGS.linux)];
  for (const channel of ["chromium", "chrome"]) {
    try {
      return await chromium.launch({ channel, args });
    } catch (error) {
      if (!/Executable doesn't exist|is not found at/.test(error.message)) throw error;
      console.log(`[browser] ${channel} is not installed`);
    }
  }
  throw new Error("No browser: run `pnpm exec playwright install chromium`.");
}

/**
 * `touch`: a phone or a tablet, with fingers and a coarse pointer. PORT fixes the port of the preview server.
 * The checks read the Vietnamese that the source is written in; `lang: "en"` opens what a player gets by default.
 * `strict` keeps the content policy of the public server, which also forbids the styles that a check adds.
 * `visit` opens another page than the game itself, for example one that holds it in a frame. `init` runs in the
 * page before the game does.
 */
export async function openGame({ width = 1440, height = 810, scale = 1, lang = "vi", touch = false, strict = false, init = null, visit = (page, address) => page.goto(address) } = {}) {
  if (!existsSync(join(root, "dist/index.html"))) throw new Error("dist/ is missing: run `pnpm build` first.");
  const server = await preview({ root, logLevel: "error", preview: { port: Number(process.env.PORT ?? 0), strictPort: false, open: false } });
  const url = server.resolvedUrls.local[0];
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, bypassCSP: !strict });
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error" || (m.type() === "warning" && /THREE|WebGL|shader/i.test(m.text()))) problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`request: ${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`);
  });
  if (init) await page.addInitScript(init);
  const answer = await visit(page, `${url}?lang=${lang}`);
  const frame = page.frames().find((f) => f.url().startsWith(url));
  if (!frame) throw new Error(`The game did not open: ${problems.join(" | ")}`);
  await frame.waitForFunction(() => ["title", "error"].includes(window.__MEMORY_THIEF__?.snapshot().phase), null, { timeout: 90_000 });
  const close = async () => {
    await browser.close();
    await new Promise((done) => server.httpServer.close(done));
  };
  return { page, frame, problems, close, url, headers: answer.headers() };
}
