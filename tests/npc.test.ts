import { describe, expect, it } from "vitest";
import { MemoryEngine } from "../src/game/engine/MemoryEngine";
import { DIALOGUE } from "../src/game/narrative/dialogue";
import { decideEnding } from "../src/game/narrative/endings";
import { HOSTILE_DELAY, NPCSystem } from "../src/game/narrative/NPCSystem";
import type { SpokenLine } from "../src/game/narrative/NPCSystem";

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
    expect(last()).toMatchObject({ id: "turn-stranger-name", speaker: "The lantern bearer" });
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

  it("previews the consequence before the player confirms", () => {
    const { memory, npc } = setup();
    expect(npc.preview("Bond").join(" ")).toContain("Stranger");
    expect(npc.preview("Combat").join(" ")).toContain("when to parry");
    memory.purge("ten-su-phu");
    expect(npc.preview("Bond").join(" ")).toContain("at once");
  });

  it("only links to lines that exist", () => {
    const ids = new Set(DIALOGUE.map((l) => l.id));
    expect(ids.size).toBe(DIALOGUE.length);
    for (const line of DIALOGUE) for (const choice of line.choices ?? []) if (choice.goto) expect(ids).toContain(choice.goto);
  });
});

describe("Endings", () => {
  it("remembers the self while both Bond memories live", () => {
    const memory = new MemoryEngine();
    memory.purge("nhat-thiem");
    memory.purge("hoang-hon");
    expect(decideEnding(memory)).toBe("remembered");
  });

  it("reaches No Self only when every World and Bond memory is gone", () => {
    const memory = new MemoryEngine();
    memory.purge("ten-su-phu");
    expect(decideEnding(memory)).toBe("fragment");
    for (const id of ["loi-the", "hoang-hon", "ho-soi-trang"]) memory.purge(id);
    expect(decideEnding(memory)).toBe("fragment");
    memory.purge("den-long");
    expect(decideEnding(memory)).toBe("no-self");
  });
});
