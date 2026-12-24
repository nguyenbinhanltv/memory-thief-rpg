import { describe, expect, it, vi } from "vitest";
import { BLAZE, INNER_FIRE } from "../src/game/combat/CombatSystem";
import { EXTRACT_WINDOW, SPAWN_TIME } from "../src/game/combat/EnemyAI";
import { angleDelta, ASH, ENEMIES, inShape, LIGHTS, PARRY_LEAD, PLEA, RECITE, STOLEN_CARDS } from "../src/game/combat/moves";
import { CameraRig } from "../src/game/engine/CameraRig";
import { Emitter } from "../src/game/engine/Emitter";
import { CALL_DEAF, CALLS, EULOGY, FAREWELL, WAY } from "../src/game/engine/Encounter";
import { FIXED_STEP, GameLoop } from "../src/game/engine/GameLoop";
import { bossSays } from "../src/game/narrative/bossVoice";
import { previewBurn } from "../src/game/narrative/consequences";
import type { RunSummary } from "../src/game/narrative/endings";
import { decideEnding, endingText, exportRun } from "../src/game/narrative/endings";
import { carriedWords, lastWords, wholeWords } from "../src/game/narrative/lastWords";
import { recall } from "../src/game/narrative/recall";
import { deathTime, dissolve } from "../src/game/world/dissolve";
import { createRun, play } from "./helpers";

const still = { x: 0, z: 0 };

/** Player and one enemy face to face, past the spawn animation. */
function duel(kind: "grunt" | "boss" | "mentor") {
  const run = createRun();
  const enemy = run.combat.spawn(kind, { x: 0, z: run.combat.player.pos.z - 2.2 });
  enemy.state = "approach";
  return { ...run, enemy };
}

function until(run: ReturnType<typeof duel>, done: () => boolean, limit = 6) {
  for (let t = 0; t < limit && !done(); t += FIXED_STEP) run.combat.update(FIXED_STEP, still);
  expect(done()).toBe(true);
}

describe("Shapes", () => {
  it("covers arcs, lanes and offset circles", () => {
    const at = { x: 0, z: 0 };
    expect(inShape(at, 0, { kind: "arc", radius: 2, angle: 90 }, { x: 0, z: 1.8 }, 0.1)).toBe(true);
    expect(inShape(at, 0, { kind: "arc", radius: 2, angle: 90 }, { x: 0, z: -1.8 }, 0.1)).toBe(false);
    expect(inShape(at, Math.PI / 2, { kind: "lane", length: 4, width: 1 }, { x: 3.5, z: 0.2 }, 0.1)).toBe(true);
    expect(inShape(at, 0, { kind: "lane", length: 4, width: 1 }, { x: 1.4, z: 2 }, 0.1)).toBe(false);
    expect(inShape(at, 0, { kind: "circle", radius: 1, forward: 3 }, { x: 0, z: 3.9 }, 0.1)).toBe(true);
  });
});

describe("Parry-Extract", () => {
  it("steals the parried move, and the enemy never uses it again", () => {
    const run = duel("grunt");
    const { combat, enemy, memory } = run;
    enemy.force("g_lunge");
    until(run, () => (enemy.strikeIn ?? 1) < 0.12);
    combat.player.press("parry");
    until(run, () => enemy.state === "stagger");
    expect(combat.extractState?.left).toBeCloseTo(EXTRACT_WINDOW, 1);
    expect(combat.composure).toBe(100);
    expect(combat.tryExtract()).toBe(true);
    expect(memory.find("manh-thich-hon")).toMatchObject({ origin: "stolen", domain: "Combat" });
    expect(combat.player.blade.id).toBe("cleaver");
    expect(enemy.availableMoves()).toEqual(["g_chop"]);
    expect(combat.tryExtract()).toBe(false);
  });

  it("closes the window after 1.2 seconds", () => {
    const run = duel("grunt");
    const { combat, enemy } = run;
    enemy.force("g_chop");
    until(run, () => (enemy.strikeIn ?? 1) < 0.12);
    combat.player.press("parry");
    until(run, () => combat.extractState !== null);
    for (let t = 0; t < EXTRACT_WINDOW + 0.05; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    expect(combat.extractState).toBeNull();
    expect(combat.tryExtract()).toBe(false);
  });

  it("lets both boss signatures be stolen and leaves it only the basic chain", () => {
    const { combat, enemy, memory } = duel("boss");
    for (const move of ["b_slam", "b_devour"] as const) {
      enemy.force(move);
      enemy.parried();
      combat.extractState = { enemy, left: 1 };
      expect(combat.tryExtract()).toBe(true);
    }
    expect(enemy.availableMoves()).toEqual(["b_sweep"]);
    expect(enemy.fragments()).toEqual([]);
    expect(memory.state.log.filter((e) => e.kind === "stolen")).toHaveLength(2);
    expect(combat.player.blade.id).toBe("spirit");
  });

  it("gives the same warning when Tà Dương slows the enemy", () => {
    for (const slowed of [0, 5]) {
      const run = duel("grunt");
      const { combat, enemy } = run;
      combat.slowed = slowed;
      enemy.force("g_chop");
      until(run, () => (enemy.strikeIn ?? 1) < 0.2);
      combat.player.press("parry");
      until(run, () => enemy.state !== "windup" && enemy.state !== "active");
      expect(enemy.state).toBe("stagger");
      expect(combat.composure).toBe(100);
    }
  });

  it("keeps the window open when the player throws the enemy around", () => {
    const { combat, enemy, memory } = duel("boss");
    memory.steal(STOLEN_CARDS.thon_danh!);
    enemy.force("b_slam");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    expect(combat.useSlot(4)).toBe(true);
    for (let t = 0; t < 0.35; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    expect(enemy.state).toBe("stagger");
    expect(combat.tryExtract()).toBe(true);
    expect(enemy.availableMoves()).not.toContain("b_slam");
  });

  it("misses when the parry is early", () => {
    const run = duel("grunt");
    const { combat, enemy } = run;
    enemy.force("g_chop");
    combat.player.press("parry");
    until(run, () => enemy.state === "recover");
    expect(combat.composure).toBeLessThan(100);
  });
});

describe("Stealing yourself back", () => {
  function hostileMentor() {
    const run = duel("mentor");
    run.memory.purge("ten-su-phu");
    run.npc.update(99);
    expect(run.npc.state.allegiance).toBe("Hostile");
    const open = () => {
      run.enemy.force("m_staff");
      run.enemy.parried();
      run.combat.extractState = { enemy: run.enemy, left: 1 };
      return run.combat.tryExtract();
    };
    return { ...run, open };
  }

  it("is closed while the Mentor is strong", () => {
    const { open, memory, npc } = hostileMentor();
    expect(open()).toBe(false);
    expect(memory.bondStrength("name")).toBe(0);
    expect(npc.state.hollow).toBe(false);
  });

  it("returns the Bond cracked, ends his fight and empties him for good", () => {
    const { open, memory, npc, combat, enemy } = hostileMentor();
    enemy.hp = enemy.def.hp * 0.4;
    expect(open()).toBe(true);
    expect(memory.find("ten-su-phu")).toMatchObject({ decay: "Fractured", origin: "stolen" });
    expect(memory.state.log.at(-1)).toMatchObject({ kind: "stolen", cardId: "ten-su-phu" });
    expect(enemy.alive).toBe(false);
    expect(combat.target).toBeNull();
    expect(npc.state).toMatchObject({ allegiance: "Stranger", hollow: true, engaged: false, turning: null, buff: null });
    // Nothing is left in him to turn hostile.
    memory.purge("loi-the");
    npc.update(99);
    expect(npc.state.allegiance).toBe("Stranger");
  });

  it("never lets a stolen fragment overwrite the reclaimed Bond", () => {
    const { open, memory, enemy } = hostileMentor();
    enemy.hp = 1;
    open();
    memory.steal(STOLEN_CARDS.thich_hon!);
    expect(memory.steal(STOLEN_CARDS.van_danh!)?.replaced?.id).toBe("manh-thich-hon");
    expect(memory.find("ten-su-phu")).not.toBeNull();
  });
});

describe("Burning what was stolen", () => {
  it("gives the move back to its living owner, and says so first", () => {
    const { combat, enemy, memory, npc } = duel("boss");
    enemy.force("b_slam");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    combat.tryExtract();
    const card = memory.find("manh-van-danh")!;
    expect(enemy.availableMoves()).not.toContain("b_slam");
    expect(combat.ownerOf(card)).toBe(enemy);
    const price = previewBurn(card, memory, npc, { owner: enemy.def.name });
    expect(price.body).toContain("Kẻ Nuốt Tên lấy lại đòn này.");
    const recalled = vi.fn();
    combat.events.on("recalled", recalled);
    memory.purge(card.id);
    expect(recalled).toHaveBeenCalledOnce();
    expect(enemy.availableMoves()).toContain("b_slam");
    // It was never the master's lesson: he keeps helping.
    expect(npc.state.hints).toBe(true);
    memory.purge("nhat-thiem");
    expect(npc.state.hints).toBe(false);
  });

  it("gives nothing back when the ronin threw it into the fire himself", () => {
    const { combat, enemy, memory } = duel("boss");
    enemy.force("b_slam");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    expect(combat.tryExtract()).toBe(true);
    const slot = memory.state.active.findIndex((c) => c?.id === "manh-van-danh");
    combat.player.stand(1);
    expect(combat.sacrifice(slot)).toBe(true);
    for (let t = 0; t < 2; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    expect(memory.find("manh-van-danh")?.decay).toBe("Voided");
    expect(enemy.availableMoves()).not.toContain("b_slam");
  });

  it("does not promise that a blade goes while another memory still holds it", () => {
    const { memory, npc } = duel("boss");
    memory.purge("nhat-thiem");
    memory.steal(STOLEN_CARDS.van_danh!);
    expect(previewBurn(memory.find("manh-van-danh")!, memory, npc).body).toContain("Linh Kiếm Nuốt Tên tan khỏi tay.");
    memory.steal(STOLEN_CARDS.thon_danh!);
    expect(previewBurn(memory.find("manh-van-danh")!, memory, npc).body.join()).not.toContain("Linh Kiếm");
  });

  it("returns nothing to the dead", () => {
    const { combat, enemy, memory } = duel("boss");
    enemy.force("b_slam");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    combat.tryExtract();
    enemy.hit(1e6, 0, 0);
    expect(combat.ownerOf(memory.find("manh-van-danh")!)).toBeNull();
  });
});

describe("The boss's second half", () => {
  /** A boss below half its name that has just landed a hit. */
  function eaten(hits = 1) {
    const run = duel("boss");
    const { combat, enemy } = run;
    const halved = vi.fn();
    combat.events.on("halved", halved);
    enemy.hp = enemy.def.hp * 0.5 + 5;
    combat.player.press("attack");
    until(run, () => halved.mock.calls.length > 0);
    for (let i = 0; i < hits; i++) {
      combat.composure = 100;
      combat.player.safe = 0;
      const { pos } = combat.player;
      enemy.pos.x = pos.x;
      enemy.pos.z = pos.z - 1.6;
      enemy.yaw = 0;
      const before = combat.swallowed.length;
      enemy.force("b_sweep");
      until(run, () => combat.swallowed.length > before || enemy.state === "recover");
    }
    return { ...run, halved };
  }

  it("swallows a skill with every hit, two at most, and never before half", () => {
    const early = duel("boss");
    early.enemy.force("b_sweep");
    until(early, () => early.combat.composure < 100);
    expect(early.combat.swallowed).toEqual([]);

    const { combat, memory, halved } = eaten();
    expect(halved).toHaveBeenCalledOnce();
    expect(combat.swallowed).toHaveLength(1);
    const id = combat.swallowed[0]!;
    expect(memory.find(id)?.domain).toBe("Combat");
    const slot = memory.state.active.findIndex((c) => c?.id === id);
    expect(combat.useSlot(slot)).toBe(false);
    expect(eaten(4).combat.swallowed).toHaveLength(2);
  });

  it("gives the memory back to a parry, before anything of its own", () => {
    const { combat, enemy, memory } = eaten();
    const id = combat.swallowed[0]!;
    enemy.force("b_slam");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    expect(combat.tryExtract()).toBe(true);
    expect(combat.swallowed).toEqual([]);
    expect(enemy.availableMoves()).toContain("b_slam");
    combat.player.stand(1);
    expect(combat.useSlot(memory.state.active.findIndex((c) => c?.id === id))).toBe(true);
  });

  /** The boss holding exactly these cards. */
  function holding(...ids: string[]) {
    const run = eaten();
    const { combat, enemy, memory } = run;
    // Put the pick beyond chance: everything else is burned or already inside.
    for (const id of [...combat.swallowed]) {
      enemy.force("b_slam");
      enemy.parried();
      combat.extractState = { enemy, left: 1 };
      combat.tryExtract();
      expect(combat.swallowed).not.toContain(id);
    }
    const pin = memory.state.active.find((c) => c?.id === "nguyet-luan" && !ids.includes(c.id));
    if (pin) memory.togglePin(pin.id);
    for (let i = 0; i < ids.length; i++) {
      combat.composure = 100;
      combat.player.stand(0);
      combat.player.safe = 0;
      enemy.pos.x = combat.player.pos.x;
      enemy.pos.z = combat.player.pos.z - 1.6;
      enemy.yaw = 0;
      enemy.force("b_sweep");
      until(run, () => combat.swallowed.length > i);
    }
    expect([...combat.swallowed].sort()).toEqual([...ids].sort());
    return run;
  }

  it("strikes with what he swallowed, and only while he holds it", () => {
    const { combat, enemy, memory } = holding("nhat-thiem", "nguyet-luan");
    expect(enemy.availableMoves()).toEqual(expect.arrayContaining(["s_thiem", "s_nguyet"]));
    // Your own strokes are not his to be robbed of.
    expect(enemy.fragments().map((m) => m.id)).toEqual(["b_slam", "b_devour"]);
    // Parry a stroke, get exactly that memory back, whatever he ate last.
    for (const [move, id] of [["s_thiem", "nhat-thiem"], ["s_nguyet", "nguyet-luan"]] as const) {
      enemy.force(move);
      enemy.parried();
      combat.extractState = { enemy, left: 1 };
      expect(combat.inBelly?.id).toBe(id);
      expect(combat.tryExtract()).toBe(true);
      expect(combat.swallowed).not.toContain(id);
      expect(enemy.availableMoves()).not.toContain(move);
    }
    expect(memory.find("nhat-thiem")?.decay).toBe("Intact");
  });

  it("drops the stroke when the memory burns in the middle of it", () => {
    const { combat, enemy, memory } = holding("nhat-thiem");
    const said = vi.fn();
    combat.events.on("innerFire", said);
    enemy.force("s_thiem");
    combat.update(FIXED_STEP, still);
    memory.purge("nhat-thiem", true);
    expect(said).toHaveBeenCalledOnce();
    expect(enemy.state).toBe("stagger");
    expect(enemy.move).toBeNull();
    expect(combat.extractState).toBeNull();
    expect(combat.tryExtract()).toBe(false);
  });

  it("names the blade that killed you when it was your own", () => {
    const { combat, enemy } = holding("nhat-thiem");
    const lethal = vi.fn();
    combat.events.on("lethal", lethal);
    combat.composure = 1;
    combat.player.stand(0);
    combat.player.safe = 0;
    enemy.pos.x = combat.player.pos.x;
    enemy.pos.z = combat.player.pos.z - 2.4;
    enemy.yaw = 0;
    enemy.force("s_thiem");
    for (let i = 0; i < 90 && !lethal.mock.calls.length; i++) combat.update(FIXED_STEP, still);
    expect(lethal.mock.calls[0]![0].cause).toBe("Nhất Thiểm của chính ngươi, trong tay Kẻ Nuốt Tên");
  });

  it("burns from the inside when that memory is purged, and lets go of the rest when it dies", () => {
    const { combat, enemy, memory, npc } = eaten(2);
    const [first, second] = [...combat.swallowed];
    const price = previewBurn(memory.find(first!)!, memory, npc, { inside: "Kẻ Nuốt Tên" });
    expect(price.body).toContain("Nó cháy trong bụng Kẻ Nuốt Tên.");
    const hp = enemy.hp;
    memory.purge(first!);
    expect(hp - enemy.hp).toBeGreaterThanOrEqual(INNER_FIRE);
    expect(combat.swallowed).toEqual([second]);
    const back = vi.fn();
    combat.events.on("regurgitate", back);
    enemy.hp = 1;
    combat.player.stand(1);
    combat.player.press("attack");
    // On his knees he has already given everything back.
    until({ combat, enemy, memory, npc } as ReturnType<typeof duel>, () => enemy.state === "begging");
    expect(back.mock.calls[0]![0].torn).toBe(false);
    expect(combat.swallowed).toEqual([]);
  });
});

describe("Calling the master beside his first pupil", () => {
  const NAME = 3;

  it("stops the boss once, with nothing to extract", () => {
    const { combat, enemy } = duel("boss");
    const startled = vi.fn();
    combat.events.on("startled", startled);
    enemy.force("b_slam");
    expect(combat.useSlot(NAME)).toBe(true);
    for (let i = 0; i < 20; i++) combat.update(FIXED_STEP, still);
    expect(enemy.state).toBe("stagger");
    expect(combat.extractState).toBeNull();
    combat.cooldowns.clear();
    enemy.state = "approach";
    combat.player.stand(0);
    expect(combat.useSlot(NAME)).toBe(true);
    for (let i = 0; i < 20; i++) combat.update(FIXED_STEP, still);
    expect(startled).toHaveBeenCalledOnce();
    combat.reset({ x: 0, z: 4 }, 0);
    expect(combat.heardName).toBe(false);
  });

  it("makes him hungry for that name, unless it is anchored", () => {
    for (const anchored of [false, true]) {
      for (let seed = 1; seed <= 12; seed++) {
        const run = createRun(seed);
        const { combat, memory } = run;
        const enemy = combat.spawn("boss", { x: 0, z: combat.player.pos.z - 1.6 });
        enemy.state = "approach";
        enemy.hp = enemy.def.hp * 0.4;
        if (anchored) memory.togglePin("ten-su-phu");
        combat.heardName = true;
        enemy.force("b_sweep");
        until({ ...run, enemy }, () => combat.swallowed.length > 0);
        expect(combat.swallowed[0] === "ten-su-phu").toBe(!anchored);
      }
    }
  });
});

describe("What the quiet memories hold up", () => {
  it("lets wounds close only while the pond is remembered", () => {
    const healed = (...burned: string[]) => {
      const { combat, memory } = createRun();
      for (const id of burned) memory.purge(id);
      combat.composure = 40;
      for (let t = 0; t < 10; t += FIXED_STEP) combat.update(FIXED_STEP, still);
      return combat.composure - 40;
    };
    expect(healed()).toBeGreaterThan(30);
    expect(healed("hoang-hon")).toBeLessThan(healed());
    expect(healed("hoang-hon")).toBeGreaterThan(15);
    expect(healed("ho-soi-trang")).toBe(0);
  });

  it("makes a stolen blade as strong as the memory that carries it", () => {
    const { combat, enemy, memory } = duel("grunt");
    enemy.force("g_lunge");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    combat.tryExtract();
    const whole = combat.bladePower;
    expect(whole).toBeCloseTo(1.5);
    memory.purge("nhat-thiem");
    expect(combat.bladePower).toBeCloseTo(1.33);
    memory.purge("nguyet-luan");
    expect(combat.bladePower).toBeCloseTo(1.165);
    combat.cycleBlade();
    expect(combat.bladePower).toBe(1);
  });

  it("names the rule as well as the picture", () => {
    const { memory, npc } = createRun();
    const price = (id: string) => previewBurn(memory.find(id)!, memory, npc).body.join(" ");
    expect(price("ho-soi-trang")).toContain("tự lành");
    expect(price("den-long")).toContain("muộn và mờ");
  });
});

describe("Burning by choice", () => {
  const strike = (burn: boolean) => {
    const run = duel("boss");
    const { combat, enemy } = run;
    const before = enemy.hp;
    if (burn) combat.sacrifice(0);
    else combat.useSlot(0);
    until(run, () => enemy.hp < before);
    return { ...run, dealt: before - enemy.hp };
  };

  it("casts once at three times the strength, and then the memory is gone", () => {
    const plain = strike(false);
    const blaze = strike(true);
    expect(blaze.dealt / plain.dealt).toBeCloseTo(BLAZE);
    expect(blaze.memory.find("nhat-thiem")?.decay).toBe("Intact");
    until(blaze, () => blaze.memory.find("nhat-thiem")?.decay === "Voided");
    expect(blaze.memory.state.log[0]?.note).toContain("tự tay");
    expect(blaze.combat.useSlot(0)).toBe(false);
  });

  it("names the anchor that melts with it", () => {
    const { memory, npc } = duel("boss");
    memory.togglePin("loi-the");
    expect(previewBurn(memory.find("nhat-thiem")!, memory, npc).body).toContain("Neo trên “Lời Thề Tông Môn” tan theo.");
    memory.togglePin("loi-the");
    expect(previewBurn(memory.find("nhat-thiem")!, memory, npc).body.join()).not.toContain("Neo trên");
  });

  it("holds the dusk three times as long when it burns", () => {
    const slow = (burn: boolean) => {
      const { combat } = duel("grunt");
      if (burn) combat.sacrifice(2);
      else combat.useSlot(2);
      let most = 0;
      for (let i = 0; i < 60; i++) {
        combat.update(FIXED_STEP, still);
        most = Math.max(most, combat.slowed);
      }
      return most;
    };
    expect(slow(true) / slow(false)).toBeCloseTo(BLAZE, 1);
  });

  it("keeps the memory when a hit stops the cut, and refuses an anchored one", () => {
    const { combat, memory } = createRun();
    combat.sacrifice(0);
    combat.update(FIXED_STEP, still);
    combat.player.hurt(0, 0);
    for (let i = 0; i < 120; i++) combat.update(FIXED_STEP, still);
    expect(memory.find("nhat-thiem")?.decay).toBe("Intact");

    memory.togglePin("nguyet-luan");
    const denied = vi.fn();
    combat.events.on("denied", denied);
    expect(combat.sacrifice(1)).toBe(false);
    expect(denied.mock.calls[0]![0].reason).toBe("anchored");
  });

  it("burns a swallowed memory inside the boss at once", () => {
    const { combat, enemy, memory } = duel("boss");
    combat.swallowed.push("nguyet-luan");
    const before = enemy.hp;
    expect(combat.sacrifice(1)).toBe(true);
    expect(before - enemy.hp).toBeGreaterThanOrEqual(INNER_FIRE);
    expect(memory.find("nguyet-luan")?.decay).toBe("Voided");
  });

  it("lets the master answer his name before he forgets it", () => {
    const run = duel("boss");
    const { combat, memory, npc } = run;
    const heard: boolean[] = [];
    combat.events.on("skill", ({ answered }) => heard.push(answered));
    combat.sacrifice(3);
    until(run, () => heard.length > 0);
    expect(heard).toEqual([true]);
    expect(npc.state.allegiance).toBe("Ally");
    until(run, () => memory.find("ten-su-phu")?.decay === "Voided");
    expect(npc.state.allegiance).toBe("Stranger");
  });

  it("leaves time to hear that answer", () => {
    const { combat, npc } = duel("grunt");
    const said: { id: string; at: number }[] = [];
    let tick = 0;
    npc.events.on("line", (line) => said.push({ id: line.id, at: tick }));
    combat.events.on("skill", ({ skill }) => skill.id === "goi_ten" && npc.bark("called"));
    combat.sacrifice(3);
    for (; tick < 120; tick++) combat.update(FIXED_STEP, still);
    expect(said.map((line) => line.id)).toEqual(["called-ally", "turn-stranger-name"]);
    expect((said[1]!.at - said[0]!.at) * FIXED_STEP).toBeGreaterThan(0.6);
  });
});

describe("One memory pays once", () => {
  const wait = (combat: ReturnType<typeof createRun>["combat"], seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += FIXED_STEP) {
      each?.();
      combat.update(FIXED_STEP, still);
    }
  };

  it("casts once, however fast the key is hit, and whatever is anchored afterwards", () => {
    const { combat, memory } = duel("boss");
    const casts = vi.fn();
    combat.events.on("skill", casts);
    combat.sacrifice(0);
    let pinned = false;
    wait(combat, 1.6, () => {
      combat.sacrifice(0);
      combat.useSlot(0);
      if (!pinned && combat.burning && casts.mock.calls.length) {
        memory.togglePin("nhat-thiem");
        pinned = true;
      }
    });
    expect(casts).toHaveBeenCalledOnce();
    expect(memory.find("nhat-thiem")?.decay).toBe("Voided");
    // The anchor was not spent on a fire that had already happened.
    expect(memory.state.anchors).toBe(1);
    expect(combat.burning).toBe(false);
  });

  it("casts once without any anchor in the way", () => {
    const { combat } = duel("boss");
    const casts = vi.fn();
    combat.events.on("skill", casts);
    wait(combat, 1.6, () => {
      combat.composure = 100;
      combat.sacrifice(0);
    });
    expect(casts).toHaveBeenCalledOnce();
  });

  it("turns to ash before a theft can take its place", () => {
    const { combat, enemy, memory } = duel("boss");
    // A full deck, and the glowing card is the oldest fragment: the next theft wants exactly its slot.
    memory.steal(STOLEN_CARDS.van_danh!);
    combat.sacrifice(4);
    wait(combat, 0.6);
    expect(combat.burning).toBe(true);
    enemy.force("b_devour");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    expect(combat.tryExtract()).toBe(true);
    expect(memory.state.purges).toBe(1);
    expect(memory.find("nhat-thiem")?.decay).toBe("Faded");
    expect(memory.find("manh-thon-danh")?.decay).toBe("Intact");
    wait(combat, 1.2);
    expect(memory.find("manh-thon-danh")?.decay).toBe("Intact");
    expect(memory.state.purges).toBe(1);
  });

  it("costs one memory and not two when a theft follows in its glow", () => {
    const { combat, enemy, memory } = duel("boss");
    memory.steal(STOLEN_CARDS.thich_hon!);
    combat.sacrifice(1);
    wait(combat, 0.6);
    expect(combat.burning).toBe(true);
    enemy.force("b_slam");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    expect(combat.tryExtract()).toBe(true);
    wait(combat, 1.2);
    // The new move took the burned card's place, whole, and nobody else had to go.
    expect(memory.find("nguyet-luan")).toBeNull();
    expect(memory.find("manh-van-danh")?.decay).toBe("Intact");
    expect(memory.find("manh-thich-hon")).not.toBeNull();
  });

  it("does not offer the burning card again when the next blow is fatal", () => {
    const run = duel("grunt");
    const { combat, enemy, memory } = run;
    enemy.hp = 1e6;
    const lethal = vi.fn();
    combat.events.on("lethal", lethal);
    combat.sacrifice(1);
    until(run, () => combat.burning && combat.player.state !== "skill", 2);
    combat.composure = 1;
    combat.player.stand(0);
    combat.player.safe = 0;
    enemy.pos.x = combat.player.pos.x;
    enemy.pos.z = combat.player.pos.z - 1.4;
    enemy.yaw = 0;
    (enemy as unknown as { enter(s: string): void }).enter("approach");
    enemy.force("g_chop");
    // Straight to the blow: the glow lasts 0.9 s and the swing takes almost as long.
    enemy.time = enemy.windupTime - 0.02;
    until(run, () => lethal.mock.calls.length > 0, 0.3);
    expect(memory.burnable().map((c) => c.id)).not.toContain("nguyet-luan");
    expect(memory.state.purges).toBe(1);
    combat.recover();
    wait(combat, 1.2);
    expect(memory.state.purges).toBe(1);
  });

  it("is not answered by a master who has fallen or turned away", () => {
    for (const ruin of ["defeated", "hostile"] as const) {
      const { combat, memory, npc } = duel("boss");
      memory.purge("loi-the");
      npc.update(99);
      if (ruin === "defeated") npc.defeat();
      combat.composure = 40;
      const heard = vi.fn();
      combat.events.on("skill", ({ answered }) => heard(answered));
      combat.sacrifice(3);
      wait(combat, 0.8);
      expect(heard).toHaveBeenCalledWith(false);
      expect(combat.composure).toBeLessThan(45);
    }
  });
});

describe("Closing in", () => {
  it("does not let a robbed grunt circle out of reach for ever", () => {
    const { combat, enemy } = duel("grunt");
    enemy.stolen.add("g_lunge");
    enemy.pos.z = combat.player.pos.z - 4;
    let waited = 0;
    while (enemy.state !== "windup" && waited < 6) {
      combat.update(FIXED_STEP, still);
      waited += FIXED_STEP;
    }
    expect(waited).toBeLessThan(3);
  });
});

describe("Last pictures", () => {
  it("never makes a dying boss whole again", () => {
    const { enemy } = duel("boss");
    enemy.hp = 1;
    let last = dissolve(enemy)!.body;
    expect(last).toBeGreaterThan(0);
    enemy.hit(10, 0, 0);
    for (let t = 0; t < deathTime(enemy); t += FIXED_STEP) {
      enemy.time = t;
      const { body } = dissolve(enemy)!;
      expect(body).toBeGreaterThanOrEqual(last - 1e-9);
      last = body;
    }
    expect(last).toBe(1);
  });

  it("frames the ronin on the right third, wherever the run ended", () => {
    for (const [x, z] of [[0, 0], [6, 4], [-7, -3]] as const) {
      const rig = new CameraRig();
      rig.resize(16 / 9);
      rig.mode = "ending";
      rig.update(0, 0, { player: { x, z }, playerYaw: 0, focus: null, focusHeight: 0, threat: null, mentor: { x: 0, z: 0 }, reveal: 0 }, true);
      const seen = rig.look3d(x, 0.95, z);
      expect(seen.x).toBeGreaterThan(0.38);
      expect(seen.x).toBeLessThan(0.56);
    }
  });
});

describe("The parry call", () => {
  /** Presses K a human reaction after the cue and reports whether it worked. */
  const react = (lead: number, reaction: number) => {
    const run = duel("grunt");
    const { combat, enemy } = run;
    enemy.force("g_chop");
    until(run, () => (enemy.strikeIn ?? 9) < lead);
    for (let t = 0; t < reaction && enemy.state === "windup"; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    combat.player.press("parry");
    until(run, () => enemy.state !== "windup" && enemy.state !== "active");
    return enemy.state === "stagger";
  };

  it("leaves time to react when the master calls it, and not without him", () => {
    for (const reaction of [0.18, 0.25, 0.33, 0.38]) expect(react(PARRY_LEAD.called, reaction), `${reaction}`).toBe(true);
    expect(react(PARRY_LEAD.alone, 0.2)).toBe(true);
    expect(react(PARRY_LEAD.alone, 0.33)).toBe(false);
  });
});

describe("Signals", () => {
  it("warns once before breaking, and again only after a full breath", () => {
    const run = duel("boss");
    const { combat, enemy } = run;
    const frayed: boolean[] = [];
    combat.events.on("frayed", ({ on }) => frayed.push(on));
    const strike = (composure: number) => {
      combat.composure = composure;
      combat.player.safe = 0;
      enemy.pos.x = combat.player.pos.x;
      enemy.pos.z = combat.player.pos.z - 1.6;
      enemy.yaw = 0;
      const seen = combat.composure;
      enemy.force("b_back");
      until(run, () => combat.composure < seen || enemy.state === "recover");
    };
    strike(100);
    expect(frayed).toEqual([]);
    strike(60);
    strike(40);
    expect(frayed).toEqual([true]);
    combat.composure = 80;
    combat.update(FIXED_STEP, still);
    expect(frayed).toEqual([true, false]);
    strike(5);
    // A lethal blow opens the purge. It needs no warning.
    expect(frayed).toEqual([true, false]);
  });

  it("answers a key that cannot work, and stays quiet about one that is only early", () => {
    const { combat, memory } = createRun();
    const denied: string[] = [];
    combat.events.on("denied", ({ reason }) => denied.push(reason));
    combat.pressSlot(4);
    memory.purge("nhat-thiem");
    combat.pressSlot(0);
    combat.swallowed.push("nguyet-luan");
    combat.pressSlot(1);
    expect(denied).toEqual(["empty", "burned", "held"]);
    combat.swallowed.length = 0;

    combat.player.press("attack");
    for (let i = 0; i < 4; i++) combat.update(FIXED_STEP, still);
    combat.pressSlot(1);
    for (let i = 0; i < 120; i++) combat.update(FIXED_STEP, still);
    expect(denied).toHaveLength(3);
    combat.pressSlot(1);
    for (let i = 0; i < 30; i++) combat.update(FIXED_STEP, still);
    expect(denied.at(-1)).toBe("cooling");
  });
});

describe("Skill keys", () => {
  it("wait for their moment instead of being lost", () => {
    const { combat } = createRun();
    const used: string[] = [];
    combat.events.on("skill", ({ skill }) => used.push(skill.id));
    combat.player.press("attack");
    for (let i = 0; i < 4; i++) combat.update(FIXED_STEP, still);
    expect(combat.player.state).toBe("attack");
    combat.pressSlot(0);
    expect(combat.player.state).toBe("attack");
    for (let i = 0; i < 40; i++) combat.update(FIXED_STEP, still);
    expect(used).toEqual(["nhat_thiem"]);
  });

  it("throw a stolen move straight back, and forget a press that came far too early", () => {
    const { combat, enemy } = duel("grunt");
    enemy.force("g_lunge");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    combat.tryExtract();
    combat.pressSlot(4);
    for (let i = 0; i < 16; i++) combat.update(FIXED_STEP, still);
    expect(combat.player.state).toBe("skill");
    expect(combat.player.skill?.id).toBe("thich_hon");

    const late = createRun().combat;
    late.player.hurt(0, 0);
    late.pressSlot(0);
    for (let i = 0; i < 40; i++) late.update(FIXED_STEP, still);
    expect(late.player.state).toBe("move");
    expect(late.cooldowns.size).toBe(0);
  });
});

describe("Poise", () => {
  it("makes a mashed grunt stand its ground and answer", () => {
    let windups = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { combat, encounter } = createRun(seed);
      let answered = false;
      let braced = false;
      combat.events.on("windup", () => (answered = true));
      combat.events.on("brace", () => (braced = true));
      encounter.begin();
      const grunt = combat.enemies[0]!;
      for (let t = 0; t < 40 && grunt.alive; t += FIXED_STEP) {
        const { pos } = combat.player;
        const dx = grunt.pos.x - pos.x;
        const dz = grunt.pos.z - pos.z;
        const d = Math.hypot(dx, dz);
        combat.player.press("attack");
        combat.update(FIXED_STEP, d > 1.6 ? { x: dx / d, z: dz / d } : still);
      }
      expect(grunt.alive).toBe(false);
      expect(braced || answered, `seed ${seed}`).toBe(true);
      if (answered) windups += 1;
    }
    expect(windups).toBe(20);
  });
});

describe("Lowering the sword", () => {
  function duelToRecognition() {
    const run = duel("mentor");
    run.memory.steal(STOLEN_CARDS.thich_hon!);
    run.memory.purge("ten-su-phu");
    run.npc.update(99);
    run.combat.cycleBlade();
    const parry = () => {
      run.enemy.force("m_staff");
      run.enemy.parried();
      run.npc.echo();
      run.combat.extractState = { enemy: run.enemy, left: 1 };
    };
    return { ...run, parry };
  }

  it("is offered at the third parry, costs every stolen move, and holds for good", () => {
    const { combat, enemy, memory, npc, parry } = duelToRecognition();
    expect(combat.player.blade.id).toBe("cleaver");
    parry();
    parry();
    expect(combat.yields(enemy)).toBe(false);
    parry();
    expect(combat.yields(enemy)).toBe(true);
    expect(combat.tryExtract()).toBe(true);
    expect(npc.state).toMatchObject({ allegiance: "Ally", known: true, engaged: false, buff: null });
    expect(memory.cards().some((c) => c.origin === "stolen")).toBe(false);
    expect(memory.state.active[4]).toBeNull();
    expect(combat.player.blade.id).toBe("katana");
    expect(enemy.alive).toBe(false);
    memory.purge("loi-the");
    npc.update(99);
    expect(npc.state.allegiance).toBe("Ally");
  });

  it("does not let the sword put out a fire that has been paid for", () => {
    const { combat, memory, parry } = duelToRecognition();
    parry();
    parry();
    combat.player.stand(1);
    combat.sacrifice(4);
    for (let i = 0; i < 40 && !combat.burning; i++) combat.update(FIXED_STEP, still);
    for (let i = 0; i < 20; i++) combat.update(FIXED_STEP, still);
    const before = memory.state.purges;
    parry();
    expect(combat.tryExtract()).toBe(true);
    expect(memory.state.purges).toBe(before + 1);
  });

  it("hands the anchor back when it was on a move he lays down", () => {
    const { combat, memory, parry } = duelToRecognition();
    memory.togglePin("manh-thich-hon");
    expect(memory.state.anchors).toBe(0);
    parry();
    parry();
    parry();
    expect(combat.tryExtract()).toBe(true);
    expect(memory.state.anchors).toBe(1);
  });

  it("keeps its word when cuts land after the offer", () => {
    const run = duelToRecognition();
    const { combat, enemy, npc, parry } = run;
    parry();
    parry();
    // A real parry: the offer is made when the blades meet.
    combat.events.on("parry", () => npc.echo());
    enemy.hp = enemy.def.hp * 0.55;
    combat.player.stand(0);
    combat.player.safe = 0;
    enemy.pos.x = combat.player.pos.x;
    enemy.pos.z = combat.player.pos.z - 1.6;
    enemy.yaw = 0;
    enemy.force("m_staff");
    until(run, () => (enemy.strikeIn ?? 1) < 0.12);
    combat.player.press("parry");
    until(run, () => enemy.state === "stagger");
    expect(combat.yields(enemy)).toBe(true);
    enemy.hit(enemy.def.hp * 0.2, 0, 0);
    expect(combat.yields(enemy)).toBe(true);
    expect(combat.tryExtract()).toBe(true);
    expect(npc.state).toMatchObject({ known: true, hollow: false });
  });

  it("is still a theft once he has been cut below half", () => {
    const { combat, enemy, npc, parry } = duelToRecognition();
    parry();
    parry();
    parry();
    enemy.hp = enemy.def.hp * 0.4;
    expect(combat.yields(enemy)).toBe(false);
    expect(combat.tryExtract()).toBe(true);
    expect(npc.state).toMatchObject({ hollow: true, known: false });
  });
});

describe("Soldiers", () => {
  it("come one by one or together, from either side, and the story waits for the late one", () => {
    const seen = new Set<string>();
    for (const deal of [0, 1, 2, 3]) {
      const { combat, encounter } = createRun();
      encounter.reset(deal);
      encounter.begin();
      expect(combat.enemies).toHaveLength(1);
      const first = combat.enemies[0]!;
      first.hit(1e6, 0, 0);
      let spawned = 1;
      let together = 0;
      combat.events.on("spawn", () => (spawned += 1));
      for (let i = 0; i < 60 * 8 && spawned < 3; i++) {
        encounter.update(FIXED_STEP);
        if (spawned === 2 && !together) together = i;
      }
      expect(spawned, `deal ${deal}`).toBe(3);
      expect(encounter.stage).toBe("wave");
      seen.add(`${first.pos.x > 0} ${combat.enemies.length} ${together > 0}`);
    }
    expect(seen.size).toBe(4);
  });

  it("have a last word each, unless it was taken from them", () => {
    expect(new Set([0, 1, 2, 3, 4, 5].map((n) => lastWords(n))).size).toBe(6);
    expect(lastWords(7)).toBe(lastWords(1));
  });

  it("lose their sentence with their move, and it goes on the card", () => {
    const sentences = new Set<string>();
    const run = createRun();
    for (let i = 0; i < 6; i++) {
      const enemy = run.combat.spawn("grunt", { x: 0, z: 0 });
      enemy.state = "approach";
      enemy.force("g_lunge");
      enemy.parried();
      run.combat.extractState = { enemy, left: 1 };
      expect(run.combat.tryExtract()).toBe(true);
      const card = run.memory.find("manh-thich-hon")!;
      expect(card).toMatchObject({ voice: enemy.face, text: lastWords(enemy.face) });
      sentences.add(card.text);
      run.combat.reset({ x: 0, z: 4 }, 0);
    }
    // A new run meets other people.
    expect(sentences.size).toBe(6);
  });

  it("are forgotten for good when their card burns after them", () => {
    const { memory, npc } = createRun();
    memory.steal({ ...STOLEN_CARDS.thich_hon!, voice: 2 });
    const card = memory.find("manh-thich-hon")!;
    const words = (owner: string | null) => previewBurn(card, memory, npc, { owner }).body.join(" ");
    expect(words(null)).toContain("Không còn ai nhớ người lính ấy nữa.");
    expect(words("Kẻ Vô Danh")).not.toContain("người lính ấy");
  });

  it("go down the mountain in whoever still carries them", () => {
    const { memory } = createRun();
    const text = (over: object = {}) => endingText(memory, { ending: "remembered", survived: true, mentorDefeated: false, mentorKnew: false, ...over });
    const before = text();
    memory.steal({ ...STOLEN_CARDS.thich_hon!, voice: 0 });
    expect(text()).toBe(`${before} ${carriedWords(0)}`);
    expect(text({ told: true })).not.toContain(carriedWords(0));
    expect(text({ survived: false })).not.toContain(carriedWords(0));
    memory.purge("manh-thich-hon");
    expect(text()).not.toContain(carriedWords(0));
  });

  it("warn that a theft would push a living memory out", () => {
    const { combat, memory } = createRun();
    expect(combat.forgets("van_danh")).toBeNull();
    memory.steal(STOLEN_CARDS.thich_hon!);
    expect(combat.forgets("van_danh")?.id).toBe("manh-thich-hon");
    expect(combat.forgets("thich_hon")).toBeNull();
    memory.purge("nhat-thiem");
    expect(combat.forgets("van_danh")).toBeNull();
  });
});

describe("Lethal damage", () => {
  it("asks for a memory instead of ending the run, then restores the player", () => {
    const run = duel("boss");
    const { combat, enemy, memory } = run;
    const lethal = vi.fn();
    combat.events.on("lethal", lethal);
    combat.composure = 10;
    enemy.force("b_sweep");
    until(run, () => lethal.mock.calls.length > 0);
    expect(combat.player.state).toBe("kneel");
    expect(memory.requestPurge("test")).toBe(true);
    memory.purge("nhat-thiem");
    combat.recover();
    expect(combat.composure).toBe(100);
    expect(combat.player.invulnerable).toBe(true);
    expect(enemy.state).toBe("hurt");
  });

  it("forgets a key that was pressed before the fall", () => {
    const { combat, memory } = createRun();
    const used = vi.fn();
    combat.events.on("skill", used);
    combat.player.press("attack");
    for (let i = 0; i < 4; i++) combat.update(FIXED_STEP, still);
    combat.pressSlot(0);
    combat.player.kneel();
    memory.purge("nguyet-luan");
    combat.recover();
    for (let i = 0; i < 40; i++) combat.update(FIXED_STEP, still);
    expect(used).not.toHaveBeenCalled();
  });

  it("strips the burned skill and the blade that came with it", () => {
    const { combat, enemy, memory } = duel("grunt");
    enemy.force("g_lunge");
    enemy.parried();
    combat.extractState = { enemy, left: 1 };
    combat.tryExtract();
    memory.purge("manh-thich-hon");
    combat.recover();
    expect(combat.blades()).toEqual(["katana"]);
    expect(combat.player.blade.id).toBe("katana");
    memory.purge("nhat-thiem");
    expect(combat.useSlot(0)).toBe(false);
  });
});

describe("A name for the one who eats them", () => {
  /** The boss on his knees, with the master on the ronin's side. */
  function knees(prepare: (run: ReturnType<typeof duel>) => void = () => {}) {
    const run = duel("boss");
    prepare(run);
    run.encounter.boss = run.enemy;
    run.encounter.stage = "boss";
    run.enemy.hp = 20;
    run.combat.useSlot(0);
    until(run, () => run.enemy.state === "begging", 1);
    return run;
  }
  const wait = ({ combat, encounter }: ReturnType<typeof duel>, seconds: number) => {
    for (let t = 0; t < seconds; t += FIXED_STEP) combat.update(FIXED_STEP, still), encounter.update(FIXED_STEP);
  };

  /** Forty fights of one answer. */
  function answers(bot: Partial<Parameters<typeof play>[1]>, prepare: string[] = []) {
    const sum = { begged: 0, given: 0, remembered: 0, ended: 0, soonest: Infinity, latest: 0 };
    const said: Record<string, number> = {};
    for (let seed = 1; seed <= 40; seed++) {
      const run = play(seed, { parry: 0.4, extract: true, ...bot }, 600, ({ combat, memory }) => {
        for (const id of prepare) memory.purge(id);
        let asked = 0;
        combat.events.on("begging", () => (sum.begged += 1));
        combat.events.on("enemyHit", ({ enemy, killed }) => {
          if (killed && enemy.def.kind === "boss") [sum.soonest, sum.latest] = [Math.min(sum.soonest, asked), Math.max(sum.latest, asked)];
        });
        const { update } = combat;
        combat.update = (dt, intent) => {
          if (combat.plea) asked = combat.plea.time + dt;
          update.call(combat, dt, intent);
        };
      });
      sum.ended += run.summary ? 1 : 0;
      if (run.summary?.ending === "given") sum.given += 1;
      if (run.summary?.ending === "remembered") sum.remembered += 1;
      said[String(run.combat.answer)] = (said[String(run.combat.answer)] ?? 0) + 1;
    }
    return { ...sum, said };
  }

  // With 40 % parries some of them have burned the master's name or their oath on the way.
  const loyal = { burn: (ids: string[]) => ids.find((id) => id !== "ten-su-phu" && id !== "loi-the") ?? ids[0]! };

  it("is asked for in every fight that is won beside the master, and every answer ends the story", () => {
    const give = answers({ ...loyal, plea: "give" });
    expect(give).toMatchObject({ begged: 40, given: 40, ended: 40, said: { given: 40 } });
    const mash = answers(loyal);
    expect(mash).toMatchObject({ begged: 40, given: 0, remembered: 40, ended: 40, said: { refused: 40 } });
    // Nobody can cut him down by going on with what he was doing.
    expect(mash.soonest).toBeGreaterThanOrEqual(PLEA.deaf);
    const silent = answers({ ...loyal, plea: "wait" });
    expect(silent).toMatchObject({ begged: 40, given: 0, remembered: 40, ended: 40, said: { waited: 40 } });
    expect(silent.soonest).toBeGreaterThanOrEqual(PLEA.time);
    expect(silent.latest).toBeLessThan(PLEA.time + 0.1);
  });

  it("is not asked for when there is none to give", () => {
    // Without a hand held out the sword is never lowered, so nobody becomes an ally again on the way.
    for (const burned of [["ten-su-phu"], ["loi-the"]]) {
      const run = answers({ ...loyal, extract: false }, burned);
      expect(run, burned.join()).toMatchObject({ begged: 0, given: 0, ended: 40 });
    }
  });

  it("costs nothing but the name", () => {
    const run = knees(({ memory }) => memory.togglePin("ten-su-phu"));
    const { combat, encounter, enemy, memory, npc } = run;
    expect(memory.state.anchors).toBe(0);
    // A mashed key is no answer.
    expect(combat.tryExtract()).toBe(false);
    expect(enemy.state).toBe("begging");
    wait(run, PLEA.deaf + 0.1);
    expect(combat.tryExtract()).toBe(true);
    expect(enemy).toMatchObject({ state: "pupil", alive: false });
    expect(memory.find("ten-su-phu")).toMatchObject({ decay: "Voided", given: true, pinned: false });
    expect(memory.find("loi-the")!.decay).toBe("Intact");
    expect(memory.state).toMatchObject({ purges: 0, anchors: 1 });
    expect(memory.lostBond()).toBeNull();
    expect(recall(memory.find("ten-su-phu")!)).toContain("Có người khác");
    expect(npc.speaker).toBe("Người cầm đèn");
    // The master saw who gave it. Whatever burns now, he does not turn.
    memory.purge("loi-the");
    expect(npc.state.allegiance).toBe("Ally");
    expect(encounter.hushed).toBe(false);
    const said: string[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    wait(run, PLEA.welcome + 0.1);
    expect(said).toContain("given-ally");
    npc.talk();
    expect(said.at(-1)).toBe("given-talk");
    npc.choose("who");
    expect(said.at(-1)).toBe("given-who");
  });

  it("is still asked for after a purge has thrown everybody back, and does not hear a lamp", () => {
    const run = knees();
    const { combat, enemy } = run;
    combat.recover();
    enemy.falter();
    enemy.interrupt(0, 5);
    expect(enemy.state).toBe("begging");
    wait(run, PLEA.deaf + 0.2);
    combat.useSlot(3);
    wait(run, 1);
    expect(enemy.state).toBe("begging");
  });

  it("hears no stroke that began before he could listen", () => {
    const run = knees();
    const { combat, enemy } = run;
    expect(combat.deaf).toBe(true);
    // Moonwheel needs half a second to arrive. Begun now, it would land as an answer.
    wait(run, PLEA.deaf - 0.4);
    combat.pressSlot(1);
    wait(run, 1.2);
    expect(enemy.state).toBe("begging");
    expect(combat.deaf).toBe(false);
    expect(combat.cooldowns.has("nguyet_luan")).toBe(false);
    combat.pressSlot(1);
    wait(run, 1.2);
    expect(enemy.state).toBe("dead");
  });

  it("cannot be paid with a name that is already burning", () => {
    const run = knees();
    const { combat, enemy, memory } = run;
    wait(run, PLEA.deaf + 0.1);
    expect(combat.sacrifice(3)).toBe(true);
    wait(run, 0.6);
    expect(memory.find("ten-su-phu")!.decay).not.toBe("Voided");
    expect(combat.tryExtract()).toBe(false);
    until(run, () => enemy.state === "dead", 3);
    expect(combat.answer).toBe("burned");
  });

  it("is not talked over by whoever has something to say about the last fire", () => {
    const run = duel("boss");
    const { combat, encounter, enemy, npc } = run;
    encounter.boss = enemy;
    encounter.stage = "boss";
    const said: string[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    enemy.hp = 60;
    combat.sacrifice(0);
    until(run, () => enemy.state === "begging", 1);
    wait(run, PLEA.master + 0.2);
    expect(run.memory.find("nhat-thiem")!.decay).toBe("Voided");
    expect(said).toEqual(["plea-ally"]);
  });

  it("ends when the name burns before his eyes", () => {
    const run = knees();
    const { combat, enemy, memory, npc } = run;
    const said: string[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    memory.purge("ten-su-phu", true);
    expect(enemy.state).toBe("dead");
    expect(combat.answer).toBe("burned");
    // Nobody talks over him. The master forgets afterwards.
    expect(said).toEqual([]);
    wait(run, EULOGY + 0.3);
    expect(said[0]).toBe("turn-stranger-name");
  });

  it("is spoken by the whole name, or by what is left of it", () => {
    expect(bossSays("given", { kept: 1 })).toContain("Vô Trần");
    expect(bossSays("given", { kept: 0.66 })).toContain("Vô gì");
    expect(bossSays("dying", { refused: true })).toContain("Giữ lấy");
    const after = (answer: "refused" | "waited") => {
      const run = knees();
      const said: string[] = [];
      run.npc.events.on("line", (line) => said.push(line.id));
      wait(run, answer === "waited" ? PLEA.time + 0.1 : PLEA.deaf + 0.1);
      if (answer === "refused") {
        // One raised sword is an answer, however far away he knelt.
        Object.assign(run.combat.player.pos, { x: -run.enemy.pos.x, z: run.enemy.pos.z > 0 ? -7 : 7 });
        run.combat.player.press("attack");
        until(run, () => !run.enemy.alive, 2);
      }
      wait(run, EULOGY + 0.3);
      return said.at(-1);
    };
    expect(after("refused")).toBe("down-refused");
    expect(after("waited")).toBe("down-waited");
  });
});

describe("The last blow from inside", () => {
  it("leaves the dead man the floor", () => {
    for (const id of ["nhat-thiem", "ten-su-phu"]) {
      const run = createRun();
      const { combat, encounter, memory, npc } = run;
      // A Stranger has no name to give: nobody is asked for one.
      if (id === "nhat-thiem") memory.purge("loi-the");
      encounter.startBoss();
      const boss = encounter.boss!;
      boss.state = "approach";
      const log: string[] = [];
      npc.events.on("line", (line) => log.push(line.id));
      combat.events.on("enemyHit", ({ killed }) => killed && log.push("dies"));
      boss.hit(boss.hp - 100, 0, 0);
      combat.swallowed.push(id);
      memory.purge(id, true);
      expect(log.filter((entry) => !entry.startsWith("boss-")), id).toEqual(["dies"]);
      for (let t = 0; t < EULOGY + 0.2; t += FIXED_STEP) encounter.update(FIXED_STEP);
      expect(log.at(-1), id).toMatch(id === "nhat-thiem" ? /^(purge|down)-stranger/ : /^turn-stranger-name$/);
    }
  });
});

describe("Emitter", () => {
  it("lets somebody hear a thing first, and everybody leave", () => {
    const events = new Emitter<{ hit: number }>();
    const heard: string[] = [];
    const off = events.on("hit", () => heard.push("a"));
    const offFirst = events.on("hit", () => heard.push("b"), true);
    events.emit("hit", 1);
    off();
    events.emit("hit", 1);
    offFirst();
    events.emit("hit", 1);
    expect(heard.join("")).toBe("bab");
  });
});

describe("GameLoop", () => {
  const hooks = () => ({ fixed: vi.fn(), visual: vi.fn(), render: vi.fn() });

  it("runs a fixed step whatever the frame rate", () => {
    for (const fps of [30, 60, 144]) {
      const h = hooks();
      const loop = new GameLoop(h);
      for (let i = 0; i < fps * 2; i++) loop.advance(1 / fps);
      expect(Math.abs(h.fixed.mock.calls.length - 120)).toBeLessThanOrEqual(1);
      expect(h.fixed.mock.calls.every(([dt]) => dt === FIXED_STEP)).toBe(true);
    }
  });

  it("clamps hit-stop to 30-60 ms and freezes only the simulation", () => {
    const h = hooks();
    const loop = new GameLoop(h);
    loop.hitStop(500);
    let frozen = 0;
    while (h.fixed.mock.calls.length === 0) {
      loop.advance(0.005);
      frozen += 5;
    }
    expect(frozen).toBeGreaterThanOrEqual(60);
    expect(frozen).toBeLessThanOrEqual(85);
    expect(h.visual.mock.calls.length).toBeGreaterThan(5);
  });

  it("stops the clock while paused", () => {
    const h = hooks();
    const loop = new GameLoop(h);
    loop.paused = true;
    loop.step(30);
    expect(loop.simTime).toBe(0);
    expect(h.visual).toHaveBeenCalledTimes(30);
  });
});

describe("Story timing", () => {
  const wait = (run: ReturnType<typeof createRun>, seconds: number) => {
    for (let t = 0; t < seconds; t += FIXED_STEP) run.encounter.update(FIXED_STEP);
  };

  /** The boss is dead, the silence is over, and the ronin stands in the middle of the courtyard. */
  const won = (before: (run: ReturnType<typeof createRun>) => void = () => {}) => {
    const run = createRun();
    run.combat.player.pos.x = 0;
    run.combat.player.pos.z = 0;
    run.encounter.startBoss();
    run.encounter.boss!.hit(1e6, 0, 0);
    Object.assign(run.encounter.mentorAt, WAY.ahead);
    before(run);
    wait(run, EULOGY + 0.1);
    expect(run.encounter.stage).toBe("aftermath");
    return run;
  };
  const go = (run: ReturnType<typeof createRun>, x: number, z: number) => Object.assign(run.combat.player.pos, { x, z });

  it("ends when the ronin walks out of it, and not because he talked", () => {
    const run = won();
    const { encounter, npc } = run;
    // His word for the dead is heard first.
    expect(encounter.way).toBe(false);
    wait(run, 3.4);
    expect(encounter.way).toBe(true);
    npc.talk();
    wait(run, 30);
    npc.closeTalk();
    wait(run, 5);
    expect(encounter.stage).toBe("aftermath");
    // Not beside the way, and not for a moment only.
    go(run, 4, -7.8);
    wait(run, 1);
    go(run, 0, -8);
    wait(run, 0.3);
    go(run, 0, -6);
    wait(run, 0.3);
    expect(encounter.stage).toBe("aftermath");
    go(run, 0, -8);
    // In a talk nobody leaves.
    npc.talk();
    wait(run, 3);
    expect(encounter.stage).toBe("aftermath");
    npc.closeTalk();
    wait(run, 0.7);
    expect(encounter.stage).toBe("ended");
  });

  it("closes by itself for somebody who goes nowhere", () => {
    const run = won();
    wait(run, FAREWELL - 1);
    expect(run.encounter.stage).toBe("aftermath");
    wait(run, 1.2);
    expect(run.encounter.stage).toBe("ended");
  });

  it("waits for the lantern he has overtaken, and for whoever is on his feet", () => {
    const run = won();
    Object.assign(run.encounter.mentorAt, { x: 0, z: 0 });
    wait(run, 3.4);
    go(run, 0, -8);
    wait(run, WAY.wait - 0.5);
    expect(run.encounter.stage).toBe("aftermath");
    Object.assign(run.encounter.mentorAt, WAY.ahead);
    wait(run, 0.2);
    wait(run, 1.8);
    expect(run.encounter.stage).toBe("aftermath");
    wait(run, 1);
    expect(run.encounter.stage).toBe("ended");

    // At the left edge of the way he is out of earshot, but he stands in the gate.
    const edge = won();
    const words: string[] = [];
    edge.npc.events.on("line", (line) => words.push(line.id));
    wait(edge, 3.4);
    go(edge, -2.4, -7.9);
    wait(edge, 0.2);
    expect(words.at(-1)).toBe("way-ally");

    // Somebody who strolls about is not somebody who goes nowhere.
    const walker = won();
    for (let t = 0; t < FAREWELL * 2; t += FIXED_STEP) {
      go(walker, Math.sin(t / 2) * 4, 2 + Math.cos(t / 2) * 3);
      walker.encounter.update(FIXED_STEP);
    }
    expect(walker.encounter.stage).toBe("aftermath");
    wait(walker, FAREWELL - 2);
    walker.npc.talk();
    wait(walker, 1);
    walker.npc.closeTalk();
    wait(walker, 6);
    expect(walker.encounter.stage).toBe("aftermath");
    wait(walker, 3);
    expect(walker.encounter.stage).toBe("ended");
  });

  it("says a warning twice at most", () => {
    const { encounter, npc } = createRun();
    const said: string[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    encounter.startBoss();
    encounter.boss!.state = "approach";
    wait({ encounter } as ReturnType<typeof createRun>, 4);
    npc.bark("bossHalf");
    for (let i = 0; i < 6; i++) {
      wait({ encounter } as ReturnType<typeof createRun>, 1);
      npc.bark("frayed");
      wait({ encounter } as ReturnType<typeof createRun>, 3.4);
    }
    expect(said.filter((id) => id === "half-ally")).toHaveLength(2);
  });

  it("does not throw out a ronin who won in front of the gate", () => {
    // He is given time to see where he stands.
    const stays = won((run) => go(run, 0.5, -8));
    wait(stays, 3.4);
    expect(stays.encounter.way).toBe(true);
    wait(stays, WAY.linger - 0.6);
    expect(stays.encounter.stage).toBe("aftermath");
    wait(stays, 0.8);
    expect(stays.encounter.stage).toBe("ended");
    // Or he comes back.
    const run = won((run) => go(run, 0.5, -8));
    wait(run, 3.6);
    go(run, 0.5, -6);
    wait(run, 2.5);
    go(run, 0.5, -8);
    wait(run, 0.7);
    expect(run.encounter.stage).toBe("ended");
  });

  it("keeps the way shut while somebody still has to decide, or still stands", () => {
    const run = won();
    wait(run, 3.4);
    const way = vi.fn();
    run.encounter.events.on("way", way);
    run.memory.purge("ten-su-phu");
    expect(run.npc.state.turning).not.toBeNull();
    go(run, 0, -8);
    wait(run, 3);
    expect(way.mock.calls).toEqual([[false]]);
    wait(run, 12);
    expect(run.encounter.mentorFoe?.alive).toBe(true);
    expect(run.encounter.stage).toBe("aftermath");
    run.encounter.mentorFoe!.hit(1e6, 0, 0);
    wait(run, 4.5);
    expect(run.encounter.way).toBe(true);
    // He had been standing there all the time.
    expect(run.encounter.stage).toBe("aftermath");
  });

  it("has the master wait there with one more word, and the other pupil behind him", () => {
    const word = (before: (run: ReturnType<typeof createRun>) => void, after = (_: ReturnType<typeof createRun>) => {}) => {
      const run = won(before);
      const said: string[] = [];
      run.npc.events.on("line", (line) => said.push(line.id));
      after(run);
      wait(run, 6);
      Object.assign(run.encounter.mentorAt, WAY.ahead);
      go(run, 0, -8);
      // The word is heard to its end, although he already stands in the gate.
      wait(run, 1.5);
      expect(run.encounter.stage).toBe("aftermath");
      wait(run, 2);
      expect(run.encounter.stage).toBe("ended");
      return said.filter((id) => id.startsWith("way-")).join();
    };
    expect(word(() => {})).toBe("way-ally");
    expect(word(({ memory }) => ["hoang-hon", "den-long"].forEach((id) => memory.purge(id)))).toBe("way-dark");
    expect(word(() => {}, ({ npc }) => npc.recognise())).toBe("way-known");

    const run = createRun();
    const boss = run.combat.spawn("boss", { x: 2, z: 2 });
    run.encounter.boss = boss;
    run.encounter.stage = "boss";
    boss.beg();
    run.npc.receive();
    boss.receive();
    const said: string[] = [];
    run.npc.events.on("line", (line) => said.push(line.id));
    const both = (seconds: number) => {
      for (let t = 0; t < seconds; t += FIXED_STEP) {
        run.combat.update(FIXED_STEP, still);
        run.encounter.update(FIXED_STEP);
      }
    };
    run.npc.plea = "given";
    both(4);
    expect(boss.pos.x).toBeCloseTo(2, 1);
    both(10);
    expect(Math.hypot(boss.pos.x - WAY.behind.x, boss.pos.z - WAY.behind.z)).toBeLessThan(0.5);
    Object.assign(run.encounter.mentorAt, WAY.ahead);
    go(run, 0, -5);
    both(0.1);
    expect(said.at(-1)).toBe("way-given");

    // Somebody who stands in his way and does nothing is not pushed along, and he gets past him.
    for (const [stands, kneels] of [[{ x: 0, z: 3 }, { x: 0, z: 5 }], [{ x: -2.6, z: 4 }, { x: -2.3, z: 6 }], [{ x: 1, z: -1 }, { x: 3, z: 2 }]] as const) {
      const aside = createRun();
      const pupil = aside.combat.spawn("boss", kneels);
      Object.assign(aside.combat.player.pos, stands);
      aside.encounter.boss = pupil;
      aside.encounter.stage = "boss";
      pupil.beg();
      aside.npc.receive();
      pupil.receive();
      for (let t = 0; t < 22; t += FIXED_STEP) {
        aside.combat.update(FIXED_STEP, still);
        aside.encounter.update(FIXED_STEP);
      }
      expect(Math.hypot(aside.combat.player.pos.x - stands.x, aside.combat.player.pos.z - stands.z)).toBeLessThan(0.1);
      expect(Math.hypot(pupil.pos.x - WAY.behind.x, pupil.pos.z - WAY.behind.z)).toBeLessThan(0.5);
    }
  });

  it("is reached on foot in every ending, and soon", () => {
    const seen: Record<string, number> = {};
    let slowest = 0;
    let [words, allies] = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const burn = (ids: string[]) => (seed % 3 ? ids[seed % ids.length]! : (ids.find((id) => id === "ten-su-phu" || id === "loi-the") ?? ids[0]!));
      let open = 0;
      const run = play(seed, { parry: (seed % 10) / 10, extract: seed % 2 === 0, plea: seed % 4 ? "wait" : "give", burn }, 900, ({ encounter, npc }) => {
        npc.events.on("line", (line) => (words += Number(line.id.startsWith("way-"))));
        encounter.events.on("way", (way) => way && (open = encounter.time));
      });
      expect(run.summary, `seed ${seed}`).not.toBeNull();
      seen[run.summary!.ending] = (seen[run.summary!.ending] ?? 0) + 1;
      if (run.summary!.survived && run.npc.state.allegiance === "Ally" && !run.npc.state.defeated) allies += 1;
      if (run.summary!.survived) slowest = Math.max(slowest, run.summary!.time - open);
    }
    expect(Object.keys(seen).length, JSON.stringify(seen)).toBeGreaterThanOrEqual(4);
    expect(slowest).toBeLessThan(9);
    // His word at the gate is part of it.
    expect(words).toBe(allies);
    expect(allies).toBeGreaterThan(20);
  });

  it("lets the master see his lesson in the wrong hands, once", () => {
    const { encounter, npc } = createRun();
    const said: string[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    encounter.startBoss();
    encounter.boss!.state = "approach";
    encounter.boss!.force("s_thiem");
    encounter.boss!.force("s_nguyet");
    expect(said.filter((id) => id === "borrowed-ally")).toHaveLength(1);
  });

  it("never lets a word with the hostile master end the run before he can fight", () => {
    for (const wait of [0.3, 1, 1.6, 2.2]) {
      const { combat, encounter, npc, memory } = createRun();
      const run = (seconds: number) => {
        for (let t = 0; t < seconds; t += FIXED_STEP) {
          combat.composure = 100;
          combat.update(FIXED_STEP, still);
          encounter.update(FIXED_STEP);
        }
      };
      encounter.begin();
      for (const enemy of combat.enemies) enemy.hit(1e6, 0, 0);
      encounter.startBoss();
      encounter.boss!.hit(1e6, 0, 0);
      run(0.2);
      expect(encounter.stage).toBe("aftermath");
      memory.purge("ten-su-phu");
      for (let i = 0; i < 900 && npc.state.allegiance !== "Hostile"; i++) run(FIXED_STEP);
      run(wait);
      npc.talk();
      run(1);
      npc.closeTalk();
      run(6);
      expect(encounter.stage).toBe("aftermath");
      expect(encounter.mentorFoe).not.toBeNull();
    }
  });

  it("lets the dead have the last word", () => {
    let spoken = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const died: { kind: string; at: number }[] = [];
      const said: { id: string; at: number }[] = [];
      const over: string[] = [];
      const run = play(seed, { parry: 0.6, extract: true }, 600, ({ combat, npc, encounter }) => {
        combat.events.on("enemyHit", ({ enemy, killed }) => killed && died.push({ kind: enemy.def.kind, at: encounter.time }));
        npc.events.on("line", (line) => {
          said.push({ id: line.id, at: encounter.time });
          // Being recognised, emptied or beaten while the pupil still falls is worth breaking it for.
          if (encounter.hushed && !/^(known|hollow|defeated)/.test(line.id)) over.push(line.id);
        });
        // The natural finisher: the last blow is a memory in flames, and it turns to ash in the silence.
        combat.events.on("enemyHit", ({ enemy }) => {
          if (enemy.def.kind === "boss" && enemy.hp < 200 && seed % 2) combat.sacrifice(seed % 5);
        });
      });
      expect(run.summary).not.toBeNull();
      expect(over, `seed ${seed}`).toEqual([]);
      const boss = died.find((d) => d.kind === "boss")!;
      // None, when every one of them was robbed instead.
      const lastSoldier = died.filter((d) => d.kind === "grunt").at(-1);
      const after = (t: number, within: number) => said.filter((line) => line.at >= t && line.at < t + within).map((line) => line.id);
      expect(after(boss.at, 3).filter((id) => /^(purge|turn|down|hollow-down|engage)/.test(id)), `seed ${seed}`).toEqual([]);
      if (lastSoldier) expect(after(lastSoldier.at, 1.5).filter((id) => id.startsWith("wave")), `seed ${seed}`).toEqual([]);
      // Whatever else he had to say first, his word for the dead is not forgotten, unless he has to fight or is asked.
      spoken += after(boss.at, 9).some((id) => /^(hollow-)?down/.test(id)) ? 1 : 0;
    }
    // Nobody keeps silent for good, either.
    expect(spoken).toBeGreaterThanOrEqual(19);
  });

  it("does not lose the master's own last words when both fall in one blow", () => {
    const run = createRun();
    run.memory.purge("ten-su-phu");
    run.encounter.startBoss();
    const go = (seconds: number) => {
      for (let t = 0; t < seconds; t += FIXED_STEP) {
        run.combat.composure = 100;
        run.encounter.update(FIXED_STEP);
      }
    };
    go(14);
    const said: string[] = [];
    run.npc.events.on("line", (line) => said.push(line.id));
    run.combat.enemies.forEach((e) => e.hit(1e6, 0, 0));
    go(6);
    expect(said.some((id) => id.startsWith("defeated"))).toBe(true);
  });

  it("lets every one of the master's lines be heard before the next", () => {
    /** Everything he says from now on, with its time. */
    const listen = ({ npc, encounter }: ReturnType<typeof createRun>) => {
      const said: { id: string; at: number }[] = [];
      npc.events.on("line", (line) => said.push({ id: line.id, at: encounter.time }));
      return said;
    };
    const go = (run: ReturnType<typeof createRun>, seconds: number) => {
      for (let t = 0; t < seconds; t += FIXED_STEP) {
        run.combat.composure = 100;
        run.encounter.update(FIXED_STEP);
      }
    };
    const kill = (run: ReturnType<typeof createRun>) => run.combat.enemies.forEach((e) => e.alive && e.hit(1e6, 0, 0));

    // A memory burned to win the wave: his answer comes 0.9 s after the last blow.
    const wave = createRun();
    wave.encounter.begin();
    kill(wave);
    go(wave, 2);
    kill(wave);
    const first = listen(wave);
    go(wave, 0.9);
    wave.memory.purge("nhat-thiem", true);
    go(wave, 13);
    expect(first.slice(0, 3).map((l) => l.id)).toEqual(["purge-willing", "wave-ally", "boss-ally"]);
    expect(first[1]!.at - first[0]!.at).toBeGreaterThan(3);

    // He knows him again while the boss is still falling: nothing talks over that.
    const reunion = createRun();
    reunion.memory.purge("ten-su-phu");
    reunion.encounter.startBoss();
    go(reunion, 14);
    expect(reunion.encounter.mentorFoe?.alive).toBe(true);
    reunion.encounter.boss!.hit(1e6, 0, 0);
    go(reunion, 0.5);
    const second = listen(reunion);
    reunion.encounter.mentorFoe!.leave();
    reunion.npc.recognise();
    go(reunion, 9);
    expect(second.map((l) => l.id).slice(0, 2)).toEqual(["known", "down-ally"]);
    expect(second[1]!.at - second[0]!.at).toBeGreaterThan(4);

    // About to turn when the boss dies: his words over the dead come first, and in full.
    const turning = createRun();
    turning.encounter.startBoss();
    turning.memory.purge("ten-su-phu");
    go(turning, 11);
    turning.encounter.boss!.hit(1e6, 0, 0);
    const third = listen(turning);
    go(turning, 9);
    expect(third.map((l) => l.id).slice(0, 2)).toEqual(["down-hostile", "engage-after"]);
    expect(third[1]!.at - third[0]!.at).toBeGreaterThan(3);
  });

  it("does not send the next wave into a conversation", () => {
    const run = createRun();
    run.encounter.begin();
    for (const enemy of run.combat.enemies) enemy.hit(1e6, 0, 0);
    run.npc.talk();
    wait(run, 10);
    expect(run.encounter.wave).toBe(1);
    run.npc.closeTalk();
    wait(run, 2);
    expect(run.encounter.wave).toBe(2);
  });

  it("stops every walk when the run ends", () => {
    const { combat, enemy } = duel("grunt");
    for (let t = 0; t < 0.4; t += FIXED_STEP) combat.update(FIXED_STEP, { x: 1, z: 0 });
    expect(Math.hypot(combat.player.vel.x, combat.player.vel.z)).toBeGreaterThan(1);
    combat.settle();
    expect(combat.player.vel).toEqual({ x: 0, z: 0 });
    expect(combat.player.prev).toEqual(combat.player.pos);
    expect(enemy.speedNow).toBe(0);
  });
});

describe("Reading his own name", () => {
  /** Forty fights of one habit. */
  function habit(bot: Parameters<typeof play>[1], burned: string[] = []) {
    const sum = { gone: 0, broken: 0, devour: 0, remembered: 0, finished: 0, mostHalved: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      let halved = 0;
      const run = play(seed, bot, 600, ({ combat, memory }) => {
        for (const id of burned) memory.purge(id);
        combat.events.on("halved", () => (halved += 1));
        combat.events.on("strike", ({ move }) => move.id === "b_devour" && (sum.devour += 1));
        combat.events.on("recite", ({ how }) => {
          if (how === "gone") sum.gone += 1;
          if (how === "broken") sum.broken += 1;
        });
      });
      sum.mostHalved = Math.max(sum.mostHalved, halved);
      if (run.summary) sum.finished += 1;
      if (run.summary?.ending === "remembered") sum.remembered += 1;
    }
    return sum;
  }

  /** Lets him read once, and says what it gave him. */
  function read(before: (run: ReturnType<typeof duel>) => void, cut = false) {
    const run = duel("boss");
    const { enemy } = run;
    before(run);
    until(run, () => enemy.state === "recite", 3);
    const hp = enemy.hp;
    if (cut) enemy.hit(1, 0, 0);
    until(run, () => enemy.state !== "recite", 3);
    return enemy.hp - hp;
  }

  it("gives back what was cut out of him, never more, and nothing to whoever is cut off", () => {
    // A number and not RECITE.heal: with a heal of zero there is no threat.
    expect(read(({ enemy }) => enemy.hit(RECITE.after, 0, 0))).toBeGreaterThan(80);
    expect(read(({ enemy }) => enemy.hit(RECITE.after, 0, 0), true)).toBeLessThanOrEqual(0);
    const small = read((run) => {
      run.enemy.digest();
      for (let t = 0; t < 2.5; t += FIXED_STEP) run.combat.update(FIXED_STEP, still);
      until(run, () => run.enemy.state === "approach", 4);
      run.combat.composure = 100;
      run.enemy.hit(5, 0, 0);
    });
    expect(small).toBeLessThanOrEqual(5.01);
  });

  it("follows a swallow, and then he tries the stolen stroke first", () => {
    const run = duel("boss");
    const { combat, enemy } = run;
    enemy.hp = enemy.def.hp * 0.5;
    enemy.force("b_sweep");
    until(run, () => combat.swallowed.length === 1);
    const [stroke] = [...enemy.borrowed];
    // Hold him in his recovery while he chews, or he would eat again and use it up.
    for (let t = 0; t < 2.5; t += FIXED_STEP) {
      Object.assign(enemy, { state: "recover", time: 0 });
      combat.update(FIXED_STEP, still);
    }
    enemy.hit(1, 0, 0);
    expect(enemy.state).toBe("fading");
    until(run, () => enemy.state === "recite", 1);
    Object.assign(combat.player.pos, { x: enemy.pos.x * 0.6, z: enemy.pos.z * 0.6 });
    until(run, () => enemy.state !== "recite", 3);
    expect(enemy.move?.id).toBe(stroke);
  });

  it("can be cut off by either lesson, even with the master's staff in the ronin's face", () => {
    for (const slot of [0, 1]) {
      let cut = 0;
      for (let i = 0; i < 20; i++) {
        const run = duel("boss");
        const { combat, enemy } = run;
        for (let k = 0; k < i; k++) combat.update(FIXED_STEP, still);
        const { pos } = combat.player;
        combat.spawn("mentor", { x: pos.x + 2.4, z: pos.z }).state = "approach";
        combat.events.on("recite", ({ how }) => how === "broken" && (cut += 1));
        enemy.hit(RECITE.after, 0, 0);
        until(run, () => enemy.state === "recite" || enemy.state === "approach", 3);
        combat.composure = 100;
        // As far away as he can get.
        expect(Math.hypot(enemy.pos.x - pos.x, enemy.pos.z - pos.z)).toBeGreaterThan(8);
        combat.useSlot(slot);
        until(run, () => enemy.state !== "recite", 3);
      }
      expect(cut, `slot ${slot}`).toBe(20);
    }
  });

  it("is out of reach for a dash that a blow has stopped", () => {
    const run = duel("boss");
    const { combat, enemy } = run;
    enemy.hit(RECITE.after, 0, 0);
    until(run, () => enemy.state === "recite", 3);
    combat.useSlot(0);
    let cast = false;
    combat.events.on("skill", () => (cast = true));
    until(run, () => cast, 1);
    combat.player.kneel();
    for (let t = 0; t < 0.4; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    expect(enemy.state).toBe("recite");
  });

  it("is not saved by having melted away in front of a crescent", () => {
    const { combat, enemy } = duel("boss");
    const bolt = { pos: { ...enemy.pos }, prev: { ...enemy.pos }, yaw: 0, speed: 0, life: 9, damage: 10, struck: new Set<typeof enemy>() };
    enemy.hit(RECITE.after, 0, 0);
    expect(enemy.state).toBe("fading");
    combat.projectiles.push(bolt as never);
    combat.update(FIXED_STEP, still);
    expect(bolt.struck.size).toBe(0);
  });

  it("cannot be stopped by feet alone, and costs whoever knows only one key everything", () => {
    const { gone, broken, remembered, finished } = habit({ parry: 0, extract: false, skills: "never" });
    expect(gone / 40).toBeGreaterThan(3);
    expect(broken / gone).toBeLessThan(0.1);
    expect(remembered).toBeLessThanOrEqual(8);
    expect(finished).toBe(40);
  });

  it("is cut off by the master's lessons, and mostly not without them", () => {
    const kept = habit({ parry: 0.5, extract: true, skills: "reading" });
    const lost = habit({ parry: 0.5, extract: true, skills: "reading" }, ["nhat-thiem", "nguyet-luan"]);
    expect(kept.broken / kept.gone).toBeGreaterThan(0.7);
    expect(lost.broken / lost.gone).toBeLessThan(0.5);
    // Half his name goes only once, however much strength he reads back.
    expect(Math.max(kept.mostHalved, lost.mostHalved)).toBe(1);
  });

  it("brings the stroke he needs room for", () => {
    expect(habit({ parry: 0, extract: true }).devour / 40).toBeGreaterThan(0.6);
  });

  it("goes on through a mercy, but not through a fire in his belly", () => {
    const run = duel("boss");
    const { combat, enemy, memory } = run;
    enemy.digest();
    // He still tastes what he has eaten, and says so first.
    enemy.hit(1, 0, 0);
    expect(enemy.state).not.toBe("fading");
    for (let t = 0; t < 2.5; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    until(run, () => enemy.state === "approach", 4);
    combat.composure = 100;
    enemy.hit(1, 0, 0);
    expect(enemy.state).toBe("fading");
    combat.recover();
    enemy.falter();
    enemy.interrupt(0, 5);
    expect(enemy.state).toBe("fading");
    expect(combat.target).toBeNull();
    const hp = enemy.hp;
    enemy.hit(200, 0, 0);
    expect(enemy.hp).toBe(hp);
    combat.swallowed.push("nhat-thiem");
    memory.purge("nhat-thiem", true);
    expect(enemy.hp).toBeLessThanOrEqual(hp - INNER_FIRE);
    // He comes back far away, inside the ring, and one cut is enough to open him.
    until(run, () => enemy.state === "recite", 1);
    expect(Math.hypot(enemy.pos.x, enemy.pos.z)).toBeLessThanOrEqual(RECITE.edge + 0.01);
    expect(Math.hypot(enemy.pos.x - combat.player.pos.x, enemy.pos.z - combat.player.pos.z)).toBeGreaterThan(6);
    enemy.hit(1, 0, 0);
    expect(enemy.state).toBe("stagger");
    expect(combat.extractState).toBeNull();
  });
});

describe("Full run", () => {
  it("can be won by a good player with the self intact", () => {
    const runs = [1, 2, 3, 4, 5, 6].map((seed) => play(seed, { parry: 0.85, extract: true }));
    for (const run of runs) {
      expect(run.summary?.survived).toBe(true);
      expect(run.extracts).toBeGreaterThan(0);
    }
    expect(runs.some((run) => run.summary?.ending === "remembered")).toBe(true);
  });

  it("makes a careless player burn, but still lets most finish", () => {
    const runs = [1, 2, 3, 4, 5, 6].map((seed) => play(seed, { parry: 0, extract: true }));
    expect(runs.every((run) => run.summary !== null)).toBe(true);
    const burns = runs.reduce((sum, run) => sum + run.memory.state.purges, 0) / runs.length;
    expect(burns).toBeGreaterThanOrEqual(1);
    expect(runs.filter((run) => run.summary!.survived).length).toBeGreaterThanOrEqual(3);
  });

  it("brings the Mentor into the fight when a Bond burns first", () => {
    const run = play(3, {
      parry: 0,
      extract: false,
      burn: (ids) => ids.find((id) => id === "ten-su-phu" || id === "loi-the") ?? ids[0]!,
    });
    expect(run.memory.state.purges).toBeGreaterThan(0);
    expect(run.npc.state.allegiance).toBe("Hostile");
    expect(run.encounter.mentorFoe).not.toBeNull();
    expect(run.summary?.ending).not.toBe("remembered");
  });

  it("is deterministic for a seed", () => {
    const a = play(9, { parry: 0.5, extract: true });
    const b = play(9, { parry: 0.5, extract: true });
    expect(a.summary).toEqual(b.summary);
    expect(a.memory.state.log).toEqual(b.memory.state.log);
  });
});

describe("The fire that wins", () => {
  /** By hand, and all the way: the last cast, and then the memory is gone. */
  const throwIn = (run: ReturnType<typeof duel>, id: string) => {
    const index = run.memory.state.active.findIndex((card) => card?.id === id);
    run.combat.cooldowns.clear();
    expect(run.combat.sacrifice(index)).toBe(true);
    until(run, () => run.memory.find(id)!.decay === "Voided", 4);
  };

  it("takes two letters for good, and no reading brings them back", () => {
    const run = duel("boss");
    const { combat, enemy } = run;
    const charred = vi.fn();
    combat.events.on("charred", charred);
    // The dusk hits nobody. All of it is the fire.
    throwIn(run, "hoang-hon");
    expect(charred).toHaveBeenCalledOnce();
    expect(enemy.ash).toBe(1);
    expect(enemy.hp).toBe(ENEMIES.boss.hp - ASH.damage);
    // A cut and a reading: he gets back what the sword took, and not a letter more.
    enemy.hit(RECITE.after, 0, 0);
    enemy.hp = ENEMIES.boss.hp - ASH.damage - 10;
    until(run, () => enemy.state === "recite", 8);
    until(run, () => enemy.state !== "recite", 8);
    expect(enemy.hp).toBeCloseTo(ENEMIES.boss.hp - ASH.damage, 5);
    // Nor does he go off to read because of a fire.
    const other = duel("boss");
    other.enemy.hit(RECITE.after, 0, 0, true);
    expect(other.enemy.readings).toBe(0);
  });

  it("wants a memory of one's own, thrown by hand, at a boss who stands there", () => {
    const fallen = duel("boss");
    fallen.memory.purge("hoang-hon");
    expect(fallen.enemy).toMatchObject({ ash: 0, hp: ENEMIES.boss.hp });

    const stolen = duel("boss");
    stolen.memory.steal(STOLEN_CARDS.thich_hon!);
    const theirs = stolen.memory.state.active[4]!;
    expect(stolen.combat.feeds(theirs)).toBeNull();
    stolen.memory.purge(theirs.id, true);
    expect(stolen.enemy).toMatchObject({ ash: 0, hp: ENEMIES.boss.hp });

    const soldier = duel("grunt");
    expect(soldier.combat.feeds(soldier.memory.find("hoang-hon")!)).toBeNull();
    const early = duel("boss");
    early.enemy.state = "spawn";
    expect(early.combat.feeds(early.memory.find("hoang-hon")!)).toBeNull();
  });

  it("burns once and not twice when he had swallowed it", () => {
    const { combat, enemy, memory } = duel("boss");
    combat.swallowed.push("nguyet-luan");
    memory.purge("nguyet-luan", true);
    expect(enemy.hp).toBe(ENEMIES.boss.hp - ASH.damage);
    // After a fall it only burns his belly.
    const other = duel("boss");
    other.combat.swallowed.push("nguyet-luan");
    other.memory.purge("nguyet-luan");
    expect(other.enemy.hp).toBe(ENEMIES.boss.hp - INNER_FIRE);
    expect(other.enemy.ash).toBe(0);
  });

  it("still lets him ask, unless the name itself was the fire", () => {
    const run = duel("boss");
    run.enemy.hp = 200;
    run.memory.purge("hoang-hon", true);
    expect(run.enemy.state).toBe("begging");
    const last = duel("boss");
    last.enemy.hp = 200;
    last.memory.purge("ten-su-phu", true);
    expect(last.enemy.state).toBe("dead");
    expect(last.combat.answer).toBeNull();
  });

  it("does not drown the warning when it takes half his name", () => {
    const run = duel("boss");
    const { encounter, enemy, memory, npc } = run;
    encounter.boss = enemy;
    encounter.stage = "boss";
    const said: string[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    enemy.hp = 900;
    memory.purge("nhat-thiem", true);
    expect(enemy.enraged).toBe(true);
    // The word about the fire would have the box, and nobody would know why his memories go.
    expect(said).toEqual(["half-ally"]);
    const pass = (seconds: number) => {
      for (let t = 0; t < seconds; t += FIXED_STEP) encounter.update(FIXED_STEP);
    };
    // The next one may speak, but then he says it once more.
    pass(1);
    memory.purge("nguyet-luan", true);
    expect(said).toEqual(["half-ally", "purge-willing-2"]);
    pass(3);
    expect(said).toHaveLength(2);
    pass(0.4);
    expect(said.at(-1)).toBe("half-ally");
    pass(8);
    expect(said).toHaveLength(3);
  });

  it("is on the price tag only while it is true", () => {
    const { combat, enemy, memory, npc } = duel("boss");
    const card = memory.find("hoang-hon")!;
    const tag = () => previewBurn(card, memory, npc, { feeds: combat.feeds(card) !== null }).fate;
    expect(tag()).toEqual(["Xóa hẳn hai chữ trong tên nó."]);
    enemy.beg();
    expect(tag()).toEqual([]);
  });

  it("makes the fight shorter for everybody, and shortest for whoever keeps nothing", () => {
    const lessons = ["nhat-thiem", "nguyet-luan"];
    const fight = (parry: number, fires: string[]) => {
      let time = 0;
      let falls = 0;
      for (let seed = 1; seed <= 30; seed++) {
        let start = 0;
        play(seed, { parry, extract: true, plea: "wait", fires }, 600, ({ combat, encounter }) => {
          combat.events.on("lethal", () => (falls += Number(encounter.stage === "boss")));
          encounter.events.on("stage", (stage) => {
            if (stage === "boss") start = encounter.time;
            else if (stage === "aftermath") time += encounter.time - start;
          });
        });
      }
      return { time, falls };
    };
    for (const parry of [0.9, 0.1]) {
      const none = fight(parry, []);
      const dusk = fight(parry, ["hoang-hon"]);
      const cut = fight(parry, ["nhat-thiem"]);
      const three = fight(parry, [...lessons, "hoang-hon"]);
      const all = fight(parry, [...lessons, "hoang-hon", "ten-su-phu"]);
      expect(dusk.time).toBeLessThan(none.time * 0.9);
      expect(cut.time).toBeLessThan(none.time * 0.95);
      expect(three.time).toBeLessThan(none.time * 0.55);
      expect(all.time).toBeLessThan(none.time * 0.3);
      // The weak are tempted most.
      if (parry < 0.5) expect(three.falls).toBeLessThan(none.falls * 0.5);
    }
  });
});

describe("Whoever has been robbed", () => {
  const wait = (run: ReturnType<typeof duel>, seconds: number) => {
    for (let t = 0; t < seconds; t += FIXED_STEP) {
      run.combat.update(FIXED_STEP, still);
      run.encounter.update(FIXED_STEP);
    }
  };
  const rob = (run: ReturnType<typeof duel>, enemy = run.enemy) => {
    enemy.force("g_lunge");
    enemy.parried();
    run.combat.extractState = { enemy, left: 1 };
    expect(run.combat.tryExtract()).toBe(true);
  };
  const stand = (run: ReturnType<typeof duel>, enemy: { pos: { x: number; z: number } }) =>
    Object.assign(run.combat.player.pos, { x: enemy.pos.x * 0.8, z: enemy.pos.z * 0.8 });

  it("puts the blade down and goes to stand at a light", () => {
    const run = duel("grunt");
    const { combat, enemy } = run;
    rob(run);
    expect(enemy).toMatchObject({ state: "empty", alive: false });
    expect(combat.target).toBeNull();
    // Nobody can hurt him, and he hurts nobody.
    const { hp } = enemy;
    enemy.hit(50, 0, 1);
    expect(enemy.hp).toBe(hp);
    wait(run, 14);
    expect(LIGHTS.some((at) => Math.hypot(at.x - enemy.pos.x, at.z - enemy.pos.z) < 0.4)).toBe(true);
    // He looks into the light.
    expect(Math.abs(angleDelta(enemy.yaw, Math.atan2(enemy.pos.x, enemy.pos.z)))).toBeLessThan(0.2);
    expect(combat.composure).toBe(100);
    // Nobody walks through him.
    Object.assign(combat.player.pos, enemy.pos);
    combat.player.pos.x -= 0.1;
    wait(run, 0.1);
    expect(Math.hypot(combat.player.pos.x - enemy.pos.x, combat.player.pos.z - enemy.pos.z)).toBeGreaterThan(0.6);
  });

  it("each finds a light of his own, and the fight goes on without them", () => {
    const run = createRun(3);
    const { combat, encounter } = run;
    encounter.begin();
    const seconds = (n: number) => {
      for (let t = 0; t < n; t += FIXED_STEP) {
        combat.composure = 100;
        combat.update(FIXED_STEP, still);
        encounter.update(FIXED_STEP);
      }
    };
    for (let i = 0; i < 3; i++) {
      for (let t = 0; t < 12 && !combat.enemies.some((e) => e.alive && e.state !== "spawn"); t += 0.1) seconds(0.1);
      const enemy = combat.enemies.find((e) => e.alive)!;
      enemy.force("g_lunge");
      enemy.parried();
      combat.extractState = { enemy, left: 1 };
      expect(combat.tryExtract()).toBe(true);
    }
    seconds(9);
    expect(encounter.stage).toBe("boss");
    seconds(8);
    const lost = combat.enemies.filter((e) => e.state === "empty");
    expect(lost).toHaveLength(3);
    for (const [i, a] of lost.entries()) for (const b of lost.slice(i + 1)) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(3);
  });

  it("gets it back out of the hand that took it, says the rest of his sentence and goes home", () => {
    const run = duel("grunt");
    const { combat, encounter, enemy, memory, npc } = run;
    // Between the last soldier and the boss.
    encounter.stage = "wave";
    encounter.wave = 2;
    const said: string[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    const home = vi.fn();
    combat.events.on("home", home);
    rob(run);
    expect(combat.player.blade.id).toBe("cleaver");
    memory.togglePin("manh-thich-hon");
    // Not with the same key that has just taken it.
    expect(combat.giveBack()).toBe(false);
    wait(run, 3.1);
    // Not from across the courtyard.
    Object.assign(combat.player.pos, { x: -5, z: 5 });
    expect(combat.returnable).toBeNull();
    expect(combat.giveBack()).toBe(false);
    stand(run, enemy);
    expect(combat.returnable).toBe(enemy);
    const before = decideEnding(memory);
    expect(combat.giveBack()).toBe(true);
    expect(memory.find("manh-thich-hon")).toBeNull();
    expect(memory.state.anchors).toBe(1);
    expect(memory.state.log.at(-1)).toMatchObject({ kind: "returned" });
    expect(memory.gave).toBe(false);
    expect(decideEnding(memory)).toBe(before);
    expect(combat.player.blade.id).toBe("katana");
    expect(home).toHaveBeenCalledOnce();
    expect(enemy.state).toBe("home");
    expect(combat.sentHome).toBe(1);
    wait(run, 14);
    expect(enemy.state).toBe("left");
    expect(enemy.pos.z).toBeLessThan(-7.8);
    expect(said).toContain("returned");
    expect(new Set([0, 1, 2, 3, 4, 5].map((n) => wholeWords(n))).size).toBe(6);
  });

  it("walks round whoever stands in his way, there and back", () => {
    let [closest, pushed, late] = [Infinity, 0, 0];
    for (let i = 0; i < 40; i++) {
      const run = duel("grunt");
      const { combat, encounter, enemy } = run;
      encounter.stage = "wave";
      encounter.wave = 2;
      const angle = i * 2.4;
      const at = { x: Math.sin(angle) * (1 + (i % 5)), z: Math.cos(angle) * (1 + (i % 5)) };
      Object.assign(combat.player.pos, at);
      Object.assign(enemy.pos, { x: at.x + Math.sin(i) * 1.6, z: at.z + Math.cos(i) * 1.6 });
      rob(run);
      const from = { ...combat.player.pos };
      for (let t = 0; t < 14; t += FIXED_STEP) combat.update(FIXED_STEP, still);
      pushed = Math.max(pushed, Math.hypot(combat.player.pos.x - from.x, combat.player.pos.z - from.z));
      late += Number(!LIGHTS.some((l) => Math.hypot(l.x - enemy.pos.x, l.z - enemy.pos.z) < 0.6));
      // Between him and the gate, and the master in it.
      Object.assign(combat.player.pos, { x: enemy.pos.x * 0.72, z: enemy.pos.z * 0.72 });
      Object.assign(encounter.mentorAt, WAY.ahead);
      encounter.update(FIXED_STEP);
      expect(combat.bystander).toBe(encounter.mentorAt);
      expect(combat.giveBack()).toBe(true);
      for (let t = 0; t < 16 && enemy.state === "home"; t += FIXED_STEP) {
        combat.update(FIXED_STEP, still);
        for (const body of [combat.player.pos, encounter.mentorAt]) closest = Math.min(closest, Math.hypot(enemy.pos.x - body.x, enemy.pos.z - body.z));
      }
      expect(enemy.state, `theft ${i}`).toBe("left");
    }
    expect(pushed).toBeLessThan(0.1);
    expect(closest).toBeGreaterThan(0.85);
    expect(late).toBe(0);
  });

  it("gets away even when somebody stands in the gate", () => {
    for (const x of [-1.5, 0, 1.5]) {
      const run = duel("grunt");
      const { combat, encounter, enemy } = run;
      encounter.stage = "wave";
      encounter.wave = 2;
      rob(run);
      for (let t = 0; t < 12; t += FIXED_STEP) combat.update(FIXED_STEP, still);
      stand(run, enemy);
      expect(combat.giveBack()).toBe(true);
      Object.assign(combat.player.pos, { x, z: -6.3 });
      combat.bystander = { ...WAY.ahead };
      let t = 0;
      for (; t < 22 && enemy.state === "home"; t += FIXED_STEP) combat.update(FIXED_STEP, still);
      expect(enemy.state, `ronin at ${x}`).toBe("left");
      expect(t).toBeLessThan(19);
    }
  });

  it("is lost for good once another man's words are written over his", () => {
    const run = duel("grunt");
    const { combat, enemy } = run;
    rob(run);
    const second = combat.spawn("grunt", { x: 2, z: 0 });
    second.state = "approach";
    // Nobody gives anything back in a fight.
    stand(run, enemy);
    expect(combat.returnable).toBeNull();
    rob(run, second);
    wait(run, 12);
    stand(run, enemy);
    expect(combat.returnable).toBeNull();
    stand(run, second);
    expect(combat.returnable).toBe(second);
  });

  it("has his move back when it burns in a fall, and not when it is burned by hand", () => {
    const fall = duel("grunt");
    rob(fall);
    const card = fall.memory.find("manh-thich-hon")!;
    expect(fall.combat.ownerOf(card)).toBe(fall.enemy);
    const price = previewBurn(card, fall.memory, fall.npc, { owner: "Kẻ Vô Danh", home: true });
    expect(price.fate).toEqual(["Người lính nhớ ra mình là ai, và về nhà."]);
    expect(price.body.join()).not.toContain("Đoạt lại lần nữa");
    fall.memory.purge("manh-thich-hon");
    expect(fall.enemy.state).toBe("home");

    const thrown = duel("grunt");
    rob(thrown);
    thrown.memory.purge("manh-thich-hon", true);
    expect(thrown.enemy.state).toBe("empty");
    wait(thrown, 12);
    stand(thrown, thrown.enemy);
    expect(thrown.combat.returnable).toBeNull();
    expect(thrown.combat.abandoned).toBe(1);
  });

  it("is on the last page, at his lantern or on his way", () => {
    const { memory } = createRun();
    const text = (over: object) => endingText(memory, { ending: "remembered", survived: true, mentorDefeated: false, mentorKnew: false, ...over });
    expect(text({ soldiers: "home" })).toContain("nhớ ra đường về");
    expect(text({ soldiers: "lost" })).toContain("một người lính đứng bên cây đèn đá");
    expect(text({ soldiers: "several" })).toContain("mấy người lính");
    expect(text({ soldiers: "lost", survived: false })).not.toContain("đèn đá");
    // Whoever still carries him down the mountain is told about that.
    memory.steal({ ...STOLEN_CARDS.thich_hon!, voice: 2 });
    expect(text({ soldiers: "lost" })).not.toContain("đèn đá");
  });

  it("makes the soldiers' part shorter for whoever can parry", () => {
    const measure = (extract: boolean) => {
      let time = 0;
      let hits = 0;
      for (let seed = 1; seed <= 60; seed++) {
        play(seed, { parry: 0.9, extract }, 600, ({ combat, encounter }) => {
          let over = false;
          combat.events.on("playerHit", () => (hits += Number(!over)));
          encounter.events.on("stage", (stage) => {
            if (stage !== "boss") return;
            over = true;
            time += encounter.time;
          });
        });
      }
      return { time: time / 60, hits: hits / 60 };
    };
    const [robs, kills] = [measure(true), measure(false)];
    expect(robs.time).toBeLessThan(kills.time - 1.5);
    expect(robs.hits).toBeLessThan(kills.hits + 0.1);
  });
});

describe("The voice under the gate", () => {
  /** The last soldier has just fallen, and the ronin stands in the middle. */
  const alone = (before: (run: ReturnType<typeof createRun>) => void = () => {}) => {
    const run = createRun();
    before(run);
    const { combat, encounter, npc } = run;
    const said: string[] = [];
    const calls: { n: number; at: number }[] = [];
    npc.events.on("line", (line) => said.push(line.id));
    encounter.events.on("calls", (n) => calls.push({ n, at: encounter.time }));
    const go = (seconds: number) => {
      for (let t = 0; t < seconds; t += FIXED_STEP) {
        combat.composure = 100;
        combat.update(FIXED_STEP, still);
        encounter.update(FIXED_STEP);
      }
    };
    const kill = () => combat.enemies.forEach((e) => e.alive && e.hit(1e6, 0, 0));
    encounter.begin();
    go(0.2);
    kill();
    go(2);
    Object.assign(combat.player.pos, { x: 0, z: 1 });
    kill();
    said.length = 0;
    return { ...run, said, calls, go };
  };

  it("calls three times into the silence, and comes when nobody answers", () => {
    const { calls, combat, encounter, go, said } = alone();
    go(CALLS[0] - 0.2);
    expect(said).toEqual(["wave-ally"]);
    expect(calls).toHaveLength(0);
    go(5);
    expect(calls.map((c) => c.n)).toEqual([1, 2, 3]);
    expect(encounter.stage).toBe("boss");
    const boss = encounter.boss!;
    expect(combat.answered).toBe(false);
    // It has to look for him: open for a moment, and nothing to steal.
    go(SPAWN_TIME + 0.1);
    expect(boss.state).toBe("stagger");
    expect(combat.extractState).toBeNull();
    go(1.3);
    expect(boss.state).not.toBe("stagger");
    go(2);
    expect(said).toEqual(["wave-ally", "boss-ally", "unanswered"]);
  });

  it("takes yes for an answer, but not from a key that is still being mashed", () => {
    const { combat, encounter, go, said } = alone();
    go(CALLS[0] + 0.5);
    expect(encounter.answer()).toBe(false);
    go(CALLS[1] - CALLS[0] - 0.4);
    expect(encounter.calling).toBe(true);
    expect(encounter.answer()).toBe(false);
    go(CALL_DEAF);
    expect(encounter.answer()).toBe(true);
    expect(encounter.stage).toBe("boss");
    expect(said.at(-1)).toBe("answered");
    expect(combat.answered).toBe(true);
    go(SPAWN_TIME + 0.1);
    expect(encounter.boss!.state).not.toBe("stagger");
    // Every hit is a meal, long before half his name is gone.
    const boss = encounter.boss!;
    boss.pos.x = 0;
    boss.pos.z = -1;
    boss.force("b_sweep");
    const swallowed = vi.fn();
    combat.events.on("swallow", swallowed);
    Object.assign(combat.player.pos, { x: 0, z: 0.4 });
    for (let t = 0; t < 2 && !swallowed.mock.calls.length; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    expect(swallowed).toHaveBeenCalledOnce();
    expect(boss.enraged).toBe(false);
  });

  it("gives the name back when it falls, and never before", () => {
    const text = (line: { text: string }) => line.text;
    const run = alone();
    const words: string[] = [];
    run.npc.events.on("line", (line) => words.push(text(line)));
    run.go(CALLS[1] + CALL_DEAF + 0.2);
    run.encounter.answer();
    run.go(3);
    expect(words.join()).not.toContain("Vãn Quy");
    run.encounter.boss!.hit(1e6, 0, 0);
    run.go(EULOGY + 0.2);
    expect(run.said.at(-1)).toBe("down-named");
    expect(words.at(-1)).toContain("Vãn Quy");
    let summary: RunSummary | null = null;
    run.encounter.events.on("ended", (s) => (summary = s));
    run.encounter.finish(true);
    expect(exportRun(run.memory, summary)).toContain("**Tên:** Vãn Quy");
    // Whoever said nothing never learns it.
    const silent = alone();
    silent.go(10);
    silent.encounter.boss!.hit(1e6, 0, 0);
    silent.go(EULOGY + 0.2);
    expect(silent.said.at(-1)).toBe("down-ally");
    silent.encounter.events.on("ended", (s) => (summary = s));
    silent.encounter.finish(true);
    expect(exportRun(silent.memory, summary)).not.toContain("Vãn Quy");
  });

  it("is the only one who eats, whatever the ronin has answered", () => {
    const run = duel("mentor");
    const { combat, enemy } = run;
    combat.answered = true;
    const swallowed = vi.fn();
    combat.events.on("swallow", swallowed);
    for (let i = 0; i < 3; i++) {
      combat.composure = 100;
      Object.assign(enemy.pos, { x: combat.player.pos.x, z: combat.player.pos.z - 1.6 });
      enemy.force("m_staff");
      until(run, () => enemy.state !== "windup" && enemy.state !== "active");
      expect(combat.composure).toBeLessThan(100);
      for (let t = 0; t < 1.2; t += FIXED_STEP) combat.update(FIXED_STEP, still);
    }
    expect(swallowed).not.toHaveBeenCalled();
    expect(combat.swallowed).toEqual([]);
  });

  it("lets a soldier finish, and a second tap for him is no answer", () => {
    for (const at of [3.2, CALLS[0] - 0.4, CALLS[1] + CALL_DEAF + 0.1, 8.4]) {
      const run = alone();
      const { combat, encounter, memory, calls, go } = run;
      const soldier = combat.spawn("grunt", { x: 3, z: 3 });
      soldier.state = "approach";
      memory.steal({ ...STOLEN_CARDS.thich_hon!, voice: soldier.face });
      soldier.stolen.add("g_lunge");
      soldier.empty({ x: 3, z: 3 });
      go(at);
      expect(encounter.stage).toBe("wave");
      Object.assign(combat.player.pos, { x: 2, z: 2 });
      const before = calls.length;
      expect(combat.giveBack(), `gift at ${at}`).toBe(true);
      go(0.15);
      expect(encounter.calling).toBe(false);
      expect(encounter.answer()).toBe(false);
      go(3.9);
      expect(calls.length, `gift at ${at}`).toBe(before);
      expect(encounter.stage).toBe("wave");
      go(12);
      expect(encounter.stage).toBe("boss");
      expect(calls).toHaveLength(3);
    }
  });

  it("can still be answered after a late gift, and never cuts the master's word about it", () => {
    for (const at of [3.2, 4.8, 6, 7.2, 8.1, 8.4, 8.8])
      for (const answers of [true, false]) {
        const run = alone();
        const { combat, encounter, memory, npc, go } = run;
        const soldier = combat.spawn("grunt", { x: 3, z: 3 });
        soldier.state = "approach";
        memory.steal({ ...STOLEN_CARDS.thich_hon!, voice: soldier.face });
        soldier.stolen.add("g_lunge");
        soldier.empty({ x: 3, z: 3 });
        go(at);
        Object.assign(combat.player.pos, { x: 2, z: 2 });
        expect(combat.giveBack(), `gift at ${at}`).toBe(true);
        let word = Infinity;
        let next = Infinity;
        let open = 0;
        let t = 0;
        npc.events.on("line", ({ id }) => id === "returned" && (word = t));
        encounter.events.on("calls", () => (next = Math.min(next, t)));
        for (; t < 20 && encounter.stage === "wave"; t += FIXED_STEP) {
          go(FIXED_STEP);
          if (encounter.calling) open += FIXED_STEP;
          if (answers && open > CALL_DEAF + 0.05) expect(encounter.answer(), `answer after a gift at ${at}`).toBe(true);
        }
        next = Math.min(next, t);
        expect(encounter.stage).toBe("boss");
        expect(word, `his word after a gift at ${at}`).toBeLessThan(5);
        expect(next - word, `his word after a gift at ${at}`).toBeGreaterThan(3);
        if (!answers) expect(open).toBeGreaterThan(CALL_DEAF + 1);
      }
  });

  it("is spoken of truthfully", () => {
    // He warns in every world before it calls.
    const dark = alone(({ memory }) => ["hoang-hon", "ho-soi-trang"].forEach((id) => memory.purge(id)));
    const words: string[] = [];
    dark.npc.events.on("line", (line) => words.push(line.text));
    dark.go(CALLS[0]);
    expect(words.join()).toContain("Đừng thưa");
    // At half its name it has been eating for a long time.
    for (const [answers, id] of [[true, "half-answered"], [false, "half-ally"]] as const) {
      const run = alone();
      run.go(CALLS[1] + CALL_DEAF + 0.1);
      if (answers) expect(run.encounter.answer()).toBe(true);
      run.go(6);
      run.said.length = 0;
      run.npc.bark("bossHalf");
      expect(run.said).toEqual([id]);
    }
  });

  it("does not hold up somebody who walks on", () => {
    const early = alone();
    early.go(2);
    Object.assign(early.combat.player.pos, { x: 0, z: -3.4 });
    early.go(0.1);
    expect(early.encounter.stage).toBe("boss");
    // It had not called yet: nobody has kept silent, and nobody is praised.
    expect(early.calls).toHaveLength(0);
    expect(early.encounter.boss!.unsure).toBe(false);
    // Whoever has won up there has not walked anywhere.
    const north = alone();
    Object.assign(north.combat.player.pos, { x: 0, z: -5 });
    north.go(CALLS[0] + 0.4);
    expect(north.encounter.stage).toBe("wave");
    expect(north.calls).toHaveLength(1);
    Object.assign(north.combat.player.pos, { x: 0, z: 0 });
    north.go(0.1);
    Object.assign(north.combat.player.pos, { x: 0, z: -3.2 });
    north.go(0.1);
    expect(north.encounter.stage).toBe("boss");
    expect(north.encounter.boss!.unsure).toBe(true);
  });

  it("waits while somebody is talking, and calls a stranger's pupil too", () => {
    const talking = alone();
    talking.go(CALLS[1] + 0.1);
    talking.npc.talk();
    talking.go(20);
    expect(talking.encounter.stage).toBe("wave");
    expect(talking.encounter.answer()).toBe(false);
    talking.npc.closeTalk();
    talking.go(1);
    expect(talking.encounter.answer()).toBe(true);

    const stranger = alone(({ memory }) => memory.purge("ten-su-phu"));
    stranger.go(CALLS[2] + 0.1);
    expect(stranger.calls).toHaveLength(3);
    expect(stranger.encounter.answer()).toBe(true);
    expect(stranger.said).not.toContain("answered");
    // Taken out of the scene by a script, it is simply there.
    const plain = createRun();
    plain.encounter.startBoss();
    expect(plain.encounter.boss!.unsure).toBe(false);
    expect(plain.combat.answered).toBe(false);
  });

  it("makes an answer dearer, and not deadly", () => {
    const measure = (answers: boolean, parry: number) => {
      let [falls, eaten] = [0, 0];
      for (let seed = 1; seed <= 60; seed++) {
        play(seed, { parry, extract: true, plea: "wait", answers }, 600, ({ combat, encounter }) => {
          combat.events.on("lethal", () => (falls += Number(encounter.stage === "boss")));
          combat.events.on("swallow", () => (eaten += 1));
        });
      }
      return { falls: falls / 60, eaten: eaten / 60 };
    };
    for (const parry of [0.9, 0.5]) {
      const [yes, no] = [measure(true, parry), measure(false, parry)];
      expect(yes.eaten).toBeGreaterThan(no.eaten + 0.5);
      expect(yes.falls).toBeLessThan(no.falls + 0.35);
    }
  });
});
