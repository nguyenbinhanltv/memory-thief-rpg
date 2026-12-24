// Pictures and a short film of the built game, for the README and the website.
//   pnpm build && node scripts/pictures.mjs [folder] [intact] [burned] [combat] [choose] [stranger] [film]
// The clock is held from the first line, so every run of this script draws the same pictures. ffmpeg makes the film.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { openGame, root } from "./browser.mjs";

const [folder = join(root, "artifacts/pictures"), ...only] = process.argv.slice(2);
const out = resolve(folder);
mkdirSync(out, { recursive: true });
const wanted = (name) => only.length === 0 || only.includes(name);

/** Runs before the game: hold the clock as soon as there is one, and add the helpers of the scenes. */
function prepare() {
  let hooks;
  Object.defineProperty(window, "__MEMORY_THIEF__", {
    configurable: true,
    get: () => hooks,
    set(api) {
      api.hold();
      hooks = api;
    },
  });
  /** Moves the clock until `test` holds. `act` may press something before each tick. */
  window.until = (test, act = () => {}, limit = 1200) => {
    for (let i = 0; i < limit; i++) {
      const now = hooks.snapshot();
      if (test(now)) return now;
      act(now);
      hooks.advance(1);
    }
    throw new Error(`The scene never came: ${test}`);
  };
  window.press = (selector) => {
    const node = document.querySelector(selector);
    node.focus();
    node.click();
  };
  /** The boss is there, the world is whole, both stand in the middle of the courtyard. */
  window.duel = () => {
    hooks.start();
    hooks.advance(260);
    hooks.place(0.4, 1.2, Math.PI);
    hooks.boss();
    hooks.advance(150);
  };
}

const game = await openGame({ width: 1920, height: 1080, lang: "en", init: prepare });
const { page, problems } = game;
const run = (fn, arg) => page.evaluate(fn, arg);

/** CSS moves on real time. Take every transition and animation over, and move it by hand. */
const move = (ms) =>
  run(async (time) => {
    await new Promise((done) => setTimeout(done));
    for (const motion of document.getAnimations()) {
      if (motion.playState === "finished") continue;
      if (motion.playState !== "paused") {
        motion.pause();
        motion.currentTime = 0;
      } else motion.currentTime += time;
      if (motion.currentTime >= motion.effect.getComputedTiming().endTime) motion.finish();
    }
  }, ms);

const fresh = async () => {
  await page.reload();
  await page.waitForFunction(() => window.__MEMORY_THIEF__?.snapshot().phase === "title", null, { timeout: 60_000, polling: 100 });
};

async function picture(name, scene, arg) {
  if (!wanted(name)) return null;
  await fresh();
  await run(scene, arg);
  await run(() => window.__MEMORY_THIEF__.step(0));
  await page.waitForTimeout(3200); // the toast and the letters of the boss come and go in CSS
  await page.screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 88 });
  console.log(`${name}.jpg`);
  return run(() => window.__MEMORY_THIEF__.snapshot());
}

/** One moment of the duel, with or without the dusk. The ronin parries, so no wound darkens the edges. */
const cut = (burned) => {
  const m = window.__MEMORY_THIEF__;
  window.duel();
  if (burned) m.forcePurge("World", "hoang-hon");
  let last = null;
  const fight = ({ enemies: [boss], player, tick }) => {
    if (boss.strikeIn !== null && boss.strikeIn < 0.13 && last !== boss.move) m.parry();
    else if (!boss.strikeIn && player.state === "move" && tick % 5 === 0) m.attack();
    last = boss.strikeIn !== null && boss.strikeIn < 0.13 ? boss.move : null;
  };
  window.until((s) => s.enemies[0].state === "stagger", fight);
  window.until((s) => s.enemies[0].state !== "stagger", fight);
  window.until((s) => s.enemies[0].move !== null && s.enemies[0].strikeIn < 0.56, fight);
  m.attack();
  m.advance(13);
};

/** The parry, and the ring that closes while the move can still be stolen. */
const parry = () => {
  const m = window.__MEMORY_THIEF__;
  window.duel();
  window.until((s) => s.enemies[0].strikeIn !== null && s.enemies[0].strikeIn < 0.13);
  m.parry();
  window.until((s) => s.extract !== null);
  m.advance(9);
};

/** The boss lands a real killing blow, and the dialog asks for a memory. */
const choose = async () => {
  window.duel();
  window.until((s) => s.phase === "purge", undefined, 3000);
  await new Promise((drawn) => setTimeout(drawn, 100));
  window.press('dialog.purge input[value="hoang-hon"]');
};

/** His name was the price: the master no longer knows the ronin, and stands with the boss. */
const stranger = () => {
  const m = window.__MEMORY_THIEF__;
  m.start();
  m.advance(30);
  m.forcePurge("Bond", "ten-su-phu");
  window.until((s) => s.npc.allegiance === "Hostile");
  m.boss();
  m.place(-1.6, 1.4);
  m.advance(75);
};

/**
 * The film: a fight, a parry, a stolen move, a killing blow, the choice, and the colour leaving the world.
 * Off camera the ronin has already taken two blows. `direct` is called before each tick of the film.
 */
const rehearse = () => {
  const m = window.__MEMORY_THIEF__;
  window.duel();
  window.until((s) => s.player.composure < 40);
  window.until((s) => s.enemies[0].strikeIn !== null && s.enemies[0].strikeIn < 0.13);
  m.parry();
  window.until((s) => s.enemies[0].state === "stagger");
  window.until((s) => s.enemies[0].state !== "stagger");
  m.advance(20);
  let asked = null;
  let parried = false;
  window.direct = (tick) => {
    const s = m.snapshot();
    const [boss] = s.enemies;
    if (s.phase === "purge") {
      asked ??= tick;
      if (tick === asked + 44) window.press('dialog.purge input[value="hoang-hon"]');
      if (tick === asked + 118) window.press("dialog.purge button[type=submit]");
      return;
    }
    if (tick === 34) m.force("b_slam");
    if (!parried && boss.strikeIn !== null && boss.strikeIn < 0.12) {
      m.parry();
      parried = true;
    }
    if (s.extract && s.extract.left < 0.75) m.extract();
    if (tick === 188) m.force("b_devour");
    const calm = tick < 40 || (tick > 142 && tick < 215) || asked !== null;
    if (calm && s.player.state === "move" && tick % 6 === 0) m.attack();
  };
};

async function film(seconds) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await fresh();
  await run(rehearse);
  for (let i = 0; i < 200; i++) await move(50); // whatever CSS still has to say about the time before
  const file = join(out, "play.mp4");
  const colour = "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p";
  const tags = ["-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  const encode = ["-vf", colour, ...tags, "-c:v", "libx264", "-preset", "veryslow", "-crf", "28", "-movflags", "+faststart", "-an"];
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", "30", "-i", "-", ...encode, file], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((ok, failed) => ffmpeg.on("exit", (code) => (code === 0 ? ok() : failed(new Error(`ffmpeg ${code}`)))));
  let phase = "";
  for (let frame = 0; frame < seconds * 30; frame++) {
    const now = await run((first) => {
      for (const tick of [first, first + 1]) {
        window.direct(tick);
        window.__MEMORY_THIEF__.step(1);
      }
      const s = window.__MEMORY_THIEF__.snapshot();
      return `${s.phase} ${s.player.state} ${s.player.composure.toFixed(0)} ${s.enemies[0].state} ${s.enemies[0].move}`;
    }, frame * 2);
    if (now !== phase) console.log(`  ${(frame / 30).toFixed(2)} s  ${(phase = now)}`);
    await move(1000 / 30);
    ffmpeg.stdin.write(await page.screenshot({ type: "jpeg", quality: 95 }));
  }
  ffmpeg.stdin.end();
  await done;
  console.log("play.mp4");
}

try {
  const intact = await picture("intact", cut, false);
  const burned = await picture("burned", cut, true);
  if (intact && burned) {
    const moment = (s) => JSON.stringify([s.tick, s.player, s.enemies, s.view]);
    if (moment(intact) !== moment(burned)) throw new Error("intact and burned are not the same moment");
  }
  await picture("combat", parry);
  await picture("choose", choose);
  await picture("stranger", stranger);
  if (wanted("film")) await film(10.4);
} finally {
  await game.close();
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
