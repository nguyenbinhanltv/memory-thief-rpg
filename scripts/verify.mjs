// End-to-end check of the built game in headless WebGL.
//   pnpm build && pnpm verify
// Writes artifacts/verify/*.png and report.json. Exits 1 on the first failed expectation or on any
// console error, page error or failed request.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openGame, root } from "./browser.mjs";

const out = join(root, "artifacts/verify");
mkdirSync(out, { recursive: true });

const game = await openGame();
const { page, problems } = game;
const results = [];

const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${detail === "" ? "" : `  (${detail})`}`);
};
const run = (fn, arg) => page.evaluate(fn, arg);
const state = () => run(() => window.__MEMORY_THIEF__.snapshot());
const step = (ticks) => run((n) => window.__MEMORY_THIEF__.step(n), ticks);

/** Screenshot plus the mean HSV saturation of the 3D canvas, HUD excluded. */
async function shot(name, area = { x: 0, y: 0, width: 1, height: 1 }) {
  // Let CSS transitions finish: they run on real time, the held simulation does not.
  await page.waitForTimeout(1400);
  await page.screenshot({ path: join(out, `${name}.png`) });
  await page.addStyleTag({ content: ".hud,.toast{visibility:hidden}" }).then((tag) => tag.evaluate((n) => (n.id = "no-hud")));
  const png = (await page.screenshot()).toString("base64");
  await run(() => document.getElementById("no-hud").remove());
  return run(async ([data, box]) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const c = canvas.getContext("2d");
    c.drawImage(image, box.x * image.width, box.y * image.height, box.width * image.width, box.height * image.height, 0, 0, 160, 90);
    const { data: px } = c.getImageData(0, 0, 160, 90);
    let saturation = 0;
    let light = 0;
    let red = 0;
    for (let i = 0; i < px.length; i += 4) {
      const hi = Math.max(px[i], px[i + 1], px[i + 2]);
      const lo = Math.min(px[i], px[i + 1], px[i + 2]);
      saturation += hi ? (hi - lo) / hi : 0;
      light += (px[i] + px[i + 1] + px[i + 2]) / 765;
      if (px[i] - Math.max(px[i + 1], px[i + 2]) > 60) red += 1;
    }
    const n = px.length / 4;
    let square = 0;
    for (let i = 0; i < px.length; i += 4) square += ((px[i] + px[i + 1] + px[i + 2]) / 765 - light / n) ** 2;
    // Hard steps between neighbours, at full size: what the eye reads as stairs along a line.
    canvas.width = Math.round(box.width * image.width);
    canvas.height = Math.round(box.height * image.height);
    c.drawImage(image, -Math.round(box.x * image.width), -Math.round(box.y * image.height));
    const { data: full } = c.getImageData(0, 0, canvas.width, canvas.height);
    const luma = (i) => full[i] * 0.299 + full[i + 1] * 0.587 + full[i + 2] * 0.114;
    let steps = 0;
    for (let y = 0; y < canvas.height; y++)
      for (let x = 1; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        if (Math.abs(luma(i) - luma(i - 4)) > 110) steps += 1;
      }
    return { saturation: saturation / n, light: light / n, red: red / n, spread: Math.sqrt(square / n), steps };
  }, [png, area]);
}

/** Share of pixels that differ visibly between two PNG screenshots. */
const difference = (a, b) =>
  run(
    async (pair) => {
      const [x, y] = await Promise.all(
        pair.map(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const c = canvas.getContext("2d");
          c.drawImage(image, 0, 0);
          return c.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      let changed = 0;
      for (let i = 0; i < x.length; i += 4) {
        if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > 6) changed += 1;
      }
      return changed / (x.length / 4);
    },
    [a.toString("base64"), b.toString("base64")],
  );

/** Moves the held clock tick by tick until a predicate over the snapshot holds. -1: it never did. */
async function until(test, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (test(await state())) return i;
    await run(() => window.__MEMORY_THIEF__.advance(1));
  }
  return -1;
}

/** Plays with the debug hooks until the ending, answering the real purge dialog through the DOM. */
async function playToEnding(prefer) {
  for (let i = 0; i < 400; i++) {
    const phase = await run(() => {
      const m = window.__MEMORY_THIEF__;
      for (let t = 0; t < 240; t++) {
        const s = m.snapshot();
        if (s.phase !== "playing") return s.phase;
        const windup = s.enemies.find((e) => e.state === "windup");
        if (windup && windup.strikeIn < 0.12 && windup.strikeIn > 0.05 && s.tick % 7 < 4) m.parry();
        // The bot never robs the master: that is another ending, checked on its own above.
        else if (s.extract && s.extract.kind !== "mentor") m.extract();
        else {
          const foe = s.enemies.find((e) => !["dead", "empty", "home", "left", "pupil"].includes(e.state));
          if (foe && Math.hypot(foe.x - s.player.x, foe.z - s.player.z) > 2.6 && s.player.state === "move") {
            const d = Math.hypot(foe.x - s.player.x, foe.z - s.player.z);
            m.place(s.player.x + ((foe.x - s.player.x) / d) * 0.07, s.player.z + ((foe.z - s.player.z) / d) * 0.07);
          } else if (foe) m.attack();
          else if (s.way) m.place(0, -8, Math.PI);
          if (t % 80 === 0) for (let k = 0; k < 5; k++) m.skill(k);
        }
        m.advance(1);
      }
      return "playing";
    });
    if (phase === "ended") return state();
    if (phase === "purge") {
      await page.locator("dialog.purge").waitFor();
      const ids = await page.locator("dialog.purge input:not(:disabled)").evaluateAll((nodes) => nodes.map((n) => n.value));
      const id = prefer.find((p) => ids.includes(p)) ?? ids[0];
      await page.locator(`dialog.purge input[value="${id}"]`).check({ force: true });
      await page.locator("dialog.purge button[type=submit]").click();
    } else if (phase !== "playing") throw new Error(`Unexpected phase ${phase}`);
  }
  throw new Error("The run never ended");
}

const titles = [];
/** On the last page the title and the board over the gate are both to be read. */
const titleClear = () =>
  run(() => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector(".ending h1"));
    const text = range.getBoundingClientRect();
    const board = [-1.75, 1.75].map((x) => ((window.__MEMORY_THIEF__.project(x, 4.09, -13.1).x + 1) / 2) * innerWidth);
    return { title: Math.round(text.right), board: Math.round(Math.min(...board)) };
  });

/** Out through the gate, on foot from the middle of the courtyard. */
async function leave() {
  await until((s) => s.way !== null, 1200);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    // The other pupil makes room first, if there is one.
    if (m.snapshot().pupil) m.advance(240);
    // He may have been standing in the gate already.
    if (m.snapshot().phase === "ended") return;
    m.place(0, -4.5, Math.PI);
    m.walk(0, -1, 50);
  });
  return until((s) => s.phase === "ended", 400);
}

try {
  // Everything a fight needs is compiled before the title screen shows.
  const compiled = (await state()).render.programs;

  // Listen to the running game, not to a table: an analyser on whatever reaches the loudspeaker.
  const listen = () =>
    run(() => {
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) connect.call(this, (window.__ear = new AnalyserNode(this.context, { fftSize: 32768 })));
        // The voices alone go into the limiter without passing the veil.
        if (this instanceof GainNode && to instanceof DynamicsCompressorNode && this.context instanceof AudioContext) connect.call(this, (window.__mouth = new AnalyserNode(this.context, { fftSize: 4096 })));
        return connect.call(this, to, ...rest);
      };
      window.__starts = 0;
      for (const kind of [OscillatorNode, AudioBufferSourceNode]) {
        const { start } = kind.prototype;
        kind.prototype.start = function (...args) {
          window.__starts += 1;
          return start.apply(this, args);
        };
      }
    });
  const loud = (at = "__ear") =>
    run((name) => {
      const data = new Float32Array(window[name].fftSize);
      window[name].getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
    }, at);
  await listen();

  // ---------------------------------------------------------------- real time and real keys
  await page.getByRole("button", { name: "Bước vào sân" }).click();
  await page.waitForTimeout(500);
  const live0 = await state();
  check("sound starts with the first click", live0.sound === "running", live0.sound);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(350);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(1200);
  const live1 = await state();
  const elapsed = live1.tick - live0.tick;
  check("requestAnimationFrame drives the simulation", elapsed > 45, `${elapsed} ticks`);
  check("W walks towards the gate", live1.player.z < live0.player.z - 0.6, `z ${live0.player.z.toFixed(2)} -> ${live1.player.z.toFixed(2)}`);
  check("React hears about events, not frames", live1.uiRevision - live0.uiRevision <= 5, `${live1.uiRevision - live0.uiRevision} updates in ${elapsed} ticks`);

  await page.waitForTimeout(900);
  const playing = await loud();
  await page.keyboard.press("KeyM");
  await page.waitForTimeout(1300);
  const mute = await loud();
  await page.keyboard.press("KeyM");
  await page.waitForTimeout(2500);
  const again = await loud();
  check("music plays, M silences it and brings it back", playing > 0.012 && mute < 1e-4 && again > 0.012, [playing, mute, again].map((v) => v.toFixed(4)).join(" "));

  // Wind and water alone stay below that: only music passes.
  await run(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(150);
  const away = (await state()).sound;
  await run(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(150);
  // The game has paused itself, and the pause menu is silent too.
  const seen = await state();
  if (seen.phase === "paused") await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  check("a hidden tab is silent, and stays so until the game goes on", away === "suspended" && seen.sound === "suspended" && (await state()).sound === "running", `${away}, ${seen.phase} ${seen.sound}`);

  // The master speaks for as long as his box is open.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.place(-2.2, 2.4);
  });
  await page.waitForTimeout(300);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  const talks = await state();
  // Between two words there is nothing to hear: take the loudest of a few looks.
  let voice0 = 0;
  for (let i = 0; i < 6; i++) {
    voice0 = Math.max(voice0, await loud("__mouth"));
    await page.waitForTimeout(40);
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  let voice1 = 0;
  for (let i = 0; i < 8; i++) {
    voice1 = Math.max(voice1, await loud("__mouth"));
    await page.waitForTimeout(40);
  }
  check("the master's voice stops when his box closes", talks.npc.line === "ally-greet" && voice0 > 0.004 && voice1 < voice0 * 0.02, `${talks.npc.line} ${voice0.toFixed(4)} -> ${voice1.toFixed(5)}`);

  // Three lines in one breath: the last one has the floor, and closing its box leaves nobody talking.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.place(-2.2, 2.4);
  });
  await page.waitForTimeout(200);
  const piled = await run(() => window.__MEMORY_THIEF__.pileUp());
  await page.waitForTimeout(400);
  let voice2 = 0;
  for (let i = 0; i < 8; i++) {
    voice2 = Math.max(voice2, await loud("__mouth"));
    await page.waitForTimeout(60);
  }
  // The line that waited would begin two seconds after it was queued.
  await page.waitForTimeout(1000);
  for (let i = 0; i < 14; i++) {
    voice2 = Math.max(voice2, await loud("__mouth"));
    await page.waitForTimeout(60);
  }
  check("no line goes on under the next one, however they were queued", piled > 3 && voice2 < 0.002, `${piled.toFixed(1)} s waiting, then ${voice2.toFixed(5)}`);

  // ---------------------------------------------------------------- pause, resize
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  const quiet = await state();
  check("sound stops behind the pause menu", quiet.sound === "suspended", quiet.sound);
  const held0 = quiet.render.frames;
  await page.waitForTimeout(1000);
  const held1 = (await state()).render.frames;
  check("the scene rests behind the pause menu", held1 - held0 <= 15, `${held1 - held0} pictures in a second`);
  await page.locator(".volume input").focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  const slid = await state();
  await page.keyboard.press("KeyM");
  const back = await run(() => localStorage.getItem("memory-thief:volume"));
  check("the slider lets go of Esc, and M finds a volume to come back to", slid.phase === "playing" && Number(back) > 0.5, `${slid.phase}, ${back}`);
  await run(() => {
    // Order of events in each frame: the message arrives after layout, observers and painting.
    const log = (window.__order = []);
    const canvas = document.querySelector("canvas.stage");
    const width = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "width");
    Object.defineProperty(canvas, "width", { configurable: true, get: () => width.get.call(canvas), set: (v) => (log.push("size"), width.set.call(canvas, v)) });
    const gl = canvas.getContext("webgl2");
    for (const name of ["drawArrays", "drawElements"]) {
      const real = gl[name];
      gl[name] = (...args) => (log.at(-1) !== "draw" && log.push("draw"), real.apply(gl, args));
    }
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => log.push("end");
    const frame = () => (port2.postMessage(0), (window.__orderFrame = requestAnimationFrame(frame)));
    frame();
  });
  for (let i = 1; i <= 5; i++) {
    await page.setViewportSize({ width: 1440 - 40 * i, height: 810 - 20 * i });
    await page.waitForTimeout(120);
  }
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.waitForTimeout(200);
  const order = await run(() => {
    cancelAnimationFrame(window.__orderFrame);
    delete document.querySelector("canvas.stage").width;
    return window.__order;
  });
  const black = order.filter((event, i) => event === "end" && order[i - 1] === "size").length;
  const sizes = order.filter((event) => event === "size").length;
  check("resizing never shows an empty frame", sizes >= 5 && black === 0, `${sizes} resizes, ${black} empty frames`);

  // ---------------------------------------------------------------- the same script gives the same picture
  await run(() => window.__MEMORY_THIEF__.hold());
  const twin = [];
  for (const extra of [7, 131]) {
    await run((n) => {
      const m = window.__MEMORY_THIEF__;
      m.step(n);
      m.restart();
      m.place(0, 0, Math.PI);
      m.begin();
      m.step(110);
      m.force("g_chop");
      m.attack();
      m.step(30);
    }, extra);
    const style = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden}" });
    twin.push(await page.screenshot());
    await style.evaluate((n) => n.remove());
  }
  const drift = await difference(...twin);
  check("restart resets the picture, not only the rules", drift < 0.0005, `${(drift * 100).toFixed(3)}% of pixels differ`);

  // ---------------------------------------------------------------- 1. intact world, Ally Mentor
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(70);
  });
  const intact = await state();
  const intactLook = await shot("intact");
  check("intact: Mentor is an Ally with hints and a buff", intact.npc.allegiance === "Ally" && intact.npc.hints && intact.npc.buff);
  check("intact: deck has 5 active and 3 passive slots", (await page.locator(".deck ol").nth(1).locator("li").count()) === 5 && (await page.locator(".deck ol").nth(0).locator("li").count()) === 3);
  check("intact: pond reflects", intact.world.reflecting && intact.world.reflection === 1);
  check("intact: dialogue box shows the Ally badge", (await page.locator(".dialogue .badge").textContent()) === "Đồng minh");

  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.place(-1.7, 2.5, -2.2);
    m.step(12);
  });
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(80);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  check("arrows and Enter pick a choice", (await state()).npc.line === "ally-enemy", (await state()).npc.line);
  await page.keyboard.press("Escape");
  await step(2);
  await page.keyboard.press("KeyE");
  await step(100);
  const talk = await state();
  await shot("dialogue");
  check("E opens the conversation", talk.npc.line === "ally-greet" && (await page.locator(".dialogue li").count()) === 4, talk.npc.line);
  await page.keyboard.press("Digit1");
  check("number keys pick a choice", (await state()).npc.line === "ally-parry");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("KeyL");
  await page.keyboard.press("KeyL");
  check("closing the log returns to the pause menu", (await state()).phase === "paused" && (await page.locator(".pause").isVisible()));
  await shot("pause");
  await page.locator(".carried li", { hasText: "Tên Sư Phụ" }).getByRole("button").click();
  const anchored = (await state()).deck.find((c) => c.id === "ten-su-phu").pinned;
  check("the pause menu lists seven memories and anchors one", anchored && (await page.locator(".carried li").count()) === 7 && (await page.locator('.card[data-card="ten-su-phu"][data-pinned]').count()) === 1);
  await page.locator(".carried li", { hasText: "Tên Sư Phụ" }).getByRole("button").click();
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  check("Tab cannot reach the HUD behind the pause menu", await run(() => !document.activeElement.closest(".hud")));
  await page.keyboard.press("Escape");

  await page.keyboard.down("KeyW");
  await step(2);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const from = (await state()).player.z;
  await step(20);
  const walked = from - (await state()).player.z;
  await page.keyboard.up("KeyW");
  check("a key held through a pause still walks", walked > 0.4, `${walked.toFixed(2)} m`);

  // ---------------------------------------------------------------- 2. Parry-Extract
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.place(0, 0, Math.PI);
    m.begin();
    m.step(100);
    m.setCamera("duel");
    m.force("g_lunge");
  });
  await until((s) => s.enemies[0].strikeIn !== null && s.enemies[0].strikeIn < 0.13, 200);
  await page.keyboard.press("KeyK");
  const waited = await until((s) => s.extract !== null, 30);
  await step(4);
  const parried = await state();
  await shot("combat");
  check("K parries inside the window", waited >= 0 && parried.enemies[0].state === "stagger", `composure ${parried.player.composure}`);
  check("the extract window is open", parried.extract && parried.extract.left > 0.9 && parried.extract.left <= 1.2, `${parried.extract?.left.toFixed(2)} s`);
  await page.keyboard.press("KeyE");
  await step(16);
  const stolen = await state();
  await shot("extract");
  check("E steals the move", stolen.deck.some((c) => c.id === "manh-thich-hon" && c.origin === "stolen"));
  check("the enemy loses it", !stolen.enemies[0].available.includes("g_lunge"), stolen.enemies[0].available.join(","));
  check("the stolen blade is in hand", stolen.player.blade === "cleaver");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.step(50);
    m.specimen();
    m.scrub(0.55);
    m.step(3);
  });
  await shot("erosion-scrub");
  check("uProgress can be scrubbed", (await run(() => window.__MEMORY_THIEF__.scrubbed)) === 0.55);
  // The number is easy to read back. What counts is that strokes are there, and then are not.
  const strokes = [];
  for (const value of [1, 0.35, 0.92]) {
    await run((v) => {
      const m = window.__MEMORY_THIEF__;
      m.scrub(v);
      m.step(0);
    }, value);
    const style = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden}" });
    strokes.push(await page.screenshot());
    await style.evaluate((n) => n.remove());
  }
  const laid = await difference(strokes[0], strokes[1]);
  const worn = await difference(strokes[0], strokes[2]);
  check("erosion paints a stroke and then eats it", laid > 0.015 && worn < laid * 0.4, `${(laid * 100).toFixed(1)}% -> ${(worn * 100).toFixed(1)}% of the picture`);
  await run(() => window.__MEMORY_THIEF__.scrub(null));

  // ---------------------------------------------------------------- 3. World memory purged
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(60);
    m.lethal();
    m.step(60);
  });
  await page.locator("dialog.purge").waitFor();
  const ticksBefore = (await state()).tick;
  await step(30);
  check("the purge dialog pauses the simulation", (await state()).tick === ticksBefore);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  check("Escape cannot close the purge dialog", await run(() => document.querySelector("dialog.purge")?.open === true));
  await page.locator('dialog.purge input[value="hoang-hon"]').check({ force: true });
  const fading = await page.locator("dialog.purge label[data-fading] .card-name").allInnerTexts();
  check("the cards that would fade are marked on the row", fading.join(", ") === "Hồ Soi Trăng, Đêm Hội Đèn Lồng", fading.join(", "));
  await step(200);
  await shot("purge-choice");
  const price = await page.locator("dialog.purge .price").innerText();
  check("the dialog shows what the fading cards will still say", price.includes("Mặt nước từng trả lại một khuôn mặt.") && price.includes("Nhiều đèn lắm, và ai đó nắm tay ta."));
  check("the dialog names the price", price.includes("Tà Dương") && price.includes("mất màu") && price.includes("nói ít đi") && price.includes("Hồ Soi Trăng"));
  await page.locator("dialog.purge button[type=submit]").click();
  await step(40);
  await shot("memory-burning");
  await step(260);
  const burning = () => run(() => document.getAnimations().filter((a) => a.animationName === "burn" && a.playState === "running").length);
  await run(() => {
    window.__MEMORY_THIEF__.talk();
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(60);
  check("a burned card does not burn again after a talk", (await burning()) === 0);
  await run(() => {
    // Bring the purge line back for the picture.
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(60);
    m.forcePurge("World", "hoang-hon");
    m.step(300);
  });
  const world = await state();
  const worldLook = await shot("world-purged");
  check("world: card burned, domain weakened", world.deck.find((c) => c.id === "hoang-hon").decay === "Voided" && world.deck.find((c) => c.id === "ho-soi-trang").decay === "Faded");
  check("world: the player lives", world.phase === "playing" && world.player.composure === 100 && world.purges === 1);
  check("world: colour drains from the picture", worldLook.saturation < intactLook.saturation * 0.45, `${intactLook.saturation.toFixed(3)} -> ${worldLook.saturation.toFixed(3)}`);
  check("world: lanterns dim", world.world.lantern < 0.6, world.world.lantern.toFixed(2));
  check("world: the Mentor stays an Ally", world.npc.allegiance === "Ally" && world.npc.line === "purge-world-1", world.npc.line);

  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.forcePurge("World", "ho-soi-trang");
    m.forcePurge("World", "den-long");
    m.setCamera("pond");
    m.step(420);
  });
  const ink = await state();
  const inkLook = await shot("world-ink");
  check("ink: all layers gone, mirror pass off", ink.world.ink === 1 && ink.world.lantern === 0 && !ink.world.reflecting);
  check("ink: parchment, not darkness", inkLook.light > intactLook.light && inkLook.saturation < 0.16, `light ${inkLook.light.toFixed(2)}, saturation ${inkLook.saturation.toFixed(3)}`);
  check("ink: skipping the mirror saves draw calls", ink.render.calls < intact.render.calls, `${intact.render.calls} -> ${ink.render.calls}`);

  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.place(0, 0, Math.PI);
    m.begin();
    m.setCamera("duel");
    m.step(100);
  });
  const calm = await shot("ink-calm");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.force("g_lunge");
    m.step(38);
  });
  const danger = await shot("ink-danger");
  // The bamboo and the master. The lower limit fails when the box loses its outlines.
  const lines = await shot("ink-danger", { x: 0, y: 0.18, width: 0.31, height: 0.33 });
  check("ink: outlines are smooth, not stairs", lines.steps > 500 && lines.steps < 3400, `${lines.steps} hard steps, about 5500 without the pass`);
  // The forgotten water is a drawing now: dark strokes on it, not a blank page.
  await run(() => {
    window.__MEMORY_THIEF__.setCamera("overview");
    window.__MEMORY_THIEF__.step(90);
  });
  const pond = await shot("ink-pond", { x: 0.17, y: 0.27, width: 0.1, height: 0.07 });
  // Open water only: a tree in the box would pass this check without any pond.
  check("ink: the dry pond is drawn", pond.spread > 0.022, `spread ${pond.spread.toFixed(3)}`);
  check("ink: a telegraph is still red", danger.red > calm.red + 0.01, `${(calm.red * 100).toFixed(1)}% -> ${(danger.red * 100).toFixed(1)}% of the picture`);

  // ---------------------------------------------------------------- burning by choice
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(150);
    m.setCamera("duel");
    m.step(40);
  });
  await page.keyboard.down("KeyF");
  await step(2);
  const prices = await page.locator(".prices li span").allInnerTexts();
  await shot("burn-prices");
  const hpBefore = (await state()).enemies[0].hp;
  await page.keyboard.press("Digit1");
  await step(20);
  await shot("burn-by-choice");
  await page.keyboard.up("KeyF");
  await step(90);
  const spent = await state();
  check("F shows the price of the four living skills", prices.length === 4 && prices[0].includes("mất lời nhắc đỡ đòn") && prices[3].includes("Người lạ"), prices.join(" | "));
  check("F and a number burn a memory for one great blow", hpBefore - spent.enemies[0].hp > 90 && spent.deck.find((c) => c.id === "nhat-thiem").decay === "Voided", `${(hpBefore - spent.enemies[0].hp).toFixed(0)} damage`);
  check("the prices leave with the key", (await page.locator(".prices").count()) === 0);

  {
  // Against the boss it is the fire that wins: two letters, for good, and he knows how it was done.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(30);
    m.boss();
    m.step(150);
    m.place(0.6, 3.4, Math.PI);
    m.rest();
  });
  await page.keyboard.down("KeyF");
  await step(2);
  const bait = await page.locator(".prices li span").allInnerTexts();
  await page.keyboard.press("Digit3");
  await step(2);
  await page.keyboard.up("KeyF");
  const order = [];
  for (let i = 0; i < 60; i++) {
    // Standing him up would stop the cast. After it he only has to stay alive.
    await run((cast) => {
      const m = window.__MEMORY_THIEF__;
      if (cast) m.rest();
      m.place(0.6, 3.4, Math.PI);
      m.step(5);
    }, i > 14);
    const now = await state();
    const said = await page.locator('.toast[data-voice="boss"]').allInnerTexts();
    if (now.npc.line === "purge-willing" && !order.length) order.push("master");
    if (said.join().includes("ta cũng làm thế này") && !order.includes("boss")) order.push("boss");
  }
  const ashen = await state();
  const spelled = await page.locator(".foe-name .word > span").evaluateAll((all) => all.map((n) => ("charred" in n.dataset ? "x" : "erased" in n.dataset ? "-" : n.textContent)).join(""));
  await shot("letters-burnt");
  check("the price tag says what it does to him", bait.length === 4 && bait.every((text) => text.includes("Xóa hẳn hai chữ trong tên nó.")), bait[0]);
  check(
    "a memory burned by hand takes two letters out of his name for good",
    ashen.enemies[0].hp === 1200 && spelled === "KẻNuốtTxx" && ashen.boss.burnt === 2 && order.join() === "master,boss",
    `${ashen.enemies[0].hp}, ${spelled}, ${ashen.boss.burnt} tablets, ${order.join(" then ")}`,
  );
  }

  // F and a conversation: never a talk nobody sees, never a fire without its price.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(40);
    m.place(-2.2, 2.2);
    m.step(4);
  });
  const both = async () => [await page.locator(".dialogue ul").count(), await page.locator(".prices").count()].join();
  await page.keyboard.down("KeyF");
  await step(2);
  await page.keyboard.press("KeyE");
  await step(2);
  const talking = await both();
  // Without a focus the active element is the body, and its text is the whole page.
  const focus = () => run(() => document.activeElement?.closest(".dialogue button")?.textContent ?? "");
  await page.keyboard.press("KeyL");
  await page.waitForTimeout(100);
  await page.keyboard.press("KeyL");
  await page.waitForTimeout(100);
  const focused = await focus();
  await page.keyboard.press("KeyE");
  await step(2);
  const closed = await both();
  await page.keyboard.up("KeyF");
  check("talk: with F held the answers are shown, and the prices come back after it", talking === "1,0" && closed === "0,1", `${talking} then ${closed}`);
  check("talk: the first answer has the focus again after the log", focused.includes("Dạy con đỡ đòn"), focused);

  // ---------------------------------------------------------------- the key of a burned skill
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(30);
    m.forcePurge("Combat", "nhat-thiem");
    m.step(140);
    m.setCamera("duel");
    m.step(60);
  });
  await page.keyboard.press("Digit1");
  await step(14);
  const reached = await state();
  check("a burned key is answered by deck and master", (await page.locator('.card[data-denied][data-card="nhat-thiem"]').count()) === 1 && reached.npc.line === "reach-ally", reached.npc.line);
  await shot("reach");

  // ---------------------------------------------------------------- 4. Bond memory purged
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.forcePurge("Bond", "ten-su-phu");
    m.step(50);
  });
  const stranger = await state();
  await shot("bond-stranger");
  check("bond: Ally -> Stranger at once, buff and hints revoked", stranger.npc.allegiance === "Stranger" && !stranger.npc.buff && !stranger.npc.hints);
  check("bond: his name is gone", stranger.npc.speaker === "Người cầm đèn" && (await page.locator(".dialogue h2").textContent()) === "Người cầm đèn");
  await until((s) => s.npc.allegiance === "Hostile", 700);
  await step(1);
  check("bond: Stranger -> Hostile", (await state()).npc.allegiance === "Hostile");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.boss();
    m.place(-4.2, 1.6);
    m.setCamera("duel");
    m.step(150);
  });
  const hostile = await state();
  await shot("bond-purged");
  check("bond: the Mentor joins the boss fight", hostile.npc.engaged && hostile.enemies.some((e) => e.kind === "mentor") && hostile.enemies.some((e) => e.kind === "boss"));
  check("bond: his fight compiles no new shader", hostile.render.programs === compiled, `${compiled} at the title, ${hostile.render.programs} in the fight`);
  check("bond: dialogue shows the Hostile badge", (await page.locator(".dialogue .badge").textContent()) === "Thù địch", hostile.npc.line);

  // ---------------------------------------------------------------- log
  await page.keyboard.press("KeyL");
  await shot("memory-log");
  check("the log drawer records burned memories", (await page.locator(".drawer li").count()) === hostile.log.length && hostile.log.length === 2);
  const markdown = await run(() => window.__MEMORY_THIEF__.exportLog());
  check("the log exports as Markdown", markdown.startsWith("# Kẻ Đánh Cắp Ký Ức") && markdown.includes("**Đốt** Tên Sư Phụ"));
  await page.keyboard.press("KeyL");

  // ---------------------------------------------------------------- stealing yourself back
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.step(40);
    m.setCamera("follow");
    // Only the Mentor matters here: put the boss out of the way.
    while (m.snapshot().enemies.some((e) => e.kind === "boss" && e.hp > 0)) m.hurt(5000);
    // The Mentor keeps swinging while the boss burns away.
    for (let i = 0; i < 400 && m.snapshot().enemies.some((e) => e.kind !== "mentor"); i++) {
      m.rest();
      m.advance(1);
    }
    m.step(1);
  });
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.hurt(330);
    m.step(30);
    const { x, z } = m.snapshot().enemies[0];
    const d = Math.hypot(x, z) || 1;
    m.place(x - (x / d) * 1.9, z - (z / d) * 1.9);
    m.rest();
    m.step(2);
    m.force("m_staff");
  });
  await until((s) => s.enemies[0].strikeIn !== null && s.enemies[0].strikeIn < 0.13, 200);
  await page.keyboard.press("KeyK");
  await until((s) => s.extract !== null, 30);
  await step(6);
  await page.waitForTimeout(80);
  check("reclaim: the prompt offers the lost Bond", (await page.locator(".extract p").textContent()) === "Đoạt lại “Tên Sư Phụ”");
  await page.keyboard.press("KeyE");
  await step(75);
  const hollow = await state();
  await shot("bond-reclaimed");
  check("reclaim: the card comes back unburned, in his words", hollow.charred === 0 && hollow.words.startsWith("Ta nhặt nó ở bãi tha ma"), hollow.words);
  check("reclaim: the Bond is back, cracked and stolen", hollow.deck.some((c) => c.id === "ten-su-phu" && c.decay === "Fractured" && c.origin === "stolen"));
  check("reclaim: the Mentor stops fighting and knows nobody", hollow.npc.hollow && !hollow.npc.engaged && hollow.enemies.every((e) => e.kind !== "mentor"), hollow.npc.line);
  await leave();
  // The camera glides to the last picture and the master walks into it.
  await step(240);
  await shot("ending-thief");
  titles.push(await titleClear());
  check("reclaim: the run ends as the Memory Thief", (await state()).summary?.ending === "thief");

  // ---------------------------------------------------------------- the third way
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.forcePurge("Bond", "ten-su-phu");
    for (let i = 0; i < 700 && m.snapshot().npc.allegiance !== "Hostile"; i++) m.advance(1);
    m.boss();
    for (let i = 0; i < 600 && m.snapshot().enemies.some((e) => e.kind !== "mentor"); i++) {
      m.rest();
      if (m.snapshot().enemies.some((e) => e.kind === "boss" && e.hp > 0)) m.hurt(5000);
      m.advance(1);
    }
    for (let n = 0; n < 3; n++) {
      m.rest();
      m.step(80);
      const { x, z } = m.snapshot().enemies[0];
      const d = Math.hypot(x, z) || 1;
      m.place(x - (x / d) * 1.9, z - (z / d) * 1.9);
      m.rest();
      m.step(2);
      m.force("m_staff");
      for (let i = 0; i < 60 && (m.snapshot().enemies[0].strikeIn ?? 1) > 0.13; i++) m.advance(1);
      m.parry();
      for (let i = 0; i < 20 && !m.snapshot().extract; i++) m.advance(1);
      if (n < 2) m.step(80);
    }
    m.step(4);
  });
  await page.waitForTimeout(80);
  check("mercy: the third parry offers to lower the sword", (await page.locator(".extract p").textContent()) === "Buông kiếm xuống");
  await page.keyboard.press("KeyE");
  await step(80);
  const mercy = await state();
  await shot("bond-known");
  check("mercy: he knows you, and nobody fights", mercy.npc.known && mercy.npc.allegiance === "Ally" && mercy.npc.line === "known" && mercy.enemies.length === 0, mercy.npc.line);
  await leave();
  await step(240);
  await shot("ending-known");
  titles.push(await titleClear());
  check("mercy: the run ends with somebody who remembers", (await state()).summary?.ending === "known");

  // ---------------------------------------------------------------- the boss's second half
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(150);
    m.hurt(740);
    m.setCamera("duel");
    for (let i = 0; i < 200 && m.snapshot().enemies[0].hp > 750; i++) {
      m.attack();
      m.advance(1);
    }
  });
  const halved = await state();
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.force("b_sweep");
    for (let i = 0; i < 200 && !m.snapshot().swallowed.length; i++) m.advance(1);
    m.step(16);
  });
  const eaten = await state();
  await shot("boss-half");
  check("half: his hit swallows a skill and the deck shows it", eaten.swallowed.length === 1 && (await page.locator(".card[data-held]").count()) === 1, eaten.swallowed[0]);
  const taste = await page.locator('.toast[data-voice="boss"]').textContent();
  check("half: he says what it tastes like", taste.includes({ "nhat-thiem": "Một sáng tuyết", "nguyet-luan": "Nửa vầng trăng" }[eaten.swallowed[0]]), taste);
  check("half: somebody says so", halved.npc.line === "half-ally", halved.npc.line);
  // His backswing may land too, so count what he holds just before the parry.
  await until((s) => s.enemies[0].state === "approach", 300);
  const holding = (await state()).swallowed;
  await run(() => window.__MEMORY_THIEF__.force("b_slam"));
  await until((s) => s.enemies[0].strikeIn !== null && s.enemies[0].strikeIn < 0.13, 200);
  await page.keyboard.press("KeyK");
  const torn = await until((s) => s.extract !== null, 30);
  await page.keyboard.press("KeyE");
  await step(2);
  const freed = await state();
  check(
    "half: a parry and E tear one back out",
    torn >= 0 && freed.swallowed.length === holding.length - 1 && (await page.locator(".card[data-held]").count()) === freed.swallowed.length,
    `${holding.join(", ")} -> ${freed.swallowed.join(", ") || "nothing"}; phase ${freed.phase}, composure ${freed.player.composure.toFixed(0)}`,
  );

  // ---------------------------------------------------------------- he has to look up who he is
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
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
    m.step(30);
  });
  const reads = await state();
  const lit = await page.locator(".foe[data-reading]").count();
  const letters = () => run(() => [...document.querySelectorAll(".foe-name .word > span:not([data-erased])")].map((n) => Number(getComputedStyle(n).opacity)));
  const walks = await run(() => document.getAnimations().filter((a) => a.animationName === "read").length);
  const aloud = await page.locator('.toast[data-voice="boss"]').textContent();
  await run(() => {
    window.__MEMORY_THIEF__.hurt(1);
    window.__MEMORY_THIEF__.step(2);
  });
  const stopped = await state();
  const kept = Math.min(...(await letters()));
  check("the name does not go out when he is cut off", walks >= 7 && kept > 0.99, `${walks} letters follow his voice, then ${kept.toFixed(2)}`);
  check(
    "reading: he says his name aloud, the bar follows, and one cut stops him",
    reads.enemies[0].state === "recite" && lit === 1 && aloud.includes("Là ta") && reads.npc.line === "recite-ally" && stopped.enemies[0].state === "stagger" && stopped.extract === null && (await page.locator(".foe[data-reading]").count()) === 0,
    `${reads.enemies[0].state}, ${aloud}, ${reads.npc.line}, ${stopped.enemies[0].state}`,
  );

  // ---------------------------------------------------------------- he forgets, and the picture is his face
  const forgets = async (place, burn) => {
    await run((at) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(30);
      m.place(at[0], at[1], Math.PI);
      if (at[2]) m.begin();
      m.step(100);
      m.rest();
    }, place);
    await burn();
    const start = await state();
    await step(2);
    const cut = await state();
    await step(28);
    const first = await state();
    await step(60);
    await page.waitForTimeout(80);
    return { start, cut, first, second: await state(), asked: await page.locator("#spoken").innerText().catch(() => "") };
  };
  const byFall = async () => {
    await run(() => window.__MEMORY_THIEF__.lethal());
    await until((s) => s.phase === "purge", 120);
    await run(() => window.__MEMORY_THIEF__.confirmPurge("ten-su-phu"));
  };
  const byHand = async () => {
    await page.keyboard.down("KeyF");
    await step(2);
    await page.keyboard.press("Digit4");
    await until((s) => s.camera === "witness", 120);
    // F stays down all the while: the prices of other cards must not take the place of his question.
  };
  const inside = ({ x, y }) => Math.abs(x) < 0.9 && Math.abs(y) < 0.9;
  for (const [how, place, burn] of [["a fall", [0.5, 0.5, true], byFall], ["a burn by choice, close to him", [-2, 1.6, false], byHand]]) {
    const { start, cut, first, second, asked } = await forgets(place, burn);
    check(`the picture of it is a cut after ${how}, and does not slide`, Math.abs(cut.face.y - first.face.y) < 0.03, `${cut.face.y.toFixed(3)} -> ${first.face.y.toFixed(3)}`);
    await shot(how === "a fall" ? "forgets" : "forgets-close");
    const still = JSON.stringify([start.enemies.map((e) => [e.x, e.z]), start.player.composure, start.tick]) === JSON.stringify([second.enemies.map((e) => [e.x, e.z]), second.player.composure, second.tick]);
    check(
      `he forgets after ${how}: first the lamp, then the eyes, then the question, and nothing else moves`,
      first.camera === "witness" && first.npc.line === null && first.face.eyes === 0 && first.face.lamp !== second.face.lamp && inside(first.face) && second.npc.line === "turn-stranger-name" && asked.endsWith("Ngươi là ai?") && second.face.eyes === 1 && inside(second.face) && still,
      `${first.npc.line} ${first.face.eyes} -> ${second.npc.line} ${second.face.eyes}, still ${still}`,
    );
    await step(90);
    const gone = await state();
    // Only a new press of F brings the prices back over his question.
    const kept = await page.locator("#spoken").innerText().catch(() => "");
    check(`his question outlasts the scene after ${how}`, kept.endsWith("Ngươi là ai?"), kept);
    await page.keyboard.up("KeyF");
    check(`and the world goes on after ${how}`, gone.camera === "follow" && gone.timeScale === 1 && gone.last.ronin && gone.tick > second.tick && gone.npc.allegiance === "Stranger");
  }
  // His eyes are what the scene is about: in no window may his own words cover them.
  const covered = [];
  for (const [width, height] of [[683, 384], [360, 640], [1280, 1024], [900, 900]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    const { second } = await forgets([0.5, 0.5, false], byFall);
    const top = await page.locator(".dialogue").evaluate((n) => n.getBoundingClientRect().top);
    const eyes = ((1 - second.face.y) / 2) * height;
    if (eyes > top - 12 || Math.abs(second.face.x) > 0.9) covered.push(`${width}x${height}: eyes ${eyes.toFixed(0)}, box ${top.toFixed(0)}`);
    if (width === 360 || width === 1280) await shot(`forgets-${width}`);
    await step(90);
  }
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.waitForTimeout(250);
  check("his words never cover his eyes, in low, narrow or square windows", covered.length === 0, covered.join("; "));

  // The boss dies of a burning name. His last words come first, and then the picture together with the question.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.boss();
    m.step(150);
    const { x, z } = m.snapshot().enemies[0];
    m.place(x, z + 2, Math.PI);
    m.rest();
    m.hurt(m.snapshot().enemies[0].hp - 40);
    m.step(2);
  });
  await page.keyboard.down("KeyF");
  await step(2);
  await page.keyboard.press("Digit4");
  await until((s) => s.stage === "aftermath", 200);
  await page.keyboard.up("KeyF");
  await step(90);
  await page.waitForTimeout(80);
  const mourning = await state();
  const lastWords = await page.locator('.toast[data-voice="boss"]').isVisible();
  const badge = await page.locator(".status .badge").innerText();
  await until((s) => s.camera === "witness", 400);
  await step(90);
  await page.waitForTimeout(80);
  const then = await state();
  check(
    "whoever dies of a burning name is heard first, and then the master forgets",
    mourning.camera === "follow" && mourning.npc.allegiance === "Stranger" && lastWords && then.camera === "witness" && then.npc.line === "turn-stranger-name" && then.face.eyes === 1 && then.charred !== null && then.words.startsWith("Vô Trần"),
    `${mourning.camera} ${mourning.npc.allegiance}, words ${lastWords} -> ${then.camera} ${then.npc.line}`,
  );
  check("nothing on the screen gives it away before", badge === "Đồng minh", badge);
  await step(90);

  // F was down all the while: the next number is a plain skill until it is pressed again.
  await forgets([-2, 1.6, false], byHand);
  await step(120);
  await page.keyboard.press("Digit1");
  await step(100);
  const spared = (await state()).deck.find((c) => c.id === "nhat-thiem").decay;
  await page.keyboard.up("KeyF");
  check("after the scene no memory burns without its price", spared === "Intact", spared);

  // Behind the pause menu he waits, and a new run forgets that he was forgetting.
  await forgets([0.5, 0.5, false], byFall);
  await page.keyboard.press("Escape");
  await step(200);
  const waits = await state();
  // The dialog has just advised to set the anchor here. His remark about it must not take the place of the question.
  await page.locator(".carried li", { hasText: "Nguyệt Luân" }).getByRole("button").click();
  await page.keyboard.press("Escape");
  await step(4);
  const resumes = await state();
  check("an anchor set while he forgets does not change what he asks", resumes.npc.line === "turn-stranger-name" && resumes.deck.find((c) => c.id === "nguyet-luan").pinned, resumes.npc.line);
  await run(() => window.__MEMORY_THIEF__.restart());
  await step(30);
  const anew = await state();
  check("his forgetting waits behind the pause menu, and does not follow into a new run", waits.phase === "paused" && resumes.camera === "witness" && anew.camera === "follow" && anew.timeScale === 1 && anew.face.eyes === 0 && anew.npc.allegiance === "Ally", `${waits.phase}, ${resumes.camera}, ${anew.camera} ${anew.face.eyes}`);

  // He forgets in the middle of an open window: the window waits, and so does its prompt.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.boss();
    m.step(150);
    const { x, z } = m.snapshot().enemies[0];
    m.place(x, z + 2, Math.PI);
    m.rest();
    // The first call makes him stop for a moment. That happens only once.
    m.skill(3);
    m.step(150);
    const at = m.snapshot().enemies[0];
    m.place(at.x, at.z + 2, Math.PI);
    m.rest();
    m.force("b_slam");
  });
  await until((s) => s.enemies[0].strikeIn !== null && s.enemies[0].strikeIn < 0.66, 300);
  await page.keyboard.down("KeyF");
  await step(1);
  await page.keyboard.press("Digit4");
  await page.keyboard.up("KeyF");
  await until((s) => s.enemies[0].strikeIn !== null && s.enemies[0].strikeIn < 0.12, 60);
  await page.keyboard.press("KeyK");
  await until((s) => s.camera === "witness", 120);
  const openThen = (await state()).extract;
  await step(170);
  await page.waitForTimeout(80);
  const openNow = await state();
  check("an open window outlasts his forgetting, with its prompt", openThen !== null && openNow.camera === "follow" && openNow.extract !== null && (await page.locator(".extract").count()) === 1, `${openThen?.left.toFixed(2)} s then, ${openNow.extract?.left.toFixed(2)} s now`);

  // ---------------------------------------------------------------- the words on a card
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(60);
    m.forcePurge("World", "ho-soi-trang");
    m.step(200);
    m.lethal();
    m.step(60);
  });
  await page.locator("dialog.purge").waitFor();
  await page.locator('dialog.purge input[value="den-long"]').check({ force: true });
  const faded = await page.locator("dialog.purge blockquote").innerText();
  const saidByFire = [];
  await page.waitForTimeout(1700);
  await run(() => window.__MEMORY_THIEF__.confirmPurge("ten-su-phu"));
  await step(170);
  await page.waitForTimeout(60);
  const relit = await run(() => document.getAnimations().filter((a) => a.animationName === "burn" && a.playState === "running").map((a) => a.effect.target.closest(".card")?.dataset.card));
  check("a memory burned long ago does not burn again when the deck comes back", !relit.includes("ho-soi-trang"), relit.join(", "));
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.lethal();
    m.step(60);
  });
  await page.locator("dialog.purge").waitFor();
  await run(() => window.__MEMORY_THIEF__.confirmPurge("den-long"));
  await step(20);
  saidByFire.push((await state()).words);
  await step(200);
  await run(() => window.__MEMORY_THIEF__.forcePurge("World", "hoang-hon"));
  await step(24);
  saidByFire.push((await state()).words);
  await shot("card-cracked");
  check(
    "a memory that faded says less, in the dialog and in the fire",
    faded === "Nhiều đèn lắm, và ai đó nắm tay ta." && saidByFire[0] === faded && saidByFire[1] === "Một màu. Không nhớ là màu gì.",
    [faded, ...saidByFire].join(" | "),
  );

  // ---------------------------------------------------------------- the dialog shows the loss in the courtyard
  const fallen = async (...burned) => {
    await run((ids) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(30);
      m.place(0.5, 0.5, Math.PI);
      m.step(40);
      for (const id of ids) {
        m.forcePurge("World", id);
        m.step(200);
      }
      m.lethal();
      m.step(60);
    }, burned);
    await page.locator("dialog.purge").waitFor();
  };
  const consider = async (id, frames) => {
    await page.locator(`dialog.purge input[value="${id}"]`).check({ force: true });
    await page.waitForTimeout(60);
    await step(frames);
  };
  const upper = { x: 0, y: 0, width: 1, height: 0.5 };
  const strip = async () => (await page.screenshot({ clip: { x: 0, y: 0, width: 1440, height: 400 } })).toString("base64");
  await fallen();
  await consider("nhat-thiem", 150);
  const whole0 = await shot("consider-lesson", upper);
  const still0 = await strip();
  await step(80);
  const still1 = await difference(still0, await strip());
  const before0 = await state();
  const panel = await page.locator("dialog.purge").evaluate((n) => n.getBoundingClientRect().top);
  const ronin = ((1 - before0.player.frame.y) / 2) * 810;
  await consider("hoang-hon", 200);
  const lost0 = await shot("consider-twilight", upper);
  const laps0 = await strip();
  await step(80);
  const laps1 = await difference(laps0, await strip());
  // One breath takes 5.5 s. Whoever kneels at the edge of the paper must not blink between ink and colour.
  const spot = { x: Math.round(((before0.player.frame.x + 1) / 2) * 1440) - 60, y: Math.max(0, Math.round(ronin) - 90), width: 120, height: 150 };
  const body = async () => (await page.screenshot({ clip: spot })).toString("base64");
  const breath = [];
  for (let i = 0; i < 6; i++) {
    breath.push(await body());
    await step(55);
  }
  let blink = 0;
  for (const other of breath.slice(1)) blink = Math.max(blink, await difference(breath[0], other));
  await consider("nhat-thiem", 300);
  const whole1 = await shot("consider-lesson-again", upper);
  check(
    "a memory that is only looked at is missing in the courtyard, and comes back with the next one",
    lost0.saturation < whole0.saturation - 0.12 && Math.abs(whole1.saturation - whole0.saturation) < 0.02 && (await state()).deck.every((c) => c.decay === "Intact"),
    [whole0, lost0, whole1].map((s) => s.saturation.toFixed(3)).join(" "),
  );
  check("the ronin kneels above the dialog", before0.lifted && ronin < panel - 20, `${ronin.toFixed(0)} px, dialog at ${panel.toFixed(0)} px`);
  check("the ronin does not blink with it", blink < 0.12, `${(blink * 100).toFixed(0)}% of the pixels around him`);
  check("the world stands still, and only the imagined paper breathes", still1 < 0.002 && laps1 > 0.01, `${(still1 * 100).toFixed(2)}% against ${(laps1 * 100).toFixed(2)}% of the pixels`);
  await consider("ten-su-phu", 120);
  await consider("nhat-thiem", 10);
  await page.locator("dialog.purge button[type=submit]").click();
  await step(200);
  const decided = await state();
  check("what was only imagined leaves nothing behind", decided.world.ink === 0 && decided.world.saturation === 1 && decided.world.lantern === 1 && !decided.lifted, JSON.stringify(decided.world));
  check("the master saw his name held over the fire", decided.npc.line === "weighed-name", decided.npc.line);
  // Three memories are gone and the dialog opens on his name. Reading it is not picking it up.
  await fallen("nhat-thiem", "nguyet-luan", "hoang-hon");
  await step(130);
  const opened = await page.locator("dialog.purge input:checked").inputValue();
  await consider("loi-the", 10);
  await consider("den-long", 10);
  await page.locator("dialog.purge button[type=submit]").click();
  await step(60);
  const innocent = (await state()).npc.line;
  check("the card the dialog opens on has not been held over the fire", opened === "ten-su-phu" && !innocent?.startsWith("weighed"), `${opened}, ${innocent}`);
  await fallen();
  await consider("ten-su-phu", 20);
  await consider("nguyet-luan", 10);
  await page.locator("dialog.purge button[type=submit]").click();
  await step(60);
  const passing = (await state()).npc.line;
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.step(200);
    m.lethal();
    m.step(60);
  });
  await page.locator("dialog.purge").waitFor();
  const tip = await page.locator("dialog.purge .tip").innerText();
  const tops = [];
  // Eight cards, the most there can be.
  await run(() => window.__MEMORY_THIEF__.confirmPurge("nhat-thiem"));
  await step(200);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.give("thich_hon");
    m.lethal();
    m.step(60);
  });
  await page.locator("dialog.purge").waitFor();
  const cards = await page.locator("dialog.purge input").evaluateAll((nodes) => nodes.map((n) => n.value));
  for (const [width, height] of [[1160, 640], [1366, 768], [1440, 810]]) for (const id of cards) {
    await page.setViewportSize({ width, height });
    await consider(id, 2);
    tops.push(await page.locator("dialog.purge").evaluate((n) => [innerWidth, Math.round(n.getBoundingClientRect().top), n.scrollHeight - n.clientHeight].join("+")));
  }
  check("passing over his name with the arrow keys is not a thought", passing.startsWith("purge-combat"), passing);
  check("the second fall says that a memory can be burned by hand", tip.includes("giữ F"), tip);
  check("the row of cards does not move while the player chooses, and nothing is cut off", cards.length === 8 && new Set(tops).size === 3 && tops.every((top) => top.endsWith("+0")), [...new Set(tops)].join(" "));
  // Every kind of memory shows its own loss, and none of it stays.
  await fallen();
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.confirmPurge("nguyet-luan");
    m.step(200);
    m.begin();
    m.step(100);
    const { x, z } = m.snapshot().enemies[0];
    m.place(x, z + 2, Math.PI);
    m.step(2);
    m.force("g_lunge");
    for (let i = 0; i < 300 && !(m.snapshot().enemies[0].strikeIn !== null && m.snapshot().enemies[0].strikeIn < 0.12); i++) m.advance(1);
    m.parry();
    for (let i = 0; i < 60 && m.snapshot().extract === null; i++) m.advance(1);
    m.extract();
    m.step(30);
    m.lethal();
    m.step(60);
  });
  await page.locator("dialog.purge").waitFor();
  const losses = {};
  for (const id of ["den-long", "ho-soi-trang", "loi-the", "nhat-thiem", "manh-thich-hon", "hoang-hon"]) {
    await consider(id, id === "den-long" ? 420 : 220);
    const { world, considered } = await state();
    losses[id] = { ...considered, lantern: world.lantern, pond: world.reflection };
  }
  await page.locator('dialog.purge input[value="hoang-hon"]').check({ force: true });
  await page.locator("dialog.purge button[type=submit]").click();
  await step(200);
  const kept0 = (await state()).considered;
  check(
    "lanterns, pond, cloak, stroke and blade: each is missing with its own memory, and comes back",
    losses["den-long"].lantern < 0.2 && losses["den-long"].lights < 0.2 && losses["ho-soi-trang"].pond < 0.2 && losses["ho-soi-trang"].lights > 0.4 && losses["loi-the"].cloak < 0.05 && losses["nhat-thiem"].stroke && losses["nhat-thiem"].cloak > 0.95 && losses["nhat-thiem"].blade === "cleaver" && losses["manh-thich-hon"].blade === "katana" && !losses["hoang-hon"].stroke && kept0.blade === "cleaver" && kept0.cloak > 0.95 && !kept0.stroke,
    JSON.stringify([losses["den-long"], losses["loi-the"], losses["manh-thich-hon"], kept0]),
  );
  // Whoever has used F knows that it exists.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(60);
    m.forcePurge("Combat", "nguyet-luan", true);
    m.step(200);
    m.lethal();
    m.step(60);
  });
  await page.locator("dialog.purge").waitFor();
  const learned = await page.locator("dialog.purge .tip").innerText();
  check("the dialog stops explaining F once it has been used", !learned.includes("giữ F"), learned);
  // The same fire looks the same, whatever was looked at before it.
  const outcome = async (...looks) => {
    await fallen("den-long");
    // Far from the first fire: paper that jumped to the ronin would show.
    await run(() => window.__MEMORY_THIEF__.place(-6, 5, Math.PI));
    for (const id of looks) await consider(id, 100);
    await consider("nhat-thiem", 100);
    await page.locator("dialog.purge button[type=submit]").click();
    await step(400);
    return (await page.screenshot({ clip: { x: 200, y: 330, width: 1000, height: 260 } })).toString("base64");
  };
  const detour = await difference(await outcome(), await outcome("hoang-hon", "ho-soi-trang"));
  check("a detour through other cards does not change the picture afterwards", detour < 0.01, `${(detour * 100).toFixed(2)}% of the pixels`);

  // A soldier's move carries his sentence, and the prompt says what it pushes out.
  const parryNow = async (move) => {
    await run((id) => {
      const m = window.__MEMORY_THIEF__;
      const { x, z } = m.snapshot().enemies.find((e) => e.state !== "empty");
      m.place(x, z + 2, Math.PI);
      m.rest();
      m.step(2);
      m.force(id);
    }, move);
    await until((s) => s.enemies.some((e) => e.strikeIn !== null && e.strikeIn < 0.12), 300);
    await run(() => window.__MEMORY_THIEF__.parry());
    await until((s) => s.extract !== null, 60);
    await step(4);
    await page.waitForTimeout(80);
    return page.locator(".extract p").innerText();
  };
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.begin();
    m.step(90);
  });
  const free = await parryNow("g_lunge");
  await page.keyboard.press("KeyE");
  await step(2);
  await page.waitForTimeout(80);
  const sentence = (await page.locator(".toast[data-voice]").innerText().catch(() => "")).match(/“(.+)”/)?.[1] ?? "";
  await page.keyboard.press("Escape");
  const inMenu = await page.locator(".carried li", { hasText: "Xuyên Hồn Thích" }).innerText();
  await shot("soldier-card");
  await page.keyboard.press("Escape");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.boss();
    m.step(150);
  });
  const costly = await parryNow("b_slam");
  await shot("theft-price");
  check("a soldier's sentence goes on the card that was his move", sentence.length > 10 && inMenu.includes(sentence), sentence);
  check("the prompt says which memory a theft pushes out", !free.includes("quên") && costly.includes("quên “Xuyên Hồn Thích”"), `${free} / ${costly}`);

  // He has nothing left to fight for. He goes to a light, and what was taken from him can be given back.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(30);
    m.begin();
    m.step(90);
  });
  await parryNow("g_lunge");
  await page.keyboard.press("KeyE");
  await step(30);
  // The key that has just taken it does not give it back.
  await page.keyboard.press("KeyE");
  await step(2);
  const mashed = await state();
  // Alone with him for once: no second wave.
  const robbedAt = () => state().then((s) => s.enemies.find((e) => e.state === "empty"));
  const dragged = await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.boss();
    m.step(120);
    let low = Infinity;
    for (let i = 0; i < 700; i++) {
      m.rest(), m.place(-3, 3, 0), m.advance(1);
      if (i % 20 === 0) m.step(1), (low = Math.min(low, m.looks(0).blade[0]));
    }
    m.step(1);
    return low;
  });
  const waiting = await robbedAt();
  const withBoss = await state();
  const lowered = await run(() => window.__MEMORY_THIEF__.looks(0));
  // In a fight he must not hide the ronin, and nobody is brushed away for nothing.
  const seenFrom = await run(() => {
    const m = window.__MEMORY_THIEF__;
    const soldier = m.snapshot().enemies[0];
    const found = [];
    for (let k = 0; k < 90; k++) {
      const [x, z] = [soldier.x + Math.sin(k * 0.7) * (1.6 + (k % 5) * 0.7), soldier.z + Math.cos(k * 0.7) * (1.6 + (k % 5) * 0.7)];
      if (Math.hypot(x, z) > 7.6) continue;
      for (let i = 0; i < 120; i++) m.rest(), m.place(x, z), m.advance(1);
      m.step(1);
      found.push({ faded: m.looks(0).faded, apart: Math.abs(m.project(soldier.x, 1, soldier.z).x - m.project(x, 1, z).x) });
    }
    return found;
  });
  const brushed = seenFrom.filter(({ faded }) => faded > 0.9);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.hurt(5000);
    for (let i = 0; i < 900 && !m.snapshot().way; i++) m.advance(1);
    const { x, z } = m.snapshot().enemies.find((e) => e.state === "empty");
    m.place(x * 0.78, z * 0.78, Math.atan2(x, z));
    m.step(80);
  });
  await page.waitForTimeout(80);
  await shot("soldier-empty");
  const offers = await page.locator(".talk-prompt").allInnerTexts();
  await page.keyboard.press("KeyE");
  await step(30);
  await page.waitForTimeout(80);
  const given = await state();
  const thanks = await page.locator('.toast[data-voice="soldier"]').innerText();
  await shot("soldier-home");
  await step(90);
  const healed = await run(() => {
    const m = window.__MEMORY_THIEF__;
    return m.looks(m.snapshot().enemies.findIndex((e) => e.state === "home"))?.seams ?? 0;
  });
  await until((s) => !s.enemies.some((e) => e.kind === "grunt" && e.state !== "empty"), 1200);
  const left = await state();
  check(
    "whoever was robbed goes to stand at a light, through the boss's fight too",
    mashed.enemies[0].state === "empty" && mashed.deck.some((c) => c.id === "manh-thich-hon") && Math.hypot(waiting.x, waiting.z) > 7.2 && withBoss.stage === "boss" && withBoss.enemies.some((e) => e.kind === "boss"),
    `${waiting.x.toFixed(1)}, ${waiting.z.toFixed(1)}; ${withBoss.render.calls} draw calls beside the boss`,
  );
  check("his blade is down, and not in the stone", lowered.blade[0] > -0.03 && lowered.blade[0] < 0.25 && lowered.blade[1] < 1.25 && lowered.faded === 0 && dragged > -0.05, `${lowered.blade.map((y) => y.toFixed(2)).join(" to ")}, on the way ${dragged.toFixed(2)}`);
  check("and he is brushed away only while he would hide the ronin", brushed.length > 0 && brushed.length < seenFrom.length / 2 && brushed.every(({ apart }) => apart < 0.2), `${brushed.length} of ${seenFrom.length} places, ${JSON.stringify(brushed[0] ?? null)}`);
  check(
    "E gives his move back, and he finishes his sentence and goes home",
    offers.length === 1 && offers[0].includes("Trả lại đòn cho người lính") && given.enemies.some((e) => e.state === "home") && !given.deck.some((c) => c.id === "manh-thich-hon") && given.player.blade === "katana" && /Ta về đây|Ta phải về thôi|Cảm ơn ngươi|Anh ta tên Thạch|phải gọi hai lần|Tên ta vẫn còn đây/.test(thanks) && healed > 0.9 && !left.enemies.some((e) => e.kind === "grunt"),
    `${offers.join(" / ")}; ${thanks}; gold ${healed.toFixed(2)}`,
  );

  // The last blow is a burned memory, and still nobody talks or plays over the dying man.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.boss();
    m.step(150);
    const { x, z } = m.snapshot().enemies[0];
    m.place(x, z + 1.8, Math.PI);
    m.rest();
    m.hurt(m.snapshot().enemies[0].hp - 40);
    m.step(2);
  });
  await page.keyboard.down("KeyF");
  await step(2);
  await page.keyboard.press("Digit1");
  // Beside the master no blow ends him at once. He asks, and the second burning memory is the answer.
  await until((s) => s.plea !== null, 200);
  await until((s) => s.plea > 1.6 && s.player.state === "move", 300);
  await page.keyboard.press("Digit2");
  await until((s) => s.stage === "aftermath", 200);
  await page.keyboard.up("KeyF");
  // Notes already on their way may still start. After that there is nothing but his own voice.
  await step(4);
  const lineThen = (await state()).npc.line;
  const startsThen = await run(() => window.__starts);
  const spokenOver = new Set();
  for (let i = 0; i < 18; i++) {
    await step(8);
    await page.waitForTimeout(60);
    spokenOver.add((await state()).npc.line);
  }
  const during = (await run(() => window.__starts)) - startsThen;
  check("the boss dies in silence, even when a burned memory killed him", during === 0 && [...spokenOver].every((line) => line === null || line === lineThen), `${during} new sources, lines ${[...spokenOver].join()}`);

  // The master asks. A second tap of E is not an answer, and the question waits.
  await until((s) => s.npc.line?.startsWith("down-") || s.npc.line === null, 200);
  await step(120);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.talk();
    m.step(6);
  });
  const question = (await state()).npc.line;
  await page.keyboard.press("Escape");
  await step(150);
  const stillThere = (await state()).phase;
  await run(() => window.__MEMORY_THIEF__.talk());
  await step(2);
  const askedAgain = (await state()).npc.line;
  await run(() => window.__MEMORY_THIEF__.choose("honest"));
  await step(2);
  check("a question closed by mistake can be asked again", question === "ask-nguyet-luan" && stillThere === "playing" && askedAgain === question && (await state()).npc.line === "told-nguyet-luan", `${question}, ${stillThere}, ${askedAgain}`);

  // ---------------------------------------------------------------- the card is a window
  await run(() => window.__MEMORY_THIEF__.restart());
  await step(5);
  const base = (await state()).render;
  const view = { x: 880, y: 110, width: 315, height: 280 };
  const shown = {};
  for (const [id, domain] of [["ten-su-phu", "Bond"], ["den-long", "World"], ["manh-van-danh", "Combat"]]) {
    await run(([card, kind]) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(40);
      if (card === "manh-van-danh") m.give("van_danh");
      m.forcePurge(kind, card);
      m.step(22);
    }, [id, domain]);
    shown[id] = (await page.screenshot({ clip: view })).toString("base64");
  }
  const [name, night, taken] = [shown["ten-su-phu"], shown["den-long"], shown["manh-van-danh"]];
  const apart = [await difference(name, night), await difference(name, taken)];
  check("the burning card shows the memory itself, a different one each time", apart.every((d) => d > 0.08), apart.map((d) => `${(d * 100).toFixed(0)}%`).join(" "));
  // How much of the picture has gone 0.6 s later, in a fall and in the middle of a fight.
  const gone = async (willing) => {
    await run((byHand) => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.step(40);
      m.forcePurge("Bond", "ten-su-phu", byHand);
    }, willing);
    await step(22);
    const early = (await page.screenshot({ clip: view })).toString("base64");
    await step(36);
    return difference(early, (await page.screenshot({ clip: view })).toString("base64"));
  };
  const [fall, fight] = [await gone(false), await gone(true)];
  check("a fall leaves time to look at it, a fight much less", fall < 0.25 && fight > fall * 1.8, `${(fall * 100).toFixed(0)}% against ${(fight * 100).toFixed(0)}% changed`);
  await step(200);
  await run(() => window.__MEMORY_THIEF__.restart());
  await step(5);
  const cost = (await state()).render;
  check("and costs no shader and leaves nothing behind", cost.programs === base.programs && cost.tracked === base.tracked, `${base.programs}/${base.tracked} -> ${cost.programs}/${cost.tracked}`);

  // ---------------------------------------------------------------- the board over the gate
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(70);
  });
  // The fifth letter alone: it is the first to fall, and nothing else moves there.
  const [hx, hy] = await run(() => {
    const at = window.__MEMORY_THIEF__.project(0.06, 4.09, -13.1);
    return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
  });
  const board = { x: Math.round(hx - 7), y: Math.round(hy - 11), width: 14, height: 22 };
  const crop = async () => (await page.screenshot({ clip: board })).toString("base64");
  const named0 = (await state()).plaque;
  const full = await crop();
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.forcePurge("Combat", "nhat-thiem");
    m.step(200);
  });
  const named1 = (await state()).plaque;
  const less = await crop();
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.lethal();
    for (let i = 0; i < 200 && m.snapshot().phase !== "purge"; i++) m.advance(1);
  });
  await consider("hoang-hon", 200);
  const thought = await state();
  // Two times the same letter in one picture. One of them would go with this memory, and it is half eaten.
  const cover = await page.addStyleTag({ content: ".hud, .toast, dialog, dialog * { visibility: hidden !important } dialog::backdrop { opacity: 0 !important; backdrop-filter: none !important }" });
  const gilded = [];
  for (const x of [-0.3, 1.34]) {
    const at = await run((x) => {
      const at = window.__MEMORY_THIEF__.project(x, 4.09, -13.1);
      return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
    }, x);
    const data = (await page.screenshot({ clip: { x: Math.round(at[0] - 8), y: Math.max(0, Math.round(at[1] - 11)), width: 16, height: 14 } })).toString("base64");
    gilded.push(
      await run(async (png) => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
        const c = canvas.getContext("2d");
        c.drawImage(image, 0, 0);
        const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
        let n = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 300) n += 1;
        return n / (px.length / 4);
      }, data),
    );
  }
  await cover.evaluate((n) => n.remove());
  await run(() => window.__MEMORY_THIEF__.confirmPurge("nguyet-luan"));
  await step(200);
  const named2 = (await state()).plaque;
  const fallen0 = await difference(full, less);
  check(
    "a letter falls from the gate with every memory, and a thought only makes it smoulder",
    named0 === "THANHVÂN" && named1 === "THANVÂN" && thought.plaque === "THANVÂN" && thought.smoulder > 0.3 && thought.smoulder < 0.5 && named2 === "THANVÂ" && fallen0 > 0.3 && gilded[1] < gilded[0] * 0.7,
    `${named0} ${named1} ${named2}, ${(fallen0 * 100).toFixed(0)}% of the letter, ${thought.smoulder.toFixed(2)}: ${gilded.map((n) => (n * 100).toFixed(0)).join("% against ")}% of an N`,
  );

  // The trees flower as long as somebody remembers.
  const grove = { x: 190, y: 40, width: 240, height: 180 };
  const tree = async (...ids) => {
    await run((burned) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(70);
      for (const id of burned) m.forcePurge("Combat", id);
      m.step(900);
      m.place(0, 4.2, Math.PI);
      m.step(60);
    }, ids);
    const bareHud = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden!important}" });
    const picture = (await page.screenshot({ clip: grove })).toString("base64");
    await bareHud.evaluate((n) => n.remove());
    const spots = await page.evaluate(
      async ([data]) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
        const c = canvas.getContext("2d");
        c.drawImage(image, 0, 0);
        const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
        const spots = [];
        for (let i = 0; i < px.length; i += 4) if (px[i] > 196 && px[i + 1] > 146 && px[i] - px[i + 1] > 10 && px[i + 2] >= px[i + 1]) spots.push([(i / 4) % canvas.width, Math.floor(i / 4 / canvas.width)]);
        return spots;
      },
      [picture],
    );
    return { bare: (await state()).bare, pink: spots.length / (grove.width * grove.height), spots, picture };
  };
  const inFlower = await tree();
  // One sixtieth of a second later it is the same tree.
  await step(1);
  const still = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden!important}" });
  const boils = await difference(inFlower.picture, (await page.screenshot({ clip: grove })).toString("base64"));
  await still.evaluate((n) => n.remove());
  const thinner = await tree("nhat-thiem", "nguyet-luan", "ten-su-phu", "loi-the");
  check(
    "the trees lose their flowers with the memories",
    inFlower.bare === 0 && Math.abs(thinner.bare - 4 / 7) < 0.01 && inFlower.pink > 0.05 && thinner.pink < inFlower.pink * 0.7,
    `${(inFlower.pink * 100).toFixed(1)}% pink -> ${(thinner.pink * 100).toFixed(1)}%, bare ${thinner.bare.toFixed(2)}`,
  );
  check("a flower is the same flower in the next picture", boils < 0.1, `${(boils * 100).toFixed(2)}% changed`);
  const [cx, cy] = [0, 1].map((k) => inFlower.spots.reduce((sum, at) => sum + at[k], 0) / inFlower.spots.length);
  const far = ([x, y]) => Math.hypot(x - cx, y - cy);
  const middle = inFlower.spots.map(far).sort((a, b) => a - b)[Math.floor(inFlower.spots.length / 2)];
  const stay = [(d) => d <= middle, (d) => d > middle].map((where) => thinner.spots.filter((at) => where(far(at))).length / (inFlower.spots.length / 2));
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(1);
  });
  const bareAgain = (await state()).bare;
  check("the outermost fall first, and a new run begins in flower", stay[1] < stay[0] * 0.8 && bareAgain === 0, `${(stay[0] * 100).toFixed(0)}% left in the middle, ${(stay[1] * 100).toFixed(0)}% at the rim, bare ${bareAgain}`);

  // ---------------------------------------------------------------- he asks for a name
  const freshRun = async () => {
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(60);
    });
    return (await state()).render.calls;
  };
  const callsBefore = await freshRun();
  const beg = async () => {
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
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
    });
    await until((s) => s.plea !== null, 120);
    await step(30);
    await page.waitForTimeout(80);
  };
  await beg();
  const begging = await state();
  const keys0 = await page.locator(".plea li").allInnerTexts();
  // What is seen, and not what the page was told.
  const dim = async () => {
    await page.waitForTimeout(450);
    return Number(await page.locator(".plea ul").evaluate((n) => getComputedStyle(n).opacity)) < 0.5;
  };
  const dimAtFirst = await dim();
  const bar0 = await page.locator(".foe").getAttribute("aria-label");
  const wish = await page.locator(".status .objective").innerText();
  await page.keyboard.press("KeyE");
  await step(4);
  const deaf = await state();
  // A cut that begins while both answers are dim would land when they are not.
  await until((s) => s.plea > 1.3, 200);
  const early = (await state()).plea;
  await page.keyboard.press("KeyJ");
  await page.keyboard.press("Digit2");
  await until((s) => s.plea === null || s.plea > 2.5, 400);
  const patient = await state();
  check("a key pressed while the answers are dim does not land later as one of them", early < 1.4 && patient.plea !== null && patient.enemies[0].state === "begging", `${patient.enemies[0].state}, ${patient.plea}`);
  await until((s) => s.plea > 3, 400);
  await step(2);
  await shot("plea");
  const speaksUp = (await state()).npc.line;
  check("the answers light up when he can hear them, and one letter of his name still stands", dimAtFirst && !(await dim()) && bar0.includes("đã xóa 8 trên 9"), `${dimAtFirst}, ${bar0}`);
  // He kneels: robe on the stone, names around his knees, his face below the ronin's hat, and the answers under both of them.
  const kneels = await state();
  const layout = await run(({ boss, player }) => {
    const m = window.__MEMORY_THIEF__;
    const down = (x, z) => ((1 - m.project(x, 0, z).y) / 2) * innerHeight;
    const hat = m.project(player.view.x, 1.95, player.view.z);
    return { top: document.querySelector(".plea ul").getBoundingClientRect().top, feet: Math.max(down(boss.x, boss.z), down(player.x, player.z)), hat: hat.y, between: Math.abs(hat.x - m.project(boss.x, 1.4, boss.z).x), deck: getComputedStyle(document.querySelector(".deck")).visibility, room: innerHeight - document.querySelector(".plea ul").getBoundingClientRect().bottom };
  }, { boss: kneels.enemies[0], player: kneels.player });
  check(
    "he goes on his knees, and the picture is his",
    kneels.boss.camera === "plea" && kneels.boss.fold > 0.98 && kneels.boss.ring < 0.1 && kneels.boss.y < layout.hat - 0.4 && layout.room >= 0 && layout.between > 0.15 && layout.top > layout.feet + 10 && layout.deck === "hidden",
    JSON.stringify({ ...kneels.boss, ...layout }),
  );
  /** Round the one who kneels, as it is on the screen: how dark the stone behind his back is, and where the names before his knees are. */
  const around = async () => {
    const { enemies, player } = await state();
    const spots = await run(([boss, ronin]) => {
      const m = window.__MEMORY_THIEF__;
      const gap = Math.hypot(boss.x - ronin.x, boss.z - ronin.z);
      const [fx, fz] = [(boss.x - ronin.x) / gap, (boss.z - ronin.z) / gap];
      const px = (x, y, z) => {
        const at = m.project(x, y, z);
        return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
      };
      // The side of him that is turned to the lens.
      const side = [1, -1].map((s) => px(boss.x + fz * 1.42 * s, 0.05, boss.z - fx * 1.42 * s)).sort((a, b) => b[1] - a[1])[0];
      return { back: px(boss.x + fx * 1.05, 0.2, boss.z + fz * 1.05), side };
    }, [enemies[0], player]);
    const clip = ([x, y], width, height) => ({ x: Math.round(x - width / 2), y: Math.round(y - height / 2), width, height });
    const cover = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden!important}" });
    const robe = (await page.screenshot({ clip: clip(spots.back, 24, 12) })).toString("base64");
    await cover.evaluate((n) => n.remove());
    const dark = await run(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 170) n += 1;
      return n / (px.length / 4);
    }, robe);
    return { dark, strip: clip(spots.side, 220, 40) };
  };
  /** What there is to see of his names: the same moment with all of them, and as it is. */
  const namesMissing = async (strip, whole) => {
    const cover = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden!important}" });
    const as = async (n) => {
      await run((n) => (window.__MEMORY_THIEF__.scorch(n), window.__MEMORY_THIEF__.step(1)), n);
      return (await page.screenshot({ clip: strip })).toString("base64");
    };
    const changed = await difference(await as(whole), await as(null));
    await cover.evaluate((n) => n.remove());
    return changed;
  };
  const onStone = await around();
  const untouched = await namesMissing(onStone.strip, 0);
  check("and that compiles no new shader", kneels.render.programs === compiled, `${compiled} at the title, ${kneels.render.programs} now`);
  // The gap between the two answers, and the ring above them, belong to the question.
  const gap = await run(() => {
    const [a, b] = [...document.querySelectorAll(".plea li")].map((n) => n.getBoundingClientRect());
    const ring = document.querySelector(".plea svg").getBoundingClientRect();
    return [[(a.right + b.left) / 2, a.top + a.height / 2], [ring.left + ring.width / 2, ring.top + ring.height / 2]];
  });
  for (const [x, y] of gap) {
    await page.mouse.click(x, y);
    await step(24);
  }
  const missed = await state();
  check("a click between the two answers is not an answer", missed.plea !== null, `${missed.enemies[0].state}`);
  /** Share of a strip of his robe, clear of the light in his chest, that is gold. */
  const goldOnHim = async () => {
    const { x, z } = (await state()).enemies[0];
    const [left, top] = await run(([x, z]) => {
      const at = window.__MEMORY_THIEF__.project(x, 0.85, z);
      return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
    }, [x, z]);
    const data = (await page.screenshot({ clip: { x: Math.round(left - 45), y: Math.round(top - 30), width: 90, height: 60 } })).toString("base64");
    return run(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] > 140 && px[i] - px[i + 2] > 60 && px[i + 1] - px[i + 2] > 36) n += 1;
      return n / (px.length / 4);
    }, data);
  };
  check(
    "at his last letter he asks for a name, and a mashed key is no answer",
    begging.enemies[0].state === "begging" && keys0.length === 2 && keys0[0].includes("Trao “Tên Sư Phụ”") && keys0[1].includes("Kết thúc") && wish.includes("xin ngươi một cái tên") && deaf.plea !== null && speaksUp === "plea-ally",
    `${keys0.join(" / ")}; ${speaksUp}`,
  );
  await page.keyboard.press("KeyE");
  await step(70);
  await page.waitForTimeout(80);
  const handed = await state();
  const onCard = await page.locator('.card[data-card="ten-su-phu"]').evaluate((n) => [n.dataset.given, n.querySelector(".decay").textContent, getComputedStyle(n).clipPath, n.dataset.burning ?? ""].join("|"));
  check(
    "E hands the name over: nothing burns, and the ronin no longer knows it",
    handed.enemies[0].state === "pupil" && handed.stage === "aftermath" && handed.purges === 0 && handed.deck.find((c) => c.id === "ten-su-phu").given && onCard === "true|Đã trao|none|" && handed.npc.speaker === "Người cầm đèn" && handed.npc.allegiance === "Ally" && handed.npc.line === null,
    `${handed.enemies[0].state}, ${onCard}, ${handed.npc.speaker}`,
  );
  await step(130);
  const burntAway = await namesMissing((await around()).strip, 0);
  await step(24);
  const rising = (await state()).boss;
  await step(34);
  await page.waitForTimeout(1000);
  const greeted = await state();
  const bar = await page.locator(".foe").getAttribute("aria-label");
  await shot("given");
  const gilt = await goldOnHim();
  // He stands, and his face is still in the picture.
  const upright = await run(({ x, z }) => window.__MEMORY_THIEF__.project(x, 2.75, z), greeted.enemies[0]);
  check("he stands up into the picture and not out of it", greeted.boss.camera === "plea" && Math.abs(upright.y) < 0.9 && Math.abs(upright.x) < 0.9, JSON.stringify(upright));
  // Half way up, his robe is half unfolded: he does not hang in the air over it.
  await step(60);
  const whole = (await state()).boss;
  const share = (rising.height - kneels.boss.height) / (whole.height - kneels.boss.height);
  check("he gets up no faster than his robe", rising.fold > 0.15 && rising.fold < 0.85 && Math.abs(share - (1 - rising.fold)) < 0.12, `${(share * 100).toFixed(0)}% up, ${((1 - rising.fold) * 100).toFixed(0)}% unfolded`);
  check("the master greets him, the bar writes his name, and the burns close with gold", greeted.npc.line === "given-ally" && bar.startsWith("Tuyết Hành, đã xóa 0") && greeted.pupil?.mended > 0.95 && gilt > 0.02, `${greeted.npc.line}, ${bar}, ${(gilt * 100).toFixed(1)}% gold`);
  check(
    "his robe lies on the stone, and the names of the others burn away from it",
    onStone.dark > 0.8 && untouched < 0.03 && burntAway > 0.1 && greeted.boss.burnt > 10.9 && greeted.boss.ring < 0.1 && greeted.boss.camera === "plea",
    `robe ${(onStone.dark * 100).toFixed(0)}%, names missing ${(untouched * 100).toFixed(1)}% -> ${(burntAway * 100).toFixed(1)}%, ${JSON.stringify(greeted.boss)}`,
  );
  const besideHim = [Math.hypot(greeted.master.at.x - greeted.enemies[0].x, greeted.master.at.z - greeted.enemies[0].z)];
  await leave();
  await step(240);
  const three = await state();
  await shot("ending-given");
  // The widest titles are the English ones.
  const ENGLISH = ["The Name Given Away", "Someone Remembers", "Remembered Self", "Fragmented Self"];
  for (const [width, height] of [[1280, 800], [1024, 768], [1366, 768], [1024, 690], [1440, 810]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    await step(40);
    const own = await page.locator(".ending h1").innerText();
    for (const title of [own, ...ENGLISH]) {
      await page.locator(".ending h1").evaluate((n, title) => (n.textContent = title), title);
      titles.push({ ...(await titleClear()), title: (await titleClear()).title, what: `${title} at ${width}x${height}` });
    }
    await page.locator(".ending h1").evaluate((n, title) => (n.textContent = title), own);
  }
  check(
    "three of them are in the last picture of Nhường Tên",
    three.summary.ending === "given" && (await page.locator(".ending h1").innerText()).toLowerCase() === "nhường tên" && three.pupil !== null && three.pupil.x > -0.15 && three.pupil.x < 0.9 && three.last.ronin && three.master.visible && three.master.x > 0 && three.master.x < 1,
    `${three.summary.ending}, ${JSON.stringify([three.pupil, three.master])}`,
  );
  check("on the last page the title does not lie on the board over the gate", titles.length === 27 && titles.every(({ title, board }) => title < board), titles.sort((a, b) => a.board - a.title - (b.board - b.title)).slice(0, 3).map(({ title, board, what }) => `${what}: ${title} of ${board}`).join(", "));
  // Wherever the ronin stands, the master finds a place beside both of them. On paper the gold stays gold.
  for (const [dx, dz] of [[1.7, -0.9], [0.9, -1.7], [1.9, 0], [-1.2, -1.5]]) {
    await beg();
    await run(
      ([dx, dz]) => {
        const m = window.__MEMORY_THIEF__;
        const { x, z } = m.snapshot().enemies[0];
        m.place(x + dx, z + dz, Math.PI);
        while (m.snapshot().plea < 1.6) m.advance(1);
        m.extract();
        m.step(400);
      },
      [dx, dz],
    );
    const { master, enemies } = await state();
    besideHim.push(Math.hypot(master.at.x - enemies[0].x, master.at.z - enemies[0].z));
  }
  check("the master never stands inside his other pupil", Math.min(...besideHim) > 1.5, besideHim.map((d) => d.toFixed(1)).join(" "));
  await beg();
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.forcePurge("World", "hoang-hon");
    while (m.snapshot().plea < 1.6) m.advance(1);
    m.extract();
    m.step(208);
  });
  await shot("given-paper");
  const onPaper = await goldOnHim();
  check("the gold in his seams stays gold on paper", onPaper > 0.006, `${(onPaper * 100).toFixed(1)}%`);

  // Two answers, and the words of both of them, in every window.
  const crowded = [];
  await beg();
  await until((s) => s.plea > 2.3, 400);
  for (const [width, height] of [[1440, 810], [1160, 800], [1000, 700], [900, 500], [700, 900], [480, 800]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    await step(1);
    await page.waitForTimeout(60);
    crowded.push(
      ...(await run(() => {
        const rect = (name) => document.querySelector(name)?.getBoundingClientRect();
        const answers = rect(".plea");
        if (answers.bottom > innerHeight || answers.left < 0 || answers.right > innerWidth) return [`${innerWidth}x${innerHeight} off the screen`];
        return [".dialogue", ".foe-hint", '.toast[data-voice="boss"]', ".status"].filter((name) => {
          const b = rect(name);
          return b && Math.min(answers.right, b.right) - Math.max(answers.left, b.left) > 1 && Math.min(answers.bottom, b.bottom) - Math.max(answers.top, b.top) > 1;
        }).map((name) => `${innerWidth}x${innerHeight} ${name}`);
      })),
    );
    // The open hand, and the prices.
    await page.keyboard.down("KeyF");
    await step(1);
    await page.waitForTimeout(60);
    crowded.push(
      ...(await run(() => {
        const answers = document.querySelector(".plea ul");
        const p = answers.getBoundingClientRect();
        if (!document.querySelector(".prices")) return [`${innerWidth}x${innerHeight} no prices`];
        // A wide window has room for both.
        if (getComputedStyle(answers).visibility !== "visible") return innerWidth > 1000 ? [`${innerWidth}x${innerHeight} no question`] : [];
        return [".prices", ".deck ol"].filter((name) => [...document.querySelectorAll(name)].some((n) => {
          const q = n.getBoundingClientRect();
          return getComputedStyle(n).visibility === "visible" && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1;
        })).map((name) => `${innerWidth}x${innerHeight} F ${name}`);
      })),
    );
    await page.keyboard.up("KeyF");
    await step(1);
  }
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.waitForTimeout(250);
  check("his question, the master's words and the two answers have room in narrow windows", crowded.length === 0, crowded.join("; "));

  // At the rim the lens stands where the lanterns are. Nothing of them hangs in the picture.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.boss();
    m.step(150);
    for (let i = 0; i < 420; i++) {
      m.rest();
      m.place(7, -3);
      m.advance(1);
    }
    m.rest();
    m.hurt(m.snapshot().enemies[0].hp - 20);
    for (let i = 0; i < 400 && m.snapshot().plea === null; i++) m.attack(), m.advance(1);
    // Until the sparks have settled.
    m.advance(200);
    m.step(1);
  });
  const stageView = async (metres) => {
    await run((metres) => (window.__MEMORY_THIEF__.clear(metres), window.__MEMORY_THIEF__.step(1)), metres);
    return (await page.screenshot({ clip: { x: 0, y: 180, width: 1440, height: 340 } })).toString("base64");
  };
  const asPlayed = await stageView(null);
  const inTheWay = await difference(asPlayed, await stageView(0));
  const byItself = await difference(await stageView(null), await stageView(null));
  check("no lantern stands between the lens and the two of them", (await state()).boss.camera === "plea" && inTheWay > 0.03 && byItself < 0.02, `${(inTheWay * 100).toFixed(1)}% of the picture without it, ${(byItself * 100).toFixed(1)}% by itself`);
  await run(() => window.__MEMORY_THIEF__.clear(null));

  const callsAfter = await freshRun();
  check("his ring does not stay behind in the next run", callsAfter === callsBefore, `${callsBefore} draw calls, then ${callsAfter}`);

  // Cut down while he asks, he goes without one.
  await beg();
  await until((s) => s.plea > 1.6 && s.player.state === "move", 300);
  // From the other side of the courtyard: a raised sword is an answer from anywhere.
  await run(() => window.__MEMORY_THIEF__.place(-5, 5, Math.PI));
  await page.keyboard.press("KeyJ");
  await until((s) => s.stage === "aftermath", 120);
  await step(40);
  await page.waitForTimeout(80);
  const without = await page.locator(".foe").getAttribute("aria-label");
  const farewell = await page.locator('.toast[data-voice="boss"]').innerText();
  check("whoever is cut down while he asks goes without a name", without.startsWith("Kẻ Nuốt Tên, đã xóa 9") && farewell.includes("Giữ lấy") && (await page.locator(".foe-hint").innerText()).includes("không có tên"), `${without}; ${farewell}`);

  // ---------------------------------------------------------------- the name he used to have
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.place(0.6, -1.2, Math.PI);
    m.boss();
    m.step(100);
    m.place(0.6, 3.4, Math.PI);
    m.rest();
    m.skill(3);
    m.step(30);
  });
  const called = await state();
  check("called: the boss stops for the master's name, and the master answers both", called.enemies[0].state === "stagger" && called.npc.line === "both-ally" && called.extract === null, `${called.enemies[0].state}, ${called.npc.line}`);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.hurt(1499);
    // On his knees he is left alone until he remembers by himself.
    for (let i = 0; i < 900 && m.snapshot().enemies[0].hp > 0; i++) {
      m.rest();
      if (m.snapshot().plea === null) m.attack();
      m.advance(1);
    }
    m.step(50);
  });
  const named = await page.locator(".foe").getAttribute("aria-label");
  const last = await page.locator('.toast[data-voice="boss"]').textContent();
  check("called: he dies under his real name", named?.startsWith("Tuyết Hành") === true && last?.includes("cả hai đứa") === true, `${named}; ${last}`);
  await shot("boss-named");
  await step(200);
  check("called: and then the bar goes", (await page.locator(".foe").count()) === 0);

  // ---------------------------------------------------------------- paused means paused
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(30);
    m.lethal();
  });
  await until((s) => s.phase === "purge", 120);
  await run(() => window.__MEMORY_THIEF__.confirmPurge("hoang-hon"));
  await step(20);
  await page.keyboard.press("Escape");
  const frozen0 = await state();
  await step(120);
  const frozen1 = await state();
  await page.keyboard.press("Escape");
  await step(30);
  const thawed = await state();
  check(
    "a burning card waits behind the pause menu",
    frozen0.phase === "paused" && frozen0.burn > 0 && frozen1.burn === frozen0.burn && frozen1.world.ink === frozen0.world.ink && (thawed.burn === null || thawed.burn > frozen0.burn),
    `${frozen0.burn?.toFixed(2)} -> ${frozen1.burn?.toFixed(2)} -> ${thawed.burn?.toFixed(2) ?? "burned"}`,
  );

  // ---------------------------------------------------------------- somebody on the moon
  const moonlit = async (...burned) => {
    await run((burned) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(70);
      for (const id of burned) m.forcePurge("World", id);
      m.step(burned.length ? 420 : 1);
    }, burned);
    const cover = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden!important}" });
    const png = (await page.screenshot()).toString("base64");
    await cover.evaluate((n) => n.remove());
    return run(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      const m = window.__MEMORY_THIEF__;
      // Places on the disc, -1..1. The sky is a dome of 90 m round the middle of the courtyard.
      const [mx, my, mz] = [0.5, 0.205, -1].map((v) => v / Math.hypot(0.5, 0.205, 1));
      const flat = Math.hypot(mx, mz);
      const [ax, az] = [-mz / flat, mx / flat];
      const place = (x, y) => {
        const k = 0.091;
        const d = [mx + ax * x * k - (mx * my) / flat * y * k, my + flat * y * k, mz + az * x * k - (mz * my) / flat * y * k];
        const at = m.project(d[0] * 90, d[1] * 90, d[2] * 90);
        return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
      };
      const tone = (x, y, r = 2) => {
        const [px, py] = place(x, y);
        const { data: p } = c.getImageData(Math.round(px - r), Math.round(py - r), r * 2 + 1, r * 2 + 1);
        let sum = 0;
        for (let i = 0; i < p.length; i += 4) sum += 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
        return sum / (p.length / 4);
      };
      return { man: tone(0.345, -0.21), beside: tone(0.62, -0.05), trunk: tone(-0.15, -0.1) };
    }, png);
  };
  const [sits, gone1] = [await moonlit(), await moonlit("ho-soi-trang")];
  await shot("moon-empty");
  check(
    "somebody sits on the moon, until the pond that mirrored him has burned",
    sits.man < sits.beside * 0.92 && gone1.man > gone1.beside * 0.96 && gone1.trunk < gone1.beside * 0.97 && sits.beside < 246,
    `man ${sits.man.toFixed(0)}, moon ${sits.beside.toFixed(0)}, trunk ${sits.trunk.toFixed(0)}; without the pond ${gone1.man.toFixed(0)}, ${gone1.beside.toFixed(0)}, ${gone1.trunk.toFixed(0)}`,
  );

  // ---------------------------------------------------------------- do not answer
  const callsMe = async (n, lost = false) => {
    await run((lost) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(30);
      if (lost) m.forcePurge("Bond", "ten-su-phu");
      m.begin();
      for (let i = 0; i < 3000 && !m.snapshot().called; i++) {
        const foe = m.snapshot().enemies.find((e) => e.kind === "grunt" && !["dead", "spawn"].includes(e.state));
        if (foe) m.hurt(5000);
        m.rest();
        m.place(0.6, 1.5, Math.PI);
        m.advance(1);
      }
    }, lost);
    if (n > 1) await until((s) => s.called?.calls === n, 600);
  };
  await callsMe(1);
  const zs = [(await state()).called.z];
  const spoken = [];
  const listenTo = async () => spoken.push(...(await page.locator(".toast[data-voice], .dialogue, .talk-prompt").allInnerTexts()));
  await step(30);
  await listenTo();
  const promptOnce = await page.locator(".talk-prompt.calling").count();
  await until((s) => s.called?.calls === 2, 300);
  await step(4);
  zs.push((await state()).called.z);
  await listenTo();
  const asks = await page.locator(".talk-prompt.calling").innerText();
  await page.keyboard.press("KeyE");
  await step(4);
  const tooSoon = await state();
  await until((s) => s.called?.calls === 3, 300);
  await step(50);
  await page.waitForTimeout(900);
  await shot("gate-voice");
  const eyes = await state();
  /** How bright it is where its mouth burns. */
  const mouth = await run(async (z) => {
    const at = window.__MEMORY_THIEF__.project(0, 2.3, z);
    return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
  }, eyes.called.z);
  const burningMouth = await run(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const c = canvas.getContext("2d");
    c.drawImage(image, 0, 0);
    const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 200 && px[i + 1] > 195 && px[i + 2] > 225) n += 1;
    return n;
  }, (await page.screenshot({ clip: { x: Math.round(mouth[0] - 30), y: Math.round(mouth[1] - 40), width: 60, height: 80 } })).toString("base64"));
  check(
    "something under the gate calls three times, and its mouth burns",
    promptOnce === 0 && asks.includes("Dạ, con đây") && tooSoon.stage === "wave" && eyes.called.calls === 3 && burningMouth > 20 && eyes.render.programs === compiled && zs[0] < zs[1] && zs[1] < eyes.called.z,
    `${asks}; ${burningMouth} bright pixels, ${JSON.stringify(eyes.called)}`,
  );
  await page.keyboard.press("KeyE");
  await step(130);
  await page.waitForTimeout(80);
  await listenTo();
  const answeredTo = await state();
  const warned = await page.locator(".foe-hint").innerText();
  check("whoever answers is told what it costs", answeredTo.stage === "boss" && answeredTo.npc.line === "answered" && answeredTo.called === null && warned.includes("Nó biết tên ngươi"), `${answeredTo.npc.line}, ${warned}`);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.hurt(5000);
    for (let i = 0; i < 900 && !m.snapshot().npc.line?.startsWith("down"); i++) m.advance(1);
    m.step(1);
  });
  const nameSaid = await page.locator(".dialogue").innerText();
  check("and his name is on the screen only when it is his again", spoken.length > 4 && !spoken.join().includes("Vãn") && nameSaid.includes("Vãn Quy"), nameSaid.replace(/\s+/g, " ").slice(0, 80));
  // Its words never lie on the board they are about, and on paper the mouth is seal red.
  const overBoard = [];
  // It turns red as the world turns to paper, and not from one picture to the next.
  const turned = [];
  let jump = 0;
  for (const world of [null, "hoang-hon"]) {
    await callsMe(1);
    if (world) await run((id) => window.__MEMORY_THIEF__.forcePurge("World", id), world);
    for (let i = 0, red = 0; i < 500 && (await state()).called.calls < 3; i++, red = turned.at(-1)) {
      await step(1);
      turned.push((await state()).called.red);
      jump = Math.max(jump, Math.abs(turned.at(-1) - red));
    }
    await step(50);
    await page.waitForTimeout(300);
    if (world) await shot("gate-voice-paper");
    overBoard.push(
      await run((z) => {
        const m = window.__MEMORY_THIEF__;
        const words = document.querySelector('.toast[data-voice="boss"]').getBoundingClientRect();
        const board = [[-1.75, 4.55], [1.75, 3.63]].map(([x, y]) => m.project(x, y, -13.1)).map((at) => [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight]);
        const at = m.project(0, 2.3, z);
        return { apart: words.bottom < board[0][1] || words.top > board[1][1], mouth: [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight] };
      }, (await state()).called.z),
    );
  }
  const [redX, redY] = overBoard[1].mouth;
  const redMouth = await run(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const c = canvas.getContext("2d");
    c.drawImage(image, 0, 0);
    const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 120 && px[i] - px[i + 1] > 60 && px[i] - px[i + 2] > 60) n += 1;
    return n;
  }, (await page.screenshot({ clip: { x: Math.round(redX - 30), y: Math.round(redY - 40), width: 60, height: 80 } })).toString("base64"));
  check("its words do not lie on the board, and on paper its mouth is seal red", overBoard.every(({ apart }) => apart) && redMouth > 60 && turned[0] === 0 && turned.at(-1) === 1 && jump < 0.25, `${overBoard.map(({ apart }) => apart).join()}, ${redMouth} red pixels, ${jump.toFixed(2)} at once`);
  // Before it calls, the player looks the other way. The lens brings him back to the gate.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.step(30);
    m.begin();
    for (let i = 0, quiet = 0; i < 4000 && quiet < 100; i++) {
      const { enemies } = m.snapshot();
      quiet = enemies.every((e) => e.state === "dead") ? quiet + 1 : 0;
      if (enemies.some((e) => !["dead", "spawn"].includes(e.state))) m.hurt(5000);
      m.rest();
      m.place(0.6, 1.5, Math.PI);
      m.advance(1);
    }
  });
  await page.keyboard.down("ArrowLeft");
  for (let i = 0; i < 100 && Math.cos((await state()).view.heading) < 0.8; i++) await step(1);
  await page.keyboard.up("ArrowLeft");
  const lookedAway = await state();
  await until((s) => s.called?.calls === 3, 500);
  await step(50);
  const turnedBack = await state();
  check("whoever looks away when it calls is turned to the gate", lookedAway.called === null && Math.cos(lookedAway.view.heading) > 0.7 && Math.cos(turnedBack.view.heading) < -0.5, `${Math.cos(lookedAway.view.heading).toFixed(2)} to ${Math.cos(turnedBack.view.heading).toFixed(2)}`);
  await until((s) => s.stage === "boss", 400);
  await until((s) => s.enemies[0].state === "stagger", 160);
  const looking = await state();
  check("whoever says nothing is not found at once", looking.enemies[0].state === "stagger" && looking.extract === null, looking.enemies[0].state);
  const cueFor = async (yes) => {
    await callsMe(2, true);
    await step(60);
    if (yes) await page.keyboard.press("KeyE");
    await until((s) => s.enemies[0]?.kind === "boss" && s.enemies[0].state !== "spawn", 400);
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.rest();
      m.place(0, -2.5);
      m.force("b_sweep");
    });
    let called = 0;
    for (let i = 0; i < 120 && !called; i++) {
      await step(1);
      called = await page.locator(".cue.parry-cue").count();
    }
    const s = await state();
    return { called, hints: s.npc.hints, allegiance: s.npc.allegiance, strikeIn: s.enemies[0]?.strikeIn, foes: s.enemies.map((e) => `${e.kind} ${e.state}`) };
  };
  const [told, silent] = [await cueFor(true), await cueFor(false)];
  check("whoever answered is warned before every blow, also without the master", told.hints === false && told.called === 1 && silent.called === 0, JSON.stringify([told, silent]));

  // ---------------------------------------------------------------- near is wet, far is water
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(30);
    for (const id of ["hoang-hon", "den-long", "ho-soi-trang"]) m.forcePurge("World", id);
    m.step(700);
  });
  await page.waitForTimeout(80);
  const tones = async (places) => {
    const cover = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden!important}" });
    const png = (await page.screenshot()).toString("base64");
    await cover.evaluate((n) => n.remove());
    return run(async ([data, places]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      const m = window.__MEMORY_THIEF__;
      return places.map(([x, y, z, w, h]) => {
        const at = m.project(x, y, z);
        const { data: px } = c.getImageData(Math.round(((at.x + 1) / 2) * innerWidth - w / 2), Math.round(((1 - at.y) / 2) * innerHeight - h / 2), w, h);
        const all = [];
        for (let i = 0; i < px.length; i += 4) all.push((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255);
        all.sort((a, b) => a - b);
        const mean = (from, to) => all.slice(from, to).reduce((sum, v) => sum + v, 0) / Math.max(1, to - from);
        return { mean: mean(0, all.length), dark: mean(0, Math.ceil(all.length / 10)), light: mean(Math.floor(all.length * 0.9), all.length) };
      });
    }, [png, places]);
  };
  const stands = (await state()).player.view;
  const [coat, post, roof] = await tones([[stands.x + 0.16, 0.55, stands.z, 10, 24], [-2.28, 2.2, -13.5, 8, 60], [0, 5.35, -13.4, 150, 46]]);
  await shot("ink-depth");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("overview");
    m.step(4);
  });
  // The lens is twenty metres away, and he is still the one who is near.
  const above = (await state()).player.view;
  const [faraway] = await tones([[above.x, 0.6, above.z, 8, 12]]);
  check(
    "on paper whoever is near is black, and the gate behind him is a wash with its foot in the mist",
    post.mean > coat.dark + 0.12 && coat.dark < 0.22 && faraway.dark < 0.3 && roof.light - roof.dark > 0.15,
    `coat ${coat.dark.toFixed(2)}, post ${post.mean.toFixed(2)}, roof ${roof.dark.toFixed(2)} to ${roof.light.toFixed(2)}`,
  );

  // ---------------------------------------------------------------- the evening in the water
  /** Mean saturation of the open water left of the gate, and of the sky over it. */
  const evening = async () => {
    const png = (await page.screenshot({ clip: { x: 150, y: 210, width: 130, height: 170 } })).toString("base64");
    return run(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      const mean = (y, height) => {
        const { data: px } = c.getImageData(0, y, canvas.width, height);
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) {
          const [hi, lo] = [Math.max(px[i], px[i + 1], px[i + 2]), Math.min(px[i], px[i + 1], px[i + 2])];
          sum += hi ? (hi - lo) / hi : 0;
        }
        return sum / (px.length / 4);
      };
      return { sky: mean(0, 60), water: mean(108, 40) };
    }, png);
  };
  const dusk = async (...ids) => {
    await run((ids) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(70);
      for (const id of ids) m.forcePurge("World", id);
      m.step(420);
    }, ids);
    await page.waitForTimeout(80);
    return { ...(await evening()), calls: (await state()).render.calls, line: (await state()).npc.line };
  };
  const [stillDusk, burnedSky, drained] = [await dusk(), await dusk("hoang-hon"), await dusk("hoang-hon", "ho-soi-trang")];
  await dusk("hoang-hon");
  await shot("water-remembers");
  check(
    "the sky has burned, and the pond still shows that evening",
    stillDusk.sky > 0.2 && burnedSky.sky < 0.12 && burnedSky.water > 0.25 && burnedSky.calls === stillDusk.calls && burnedSky.line === "water-keeps",
    `sky ${stillDusk.sky.toFixed(2)} -> ${burnedSky.sky.toFixed(2)}, water ${stillDusk.water.toFixed(2)} -> ${burnedSky.water.toFixed(2)}, ${stillDusk.calls} and ${burnedSky.calls} draw calls`,
  );
  const cracked = await dusk("hoang-hon", "den-long");
  check("a cracked pond keeps only pools of it", cracked.water < 0.18 && cracked.water < burnedSky.water * 0.6, `${burnedSky.water.toFixed(2)} -> ${cracked.water.toFixed(2)}`);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("overview");
    m.step(120);
  });
  const violet = await run(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const c = canvas.getContext("2d");
    c.drawImage(image, 0, 0);
    const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 2] - px[i + 1] > 30 && px[i + 2] > px[i]) n += 1;
    return n / (px.length / 4);
  }, (await page.screenshot({ clip: { x: 0, y: 230, width: 1440, height: 400 } })).toString("base64"));
  check("and the pools are there", violet > 0.03 && violet < 0.3, `${(violet * 100).toFixed(1)}% of the picture`);
  check("until the pond burns too", drained.water < 0.1, drained.water.toFixed(2));

  // ---------------------------------------------------------------- the way down
  const lane = async (...ids) => {
    await run((ids) => {
      const m = window.__MEMORY_THIEF__;
      m.setCamera("follow");
      m.restart();
      m.step(30);
      for (const id of ids) m.forcePurge("World", id);
      m.boss();
      m.step(150);
      m.place(3, 1, 0);
      m.rest();
      m.hurt(5000);
      for (let i = 0; i < 900 && !m.snapshot().way; i++) m.advance(1);
    }, ids);
    const opened = await state();
    const rows = async () => {
      const spots = await run(() => {
        const m = window.__MEMORY_THIEF__;
        const at = [];
        for (let pair = 0; pair < 9; pair++) for (const side of [-1, 1]) {
          const p = m.project(side * (1.35 + 0.1 * pair), -0.27, -15.2 - pair * 1.15);
          at.push([((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]);
        }
        return at;
      });
      const cover = await page.addStyleTag({ content: ".hud,.toast{visibility:hidden!important}" });
      const png = (await page.screenshot()).toString("base64");
      await cover.evaluate((n) => n.remove());
      return run(async ([data, spots]) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
        const c = canvas.getContext("2d");
        c.drawImage(image, 0, 0);
        return spots.filter(([x, y]) => {
          const { data: px } = c.getImageData(Math.round(x - 6), Math.round(y - 12), 12, 18);
          let n = 0;
          for (let i = 0; i < px.length; i += 4) if (px[i] > 235 && px[i] - px[i + 2] > 50) n += 1;
          return n > 8;
        }).length;
      }, [png, spots]);
    };
    // From the side, where nobody stands in the way.
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.place(-6.5, -2, Math.PI);
      m.step(2);
    });
    const before = await rows();
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      for (let i = 0; i < 400; i++) {
        m.place(-6.5, -2, Math.PI);
        m.advance(1);
      }
      m.step(1);
    });
    await page.waitForTimeout(80);
    return { opened, before, after: await rows(), now: await state(), objective: await page.locator(".status .objective").innerText() };
  };
  const lined = await lane();
  await shot("way-down");
  const facing = lined.now.master;
  check(
    "when it is over the master goes ahead to the gate with his lamp",
    lined.objective.replace(/\s+/g, " ") === "Theo đèn ra cổng" && Math.hypot(facing.at.x - 1.3, facing.at.z + 6.9) < 0.2 && facing.visible && facing.x > -0.6 && facing.x < 0.8 && lined.now.stage === "aftermath",
    `${lined.objective}, ${JSON.stringify(facing)}`,
  );
  check("and lanterns line the way down", lined.before <= 3 && lined.after >= 8 && lined.now.way.lined === 1 && lined.now.render.programs === compiled, `${lined.before} of 18 before, ${lined.after} after`);
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.place(0, -5, Math.PI);
    m.walk(0, -1, 45);
  });
  const lastWord = await state();
  const patience = await until((s) => s.phase === "ended", 300);
  check("whoever walks out through the gate has reached the end, after one more word", lastWord.npc.line === "way-ally" && patience > 60 && patience < 200 && (await state()).summary.survived, `${lastWord.npc.line}, ${patience} ticks later`);
  // He goes round whoever stands in his way.
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(30);
    m.boss();
    m.step(150);
    m.place(-2, 4, 0);
    m.rest();
    m.hurt(5000);
    for (let i = 0; i < 900 && !m.snapshot().way; i++) m.advance(1);
  });
  const walk = await run(() => {
    const m = window.__MEMORY_THIEF__;
    const from = m.snapshot().master.at;
    // On the straight line between him and the gate.
    const at = { x: from.x + (1.3 - from.x) * 0.45, z: from.z + (-6.9 - from.z) * 0.45 };
    let closest = Infinity;
    for (let i = 0; i < 700; i++) {
      m.place(at.x, at.z, 0);
      m.advance(1);
      if (i % 3 === 0) m.step(1);
      const { x, z } = m.snapshot().master.at;
      closest = Math.min(closest, Math.hypot(x - at.x, z - at.z));
    }
    const { x, z } = m.snapshot().master.at;
    return { closest, left: Math.hypot(x - 1.3, z + 6.9) };
  });
  check("the master goes round a ronin who stands in his way", walk.closest > 0.7 && walk.left < 0.3, JSON.stringify(walk));
  const dark = await lane("den-long");
  check("whoever burned the festival goes down in the dark", dark.after === 0 && dark.now.way.lined === 1, `${dark.after} lights`);

  // ---------------------------------------------------------------- the festival on the water
  const lights = async () => {
    // Open water on the left: the burning card covers the other side.
    const png = (await page.screenshot({ clip: { x: 60, y: 290, width: 275, height: 95 } })).toString("base64");
    return run(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const c = canvas.getContext("2d");
      c.drawImage(image, 0, 0);
      const { data: px } = c.getImageData(0, 0, canvas.width, canvas.height);
      let lit = 0;
      let top = 0;
      for (let i = 0; i < px.length; i += 4) {
        // Brighter than the evening in the water, which stays.
        if (px[i] <= 225 || px[i] - px[i + 2] <= 45) continue;
        lit += 1;
        top = Math.max(top, px[i]);
      }
      return { lit, top };
    }, png);
  };
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.step(70);
  });
  const festival = [await lights()];
  await run(() => window.__MEMORY_THIEF__.forcePurge("World", "den-long"));
  for (let i = 0; i < 11; i++) {
    await step(30);
    festival.push(await lights());
  }
  await step(60);
  festival.push(await lights());
  // Few lights left, and those as bright as ever. Lamps that only dim together never look like that.
  const [upAgain, ...going] = festival;
  const few = going.filter(({ lit, top }) => lit > 0 && lit < upAgain.lit * 0.35 && top > upAgain.top * 0.95).length;
  check("the lanterns on the water go out one by one", upAgain.lit > 100 && going.at(-1).lit < 8 && few >= 2, festival.map(({ lit, top }) => `${lit}/${top}`).join(" "));

  // ---------------------------------------------------------------- between two ticks
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.setCamera("follow");
    m.step(30);
    m.place(0, 3, Math.PI);
  });
  await page.keyboard.down("KeyD");
  await step(3);
  await run(() => window.__MEMORY_THIEF__.lethal());
  await until((s) => s.phase === "purge", 120);
  await run(() => window.__MEMORY_THIEF__.confirmPurge("ho-soi-trang"));
  const turning = [];
  for (let i = 0; i < 40; i++) {
    await step(1);
    turning.push((await state()).player.facing);
  }
  await page.keyboard.up("KeyD");
  // Slow motion runs five ticks a second here. The turn has to be drawn in every frame anyway.
  const drawn = new Set(turning.map((yaw) => yaw.toFixed(4))).size;
  check("a turn in slow motion is drawn in every frame", drawn >= 24, `${drawn} different facings in 40 frames`);

  // ---------------------------------------------------------------- what the ear gets, measured offline
  const { sounds, score } = await run(() => window.__MEMORY_THIEF__.measureSound());
  const heard = Object.entries(sounds);
  const starts = await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.advance(1);
    const before = window.__starts;
    m.attack();
    m.advance(12);
    return window.__starts - before;
  });
  check("a cut in the game makes a sound", starts > 0, `${starts} sources`);
  const wrong = heard.filter(([, s]) => !(s.peak > 0.03 && s.peak < 0.95 && s.rms > 0.004)).map(([name, s]) => `${name} ${s.peak.toFixed(3)}`);
  check("every sound is there and none clips", heard.length >= 29 && wrong.length === 0, wrong.join(", ") || `${heard.length} sounds`);
  const tonesAt = await run(async () => {
    const { measureTone } = window.__MEMORY_THIEF__;
    return { ta: await measureTone("ta", "master"), hanh: await measureTone("hành", "master"), tuyet: await measureTone("tuyết", "master"), eater: await measureTone("tuyết", "boss") };
  });
  check(
    "the master speaks in tonesAt, and the Name Eater has none",
    Math.abs(tonesAt.ta - 1) < 0.02 && tonesAt.hanh < 0.92 && tonesAt.tuyet > 1.15 && Math.abs(tonesAt.eater - 1) < 0.02,
    Object.entries(tonesAt).map(([word, ratio]) => `${word} ${ratio.toFixed(3)}`).join("  "),
  );
  check("a parry is louder than a cut in the air, and rings", sounds.parry.rms > sounds.swing.rms * 2 && sounds.parry.bright > sounds.hit.bright * 3);
  check("a world without memories is a quieter piece, and a fight a louder one", score.empty.rms < score.whole.rms * 0.8 && score.fight.rms > score.whole.rms * 1.2, `${score.empty.rms.toFixed(3)} < ${score.whole.rms.toFixed(3)} < ${score.fight.rms.toFixed(3)}`);
  await page.keyboard.press("KeyM");
  const off = await run(() => localStorage.getItem("memory-thief:muted"));
  const label = await page.locator(".topbar button", { hasText: "tiếng" }).innerText();
  await page.keyboard.press("KeyM");
  check("M mutes, says so and remembers it", off === "1" && label.includes("Bật tiếng") && (await run(() => localStorage.getItem("memory-thief:muted"))) === "0", label);

  // ---------------------------------------------------------------- the last picture
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.restart();
    m.setCamera("follow");
    m.boss();
    m.step(120);
    // The lens needs time to come round behind him and look south.
    for (let i = 0; i < 300; i++) {
      m.rest();
      m.place(0.3, -7.6);
      m.advance(1);
    }
    m.hurt(5000);
    m.step(300);
  });
  await until((s) => s.way !== null, 1200);
  await page.keyboard.down("KeyA");
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    for (let i = 0; i < 600 && m.snapshot().phase !== "ended"; i++) {
      m.place(0, -8.1);
      m.advance(1);
    }
  });
  await step(1);
  // The fight faced south and the last picture faces north: it has to be there at once.
  const cut = (await state()).player.frame;
  check("the last picture is a cut, with the ronin on the right third", cut.x > 0.1 && cut.x < 0.6 && Math.abs(cut.y) < 0.8, `${cut.x.toFixed(2)}, ${cut.y.toFixed(2)}`);
  await step(30);
  const later = (await state()).player.frame;
  check("the last picture does not glide into place", Math.hypot(cut.x - later.x, cut.y - later.y) < 0.01, `${later.x.toFixed(2)}, ${later.y.toFixed(2)}`);
  await step(170);
  const clip = { x: 860, y: 280, width: 330, height: 460 };
  const twice = [];
  for (let i = 0; i < 2; i++) {
    twice.push((await page.screenshot({ clip })).toString("base64"));
    await step(9);
  }
  const moved = await difference(...twice);
  await page.keyboard.up("KeyA");
  check("nobody runs on the spot in the last picture", moved < 0.15, `${(moved * 100).toFixed(1)}% of the pixels changed`);

  // ---------------------------------------------------------------- whole runs, both named endings
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.setCamera("follow");
    m.restart();
    m.begin();
  });
  const won = await playToEnding(["nhat-thiem", "nguyet-luan", "manh-thich-hon", "manh-van-danh", "manh-thon-danh", "ho-soi-trang", "den-long", "hoang-hon"]);
  await step(240);
  await shot("ending-remembered");
  const stood = (await state()).player.view;
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await step(30);
  const after = await state();
  check("the ending waits: Space does not skip it", after.phase === "ended" && after.player.view.x === stood.x && after.player.view.z === stood.z);
  check("a run ends in Remembered Self when the Bonds are kept", won.summary.ending === "remembered" && won.summary.survived, `${won.summary.time.toFixed(0)} s, ${won.purges} purges`);

  await page.getByRole("button", { name: "Chơi lại" }).click();
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    for (const id of ["hoang-hon", "ho-soi-trang", "den-long"]) m.forcePurge("World", id);
    for (const id of ["loi-the", "ten-su-phu"]) m.forcePurge("Bond", id);
    m.begin();
  });
  const empty = await playToEnding([]);
  await step(200);
  await shot("ending-no-self");
  check("burning every World and Bond memory ends in No-Self", empty.summary.ending === "no-self", `mentor ${empty.summary.mentor}, defeated ${empty.summary.mentorDefeated}`);

  // ---------------------------------------------------------------- the last page tells the truth
  /** Ends a run in which the named cards burned. The master joins and falls when a Bond went. */
  const endWith = async (burned, survive = true) => {
    await run(
      ([cards, wins]) => {
        const m = window.__MEMORY_THIEF__;
        m.setCamera("follow");
        m.restart();
        m.step(20);
        m.boss();
        m.step(120);
        for (const [domain, id] of cards) m.forcePurge(domain, id);
        m.step(200);
        if (wins) m.hurt(5000);
        for (let i = 0; i < 4000 && m.snapshot().phase !== "ended"; i++) {
          const master = m.snapshot().enemies.find((e) => e.kind === "mentor" && e.hp > 0);
          if (wins && master) m.hurt(5000);
          if (wins) m.rest();
          else if (m.snapshot().phase === "playing" && i % 60 === 0) m.lethal();
          m.advance(1);
        }
      },
      [burned, survive],
    );
    await step(60);
    return state();
  };
  const EVERYTHING = [["World", "hoang-hon"], ["World", "ho-soi-trang"], ["World", "den-long"], ["Bond", "ten-su-phu"], ["Bond", "loi-the"], ["Combat", "nhat-thiem"], ["Combat", "nguyet-luan"]];
  const nobody0 = await endWith(EVERYTHING);
  await step(200);
  const half = (await state()).last;
  await step(240);
  const nobody1 = await state();
  await shot("ending-sword");
  check(
    "in No-Self only a sword is left",
    nobody0.summary.ending === "no-self" && nobody0.last.ronin && nobody0.last.sword === null && !nobody1.last.ronin && nobody1.last.sword === "katana" && nobody1.last.lamp === null && half.ronin && half.erode > 0.15 && half.erode < 0.95,
    `${JSON.stringify(nobody0.last)} -> ${half.erode.toFixed(2)} -> ${JSON.stringify(nobody1.last)}`,
  );
  const fell = await endWith(EVERYTHING, false);
  await step(440);
  check("whoever fell still stands there with a sword he does not know", fell.summary.ending === "no-self" && !fell.summary.survived && (await state()).last.ronin && (await state()).last.sword === null, JSON.stringify((await state()).last));
  const widow = await endWith([["Bond", "loi-the"]]);
  await step(120);
  await shot("ending-lamp");
  const lamp = (await state()).last.lamp;
  // A nearly square window: the text names the lamp, so it has to be in the picture there too.
  await page.setViewportSize({ width: 1280, height: 1024 });
  await page.waitForTimeout(400);
  await step(120);
  const square = (await state()).last.lamp;
  await shot("ending-lamp-square");
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.waitForTimeout(400);
  await step(4);
  check("a lamp still burns where the master fell", widow.summary.mentorDefeated && lamp !== null && lamp.light > 1 && Math.abs(lamp.x) < 0.95 && Math.abs(lamp.y) < 0.95 && Math.abs(square.x) < 0.95, `${JSON.stringify(lamp)}, square ${square.x.toFixed(2)}`);
  await run(() => window.__MEMORY_THIEF__.restart());
  await step(5);
  const fresh = (await state()).last;
  check("and a new run knows nothing of it", fresh.ronin && fresh.sword === null && fresh.lamp === null);
  // The title of the next check belongs to somebody who burned everything.
  await endWith(EVERYTHING);

  await page.reload();
  await page.locator(".seen").waitFor();
  check("the title remembers the endings already seen", (await page.locator(".seen li[data-seen]").count()) === 6, await page.locator(".seen h2").innerText());

  const blank = await shot("title-blank", { x: 0.55, y: 0, width: 0.4, height: 0.35 });
  const bare = (await state()).plaque;
  check("after No-Self the title is a blank page, and so is the board over the gate", blank.saturation < 0.12 && bare === "", `saturation ${blank.saturation.toFixed(2)}, “${bare}”`);

  // ---------------------------------------------------------------- the GPU goes away
  await page.getByRole("button", { name: "Bước vào sân" }).click();
  await page.waitForFunction(() => window.__MEMORY_THIEF__.snapshot().world.ink < 0.01, null, { timeout: 15000 });
  const welcome = await state();
  await page.waitForFunction(() => window.__MEMORY_THIEF__.snapshot().plaque === "THANHVÂN", null, { timeout: 5000 }).catch(() => {});
  const written = (await state()).plaque;
  check("and colour, the name and a word about it come back with the first step", welcome.npc.line === "start-no-self" && written === "THANHVÂN", `${welcome.npc.line}, ${written}`);
  await page.waitForTimeout(300);
  await run(() => {
    const canvas = document.querySelector("canvas.stage");
    window.__loss = canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
    window.__loss.loseContext();
  });
  await page.waitForTimeout(300);
  check("a lost GPU pauses the fight", (await state()).phase === "paused");
  await run(() => window.__loss.restoreContext());
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const returned = await shot("gpu-returned");
  check("and the picture comes back", (await state()).phase === "playing" && returned.light > 0.2 && returned.saturation > 0.12, `light ${returned.light.toFixed(2)}`);

  const blind = await page.context().browser().newPage();
  await blind.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
    };
  });
  await blind.goto(page.url());
  await blind.waitForTimeout(500);
  check("without WebGL there is an explanation, not a blank page", (await blind.locator("[role=alert]").innerText()).includes("WebGL"));
  await blind.close();
  // A fresh page: freeing handles of a context that was lost only makes the browser grumble.
  // Three soldiers have come in this browser. The next is somebody else.
  await run(() => localStorage.setItem("memory-thief:faces", "3"));
  await page.reload();
  await page.getByRole("button", { name: "Bước vào sân" }).click();
  await run(() => {
    const m = window.__MEMORY_THIEF__;
    m.hold();
    m.step(30);
    m.begin();
    m.step(90);
  });
  await parryNow("g_lunge");
  await page.keyboard.press("KeyE");
  await step(2);
  await page.waitForTimeout(80);
  const nextOne = await page.locator(".toast[data-voice]").innerText();
  const come = await run(() => localStorage.getItem("memory-thief:faces"));
  check("on the next visit other soldiers come", nextOne.includes("Ta đi lính thay anh") && come === "4", `${nextOne}, ${come}`);

  // ---------------------------------------------------------------- resources
  const counts = [];
  for (let i = 0; i < 4; i++) {
    await run(() => {
      const m = window.__MEMORY_THIEF__;
      m.restart();
      m.begin();
      m.step(200);
      m.boss();
      m.step(260);
    });
    const { render } = await state();
    counts.push(`${render.geometries}/${render.textures}/${render.tracked}`);
  }
  check("restarting does not leak geometries, textures or materials", new Set(counts.slice(1)).size === 1, counts.join("  "));
  const afterwards = await run(() => window.__MEMORY_THIEF__.teardown());
  check("teardown frees every tracked resource", afterwards.geometries === 0 && afterwards.textures === 0 && afterwards.tracked === 0, JSON.stringify(afterwards));

  // ---------------------------------------------------------------- 200 % zoom and low windows
  for (const [width, height] of [[720, 405], [1280, 600], [390, 780]]) {
    const small = await openGame({ width, height });
    const on = (fn) => small.page.evaluate(fn);
    // Tops of headings that scrolling could never reach, and pairs of boxes that lie on each other.
    const hidden = () => on(() => [...document.querySelectorAll(".screen h1")].filter((h) => h.getBoundingClientRect().top < -1).length);
    const clash = (...pairs) =>
      small.page.evaluate((list) => {
        const box = (q) => document.querySelector(q)?.getBoundingClientRect();
        return list
          .filter(([a, b]) => {
            const [p, q] = [box(a), box(b)];
            return p && q && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1;
          })
          .map((pair) => pair.join(" on "));
      }, pairs);
    const faults = [];
    if (await hidden()) faults.push("title cut off");
    await on(() => {
      const m = window.__MEMORY_THIEF__;
      m.start();
      m.hold();
      m.restart();
      m.step(30);
      m.place(0.6, -1.2, Math.PI);
      m.boss();
      m.step(150);
      m.hurt(760);
      m.force("b_sweep");
      for (let i = 0; i < 200 && !m.snapshot().swallowed.length; i++) m.advance(1);
      m.rest();
      m.step(30);
      m.force("b_slam");
      for (let i = 0; i < 200 && (m.snapshot().enemies[0].strikeIn ?? 1) > 0.13; i++) m.advance(1);
      m.step(1);
    });
    await small.page.waitForTimeout(150);
    faults.push(...(await clash([".parry-cue", ".foe"], [".parry-cue", ".toast"], [".parry-cue", ".deck ol"], [".toast", ".foe-name"], [".toast", ".foe-hint"], [".topbar", ".foe-name .word:last-child"], [".topbar", ".foe-hint"], [".status", ".foe-hint"])));
    if ((await on(() => [...document.querySelectorAll(".deck .card > kbd")].filter((k) => k.getClientRects().length).length)) < 5) faults.push("skill keys missing");
    await on(() => {
      const m = window.__MEMORY_THIEF__;
      m.parry();
      for (let i = 0; i < 30 && !m.snapshot().extract; i++) m.advance(1);
      m.step(1);
    });
    await small.page.waitForTimeout(150);
    faults.push(...(await clash([".extract", ".foe"], [".extract", ".toast"], [".extract", ".deck ol"], [".extract p", ".deck-side"])));
    await small.page.keyboard.down("KeyF");
    await on(() => window.__MEMORY_THIEF__.step(2));
    await small.page.waitForTimeout(80);
    if (await on(() => { const p = document.querySelector(".prices"); return !p || p.scrollHeight > p.clientHeight + 1 || p.getBoundingClientRect().top < 0; })) faults.push("prices cut off");
    await small.page.keyboard.up("KeyF");
    await small.page.keyboard.press("Escape");
    await small.page.waitForTimeout(150);
    if (await hidden()) faults.push("pause cut off");
    problems.push(...small.problems);
    await small.close();
    check(`everything has its place at ${width} x ${height}`, faults.length === 0, faults.join(", "));
  }

  // ---------------------------------------------------------------- a dense screen
  const dense = await openGame({ width: 640, height: 360, scale: 3 });
  const pixels = await dense.page.evaluate(() => document.querySelector("canvas.stage").width);
  problems.push(...dense.problems);
  await dense.close();
  check("pixel ratio is capped at 2", pixels === 1280, `${pixels} pixels across 640`);
} catch (error) {
  check("the script ran to the end", false, error.stack);
} finally {
  await game.close();
}

check("no console errors, page errors or failed requests", problems.length === 0, problems.slice(0, 5).join(" | "));
const failed = results.filter((r) => !r.ok);
writeFileSync(join(out, "report.json"), `${JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results, problems }, null, 2)}\n`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: artifacts/verify`);
process.exit(failed.length ? 1 : 0);
