// Quick look at the four reference states, without the full verification.
//   pnpm build && pnpm shots [folder]      (default: artifacts/shots)
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { openGame, root } from "./browser.mjs";

const out = resolve(process.argv[2] ?? join(root, "artifacts/shots"));
mkdirSync(out, { recursive: true });
const { page, problems, close } = await openGame();

/** Each scene drives the held clock from a fresh run, so the pictures compare round to round. */
const SCENES = {
  intact(m) {
    m.step(70);
  },
  combat(m) {
    m.place(0, 0, Math.PI);
    m.begin();
    m.step(100);
    m.setCamera("duel");
    m.force("g_lunge");
    while ((m.snapshot().enemies[0].strikeIn ?? 1) > 0.13) m.advance(1);
    m.parry();
    for (let i = 0; i < 30 && !m.snapshot().extract; i++) m.advance(1);
    m.step(4);
  },
  "world-purged"(m) {
    m.step(60);
    m.forcePurge("World", "hoang-hon");
    m.step(300);
  },
  "ink-danger"(m) {
    m.step(30);
    for (const id of ["hoang-hon", "ho-soi-trang", "den-long"]) m.forcePurge("World", id);
    m.step(300);
    m.place(0, 0, Math.PI);
    m.begin();
    m.step(100);
    m.force("g_lunge");
    m.step(38);
  },
  "boss-arrival"(m) {
    m.step(30);
    m.place(1.5, 0.5, 0);
    m.boss();
    m.step(56);
  },
  "bond-purged"(m) {
    m.step(30);
    m.forcePurge("Bond", "ten-su-phu");
    for (let i = 0; i < 700 && m.snapshot().npc.allegiance !== "Hostile"; i++) m.advance(1);
    m.boss();
    m.place(-4.2, 1.6);
    m.setCamera("duel");
    m.step(70);
  },
};

await page.evaluate(() => {
  window.__MEMORY_THIEF__.start();
  window.__MEMORY_THIEF__.hold();
});
for (const [name, scene] of Object.entries(SCENES)) {
  await page.evaluate(() => window.__MEMORY_THIEF__.restart());
  await page.evaluate(`(${scene.toString().replace(/^("?[\w-]+"?)\(/, "function (")})(window.__MEMORY_THIEF__)`);
  // CSS animations run on real time.
  await page.waitForTimeout(1400);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(`[shots] ${name}`);
}
await close();
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
