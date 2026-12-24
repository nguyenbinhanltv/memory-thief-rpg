import { describe, expect, it, vi } from "vitest";
import { STOLEN_CARDS } from "../src/game/combat/moves";
import { PLAQUE, plaqueReads } from "../src/game/narrative/plaque";
import { recall } from "../src/game/narrative/recall";
import { ACTIVE_SLOTS, MemoryEngine, PASSIVE_SLOTS } from "../src/game/engine/MemoryEngine";
import { worldLayers } from "../src/game/vfx/worldLayers";

describe("Memory Deck", () => {
  it("has 5 active and 3 passive slots across the three domains", () => {
    const memory = new MemoryEngine();
    expect(memory.state.active).toHaveLength(ACTIVE_SLOTS);
    expect(memory.state.passive).toHaveLength(PASSIVE_SLOTS);
    expect(new Set(memory.cards().map((c) => c.domain))).toEqual(new Set(["Combat", "World", "Bond"]));
    expect(memory.cards().every((c) => c.decay === "Intact" && !c.pinned)).toBe(true);
  });

  it("burns one card, escalates its domain and writes the log", () => {
    const memory = new MemoryEngine(() => 65);
    const heard = vi.fn();
    memory.events.on("purge", heard);
    expect(memory.requestPurge("test")).toBe(true);
    expect(memory.state.purgePending).toBe(true);
    memory.purge("hoang-hon");
    expect(memory.state.purgePending).toBe(false);
    expect(memory.find("hoang-hon")?.decay).toBe("Voided");
    expect(memory.find("ho-soi-trang")?.decay).toBe("Faded");
    expect(memory.find("den-long")?.decay).toBe("Faded");
    expect(memory.find("nhat-thiem")?.decay).toBe("Intact");
    expect(heard).toHaveBeenCalledOnce();
    expect(memory.state.log.map((e) => e.kind)).toEqual(["purged", "decayed", "decayed"]);
    expect(memory.exportMarkdown()).toContain("`01:05` **Đốt** Hoàng Hôn Thanh Vân");
  });

  it("decays Intact -> Faded -> Fractured but never burns a card by contagion", () => {
    const memory = new MemoryEngine();
    memory.purge("hoang-hon");
    memory.purge("ho-soi-trang");
    expect(memory.find("den-long")?.decay).toBe("Fractured");
    expect(memory.weakenedBy("ho-soi-trang")).toEqual([]);
  });

  it("anchors one card through exactly one purge", () => {
    const memory = new MemoryEngine();
    expect(memory.togglePin("ten-su-phu")).toBe(true);
    expect(memory.togglePin("loi-the")).toBe(false);
    expect(memory.purge("ten-su-phu")).toBeNull();
    memory.purge("loi-the");
    // Spared from contagion too, then released.
    expect(memory.find("ten-su-phu")).toMatchObject({ decay: "Intact", pinned: false });
    expect(memory.state.anchors).toBe(0);
    expect(memory.togglePin("ten-su-phu")).toBe(false);
    expect(memory.purge("ten-su-phu")).not.toBeNull();
  });

  it("tells what the anchor held, once", () => {
    const memory = new MemoryEngine();
    memory.togglePin("ten-su-phu");
    expect(memory.purge("loi-the")?.kept?.id).toBe("ten-su-phu");
    expect(memory.purge("nhat-thiem")?.kept).toBeNull();
  });

  it("gives the anchor back when it is removed before use", () => {
    const memory = new MemoryEngine();
    memory.togglePin("ten-su-phu");
    memory.togglePin("ten-su-phu");
    expect(memory.state.anchors).toBe(1);
  });

  it("refuses to save the player when nothing can be burned", () => {
    const memory = new MemoryEngine();
    for (const card of memory.cards()) memory.purge(card.id);
    expect(memory.burnable()).toEqual([]);
    expect(memory.requestPurge("test")).toBe(false);
  });

  it("puts stolen fragments in the empty slot, then over burned cards, never over living ones", () => {
    const memory = new MemoryEngine();
    expect(memory.steal(STOLEN_CARDS.thich_hon!)?.slot).toBe(4);
    memory.purge("hoang-hon");
    expect(memory.steal(STOLEN_CARDS.van_danh!)).toMatchObject({ slot: 2, replaced: { id: "hoang-hon" } });
    expect(memory.steal(STOLEN_CARDS.thon_danh!)?.replaced?.origin).toBe("stolen");
    expect(memory.find("nhat-thiem")).not.toBeNull();
    expect(memory.find("ten-su-phu")).not.toBeNull();
  });
});

describe("A loss that is only imagined", () => {
  it("is exactly what the fire would do, and nobody hears of it", () => {
    for (const id of ["nhat-thiem", "hoang-hon", "den-long", "ten-su-phu", "loi-the"]) {
      const memory = new MemoryEngine();
      memory.togglePin("ho-soi-trang");
      const before = memory.state;
      let heard = 0;
      for (const event of ["change", "purge", "pin"] as const) memory.events.on(event, () => (heard += 1));
      const after = memory.imagine(id);
      expect(memory.state).toBe(before);
      expect(heard).toBe(0);
      memory.purge(id);
      expect(after.state, id).toEqual(memory.state);
    }
  });

  it("knows whose hand lit it", () => {
    const memory = new MemoryEngine();
    memory.purge("nhat-thiem");
    expect(memory.state).toMatchObject({ purges: 1, byHand: 0 });
    memory.purge("nguyet-luan", true);
    expect(memory.state).toMatchObject({ purges: 2, byHand: 1 });
  });
});

describe("The board over the gate", () => {
  const OWN = ["nhat-thiem", "nguyet-luan", "hoang-hon", "ten-su-phu", "ho-soi-trang", "den-long", "loi-the"];

  it("loses one letter with every memory, and leaves words behind", () => {
    const memory = new MemoryEngine();
    const read = [plaqueReads(memory.lost)];
    for (const id of OWN) {
      memory.purge(id);
      read.push(plaqueReads(memory.lost));
    }
    expect(read).toEqual(["THANHVÂN", "THANVÂN", "THANVÂ", "THANÂ", "THAN", "HAN", "AN", ""]);
    // As many letters as there are memories, and one.
    expect(PLAQUE).toHaveLength(OWN.length + 1);
  });

  it("counts what was his: not what he stole, but what he gave away, and what he took back", () => {
    const memory = new MemoryEngine();
    memory.steal(STOLEN_CARDS.thich_hon!);
    memory.purge("manh-thich-hon");
    expect(memory.lost).toBe(0);
    memory.purge("nhat-thiem");
    // The burned card has lost even its place in the deck. The letter stays gone.
    memory.steal(STOLEN_CARDS.van_danh!);
    memory.steal(STOLEN_CARDS.thon_danh!);
    expect(memory.find("nhat-thiem")).toBeNull();
    expect(memory.lost).toBe(1);
    memory.give("ten-su-phu");
    expect(memory.lost).toBe(2);
    memory.purge("loi-the");
    memory.reclaim("loi-the");
    expect(memory.lost).toBe(2);
  });
});

describe("The words on a card", () => {
  const OWN = ["nhat-thiem", "nguyet-luan", "hoang-hon", "ten-su-phu", "ho-soi-trang", "den-long", "loi-the"];

  it("wear away with the memory, and nobody says so", () => {
    const memory = new MemoryEngine();
    for (const id of OWN) {
      const card = memory.find(id)!;
      const [whole, faded, cracked, gone] = (["Intact", "Faded", "Fractured", "Voided"] as const).map((decay) => recall({ ...card, decay }));
      expect(whole).toBe(card.text);
      expect(new Set([whole, faded, cracked, gone]).size, id).toBe(4);
      expect(cracked!.length, id).toBeLessThan(whole!.length);
    }
    memory.purge("hoang-hon");
    memory.purge("den-long");
    expect(recall(memory.find("ho-soi-trang")!)).toBe("Một khuôn mặt, không rõ của ai.");
  });

  it("are the master's own once the bond comes out of his head", () => {
    const memory = new MemoryEngine();
    memory.purge("ten-su-phu");
    memory.purge("loi-the");
    expect(recall(memory.reclaim("ten-su-phu")!)).toMatch(/^Ta nhặt nó/);
    expect(recall(memory.reclaim("loi-the")!)).toMatch(/^Nó quỳ/);
  });
});

describe("The slot of a stolen memory", () => {
  it("is known before the hand reaches for it", () => {
    const decks: [string, (memory: MemoryEngine) => void][] = [
      ["an empty slot", () => {}],
      ["a burned card", (memory) => (memory.steal(STOLEN_CARDS.thich_hon!), memory.purge("hoang-hon"))],
      ["a full deck", (memory) => memory.steal(STOLEN_CARDS.thich_hon!)],
      ["the same move again", (memory) => memory.steal(STOLEN_CARDS.van_danh!)],
      ["nothing left to remember it with", (memory) => {
        for (let i = 0; i < 3; i++) memory.steal(STOLEN_CARDS.van_danh!), memory.purge("manh-van-danh");
      }],
    ];
    const slots = decks.map(([name, prepare]) => {
      const memory = new MemoryEngine();
      prepare(memory);
      const slot = memory.slotFor("manh-van-danh");
      expect(memory.steal(STOLEN_CARDS.van_danh!)?.slot ?? -1, name).toBe(slot);
      return slot;
    });
    expect(slots).toEqual([4, 2, 4, 4, -1]);
  });

  it("counts a card that will be ash by then as burned", () => {
    const memory = new MemoryEngine();
    memory.steal(STOLEN_CARDS.thich_hon!);
    expect(memory.slotFor("manh-van-danh")).toBe(4);
    expect(memory.slotFor("manh-van-danh", new Set(["nguyet-luan"]))).toBe(1);
  });
});

describe("Stealing the same move twice", () => {
  it("makes a faded fragment whole, but a burned one comes back weaker each time, and then never", () => {
    const memory = new MemoryEngine();
    memory.steal(STOLEN_CARDS.thich_hon!);
    memory.purge("nhat-thiem");
    expect(memory.find("manh-thich-hon")?.decay).toBe("Faded");
    expect(memory.steal(STOLEN_CARDS.thich_hon!)).toMatchObject({ slot: 4, replaced: null });
    expect(memory.find("manh-thich-hon")?.decay).toBe("Intact");
    for (const left of ["Faded", "Fractured"]) {
      memory.purge("manh-thich-hon");
      expect(memory.steal(STOLEN_CARDS.thich_hon!)?.slot).toBe(4);
      expect(memory.find("manh-thich-hon")?.decay).toBe(left);
    }
    memory.purge("manh-thich-hon");
    expect(memory.burns("manh-thich-hon")).toBe(3);
    expect(memory.steal(STOLEN_CARDS.thich_hon!)).toBeNull();
    // Another man's memory is another matter.
    expect(memory.steal(STOLEN_CARDS.van_danh!)).not.toBeNull();
  });

  it("leaves a burned Bond its place while anything else can go", () => {
    const memory = new MemoryEngine();
    memory.steal(STOLEN_CARDS.thich_hon!);
    memory.purge("ten-su-phu");
    expect(memory.steal(STOLEN_CARDS.van_danh!)?.replaced?.id).toBe("manh-thich-hon");
    expect(memory.lostBond()?.id).toBe("ten-su-phu");
    // With the only fragment anchored there is no other place left.
    memory.togglePin("manh-van-danh");
    expect(memory.steal(STOLEN_CARDS.thon_danh!)?.replaced?.id).toBe("ten-su-phu");
  });

  it("replaces the oldest fragment and leaves an anchored one alone", () => {
    const memory = new MemoryEngine();
    memory.steal(STOLEN_CARDS.thich_hon!);
    memory.purge("nhat-thiem");
    memory.steal(STOLEN_CARDS.van_danh!);
    expect(memory.steal(STOLEN_CARDS.thon_danh!)?.replaced?.id).toBe("manh-thich-hon");

    const anchored = new MemoryEngine();
    anchored.steal(STOLEN_CARDS.thich_hon!);
    anchored.togglePin("manh-thich-hon");
    expect(anchored.steal(STOLEN_CARDS.van_danh!)).toBeNull();
    expect(anchored.find("manh-thich-hon")?.pinned).toBe(true);
  });
});

describe("World layers", () => {
  it("is whole at the start and stark ink when every World memory is gone", () => {
    const memory = new MemoryEngine();
    expect(worldLayers(memory)).toEqual({ saturation: 1, lantern: 1, reflection: 1, ink: 0, sky: 0 });
    for (const id of ["hoang-hon", "ho-soi-trang", "den-long"]) memory.purge(id);
    expect(worldLayers(memory)).toEqual({ saturation: 0, lantern: 0, reflection: 0, ink: 1, sky: 1 });
  });

  it("ties each layer to its own memory", () => {
    const pond = new MemoryEngine();
    pond.purge("ho-soi-trang");
    expect(worldLayers(pond).reflection).toBe(0);
    expect(worldLayers(pond).lantern).toBeGreaterThan(0.4);
    expect(worldLayers(pond).sky).toBeLessThan(0.45);
    const dusk = new MemoryEngine();
    dusk.purge("hoang-hon");
    expect(worldLayers(dusk).sky).toBeGreaterThan(0.8);
    expect(worldLayers(dusk).ink).toBeLessThan(0.55);
    const lamp = new MemoryEngine();
    lamp.purge("den-long");
    expect(worldLayers(lamp).lantern).toBe(0);
    expect(worldLayers(lamp).reflection).toBeGreaterThan(0.6);
  });

  it("does not recover when a stolen card takes a burned World slot", () => {
    const memory = new MemoryEngine();
    memory.steal(STOLEN_CARDS.thich_hon!);
    memory.purge("hoang-hon");
    const before = worldLayers(memory);
    memory.steal(STOLEN_CARDS.van_danh!);
    expect(worldLayers(memory)).toEqual(before);
  });
});
