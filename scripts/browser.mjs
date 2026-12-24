// Shared Playwright setup: serves dist/ with Vite preview and opens a silent headless Chromium.
import { existsSync } from "node:fs";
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

/** `touch`: a phone or a tablet, with fingers and a coarse pointer. PORT fixes the port of the preview server. */
export async function openGame({ width = 1440, height = 810, touch = false } = {}) {
  if (!existsSync(join(root, "dist/index.html"))) throw new Error("dist/ is missing: run `pnpm build` first.");
  const server = await preview({ root, logLevel: "error", preview: { port: Number(process.env.PORT ?? 0), strictPort: false, open: false } });
  const url = server.resolvedUrls.local[0];
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error" || (m.type() === "warning" && /THREE|WebGL|shader/i.test(m.text()))) problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`request: ${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`);
  });
  const answer = await page.goto(url);
  await page.waitForFunction(() => ["title", "error"].includes(window.__MEMORY_THIEF__?.snapshot().phase), null, { timeout: 90_000 });
  const close = async () => {
    await browser.close();
    await new Promise((done) => server.httpServer.close(done));
  };
  return { page, problems, close, url, headers: answer.headers() };
}
