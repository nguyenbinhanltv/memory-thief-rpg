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
  dissolve(m) {
    m.step(30);
    m.place(1.6, -1.4, Math.PI);
    m.begin();
    m.step(120);
    m.setCamera("overview");
    m.hurt(999);
    m.step(48);
  },
  "ink-talk"(m) {
    m.step(30);
    for (const id of ["hoang-hon", "ho-soi-trang", "den-long"]) m.forcePurge("World", id);
    m.place(-1.7, 2.5, -2.2);
    m.setCamera("mentor");
    m.step(300);
  },
  "ink-pond"(m) {
    m.step(30);
    for (const id of ["hoang-hon", "ho-soi-trang", "den-long"]) m.forcePurge("World", id);
    m.setCamera("overview");
    m.step(300);
  },
  frayed(m) {
    m.step(30);
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(150);
    for (let n = 0; n < 6 && m.snapshot().player.composure > 45; n++) {
      m.force("b_back");
      for (let i = 0; i < 60; i++) m.advance(1);
    }
    m.step(20);
  },
  feet(m) {
    m.step(30);
    m.place(0, 0, Math.PI);
    m.begin();
    m.step(150);
    m.setCamera("duel");
    m.step(60);
  },
  "boss-half"(m) {
    m.step(30);
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(150);
    m.hurt(740);
    m.setCamera("duel");
    while (m.snapshot().enemies[0].hp > 750) m.attack(), m.advance(1);
    m.force("b_sweep");
    for (let i = 0; i < 200 && !m.snapshot().swallowed.length; i++) m.advance(1);
    m.step(16);
  },
  "boss-borrowed"(m) {
    m.step(30);
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(150);
    m.hurt(760);
    m.setCamera("duel");
    // Until he holds one of the master's lessons and it is the only thing he can throw.
    for (let n = 0; n < 8 && !m.snapshot().swallowed.includes("nhat-thiem"); n++) {
      m.rest();
      m.force("b_sweep");
      const held = m.snapshot().swallowed.length;
      for (let i = 0; i < 200 && m.snapshot().swallowed.length === held; i++) m.advance(1);
      m.step(150);
    }
    m.rest();
    m.place(-1.6, 0.6);
    m.setCamera("duel");
    m.step(20);
    m.force("s_nguyet");
    for (let i = 0; i < 120 && m.snapshot().enemies[0].strikeIn !== null; i++) m.advance(1);
    m.step(12);
    m.setCamera("duel");
  },
  "robbed"(m) {
    m.place(0, 0, Math.PI);
    m.begin();
    m.step(100);
    m.setCamera("duel");
    m.force("g_lunge");
    while ((m.snapshot().enemies[0].strikeIn ?? 1) > 0.13) m.advance(1);
    m.parry();
    for (let i = 0; i < 30 && !m.snapshot().extract; i++) m.advance(1);
    m.extract();
    m.step(110);
  },
  "soldier-empty"(m) {
    m.place(0, 0, Math.PI);
    m.begin();
    m.step(100);
    m.force("g_lunge");
    while ((m.snapshot().enemies[0].strikeIn ?? 1) > 0.13) m.advance(1);
    m.parry();
    for (let i = 0; i < 30 && !m.snapshot().extract; i++) m.advance(1);
    m.extract();
    m.step(4);
    m.boss();
    m.step(120);
    for (let i = 0; i < 700; i++) m.rest(), m.place(-3, 3, 0), m.advance(1);
    m.hurt(5000);
    for (let i = 0; i < 900 && !m.snapshot().way; i++) m.advance(1);
    const { x, z } = m.snapshot().enemies.find((e) => e.state === "empty");
    m.place(x * 0.72, z * 0.72, Math.atan2(x, z));
    m.step(90);
  },
  "ink-steps"(m) {
    m.step(20);
    for (const c of ["hoang-hon", "ho-soi-trang", "den-long"]) m.forcePurge("World", c);
    m.step(300);
    m.place(-3.4, 3.4);
    m.walk(1, 0.25, 84);
  },
  "lanterns"(m) {
    m.step(20);
    m.setCamera("pond");
    m.step(60);
  },
  "lanterns-out"(m) {
    m.step(20);
    m.forcePurge("World", "den-long");
    m.setCamera("pond");
    m.step(260);
  },
  "boss-reading"(m) {
    m.step(30);
    m.place(0.6, 1.2, Math.PI);
    m.boss();
    m.step(110);
    m.rest();
    m.hurt(420);
    for (let i = 0; i < 400 && m.snapshot().enemies[0].state !== "recite"; i++) {
      m.rest();
      if (m.snapshot().enemies[0].state !== "fading") m.hurt(1);
      m.advance(1);
    }
    m.step(42);
  },
  "boss-called"(m) {
    m.step(30);
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(100);
    m.place(0.4, 0.6, Math.PI);
    m.rest();
    m.setCamera("duel");
    m.skill(3);
    m.step(40);
  },
  "boss-named"(m) {
    m.step(30);
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(170);
    m.step(30);
    m.hurt(1499);
    // He asks for a name and is left alone until he remembers his own.
    while (m.snapshot().enemies[0].hp > 0) {
      if (m.snapshot().plea === null) m.attack();
      m.advance(1);
    }
    m.step(60);
  },
  "water-remembers"(m) {
    m.step(30);
    m.forcePurge("World", "hoang-hon");
    m.setCamera("overview");
    m.step(400);
  },
  "water-pools"(m) {
    m.step(30);
    m.forcePurge("World", "hoang-hon");
    m.forcePurge("World", "den-long");
    m.setCamera("overview");
    m.step(400);
  },
  "way-down"(m) {
    m.step(30);
    m.boss();
    m.step(150);
    m.place(2, 1, 0);
    m.hurt(5000);
    for (let i = 0; i < 900 && !m.snapshot().way; i++) m.advance(1);
    for (let i = 0; i < 420; i++) m.place(-6.5, -2, Math.PI), m.step(1);
  },
  "letters-burnt"(m) {
    m.step(30);
    m.boss();
    m.step(150);
    for (const id of ["hoang-hon", "nhat-thiem"]) m.forcePurge(id === "hoang-hon" ? "World" : "Combat", id, true);
    for (let i = 0; i < 200; i++) m.rest(), m.place(0.6, 2.4, Math.PI), m.step(1);
  },
  "boss-begging"(m) {
    m.step(30);
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(200);
    m.hurt(1499);
    while (m.snapshot().plea === null) m.attack(), m.advance(1);
    m.step(170);
  },
  "boss-given"(m) {
    m.step(30);
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(200);
    m.hurt(1499);
    while (m.snapshot().plea === null) m.attack(), m.advance(1);
    while (m.snapshot().plea < 2) m.advance(1);
    m.extract();
    m.step(260);
  },
  "bond-stranger"(m) {
    m.step(30);
    m.place(-1.7, 2.5, -2.2);
    m.forcePurge("Bond", "ten-su-phu");
    m.setCamera("mentor");
    m.step(170);
  },
  "bond-ally"(m) {
    m.step(30);
    m.place(-1.7, 2.5, -2.2);
    m.setCamera("mentor");
    m.step(170);
  },
  "bond-purged"(m) {
    m.step(30);
    m.forcePurge("Bond", "ten-su-phu");
    for (let i = 0; i < 700 && m.snapshot().npc.allegiance !== "Hostile"; i++) m.advance(1);
    m.boss();
    m.place(-4.2, 1.6);
    m.setCamera("duel");
    m.step(150);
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
