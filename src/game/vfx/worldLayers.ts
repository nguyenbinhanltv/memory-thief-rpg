import type { MemoryEngine } from "../engine/MemoryEngine";

/** What the remaining World memories still hold up in the scene. All values 0..1. */
export interface WorldLayers {
  /** Colour left in the picture. */
  saturation: number;
  /** Lantern emissive strength. */
  lantern: number;
  /** Mirror strength of the pond. 0 switches the reflection pass off. */
  reflection: number;
  /** 0 = twilight, 1 = ink on parchment. */
  ink: number;
}

export function worldLayers(memory: MemoryEngine): WorldLayers {
  const world = memory.domainStrength("World");
  const twilight = memory.layerStrength("twilight");
  return {
    saturation: 0.55 * twilight + 0.45 * world,
    lantern: memory.layerStrength("lantern") * (0.55 + 0.45 * world),
    reflection: memory.layerStrength("reflection"),
    // One burned memory tints the picture, two leave a wash, three leave paper and ink.
    ink: 1 - world * (0.8 + 0.2 * twilight),
  };
}

export const FULL_WORLD: WorldLayers = { saturation: 1, lantern: 1, reflection: 1, ink: 0 };
