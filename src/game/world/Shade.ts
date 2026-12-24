import { Color, MathUtils, type Object3D } from "three";
import { EnemyAI } from "../combat/EnemyAI";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { InkMaterials } from "../vfx/inkMaterial";
import type { Vec2 } from "../types";
import { EnemyView } from "./ActorView";
import type { Assets } from "./Assets";
import type { EyeParts } from "./Eyes";

/** How much of it can be seen at each call, in seconds of the way it is written into the world: eyes and mouth come first. */
const SEEN = [0.07, 0.13, 0.2] as const;
/** Out on the water, and a step nearer every time. */
const STANDS = { from: -10.8, step: 0.8 };

/** Light does not show on paper. Seal red does. */
const LIGHT = new Color("#a89cff").multiplyScalar(3);
const SEAL = new Color("#ff2408").multiplyScalar(0.8);

/** Something under the gate. It fights nobody yet: two eyes and a mouth that say a name. */
export class Shade {
  private readonly view: EnemyView;
  private seen = 0;
  private readonly glow = new Color();
  /** How much of its light has turned to seal red. */
  private red = 0;

  constructor(scene: Object3D, assets: Assets, materials: InkMaterials, registry: DisposalRegistry, eyes: EyeParts) {
    this.view = new EnemyView(new EnemyAI("boss", { x: 0, z: STANDS.from }), scene, assets, materials, registry, 3, eyes);
  }

  /** It says the name for the `n`th time. */
  call(n: number): void {
    const { enemy } = this.view;
    this.seen = SEEN[Math.min(n, SEEN.length) - 1]!;
    enemy.time = 0;
    enemy.pos.z = enemy.prev.z = STANDS.from + STANDS.step * (n - 1);
  }

  update(towards: Vec2, realDt: number, alpha: number, ink: number): void {
    this.red = MathUtils.smoothstep(ink, 0.08, 0.35);
    this.view.setGlow(this.glow.lerpColors(LIGHT, SEAL, this.red), 1);
    const { enemy } = this.view;
    enemy.time += (this.seen - enemy.time) * (1 - Math.exp(-realDt * 2.2));
    enemy.yaw = enemy.prevYaw = Math.atan2(towards.x - enemy.pos.x, towards.z - enemy.pos.z);
    this.view.update(realDt, realDt, alpha);
  }

  /** How much of it is there, and where, for checks. */
  get there(): { seen: number; z: number; red: number } {
    return { seen: this.view.enemy.time, z: this.view.enemy.pos.z, red: this.red };
  }

  dispose(): void {
    this.view.dispose();
  }
}
