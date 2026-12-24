import { Mesh } from "three";
import type { Material, MeshBasicMaterial, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import manifest from "../../models/manifest.json";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { InkMaterial, InkMaterials } from "../vfx/inkMaterial";

export const ASSET_NAMES = ["ronin", "blades", "npc_master", "enemy_grunt", "boss_name_eater", "arena_diorama"] as const;
export type AssetName = (typeof ASSET_NAMES)[number];

const URLS = import.meta.glob<string>("../../models/*.glb", { eager: true, query: "?url", import: "default" });

/** Loads the models of src/models. Geometry is shared between clones. */
export class Assets {
  private readonly scenes: Map<AssetName, Object3D>;

  private constructor(scenes: Map<AssetName, Object3D>) {
    this.scenes = scenes;
  }

  static async load(registry: DisposalRegistry, onProgress: (ratio: number) => void): Promise<Assets> {
    const loader = new GLTFLoader();
    const scenes = new Map<AssetName, Object3D>();
    const total = ASSET_NAMES.reduce((sum, name) => sum + manifest.assets[name].bytes, 0);
    const loaded = new Map<AssetName, number>();
    await Promise.all(
      ASSET_NAMES.map(async (name) => {
        // One model is most of the download: count bytes, not files.
        const gltf = await loader.loadAsync(URLS[`../../models/${name}.glb`]!, (event) => {
          loaded.set(name, event.loaded);
          onProgress(Math.min(1, [...loaded.values()].reduce((sum, bytes) => sum + bytes, 0) / total));
        });
        // Track what the loader allocated, including the placeholder materials we replace.
        registry.trackTree(gltf.scene);
        scenes.set(name, gltf.scene);
      }),
    );
    return new Assets(scenes);
  }

  /** The named node of an asset, cloned with fresh transforms and shared geometry. */
  clone(asset: AssetName, node: string = asset): Object3D {
    const source = this.scenes.get(asset)?.getObjectByName(node);
    if (!source) throw new Error(`The model "${asset}" has no part "${node}".`);
    return source.clone(true);
  }
}

export interface Dress {
  ink: InkMaterial;
  steel: InkMaterial;
  glow: MeshBasicMaterial;
  foliage?: InkMaterial;
}

export function createDress(materials: InkMaterials, glow: string, power: number): Dress {
  return { ink: materials.surface("ink"), steel: materials.surface("steel"), glow: materials.glow(glow, power) };
}

/** Swap the glTF placeholder materials for the game's shared ink materials, by name. */
export function dress(root: Object3D, materials: Dress, shadows = true): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const name = (node.material as Material).name as keyof Dress;
    const material = materials[name] ?? materials.ink;
    node.material = material;
    if ("shadow" in material && material.shadow) node.customDepthMaterial = material.shadow;
    const lit = name !== "glow";
    node.castShadow = shadows && lit;
    node.receiveShadow = lit;
  });
}
