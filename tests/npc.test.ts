import { describe, expect, it, vi } from "vitest";
import { SKILLS, STOLEN_CARDS } from "../src/game/combat/moves";
import type { Soundscape } from "../src/game/audio/Soundscape";
import { waitsFor, wireSound } from "../src/game/audio/wireSound";
import { MemoryEngine } from "../src/game/engine/MemoryEngine";
import { bossSays } from "../src/game/narrative/bossVoice";
import { previewBurn } from "../src/game/narrative/consequences";
import { DIALOGUE } from "../src/game/narrative/dialogue";
import { decideEnding, ENDINGS, endingText } from "../src/game/narrative/endings";
import { HOSTILE_DELAY, NPCSystem, TURN_BEAT } from "../src/game/narrative/NPCSystem";
import { rememberEnding, seenEndings } from "../src/game/narrative/seenEndings";
import { objectiveFor } from "../src/game/narrative/objective";
import type { SpokenLine } from "../src/game/narrative/NPCSystem";
import type { SkillId } from "../src/game/types";
import { createRun } from "./helpers";

function setup() {
  const memory = new MemoryEngine();
  const npc = new NPCSystem(memory);
  const lines: SpokenLine[] = [];
  npc.events.on("line", (line) => lines.push(line));
  return { memory, npc, lines, last: () => lines.at(-1)! };
}

describe("Mentor", () => {
  it("starts as an Ally with hints and a support buff", () => {
    const { npc } = setup();
    expect(npc.state).toMatchObject({ allegiance: "Ally", hints: true });
    expect(npc.state.buff).not.toBeNull();
  });

  it("is disappointed and stops hinting when a Combat memory burns", () => {
    const { memory, npc, last } = setup();
    memory.purge("nhat-thiem");
    expect(npc.state).toMatchObject({ allegiance: "Ally", hints: false });
    expect(npc.state.buff).not.toBeNull();
    expect(last().id).toBe("purge-combat");
    npc.talk();
    expect(last().id).toBe("ally-combat-lost");
  });

  it("speaks less and darker with every World memory burned", () => {
    const { memory, npc, last } = setup();
    const lengths: number[] = [];
    npc.talk();
    lengths.push(last().text.length);
    for (const id of ["hoang-hon", "ho-soi-trang", "den-long"]) {
      memory.purge(id);
      npc.talk();
      lengths.push(last().text.length);
    }
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a));
    expect(npc.state.allegiance).toBe("Ally");
  });

  it("goes Ally -> Stranger at once and Hostile after the delay when a Bond burns", () => {
    const { memory, npc, last } = setup();
    memory.purge("ten-su-phu");
    expect(npc.state).toMatchObject({ allegiance: "Stranger", buff: null, hints: false });
    expect(last()).toMatchObject({ id: "turn-stranger-name", speaker: "Người cầm đèn" });
    npc.update(HOSTILE_DELAY - 0.1);
    expect(npc.state.allegiance).toBe("Stranger");
    npc.update(0.2);
    expect(npc.state.allegiance).toBe("Hostile");
  });

  it("turns Hostile immediately when the second Bond burns", () => {
    const { memory, npc } = setup();
    memory.purge("loi-the");
    memory.purge("ten-su-phu");
    expect(npc.state.allegiance).toBe("Hostile");
  });

  it("waits for the boss stage before drawing his staff", () => {
    const { memory, npc, last } = setup();
    let engaged = 0;
    npc.events.on("engage", () => (engaged += 1));
    npc.setStage("wave");
    memory.purge("ten-su-phu");
    npc.update(HOSTILE_DELAY + 1);
    expect(engaged).toBe(0);
    npc.setStage("boss");
    expect(engaged).toBe(1);
    expect(last().id).toBe("engage-boss");
    npc.setStage("aftermath");
    expect(engaged).toBe(1);
  });

  it("lets the line that turns him be heard before he attacks", () => {
    const { memory, npc, last } = setup();
    let engaged = 0;
    npc.events.on("engage", () => (engaged += 1));
    npc.setStage("boss");
    memory.purge("ten-su-phu");
    npc.update(HOSTILE_DELAY + 0.1);
    expect(last().id).toBe("turn-hostile");
    expect(engaged).toBe(0);
    npc.update(TURN_BEAT + 0.1);
    expect(last().id).toBe("engage-boss");
    expect(engaged).toBe(1);
  });

  it("knows the boss is dead when he is asked", () => {
    const talkAfter = (...burned: string[]) => {
      const { memory, npc, last } = setup();
      for (const id of burned) memory.purge(id);
      npc.setStage("aftermath");
      npc.talk();
      // He asks about what burned first. After that he says what he has to say.
      if (last().id.startsWith("ask-")) npc.choose("right"), npc.closeTalk(), npc.talk();
      return last().id;
    };
    expect(talkAfter()).toBe("after-greet");
    expect(talkAfter("nhat-thiem")).toBe("after-combat");
    expect(talkAfter("hoang-hon")).toBe("after-world");
    expect(talkAfter("hoang-hon", "nhat-thiem", "ho-soi-trang")).toBe("after-world");
    expect(talkAfter("hoang-hon", "ho-soi-trang", "den-long")).toBe("after-white");
  });

  it("is named in the objective while he has to be beaten", () => {
    const { memory, npc } = setup();
    expect(objectiveFor("prologue", npc.state, false, npc.speaker)).toContain("Nói chuyện");
    expect(objectiveFor("prologue", npc.state, true, npc.speaker)).toBe("Bước vào giữa sân");
    npc.setStage("aftermath");
    expect(objectiveFor("aftermath", npc.state, true, npc.speaker)).toBe("Lắng nghe điều còn lại");
    memory.purge("ten-su-phu");
    expect(objectiveFor("aftermath", npc.state, true, npc.speaker)).toContain("Giữ khoảng cách");
    npc.update(HOSTILE_DELAY + 0.1);
    npc.update(TURN_BEAT + 0.1);
    expect(objectiveFor("boss", npc.state, true, npc.speaker)).toBe("Hạ Kẻ Nuốt Tên và Người cầm đèn");
    expect(objectiveFor("aftermath", npc.state, true, npc.speaker)).toBe("Hạ Người cầm đèn");
    npc.defeat();
    expect(objectiveFor("aftermath", npc.state, true, npc.speaker, false, true)).toBe("Qua cổng, xuống núi");
    expect(objectiveFor("aftermath", setup().npc.state, true, "", false, true)).toBe("Theo đèn ra cổng");
  });

  it("answers to his name for as long as he lives, each time from where he stands", () => {
    const called = (...burned: string[]) => {
      const { memory, npc, last } = setup();
      for (const id of burned) memory.purge(id);
      expect(npc.bark("called")).toBe(true);
      return last().id;
    };
    const world = ["hoang-hon", "ho-soi-trang"];
    expect(called()).toBe("called-ally");
    expect(called("hoang-hon")).toBe("called-ally-1");
    expect(called(...world)).toBe("called-ally-dark");
    expect(called("loi-the")).toBe("called-stranger");
    expect(called("loi-the", ...world)).toBe("called-stranger-dark");
    expect(called("loi-the", "ten-su-phu")).toBe("called-hostile");
    expect(called("loi-the", "ten-su-phu", ...world)).toBe("called-hostile-dark");
    const { npc } = setup();
    npc.defeat();
    expect(npc.bark("called")).toBe(false);
  });

  it("grieves for the thing that burned, not for any thing", () => {
    const said = (burn: (memory: MemoryEngine) => void) => {
      const { memory, last } = setup();
      burn(memory);
      return last().id;
    };
    expect(said((m) => m.purge("hoang-hon"))).toBe("purge-world-1");
    expect(said((m) => m.purge("ho-soi-trang"))).toBe("purge-world-pond");
    expect(said((m) => m.purge("den-long"))).toBe("purge-world-lamp");
    expect(said((m) => m.purge("nhat-thiem"))).toBe("purge-combat");
    expect(said((m) => (m.purge("nhat-thiem"), m.purge("nguyet-luan")))).toBe("purge-combat-last");
    expect(said((m) => (m.steal(STOLEN_CARDS.thich_hon!), m.purge("manh-thich-hon")))).toBe("purge-combat-stolen");
  });

  it("remembers whose guard it is after three parries, and says it only then", () => {
    const fallen = (parries: number, ...burned: string[]) => {
      const { memory, npc, last } = setup();
      for (const id of ["ten-su-phu", "loi-the", ...burned]) memory.purge(id);
      const said: string[] = [];
      for (let i = 0; i < parries; i++) {
        npc.echo();
        said.push(last().id);
      }
      npc.defeat();
      return { said, last: last() };
    };
    expect(fallen(2).last.id).toBe("defeated");
    const known = fallen(5);
    expect(known.said).toEqual(["echo-1", "echo-2", "echo-3", "echo-3", "echo-3"]);
    expect(known.last.id).toBe("defeated-known");
    expect(known.last.text).toContain("là con");
    expect(fallen(3, "hoang-hon", "ho-soi-trang").last.id).toBe("defeated-known-dark");
    expect(fallen(0, "hoang-hon", "ho-soi-trang").last.id).toBe("defeated-dark");
  });

  it("has something new to say about the first three thefts, then keeps quiet", () => {
    const { memory, npc, lines } = setup();
    const said: string[] = [];
    for (let i = 0; i < 5; i++) {
      memory.steal(STOLEN_CARDS.thich_hon!);
      const before = lines.length;
      npc.bark("steal");
      said.push(lines.length > before ? lines.at(-1)!.id : "");
    }
    expect(said).toEqual(["steal-ally", "steal-ally-2", "steal-ally-3", "", ""]);
  });

  it("is not silent when the boss walks into a white world", () => {
    const { memory, npc, last } = setup();
    memory.purge("hoang-hon");
    memory.purge("ho-soi-trang");
    expect(npc.bark("bossIntro")).toBe(true);
    expect(last().id).toBe("boss-ally-dark");
  });

  it("keeps a voice after he has turned away", () => {
    const after = (first: string[], burn: string) => {
      const { memory, last } = setup();
      for (const id of first) memory.purge(id);
      memory.purge(burn);
      return last().id;
    };
    const hostile = ["loi-the", "ten-su-phu"];
    expect(after(["loi-the"], "ho-soi-trang")).toBe("purge-stranger-world");
    expect(after(hostile, "nhat-thiem")).toBe("purge-hostile-combat");
    expect(after(hostile, "ho-soi-trang")).toBe("purge-hostile-world");
    expect(after([...hostile, "hoang-hon"], "ho-soi-trang")).toBe("purge-hostile-world-dark");
    const down = (...burned: string[]) => {
      const { memory, npc, last } = setup();
      for (const id of burned) memory.purge(id);
      npc.bark("bossDown");
      return last().id;
    };
    expect(down("loi-the")).toBe("down-stranger");
    expect(down(...hostile)).toBe("down-hostile");
  });

  it("finishes his sentence when the boss falls just after he turned", () => {
    const { memory, npc, last } = setup();
    let engaged = 0;
    npc.events.on("engage", () => (engaged += 1));
    npc.setStage("boss");
    memory.purge("ten-su-phu");
    npc.update(HOSTILE_DELAY + 0.1);
    npc.setStage("aftermath");
    expect(last().id).toBe("turn-hostile");
    expect(engaged).toBe(0);
    npc.update(TURN_BEAT + 0.1);
    expect(engaged).toBe(1);
  });

  it("sees the ronin about to break, and reaching for what is gone", () => {
    const say = (trigger: "frayed" | "reach", ...burned: string[]) => {
      const { memory, npc, last } = setup();
      for (const id of burned) memory.purge(id);
      expect(npc.bark(trigger)).toBe(true);
      return last().id;
    };
    const hostile = ["loi-the", "ten-su-phu"];
    expect(say("frayed")).toBe("frayed-ally");
    expect(say("frayed", "ho-soi-trang")).toBe("frayed-ally-dry");
    expect(say("frayed", "hoang-hon", "den-long")).toBe("frayed-ally-dark");
    expect(say("frayed", "loi-the")).toBe("frayed-stranger");
    expect(say("frayed", ...hostile)).toBe("frayed-hostile");
    expect(say("reach")).toBe("reach-ally");
    expect(say("reach", "hoang-hon", "den-long")).toBe("reach-ally-dark");
    expect(say("reach", "loi-the")).toBe("reach-stranger");
    expect(say("reach", ...hostile)).toBe("reach-hostile");
  });

  it("sees what was held over the fire and put down again, and says so once", () => {
    const after = (bond: "name" | "oath", burn: string, ...first: string[]) => {
      const { memory, npc, last } = setup();
      for (const id of first) memory.purge(id);
      npc.weigh(bond);
      memory.purge(burn);
      const said = last().id;
      npc.weigh(bond);
      memory.purge("den-long");
      expect(last().id).not.toMatch(/^weighed/);
      return said;
    };
    expect(after("name", "nhat-thiem")).toBe("weighed-name");
    expect(after("oath", "nhat-thiem")).toBe("weighed-oath");
    expect(after("name", "ho-soi-trang", "hoang-hon")).toBe("weighed-name-dark");
    expect(after("name", "nhat-thiem", "loi-the")).toBe("weighed-stranger");
    // Nobody weighs what he then burns.
    const { memory, npc, last } = setup();
    npc.weigh("oath");
    memory.purge("ten-su-phu");
    expect(last().id).toBe("turn-stranger-name");
    memory.purge("nhat-thiem");
    expect(last().id).not.toMatch(/^weighed/);
  });

  it("forgets out loud, even when something else burns in the silence", () => {
    const { memory, npc, last, lines } = setup();
    npc.hushed = true;
    memory.purge("ten-su-phu", true);
    memory.purge("nhat-thiem", true);
    expect(lines).toHaveLength(0);
    npc.breakSilence();
    expect(last().id).toBe("turn-stranger-name");
  });

  it("knows when nobody made the ronin burn it", () => {
    const { memory, last } = setup();
    memory.purge("nhat-thiem", true);
    expect(last().id).toBe("purge-willing");
    memory.purge("nguyet-luan", true);
    expect(last().id).toBe("purge-willing-2");
    memory.purge("ho-soi-trang");
    expect(last().id).toBe("purge-world-pond");
  });

  it("keeps his promises about stolen moves, and counts from one", () => {
    const { memory, npc, last } = setup();
    const card = memory.steal(STOLEN_CARDS.van_danh!)!;
    expect(npc.preview(memory.find("manh-van-danh")!)[0]).toContain("không trách");
    expect(card).not.toBeNull();
    memory.purge("manh-van-danh", true);
    expect(last().id).toBe("purge-combat-stolen-willing");
    memory.purge("nhat-thiem", true);
    expect(last().id).toBe("purge-willing");

    const enemy = setup();
    enemy.memory.purge("loi-the");
    enemy.npc.update(99);
    enemy.memory.steal(STOLEN_CARDS.van_danh!);
    enemy.memory.purge("manh-van-danh", true);
    expect(enemy.last().id).toBe("purge-willing-hostile");
    expect(previewBurn(enemy.memory.find("ten-su-phu")!, enemy.memory, enemy.npc).fate).toEqual(["Gọi cũng không ai thưa."]);

    const dark = setup();
    dark.memory.purge("ho-soi-trang");
    dark.memory.purge("den-long");
    dark.memory.purge("nhat-thiem");
    expect(dark.last().id).toBe("purge-combat-dark-1");
    dark.memory.purge("nguyet-luan");
    expect(dark.last().id).toBe("purge-combat-dark");
  });

  it("does not say the ronin forgot him while his name is on the screen", () => {
    const { memory, npc, last } = setup();
    memory.purge("loi-the");
    npc.update(99);
    npc.recognise();
    expect(last().id).toBe("known-oath");
    npc.talk();
    expect(last().id).toBe("known-talk-oath");
    npc.closeTalk();
    memory.purge("ten-su-phu");
    expect(last().id).toBe("known-purge-name");
    npc.talk();
    expect(last().id).toBe("known-talk");
  });

  it("sees what the ronin nails down, and says so once", () => {
    const { memory, npc, lines, last } = setup();
    const pin = (id: string) => (memory.togglePin(id), last().id);
    for (const [id, line] of [["ten-su-phu", "pin-name"], ["loi-the", "pin-oath"], ["ho-soi-trang", "pin-world"], ["nhat-thiem", "pin-lesson"]]) {
      expect(pin(id!)).toBe(line);
      memory.togglePin(id!);
    }
    memory.steal(STOLEN_CARDS.thich_hon!);
    expect(pin("manh-thich-hon")).toBe("pin-stolen");
    memory.togglePin("manh-thich-hon");
    const said = lines.length;
    memory.togglePin("ten-su-phu");
    expect(lines).toHaveLength(said);
    memory.togglePin("ten-su-phu");
    memory.purge("loi-the");
    expect(pin("hoang-hon")).toBe("pin-stranger");
    expect(npc.state.allegiance).toBe("Stranger");
  });

  it("does not change sides in the middle of a sentence", () => {
    const { memory, npc } = setup();
    memory.purge("ten-su-phu");
    npc.talk();
    npc.update(30);
    expect(npc.state.allegiance).toBe("Stranger");
    expect(npc.inConversation).toBe(true);
    npc.closeTalk();
    npc.update(HOSTILE_DELAY + 0.1);
    expect(npc.state.allegiance).toBe("Hostile");
  });

  it("previews the consequence before the player confirms", () => {
    const { memory, npc } = setup();
    expect(npc.preview({ domain: "Bond", origin: "own" }).join(" ")).toContain("Người lạ");
    expect(npc.preview({ domain: "Combat", origin: "own" }).join(" ")).toContain("lời nhắc");
    memory.purge("ten-su-phu");
    expect(npc.preview({ domain: "Bond", origin: "own" }).join(" ")).toContain("ngay lập tức");
  });

  it("only links to lines that exist", () => {
    const ids = new Set(DIALOGUE.map((l) => l.id));
    expect(ids.size).toBe(DIALOGUE.length);
    for (const line of DIALOGUE) for (const choice of line.choices ?? []) if (choice.goto) expect(ids).toContain(choice.goto);
  });
});

describe("The hollow Mentor", () => {
  it("speaks only his own lines, in light and in ink", () => {
    const { memory, npc, last, lines } = setup();
    memory.purge("ten-su-phu");
    memory.reclaim("ten-su-phu");
    npc.hollowOut();
    expect(last()).toMatchObject({ id: "hollow", speaker: "Sư phụ ..." });
    npc.talk();
    expect(last().id).toBe("hollow-talk");
    npc.choose("tell");
    expect(last().id).toBe("hollow-told");
    npc.closeTalk();
    const before = lines.length;
    memory.purge("hoang-hon");
    memory.purge("ho-soi-trang");
    memory.purge("nhat-thiem");
    expect(lines).toHaveLength(before);
    npc.talk();
    expect(last().id).toBe("hollow-talk-dark");
    npc.setStage("aftermath");
    npc.bark("bossDown");
    expect(last().id).toBe("hollow-down");
  });
});

describe("The Name Eater", () => {
  it("has something to say about every memory he can eat, and a last word for every run", () => {
    const tastes = (Object.keys(SKILLS) as SkillId[]).map((skill) => bossSays("swallow", { skill }));
    // The two moves that were his own taste the same.
    expect(new Set(tastes).size).toBe(tastes.length - 1);
    expect(bossSays("dying")).toContain("Tuyết Hành");
    expect(bossSays("dying", { worldLost: 2 })).toContain("Tuyết rơi");
    expect(bossSays("dying", { worldLost: 3, answered: true })).toContain("cả hai đứa");
    expect(bossSays("dying", { answered: true, mentorDown: true })).toBe("Sư phụ đâu?");
  });

  it("is told by the master, from wherever he stands, that a lesson was stolen", () => {
    for (const setup of [[], ["ten-su-phu"], ["ten-su-phu", "loi-the"]]) {
      const memory = new MemoryEngine();
      const npc = new NPCSystem(memory);
      const said: string[] = [];
      setup.forEach((id) => memory.purge(id));
      npc.events.on("line", (line) => said.push(line.id));
      expect(npc.bark("borrowed")).toBe(true);
      expect(npc.bark("calledBoth")).toBe(true);
      expect(new Set(said).size).toBe(2);
    }
  });
});

describe("The question", () => {
  const FACTS: Record<string, string> = {
    "nhat-thiem": "tuyết rơi", "nguyet-luan": "vỡ làm đôi", "hoang-hon": "rời núi", "den-long": "một ngàn", "ho-soi-trang": "khuôn mặt",
  };
  const asked = (...burned: string[]) => {
    const run = setup();
    for (const id of burned) run.memory.purge(id);
    run.npc.setStage("aftermath");
    run.npc.talk();
    return run;
  };

  it("can be answered by whoever read the card before it burned", () => {
    for (const [id, fact] of Object.entries(FACTS)) {
      const { npc, last, memory } = asked(id);
      expect(last().id).toBe(`ask-${id}`);
      // The last way out is still a way out: E must not answer for anybody.
      expect(last().choices).toHaveLength(4);
      expect(last().choices.at(-1)!.id).toBe("leave");
      // Change the card without the question and this fails.
      const right = last().choices.find((c) => c.id === "right")!;
      expect(right.label.toLowerCase()).toContain(fact);
      expect(memory.find(id)!.text.toLowerCase()).toContain(fact);
      npc.choose("right");
      expect(last().id).toBe("ask-right");
      npc.closeTalk();
      npc.talk();
      expect(last().id).not.toMatch(/^ask-/);
      expect(npc.told).toBe(false);
    }
  });

  it("lets others finish what they are saying", () => {
    // A soldier has just said the other half of his sentence.
    for (const id of ["returned", "purge-combat-stolen", "purge-stranger"]) expect(waitsFor(id, 2.6, { homeward: true }), id).toBe(2.6);
    expect(waitsFor("returned", 9, { homeward: true })).toBe(3.1);
    // The moment he recognises somebody is his own.
    expect(waitsFor("known", 2.6, { homeward: true })).toBe(0);
    expect(waitsFor("steal-ally", 9)).toBe(2.4);
    expect(waitsFor("returned", 0)).toBe(0);
    // Not everything he says is about somebody else.
    expect(waitsFor("known-name", 2)).toBe(0);
    expect(waitsFor("wave-ally", 2)).toBe(0);
    expect(waitsFor("down-ally", 0)).toBe(1.2);
    expect(waitsFor("turn-stranger-name", 0, { forgetting: true })).toBeGreaterThan(1);
  });

  it("really waits for the soldier on his way home", () => {
    const run = createRun();
    const say = vi.fn();
    const sound = { left: 0, play: vi.fn(), skill: vi.fn(), silence: vi.fn(), say };
    wireSound(sound as unknown as Soundscape, run, () => false);
    const soldier = run.combat.spawn("grunt", { x: 3, z: 3 });
    soldier.stolen.add("g_lunge");
    run.memory.steal({ ...STOLEN_CARDS.thich_hon!, voice: soldier.face });
    soldier.empty({ x: 3, z: 3 });
    // The game lets him speak in the same moment.
    run.combat.events.on("home", () => (sound.left = 2.6));
    run.memory.purge("manh-thich-hon");
    expect(soldier.state).toBe("home");
    expect(say).toHaveBeenCalledOnce();
    expect(say.mock.calls[0]![3]).toBe(2.6);
    // Only the one line that follows him.
    run.memory.purge("nhat-thiem");
    expect(say.mock.calls[1]![3]).toBe(0);
  });

  it("knows who sits on the moon, and what the pond takes with it", () => {
    for (const way of ["enemy", "anchor"]) {
      const { npc, last } = setup();
      npc.talk();
      npc.choose(way);
      expect(last().choices.length).toBeLessThanOrEqual(4);
      npc.choose("moon");
      expect(last().id).toBe("ally-moon");
      expect(last().choices.map((c) => c.id)).toEqual(["leave"]);
    }
    const { memory, npc } = setup();
    const price = () => previewBurn(memory.find("ho-soi-trang")!, memory, npc).body.join(" ");
    expect(price()).toContain("trên trăng cũng đi mất");
    // On paper there is a red sun, and nobody on it.
    memory.purge("hoang-hon");
    expect(price()).not.toContain("trên trăng");
  });

  it("finds the burned evening in the water, and misses it there when that burns too", () => {
    const run = createRun();
    const said: string[] = [];
    run.npc.events.on("line", (line) => said.push(line.id));
    const wait = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) run.encounter.update(1 / 60);
    };
    const price = () => previewBurn(run.memory.find("ho-soi-trang")!, run.memory, run.npc).body.join(" ");
    expect(price()).not.toContain("còn trong nước");
    run.memory.purge("hoang-hon");
    expect(price()).toContain("Màu trời cuối cùng còn trong nước cũng mất.");
    // First what it means that he did it, and only then the water.
    wait(5.5);
    expect(said).not.toContain("water-keeps");
    wait(1);
    expect(said.at(-1)).toBe("water-keeps");
    run.memory.purge("ho-soi-trang");
    expect(said.at(-1)).toBe("purge-pond-last");
    wait(20);
    expect(said.filter((id) => id === "water-keeps")).toHaveLength(1);

    // No pond, no evening in it.
    const dry = createRun();
    const words: string[] = [];
    dry.npc.events.on("line", (line) => words.push(line.id));
    dry.memory.purge("ho-soi-trang");
    dry.memory.purge("hoang-hon");
    for (let t = 0; t < 12; t += 1 / 60) dry.encounter.update(1 / 60);
    expect(words).not.toContain("water-keeps");
    expect(words).not.toContain("purge-pond-last");
    // With the third there is nothing left to say.
    const { memory, last } = setup();
    for (const id of ["hoang-hon", "den-long", "ho-soi-trang"]) memory.purge(id);
    expect(last().id).toBe("purge-world-3");
  });

  it("reads the board over the gate as it is now", () => {
    const sign = (...burned: string[]) => {
      const { memory, npc, last } = setup();
      for (const id of burned) memory.purge(id);
      npc.talk();
      if (!burned.length) npc.choose("enemy");
      npc.choose("sign");
      return last().id;
    };
    const five = ["nhat-thiem", "nguyet-luan", "hoang-hon", "ho-soi-trang", "den-long"];
    expect([0, 1, 3, 4, 5].map((n) => sign(...five.slice(0, n)))).toEqual(["sign-whole", "sign-few", "sign-few", "sign-than", "sign-han"]);
    // After the fight his first word is often a question of his own. The board can still be asked about.
    for (const id of five) {
      const { memory, npc, last } = setup();
      memory.purge(id);
      npc.setStage("aftermath");
      npc.talk();
      expect(last().id).toBe(`ask-${id}`);
      npc.choose("honest");
      npc.choose("sign");
      expect(last().id, id).toBe("sign-few");
    }
    // Whoever is known by him may have lost everything.
    const { memory, npc, last } = setup();
    npc.recognise();
    for (const id of [...five, "ten-su-phu"]) memory.purge(id);
    npc.talk();
    npc.choose("sign");
    expect(last().id).toBe("sign-an");
    npc.closeTalk();
    memory.purge("loi-the");
    npc.talk();
    npc.choose("sign");
    expect(last().id).toBe("sign-blank");
  });

  it("stays open when the ronin bows out before answering", () => {
    const { npc, last } = asked("den-long");
    npc.choose("leave");
    expect(npc.inConversation).toBe(false);
    npc.talk();
    expect(last().id).toBe("ask-den-long");
    npc.closeTalk();
    npc.talk();
    npc.choose("wrong");
    npc.closeTalk();
    npc.talk();
    expect(last().id).not.toMatch(/^ask-/);
  });

  it("gives something back only to an honest answer", () => {
    const { memory, npc, last } = asked("hoang-hon");
    npc.choose("honest");
    expect(last().id).toBe("told-hoang-hon");
    const text = (told: boolean) => endingText(memory, { ending: "remembered", survived: true, mentorDefeated: false, mentorKnew: false, told });
    expect(npc.told).toBe(true);
    expect(text(npc.told)).toContain("kể lại cho ngươi nghe");
    expect(text(false)).not.toContain("kể lại cho ngươi nghe");
    npc.reset();
    expect(npc.told).toBe(false);
  });

  it("is not asked about other people's memories, in a white world, or by a stranger", () => {
    expect(asked().last().id).toBe("after-greet");
    expect(asked("hoang-hon", "ho-soi-trang").last().id).toBe("after-world");
    expect(asked("nhat-thiem", "ten-su-phu").last().id).not.toMatch(/^ask-/);
    const run = setup();
    run.memory.steal(STOLEN_CARDS.van_danh!);
    run.memory.purge("manh-van-danh");
    run.npc.setStage("aftermath");
    run.npc.talk();
    expect(run.last().id).not.toMatch(/^ask-/);
  });
});

describe("The last run", () => {
  it("is still in the air when the next one begins", () => {
    const { npc, last } = setup();
    npc.bark("start");
    expect(last().id).toBe("start");
    for (const id of Object.keys(ENDINGS) as (keyof typeof ENDINGS)[]) {
      npc.last = id;
      npc.reset();
      npc.bark("start");
      expect(last().id).toBe(`start-${id}`);
    }
  });
});

describe("Endings seen", () => {
  it("are remembered once each, and survive broken storage", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    expect(seenEndings()).toEqual([]);
    expect(rememberEnding("thief")).toBe(true);
    expect(rememberEnding("thief")).toBe(false);
    expect(rememberEnding("remembered")).toBe(true);
    expect(seenEndings()).toEqual(["remembered", "thief"]);
    store.set("memory-thief:endings", "{broken");
    expect(seenEndings()).toEqual([]);
    vi.stubGlobal("localStorage", undefined);
    expect(seenEndings()).toEqual([]);
    expect(() => rememberEnding("fragment")).not.toThrow();
    vi.unstubAllGlobals();
  });
});

describe("Endings", () => {
  it("remembers the self while both Bond memories live", () => {
    const memory = new MemoryEngine();
    memory.purge("nhat-thiem");
    memory.purge("hoang-hon");
    expect(decideEnding(memory)).toBe("remembered");
  });

  it("tells what happened in this run, and never claims more than is lost", () => {
    const tell = (burned: string[], outcome: Partial<Parameters<typeof endingText>[1]> = {}) => {
      const memory = new MemoryEngine();
      for (const id of burned) memory.purge(id);
      return endingText(memory, { ending: decideEnding(memory), survived: true, mentorDefeated: false, mentorKnew: false, ...outcome });
    };
    const world = ["hoang-hon", "ho-soi-trang", "den-long"];
    expect(tell([])).toContain("không đốt gì cả");
    expect(tell(["nhat-thiem"])).toMatch(/^Ngươi quên vài đường kiếm\. /);
    expect(tell(["hoang-hon"])).toMatch(/^Ngươi quên một buổi chiều\. /);
    expect(tell(["nhat-thiem", "nguyet-luan", "ho-soi-trang"])).toMatch(/^Ngươi quên vài đường kiếm, quên một mặt hồ\. /);
    expect(tell(["den-long"])).toContain("quên một đêm hội");
    expect(tell([...["hoang-hon", "ho-soi-trang", "den-long"], "ten-su-phu", "loi-the"], { survived: false })).toContain("thêm một Kẻ Vô Danh");
    expect(tell(world)).toContain("nắm tay áo");
    expect(tell(world, { fires: 3 })).toContain("không kể lại được");
    expect(tell(["ten-su-phu"], { fires: 3, mentorDefeated: true })).toContain("thắng vì ai");
    // Nobody is left to stand there, or he knows very well for whom.
    expect(tell([...world, "ten-su-phu", "loi-the"], { fires: 4 })).toBe(ENDINGS["no-self"].text);
    expect(tell(["loi-the"], { fires: 3, mentorDefeated: true })).toContain("vẫn nhớ tên người");
    expect(tell([...world, "ten-su-phu", "loi-the"], { fires: 4, survived: false })).toContain("Kẻ Vô Danh");
    expect(tell(["nhat-thiem"], { fires: 2 })).toMatch(/^Ngươi quên/);
    // What the boss could not say on his knees he cannot say on the last page either.
    const gift = (burned: string[]) => {
      const memory = new MemoryEngine();
      for (const id of burned) memory.purge(id);
      memory.give("ten-su-phu");
      return endingText(memory, { ending: decideEnding(memory, true), survived: true, mentorDefeated: false, mentorKnew: false });
    };
    expect(gift([])).toBe(ENDINGS.given.text);
    expect(gift(["loi-the"])).toContain("nửa cái tên");
    const killed = { mentorDefeated: true };
    const oathOnly = tell(["loi-the"], killed);
    const nameOnly = tell(["ten-su-phu"], killed);
    expect(oathOnly).toContain("vẫn nhớ tên người");
    expect(nameOnly).toContain("Một ông lão");
    expect(tell(["ten-su-phu"], { ...killed, mentorKnew: true })).toContain("gọi ngươi là con");
    expect(tell([...world, "ten-su-phu", "loi-the"], killed)).toBe(ENDINGS["no-self"].text);

    const memory = new MemoryEngine();
    memory.togglePin("ten-su-phu");
    expect(endingText(memory, { ending: "fragment", survived: false, mentorDefeated: false, mentorKnew: false })).toContain("“Tên Sư Phụ” đến cùng");
  });

  it("has a mirror for the thief: he remembers, you do not", () => {
    const memory = new MemoryEngine();
    memory.purge("ten-su-phu");
    expect(decideEnding(memory, true)).toBe("known");
    const outcome = { ending: "known", survived: true, mentorDefeated: false, mentorKnew: true } as const;
    expect(endingText(memory, outcome)).toContain("Người nhớ ngươi");
    const oath = new MemoryEngine();
    oath.purge("loi-the");
    expect(endingText(oath, outcome)).toContain("đủ cho hai người");
    // Robbing him wins over everything he remembers.
    memory.reclaim("ten-su-phu");
    expect(decideEnding(memory, true)).toBe("thief");
  });

  it("does not say the thief remembers a man whose name he burned", () => {
    const memory = new MemoryEngine();
    memory.purge("loi-the");
    memory.reclaim("loi-the");
    memory.purge("ten-su-phu");
    expect(decideEnding(memory)).toBe("thief");
    expect(endingText(memory, { ending: "thief", survived: true, mentorDefeated: false, mentorKnew: false })).toContain("Hai người lạ");
  });

  it("names the thief when a Bond was stolen back", () => {
    const memory = new MemoryEngine();
    memory.purge("ten-su-phu");
    memory.reclaim("ten-su-phu");
    expect(decideEnding(memory)).toBe("thief");
    memory.purge("ten-su-phu");
    expect(decideEnding(memory)).toBe("fragment");
  });

  it("reaches No-Self only when every World and Bond memory is gone", () => {
    const memory = new MemoryEngine();
    memory.purge("ten-su-phu");
    expect(decideEnding(memory)).toBe("fragment");
    for (const id of ["loi-the", "hoang-hon", "ho-soi-trang"]) memory.purge(id);
    expect(decideEnding(memory)).toBe("fragment");
    memory.purge("den-long");
    expect(decideEnding(memory)).toBe("no-self");
  });
});
