import { Mesh } from "three";
import type { Material, MeshBasicMaterial, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { InkMaterial, InkMaterials } from "../vfx/inkMaterial";

export const ASSET_NAMES = ["ronin", "blades", "npc_master", "enemy_grunt", "boss_name_eater", "arena_diorama"] as const;
export type AssetName = (typeof ASSET_NAMES)[number];

export interface AssetManifest {
  version: number;
  generator: string;
  assets: Record<AssetName, { file: string; bytes: number; triangles: number; sockets: string[] }>;
}

const base = `${import.meta.env.BASE_URL}assets/`;

/** Loads every .glb listed in public/assets/manifest.json. Geometry is shared between clones. */
export class Assets {
  readonly manifest: AssetManifest;
  private readonly scenes: Map<AssetName, Object3D>;

  private constructor(manifest: AssetManifest, scenes: Map<AssetName, Object3D>) {
    this.manifest = manifest;
    this.scenes = scenes;
  }

  static async load(registry: DisposalRegistry, onProgress: (ratio: number) => void): Promise<Assets> {
    const response = await fetch(`${base}manifest.json`);
    if (!response.ok) throw new Error(`Không tải được manifest.json (${response.status}). Hãy chạy pnpm assets:build.`);
    const manifest = (await response.json()) as AssetManifest;
    const loader = new GLTFLoader();
    const scenes = new Map<AssetName, Object3D>();
    let done = 0;
    await Promise.all(
      ASSET_NAMES.map(async (name) => {
        const entry = manifest.assets[name];
        if (!entry) throw new Error(`manifest.json thiếu asset "${name}".`);
        const gltf = await loader.loadAsync(base + entry.file);
        // Track what the loader allocated, including the placeholder materials we replace.
        registry.trackTree(gltf.scene);
        scenes.set(name, gltf.scene);
        onProgress((done += 1) / ASSET_NAMES.length);
      }),
    );
    return new Assets(manifest, scenes);
  }

  /** The named node of an asset, cloned with fresh transforms and shared geometry. */
  clone(asset: AssetName, node: string = asset): Object3D {
    const source = this.scenes.get(asset)?.getObjectByName(node);
    if (!source) throw new Error(`Asset "${asset}" không có node "${node}".`);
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
