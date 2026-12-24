import type { MemoryEngine } from "../engine/MemoryEngine";

/** What the remaining World memories still hold up in the scene. All values 0..1. */
export interface WorldLayers {
  /** Colour left in the picture. */
  saturation: number;
  /** Lantern emissive strength. */
  lantern: number;
  /** Mirror strength of the pond. 0 switches the reflection pass off. */
  reflection: number;
  /** The courtyard: 0 = twilight, 1 = ink on parchment. */
  ink: number;
  /** The same for the sky, the horizon and the mist. Mostly the twilight memory's business. */
  sky: number;
}

export function worldLayers(memory: MemoryEngine): WorldLayers {
  const world = memory.domainStrength("World");
  const twilight = memory.layerStrength("twilight");
  return {
    saturation: 0.55 * twilight + 0.45 * world,
    lantern: memory.layerStrength("lantern") * (0.55 + 0.45 * world),
    reflection: memory.layerStrength("reflection"),
    // 0, 0.49, 0.87, 1: half the courtyard, all but a few islands, everything.
    ink: 1 - world * (1 + 0.15 * (1 - twilight)),
    sky: 1 - (0.7 * twilight + 0.3 * world),
  };
}

/** Everything forgotten. */
export const BLANK_WORLD: WorldLayers = { saturation: 0, lantern: 0, reflection: 0, ink: 1, sky: 1 };
export const FULL_WORLD: WorldLayers = { saturation: 1, lantern: 1, reflection: 1, ink: 0, sky: 0 };
