// The built game under real fingers, and inside the frame of the site that shows it.
//   pnpm build && node scripts/verify-touch.mjs
// Fingers come from the DevTools protocol, so the browser decides itself what becomes a pointer event or a click.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openGame, reporter, root } from "./browser.mjs";

const out = join(root, "artifacts/verify-touch");
mkdirSync(out, { recursive: true });
const { check, finish } = reporter();
const problems = [];

/** Every visible part of the interface: is it on the screen, whole, apart from the others, and big enough for a thumb? */
function inspect() {
  const found = [];
  const seen = (node) => {
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== "hidden" && !node.closest("[inert]");
  };
  const name = (node) => `${node.className || node.tagName} "${node.textContent.slice(0, 24)}"`;
  for (const node of document.querySelectorAll("button, p, h1, h2, span, dd, dt, li, blockquote")) {
    if (!seen(node) || node.closest(".drawer ol, .rotate")) continue;
    const box = node.getBoundingClientRect();
    if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) found.push(`off the screen: ${name(node)}`);
    if (node.matches(".card-name, .objective, .support, p, button:not(.pad)") && node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).display !== "inline") found.push(`cut: ${name(node)}`);
    if (node.matches("button") && (box.width < 43.5 || box.height < 43.5)) found.push(`small: ${name(node)} ${box.width.toFixed(0)}x${box.height.toFixed(0)}`);
  }
  // Round buttons sit in the corners of each other's boxes: compare the discs, not the boxes.
  const parts = [...document.querySelectorAll(".hud:not([data-dim]) :is(.status, .foe, .dialogue, .prices, .topbar, .deck ol, .deck-side, .pad, .stick, .talk-prompt, .cue), .toast")].filter(seen);
  parts.forEach((one, i) => {
    for (const two of parts.slice(i + 1)) {
      if (one.contains(two) || two.contains(one)) continue;
      const a = one.getBoundingClientRect();
      const b = two.getBoundingClientRect();
      const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      const discs = one.matches(".pad") && two.matches(".pad");
      const apart = Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) - (a.width + b.width) / 2;
      if (discs ? apart < 0 : wide > 1 && high > 1) found.push(`overlap: ${one.className} and ${two.className}`);
    }
  });
  return found;
}

/** The first minutes in five pictures. `look` is called on each. */
async function tour(frame, look) {
  const run = (fn) => frame.evaluate(fn);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.hold();
    m.restart();
    m.step(70);
  });
  await look("start");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.place(-1.7, 2.5, -2.2);
    m.step(12);
    m.talk();
    m.step(60);
  });
  await look("talk");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.choose("leave");
    // A held clock keeps the camera of the conversation.
    m.setCamera("follow");
    m.place(0, 0.4, Math.PI);
    m.begin();
    m.step(100);
    m.force("g_lunge");
    for (let i = 0; i < 200 && !(m.snapshot().enemies[0].strikeIn < 0.13 && m.snapshot().enemies[0].strikeIn !== null); i++) m.advance(1);
    m.parry();
    for (let i = 0; i < 30 && !m.snapshot().extract; i++) m.advance(1);
    m.step(4);
  });
  await look("steal");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.extract();
    m.step(230);
    m.lethal();
    m.step(60);
  });
  await look("burn");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.confirmPurge("hoang-hon");
    m.step(200);
    m.boss();
    m.step(120);
  });
  await look("boss");
}

try {
  // ---------------------------------------------------------------- a phone
  const phone = await openGame({ width: 844, height: 390, touch: true, lang: "en", strict: true });
  problems.push(...phone.problems);
  try {
    const { page } = phone;
    page.setDefaultTimeout(8000);
    const run = (fn, arg) => page.evaluate(fn, arg);
    const state = () => run(() => window.__MEMORY_THIEF__.snapshot());
    const step = (ticks) => run((n) => window.__MEMORY_THIEF__.step(n), ticks);
    const cdp = await page.context().newCDPSession(page);
    const down = new Map();
    // A touchEnd names the fingers that go up, the other two events all that are down.
    const send = (type, ids = [...down.keys()]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: ids.map((id) => ({ id, x: down.get(id)[0], y: down.get(id)[1] })) });
    const finger = {
      down: (id, x, y) => (down.set(id, [x, y]), send("touchStart")),
      move: (id, x, y) => (down.set(id, [x, y]), send("touchMove")),
      up: (id) => send("touchEnd", [id]).then(() => down.delete(id)),
    };
    const tap = async (id, selector) => {
      const box = await page.locator(selector).boundingBox();
      await finger.down(id, box.x + box.width / 2, box.y + box.height / 2);
      await finger.up(id);
    };

    await page.screenshot({ path: join(out, "844x390-title.png") });
    await page.getByRole("button", { name: "Tiếng Việt" }).tap();
    await page.getByRole("button", { name: "Bước vào sân" }).waitFor();
    check("the game speaks Vietnamese when asked", (await run(() => document.documentElement.lang)) === "vi" && page.url().includes("lang=vi"));
    await page.getByRole("button", { name: "English" }).tap();
    await page.getByRole("button", { name: "Play", exact: true }).tap();
    await run(() => window.__MEMORY_THIEF__.hold());
    await step(30);

    // The thumb and the key walk to the same place.
    const walk = async (press, release) => {
      await run(() => {
        const m = window.__MEMORY_THIEF__;
        m.setCamera("follow");
        m.place(0, 3, Math.PI);
        m.step(1);
      });
      await press();
      await step(40);
      const { player } = await state();
      await release();
      await step(20);
      return player;
    };
    const byKey = await walk(
      () => page.keyboard.down("KeyW"),
      () => page.keyboard.up("KeyW"),
    );
    const byThumb = await walk(
      async () => {
        await finger.down(1, 150, 250);
        await finger.move(1, 150, 190);
      },
      () => finger.up(1),
    );
    check("a full push of the stick walks where W walks", byKey.z < 1.8 && Math.hypot(byKey.x - byThumb.x, byKey.z - byThumb.z) < 0.05, `z ${byKey.z.toFixed(2)} and ${byThumb.z.toFixed(2)}`);

    // Two thumbs at once: the reason the buttons act on touch down. Each time from the same spot, far from the gate.
    const back = () => run(() => window.__MEMORY_THIEF__.place(0, 3, Math.PI));
    await back();
    await finger.down(1, 150, 250);
    await finger.move(1, 150, 190);
    const stick = await page.locator(".stick").boundingBox();
    check("the stick stands where the thumb landed", Math.abs(stick.x + stick.width / 2 - 150) < 2 && Math.abs(stick.y + stick.height / 2 - 250) < 2);
    const acts = {};
    for (const [pad, expected] of [["strike", "attack"], ["parry", "parry"], ["dodge", "dodge"]]) {
      await step(60);
      await back();
      await tap(2, `.pad.${pad}`);
      await step(2);
      const { player, stage } = await state();
      acts[pad] = player.state === expected ? "yes" : `${player.state} in ${stage}`;
    }
    check("strike, parry and dodge work while the other thumb walks", Object.values(acts).every((v) => v === "yes"), JSON.stringify(acts));
    await finger.up(1);

    // The camera, with nobody to look at.
    await run(() => {
      window.__MEMORY_THIEF__.restart();
      window.__MEMORY_THIEF__.step(60);
    });
    const angle = () => run(() => window.__MEMORY_THIEF__.snapshot().view);
    const before = await angle();
    await finger.down(1, 560, 150);
    for (let x = 550; x >= 460; x -= 15) await finger.move(1, x, 150);
    await finger.up(1);
    await step(30);
    const turned = await angle();
    check("a drag on the right half turns the camera", Math.abs(turned.heading - before.heading) > 0.4, `${before.heading.toFixed(2)} -> ${turned.heading.toFixed(2)}`);
    await finger.down(1, 540, 150);
    await finger.down(2, 600, 150);
    for (let i = 1; i <= 6; i++) await finger.move(2, 600 + i * 12, 150);
    await finger.up(2);
    await finger.up(1);
    await step(30);
    const zoomed = await angle();
    check("a pinch zooms in", zoomed.zoom < turned.zoom - 0.1, `${turned.zoom.toFixed(2)} -> ${zoomed.zoom.toFixed(2)}`);

    // Skill, steal, blade, log, pause.
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.setCamera("follow");
      m.place(0, 0.4, Math.PI);
      m.begin();
      m.step(100);
    });
    await tap(1, ".deck-group:nth-of-type(2) li:nth-child(1) .card-act");
    await step(2);
    check("a tap on a memory uses its skill", (await state()).player.state === "skill");
    await step(90);
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.force("g_lunge");
      for (let i = 0; i < 200 && !(m.snapshot().enemies[0].strikeIn < 0.13 && m.snapshot().enemies[0].strikeIn !== null); i++) m.advance(1);
    });
    await tap(1, ".pad.parry");
    for (let i = 0; i < 30 && !(await state()).extract; i++) await run(() => window.__MEMORY_THIEF__.advance(1));
    await step(2);
    await tap(1, ".pad.steal");
    await step(30);
    const stolen = await state();
    check("parry and steal by thumb", stolen.deck.some((c) => c.id === "manh-thich-hon"));
    // The second theft has the longest prompt of all, and on a tablet the master's words stand beside it.
    await page.setViewportSize({ width: 1024, height: 768 });
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      const foe = () => m.snapshot().enemies.find((e) => e.state !== "empty" && e.state !== "spawn");
      for (let i = 0; i < 600 && !foe(); i++) m.advance(1);
      const { x, z } = foe();
      m.rest();
      m.place(x, z + 2, Math.PI);
      m.force("g_lunge");
      for (let i = 0; i < 90 && (foe().strikeIn ?? 1) > 0.12; i++) m.advance(1);
      m.parry();
      for (let i = 0; i < 40 && !m.snapshot().extract; i++) m.advance(1);
      m.step(2);
    });
    await page.waitForTimeout(300);
    const longest = await page.locator(".cue.extract p").innerText();
    const overIt = await run(inspect);
    await page.screenshot({ path: join(out, "1024x768-second-theft.png") });
    check("on a tablet the long prompt does not lie on what the master says", longest.includes("erase the previous soldier") && overIt.length === 0, `${longest} ${overIt.join(" | ")}`);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(200);
    await tap(1, ".pad.blade");
    await step(2);
    check("the blade button changes the blade", (await state()).player.blade !== stolen.player.blade, `${stolen.player.blade} -> ${(await state()).player.blade}`);
    // Beside a robbed soldier the same button gives it back.
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.boss();
      m.step(120);
      m.rest();
      m.hurt(5000);
      for (let i = 0; i < 900 && !m.snapshot().way; i++) m.advance(1);
      const { x, z } = m.snapshot().enemies.find((e) => e.state === "empty");
      m.place(x * 0.78, z * 0.78, Math.atan2(x, z));
      m.step(30);
    });
    await page.waitForTimeout(80);
    const act = await page.locator(".pad.talk").innerText();
    await page.screenshot({ path: join(out, "844x390-return.png") });
    await tap(1, ".pad.talk");
    await step(4);
    const handedBack = await state();
    check("one thumb gives a stolen move back", act === "Return" && handedBack.enemies.some((e) => e.state === "home") && !handedBack.deck.some((c) => c.id === "manh-thich-hon"), act);
    // What calls from under the gate can be answered by thumb, and only there: the line with the key is hidden.
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(30);
      m.begin();
      for (let i = 0; i < 4000 && m.snapshot().called?.calls !== 2; i++) {
        const foe = m.snapshot().enemies.find((e) => e.kind === "grunt" && !["dead", "spawn"].includes(e.state));
        if (foe) m.hurt(5000);
        m.rest();
        m.place(0.6, 1.5, Math.PI);
        m.advance(1);
      }
      m.step(60);
    });
    await page.waitForTimeout(300);
    const callFits = await run(inspect);
    await page.screenshot({ path: join(out, "844x390-call.png") });
    await tap(1, ".pad.talk");
    await step(2);
    const replied = await state();
    check("the voice can be answered by thumb", replied.stage === "boss" && replied.npc.line === "answered" && callFits.length === 0, `${replied.stage}, ${replied.npc.line} ${callFits.join(" | ")}`);
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.place(0, 0.4, Math.PI);
      m.begin();
      m.step(100);
    });
    // Burning by hand: the button arms, the next card burns, and the hand lets go by itself.
    await step(60);
    await tap(1, ".pad.burn");
    await step(2);
    check("the burn button shows the prices", await page.locator(".prices").isVisible());
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, "844x390-prices.png") });
    check("the prices fit", (await run(inspect)).length === 0, (await run(inspect)).join(" | "));
    // Nobody strikes while the thumb looks for the card.
    await tap(1, ".pad.burn");
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(30);
    });
    await tap(1, ".pad.burn");
    await step(2);
    await tap(1, ".deck-group:nth-of-type(2) li:nth-child(1) .card-act");
    await step(90);
    const burned = await state();
    check("the next card burns, and only that one", burned.deck.filter((c) => c.decay === "Voided").length === 1 && !(await page.locator(".prices").isVisible()), JSON.stringify(burned.log.at(-1)));
    // The button that lights up says what it does, and the line above it what that costs.
    const offered = async (scene) => {
      await run(scene);
      for (let i = 0; i < 300 && !(await run(() => { const e = window.__MEMORY_THIEF__.snapshot().enemies[0]; return e.strikeIn !== null && e.strikeIn < 0.12; })); i++) await run(() => window.__MEMORY_THIEF__.advance(1));
      await tap(1, ".pad.parry");
      for (let i = 0; i < 40 && !(await state()).extract; i++) await run(() => window.__MEMORY_THIEF__.advance(1));
      await step(2);
      // The prompt comes in larger than it stays.
      await page.waitForTimeout(260);
      return { pad: await page.locator(".pad.steal").innerText(), line: (await page.locator(".cue.extract p").isVisible()) ? await page.locator(".cue.extract p").innerText() : "hidden", faults: await run(inspect) };
    };
    const theft = await offered(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(30);
      m.give("thich_hon");
      m.boss();
      m.step(150);
      const { x, z } = m.snapshot().enemies[0];
      m.place(x, z + 2, Math.PI);
      m.rest();
      m.force("b_slam");
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, "844x390-theft.png") });
    check("on a phone the price of a theft is named before the tap", theft.pad.includes("Steal") && theft.line.includes("forget “Soul Thrust”") && theft.faults.length === 0, `${theft.pad}: ${theft.line} ${theft.faults.join(" | ")}`);

    // Falling with the burning hand open: after the forgetting the next tap is a plain skill again.
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(30);
      m.place(0, 0.4, Math.PI);
      m.begin();
      m.step(100);
      m.rest();
    });
    await tap(1, ".pad.burn");
    await step(2);
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.lethal();
      for (let i = 0; i < 200 && m.snapshot().phase !== "purge"; i++) m.advance(1);
      m.confirmPurge("ten-su-phu");
      m.step(240);
    });
    await page.waitForTimeout(100);
    await tap(1, ".deck-group:nth-of-type(2) li:nth-child(1) .card-act");
    await step(100);
    const after = await state();
    check("after the forgetting a tap does not burn", after.deck.find((c) => c.id === "nhat-thiem").decay === "Intact", after.deck.find((c) => c.id === "nhat-thiem").decay);
    // Opening and closing the hand does not light old fires, not even among the three quiet cards it hides.
    await run(() => window.__MEMORY_THIEF__.forcePurge("World", "den-long"));
    await step(120);
    await page.waitForTimeout(1700);
    await tap(1, ".pad.burn");
    await step(2);
    await page.waitForTimeout(100);
    await tap(1, ".pad.burn");
    await step(2);
    await page.waitForTimeout(100);
    const relit = await run(() => document.getAnimations().filter((a) => a.animationName === "burn" && a.playState === "running").length);
    check("closing the burning hand lights no old card", relit === 0, `${relit}`);

    // The Name Eater asks for a name, and one thumb can give it.
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(30);
      m.boss();
      m.step(150);
      const { x, z } = m.snapshot().enemies[0];
      m.place(x, z + 2.4, Math.PI);
      m.rest();
      m.hurt(m.snapshot().enemies[0].hp - 20);
      m.step(2);
      m.skill(0);
      for (let i = 0; i < 90 && m.snapshot().plea === null; i++) m.advance(1);
      m.step(4);
    });
    const lit = async () => {
      await page.waitForTimeout(450);
      return Number(await page.locator(".pad.steal").evaluate((n) => getComputedStyle(n).opacity));
    };
    const early = await lit();
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      for (let i = 0; i < 400 && m.snapshot().plea < 2.6; i++) m.advance(1);
      m.step(1);
    });
    const ready = await lit();
    check("the button that gives is dim as long as he cannot hear", early < 0.5 && ready === 1, `${early} then ${ready}`);
    await page.waitForTimeout(2300);
    await page.screenshot({ path: join(out, "844x390-plea.png") });
    const words = await page.locator('.toast[data-voice="boss"]').innerText();
    check("the Name Eater speaks the language of the player", words.includes("Give me a name"), words);
    const measure = () => {
      const m = window.__MEMORY_THIEF__;
      const { player, enemies } = m.snapshot();
      const feet = Math.max(...[player, enemies[0]].map(({ x, z }) => ((1 - m.project(x, 0, z).y) / 2) * innerHeight));
      const words = document.querySelector('.toast[data-voice="boss"]')?.getBoundingClientRect();
      const faces = [m.project(player.x, 1.68, player.z), m.project(enemies[0].x, 1.9, enemies[0].z)].map((at) => ((1 - at.y) / 2) * innerHeight);
      return { feet, top: document.querySelector(".plea ul").getBoundingClientRect().top, words: words ? words.bottom : null, faces: Math.min(...faces) };
    };
    const under = [await run(measure)];
    check("both answers to the Name Eater fit", (await page.locator(".plea button").count()) === 2 && (await run(inspect)).length === 0, (await run(inspect)).join(" | "));
    // The hand can be opened while he asks: then the cards are back.
    await tap(1, ".pad.burn");
    await step(2);
    await page.waitForTimeout(100);
    check("while he asks a memory can still be burned", await page.locator(".prices").isVisible() && await page.locator(".deck-group:nth-of-type(2) li:nth-child(4)").isVisible());
    await tap(1, ".pad.burn");
    await step(2);
    // The same question on a tablet, and the prices there.
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(400);
    const tablet = await run(inspect);
    under.push(await run(measure));
    check("on a phone and on a tablet the answers lie under the two figures", under.every(({ feet, top }) => top > feet), JSON.stringify(under));
    check("and what he says does not lie on the two faces", under[0].words !== null && under[0].words < under[0].faces, JSON.stringify(under[0]));
    await page.screenshot({ path: join(out, "1024x768-plea.png") });
    await tap(1, ".pad.burn");
    await step(2);
    await page.waitForTimeout(300);
    const columns = await page.locator(".prices li").evaluateAll((rows) => rows.map((row) => { const [name, text] = row.children[0].tagName === "KBD" ? [row.children[1], row.children[2]] : row.children; return name.getBoundingClientRect().bottom <= text.getBoundingClientRect().top + 2; }));
    await page.screenshot({ path: join(out, "1024x768-prices.png") });
    await tap(1, ".pad.burn");
    await step(2);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(400);
    check("on a tablet the answers stand clear of his words, and the prices of their names", tablet.length === 0 && columns.length === 4 && columns.every(Boolean), `${tablet.join(" | ")} ${columns.join()}`);
    await tap(1, ".plea li:first-child button");
    await step(70);
    const handed = await state();
    check("one thumb gives the name away", handed.enemies[0].state === "pupil" && handed.deck.find((c) => c.id === "ten-su-phu").given, handed.enemies[0].state);
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Memory log" }).tap();
    check("the log opens", await page.locator(".drawer").isVisible());
    await page.waitForTimeout(400);
    check("the log fits", (await run(inspect)).length === 0, (await run(inspect)).join(" | "));
    await page.locator(".drawer").getByRole("button", { name: "Close" }).tap();
    await page.getByRole("button", { name: "Pause" }).tap();
    check("the pause button pauses", (await state()).phase === "paused");
    await page.getByRole("button", { name: "Continue" }).tap();

    await page.getByRole("button", { name: "Pause" }).tap();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, "844x390-pause.png") });
    const anchors = page.locator(".carried").getByRole("button", { name: /^Anchor/ });
    await anchors.first().tap();
    check("the pause menu sets the anchor", (await state()).anchors === 0);
    await page.getByRole("button", { name: "Continue" }).tap();

    // What the master says in a fight never stands in front of it.
    const inTheWay = [];
    const samples = { all: 0, covered: 0 };
    const clear = async (what) => {
      await page.waitForTimeout(60);
      const found = await run(() => {
        const rect = (node) => node.getBoundingClientRect();
        const box = document.querySelector('.dialogue[data-mode="bark"]');
        if (!box) return null;
        const a = rect(box);
        const hits = (b, room = 0) => a.left < b.right + room && a.right > b.left - room && a.top < b.bottom + room && a.bottom > b.top - room;
        const faults = [".status", ".stick", ".toast", ".cue", ".foe"].filter((name) => [...document.querySelectorAll(name)].some((node) => rect(node).width > 0 && hits(rect(node))));
        const { x, y } = window.__MEMORY_THIEF__.snapshot().player.frame;
        const [px, py] = [((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight];
        const ronin = hits({ left: px, right: px, top: py, bottom: py }, 40);
        return { faults, ronin, off: a.top < 0 || a.left < 0 };
      });
      if (!found) return;
      samples.all += 1;
      if (found.ronin) samples.covered += 1;
      if (found.faults.length || found.off) inTheWay.push(`${what}: ${found.faults.join(" ")}${found.off ? " off the screen" : ""}`);
    };
    for (const [width, height] of [[667, 375], [844, 390], [932, 430]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      await run(() => {
        const m = window.__MEMORY_THIEF__;
        m.setCamera("follow");
        m.restart();
        m.step(40);
      });
      await clear(`${width} start`);
      await run(() => {
        const m = window.__MEMORY_THIEF__;
        m.begin();
        m.step(60);
        m.boss();
        m.step(120);
        // Close to breaking: the red line is up, and he says something about it.
        for (let i = 0; i < 900 && !m.snapshot().npc.line?.startsWith("frayed"); i++) {
          const { x, z } = m.snapshot().enemies.at(-1);
          m.place(x, z + 1.8, Math.PI);
          m.advance(1);
        }
        m.step(2);
      });
      await clear(`${width} frayed`);
      if (width === 844) await page.screenshot({ path: join(out, "844x390-frayed.png") });
      for (let i = 0; i < 20; i++) {
        await run(() => {
          const m = window.__MEMORY_THIEF__;
          m.rest();
          m.attack();
          m.step(30);
        });
        await clear(`${width} fight`);
      }
    }
    await page.setViewportSize({ width: 844, height: 390 });
    check("on a phone the master's words stand at the edge, clear of the fight", inTheWay.length === 0 && samples.all > 12 && samples.covered / samples.all < 0.05, `${samples.covered} of ${samples.all} in front of the ronin; ${[...new Set(inTheWay)].join(" | ")}`);
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(70);
    });

    // Upright.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".rotate").waitFor();
    check("held upright, the game pauses and asks for a turn", (await state()).phase === "paused");
    await page.screenshot({ path: join(out, "upright.png") });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.locator(".rotate").waitFor({ state: "detached" });
    check("turned again, the request goes away", await page.getByRole("button", { name: "Continue" }).isVisible());
    await page.getByRole("button", { name: "Continue" }).tap();

    // The three sizes of the brief, the first two under fingers.
    for (const [width, height] of [[844, 390], [667, 375], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      const wrong = [];
      await tour(page, async (name) => {
        await page.waitForTimeout(500);
        await page.screenshot({ path: join(out, `${width}x${height}-${name}.png`) });
        wrong.push(...(await run(inspect)).map((text) => `${name}: ${text}`));
      });
      check(`${width}x${height}: nothing overlaps, is cut or is too small to touch`, wrong.length === 0, wrong.slice(0, 5).join(" | "));
    }
  } finally {
    problems.push(...phone.problems.filter((p) => !problems.includes(p)));
    await phone.close();
  }

  // Vietnamese needs more room, and the narrowest phones have less.
  {
    const small = await openGame({ width: 667, height: 375, touch: true, lang: "vi" });
    await small.page.evaluate(() => {
      const m = window.__MEMORY_THIEF__;
      m.start();
      m.hold();
      m.restart();
      m.step(30);
      m.boss();
      m.step(150);
      const { x, z } = m.snapshot().enemies[0];
      m.place(x, z + 2.4, Math.PI);
      m.hurt(m.snapshot().enemies[0].hp - 20);
      m.step(2);
      m.skill(0);
      for (let i = 0; i < 90 && m.snapshot().plea === null; i++) m.advance(1);
      while (m.snapshot().plea < 2.6) m.advance(1);
      m.step(1);
    });
    const tight = [];
    for (const [width, height] of [[667, 375], [640, 360], [568, 320]]) {
      await small.page.setViewportSize({ width, height });
      await small.page.waitForTimeout(250);
      tight.push(
        ...(await small.page.evaluate(() => {
          const answers = [...document.querySelectorAll(".plea button")].map((n) => n.getBoundingClientRect());
          if (answers.length !== 2) return ["no question"];
          return [...document.querySelectorAll('.pad, .stick, .dialogue, .toast[data-voice="boss"]')]
            .filter((n) => {
              const b = n.getBoundingClientRect();
              return answers.some((a) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1);
            })
            .map((n) => `${innerWidth} ${n.className}`);
        })),
      );
      if (width === 667) await small.page.screenshot({ path: join(out, "667x375-plea-vi.png") });
    }
    await small.close();
    check("in Vietnamese on the narrowest phones no answer lies on a button", tight.length === 0, tight.join(" | "));
  }

  // ---------------------------------------------------------------- inside the site
  const SITE = "https://alandev.io.vn/";
  const site = await openGame({
    width: 1440,
    height: 860,
    lang: "en",
    strict: true,
    // A stand-in for the site: the route answers, so nothing goes over the network.
    visit: async (page, address) => {
      const html = `<!doctype html><title>site</title><style>body{margin:0}input{position:fixed;bottom:0}iframe{display:block;border:0;width:100vw;height:90vh}</style><input id="field"><iframe src="${address}"></iframe><script>window.heard=[];addEventListener("message",(e)=>heard.push([e.data,e.origin]))</script>`;
      // Chrome asks before a public page may reach this machine. In production both addresses are public.
      await page.context().grantPermissions(["local-network-access"], { origin: SITE });
      await page.route(`${SITE}**`, (route) => route.fulfill({ contentType: "text/html", body: html }));
      const answer = await page.goto(SITE);
      await page.waitForLoadState("load");
      return answer;
    },
  });
  try {
    const { page, frame, url } = site;
    const phase = () => frame.evaluate(() => window.__MEMORY_THIEF__.snapshot().phase);
    const heard = () => page.evaluate(() => window.heard);
    const escape = async () => {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
    };
    check("the policy lets the site show the game in a frame", (await phase()) === "title");
    await page.locator("#field").focus();
    await frame.locator("canvas").click({ position: { x: 1200, y: 600 }, force: true });
    check("one click gives the game the keyboard", await frame.evaluate(() => document.hasFocus()));
    await escape();
    check("Escape on the title asks the site to close the game", (await heard()).length === 1 && (await heard())[0][0] === "leave-game" && `${(await heard())[0][1]}/` === url, JSON.stringify(await heard()));

    await frame.getByRole("button", { name: "Play", exact: true }).click();
    await escape();
    check("Escape in play only pauses", (await phase()) === "paused" && (await heard()).length === 1);
    await escape();
    check("Escape on the pause screen asks the site to close the game", (await heard()).length === 2);
    await frame.getByRole("button", { name: "Continue" }).click();
    check("the game can go on instead", (await phase()) === "playing");

    const wrong = [];
    await page.locator("iframe").evaluate((node) => ((node.style.height = "100vh"), document.querySelector("input").remove()));
    await tour(frame, async (name) => {
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(out, `1440x860-${name}.png`) });
      wrong.push(...(await frame.evaluate(inspect)).filter((text) => !text.startsWith("small")).map((text) => `${name}: ${text}`));
    });
    // The purge dialog beside the courtyard: eight cards, English sentences, three common windows.
    await frame.evaluate(() => {
      const m = window.__MEMORY_THIEF__;
      m.hold();
      m.restart();
      m.step(30);
      m.give("thich_hon");
      m.lethal();
      for (let i = 0; i < 200 && m.snapshot().phase !== "purge"; i++) m.advance(1);
    });
    await frame.locator("dialog.purge").waitFor();
    const cards = await frame.locator("dialog.purge input").evaluateAll((nodes) => nodes.map((n) => n.value));
    const tops = new Set();
    const falls = [[1160, 640], [1366, 768], [1440, 810]].flatMap((size) => [[1, ...size], [2, ...size]]).sort((a, b) => a[0] - b[0]);
    let fallen = 1;
    for (const [fall, width, height] of falls) {
      if (fall > fallen) {
        // The second fall: faded sentences, and longer ones.
        fallen = fall;
        await frame.evaluate(() => {
          const m = window.__MEMORY_THIEF__;
          m.confirmPurge("ho-soi-trang");
          m.step(200);
          m.lethal();
          for (let i = 0; i < 200 && m.snapshot().phase !== "purge"; i++) m.advance(1);
        });
        await frame.locator("dialog.purge").waitFor();
        cards.splice(cards.indexOf("ho-soi-trang"), 1);
      }
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      for (const id of cards) {
        await frame.locator(`dialog.purge input[value="${id}"]`).check({ force: true });
        await page.waitForTimeout(40);
        tops.add(await frame.locator("dialog.purge").evaluate((n, nth) => [nth, innerWidth, Math.round(n.getBoundingClientRect().top), n.scrollHeight - n.clientHeight].join("+"), fall));
      }
      await page.screenshot({ path: join(out, `${width}x${height}-purge-${fall}.png`) });
    }
    check("in English the dialog does not move and cuts nothing off either", cards.length === 7 && tops.size === 6 && [...tops].every((top) => top.endsWith("+0")), [...tops].join(" "));
    // The call from under the gate, in windows where there is hardly room for it, over a wound that is still open.
    await page.setViewportSize({ width: 1440, height: 860 });
    await frame.evaluate(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(30);
      m.begin();
      // The last wave may hurt him first.
      for (let i = 0, met = false, last = false; i < 9000 && m.snapshot().called?.calls !== 1; i++) {
        const { enemies, player } = m.snapshot();
        const foes = enemies.some((e) => !["dead", "spawn"].includes(e.state));
        if (met && enemies.every((e) => e.state === "dead")) last = true;
        met ||= foes;
        if (!last) m.rest();
        if (foes && (!last || player.composure < 45)) m.hurt(5000);
        m.advance(1);
      }
      m.step(4);
    });
    const crowded = [];
    let wounds = 0;
    for (const [width, height] of [[480, 800], [540, 800], [600, 800], [700, 900], [900, 500], [1000, 700], [1366, 641]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(120);
      const seen = await frame.evaluate(() => {
        const box = (node) => node.getBoundingClientRect();
        const meets = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
        const call = document.querySelector(".toast[data-high]");
        const near = [...document.querySelectorAll(".objective, .frayed, .status > *, .topbar button")].filter((node) => box(node).width);
        const cards = [...document.querySelectorAll(".deck .card")].filter((card) => card.querySelector("kbd") && card.querySelector(".domain"));
        return {
          wound: document.querySelectorAll(".frayed").length,
          wrong: [
            ...(call ? near.filter((node) => meets(box(call), box(node))).map((node) => `the call and ${node.className || node.textContent}`) : ["no call"]),
            ...cards.filter((card) => meets(box(card.querySelector("kbd")), box(card.querySelector(".domain")))).map((card) => `key and tag of ${card.textContent}`),
          ],
        };
      });
      wounds += seen.wound;
      await page.screenshot({ path: join(out, `${width}x${height}-call.png`) });
      crowded.push(...seen.wrong.map((text) => `${width}x${height}: ${text}`));
    }
    check("the call has a place of its own in every window, and so has the number of a key", crowded.length === 0 && wounds === 7, `${wounds} wounds, ${crowded.slice(0, 6).join(" | ")}`);
    check("1440x860: nothing overlaps or is cut", wrong.length === 0, wrong.slice(0, 5).join(" | "));
  } finally {
    problems.push(...site.problems);
    await site.close();
  }
} catch (error) {
  check("the script ran to the end", false, error.stack);
}

check("no console errors, page errors, failed requests or policy violations", problems.length === 0, problems.slice(0, 5).join(" | "));
finish(join(out, "report.json"), problems);
