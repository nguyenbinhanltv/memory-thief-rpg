import { Box3, Group, Vector3 } from "three";
import type { Object3D, Scene } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { RunSummary } from "../narrative/endings";
import type { BladeId, Vec2 } from "../types";
import type { InkMaterials } from "../vfx/inkMaterial";
import { createDress, dress } from "./Assets";
import type { Assets } from "./Assets";

/** Seconds he still stands there, and seconds he takes to go. */
const STAYS = 2;
const GOES = 5;
/** How far gone he is when the sword is no longer in his hand. */
const LETS_GO = 0.25;
/** Height of each guard above the stone when the point is in it. */
const STANDS: Record<BladeId, number> = { katana: 0.8, cleaver: 0.93, spirit: 1.15 };

/** What is left in the courtyard when the text has been read: a sword in the stone, or a lamp that still burns. */
export class LastPicture {
  private readonly swords = new Map<BladeId, Object3D>();
  /** The fallen staff, turned so that it lies on the stone, inside a group that is put into the picture. */
  private readonly staff = new Group();
  private readonly flame: Object3D;
  private sword: BladeId | null = null;
  private time = 0;

  constructor(scene: Scene, assets: Assets, materials: InkMaterials, registry: DisposalRegistry) {
    const lay = (node: Object3D, glow: string, power: number) => {
      const look = createDress(materials, glow, power);
      dress(node, look);
      node.visible = false;
      scene.add(node);
      registry.onDispose(() => node.removeFromParent());
      return node;
    };
    for (const id of ["katana", "cleaver", "spirit"] as const) {
      const blade = lay(assets.clone("blades", `blade_${id}`), "#b9b0ff", 2.6);
      blade.rotation.set(Math.PI - 0.12, 1.57, 0.14);
      this.swords.set(id, blade);
    }
    const wood = lay(assets.clone("npc_master", "staff"), "#ffb45e", 3.4);
    wood.visible = true;
    this.staff.add(wood);
    this.flame = wood.getObjectByName("lantern_socket")!;
    this.lie(wood);
    this.staff.rotation.y = 0.22;
    this.staff.visible = false;
    scene.add(this.staff);
    registry.onDispose(() => this.staff.removeFromParent());
  }

  /** Flat on the stone, with the lantern at the origin of the group. */
  private lie(wood: Object3D): void {
    wood.position.set(0, 0, 0);
    wood.rotation.set(0, 0, Math.PI / 2);
    this.staff.updateMatrixWorld(true);
    const lantern = this.flame.getWorldPosition(new Vector3());
    const low = new Box3().setFromObject(wood).min.y;
    wood.position.set(-lantern.x, 0.015 - low, -lantern.z);
  }

  /** The run is over. `at` is where the ronin stands. */
  begin({ ending, survived, mentorDefeated }: RunSummary, blade: BladeId, at: Vec2, calm: boolean): void {
    this.reset();
    if (ending === "no-self") {
      // Whoever fell is still there, holding a sword he does not know. Whoever won has nobody left to be.
      if (!survived) return;
      this.sword = blade;
      if (calm) this.time = STAYS + GOES;
      // Beside where he stood, clear of the stone lantern behind him.
      this.swords.get(blade)!.position.set(at.x + 0.6, STANDS[blade], at.z + 0.7);
    } else if (mentorDefeated) {
      this.staff.position.set(at.x + 0.95, 0, at.z + 0.25);
      this.staff.visible = true;
    }
  }

  /** Returns how much of the ronin is gone, 0..1. Runs on real time: the simulation has ended. */
  update(realDt: number): number {
    if (!this.sword) return 0;
    this.time += realDt;
    const gone = Math.min(1, Math.max(0, (this.time - STAYS) / GOES));
    this.swords.get(this.sword)!.visible = gone >= LETS_GO;
    return gone;
  }

  /** Nobody is left in the picture: only the wind should be heard. */
  get empty(): boolean {
    return this.sword !== null && this.time > STAYS;
  }

  /** Where the fallen master's light is, or null. */
  get lamp(): Vector3 | null {
    return this.staff.visible ? this.flame.getWorldPosition(new Vector3()) : null;
  }

  /** The sword that stands there now. */
  get standing(): BladeId | null {
    return this.sword && this.swords.get(this.sword)!.visible ? this.sword : null;
  }

  reset(): void {
    this.sword = null;
    this.time = 0;
    this.staff.visible = false;
    for (const blade of this.swords.values()) blade.visible = false;
  }
}

/** The blade leaves the hand when it stands in the stone. */
export const holds = (gone: number): boolean => gone < LETS_GO;
