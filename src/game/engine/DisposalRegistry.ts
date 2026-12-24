import type { BufferGeometry, Material, Object3D, Texture } from "three";

interface Disposable {
  dispose(): void;
}

const isTexture = (value: unknown): value is Texture =>
  typeof value === "object" && value !== null && (value as Texture).isTexture === true;

/**
 * The single owner of GPU resources. Everything that allocates geometry, materials, textures or
 * render targets registers here, and the game tears down with one `disposeAll()`.
 */
export class DisposalRegistry {
  private readonly items = new Set<Disposable>();
  private readonly cleanups: (() => void)[] = [];

  get size(): number {
    return this.items.size;
  }

  track<T extends Disposable>(item: T): T {
    this.items.add(item);
    return item;
  }

  /** Track every geometry, material and texture below `root`. */
  trackTree<T extends Object3D>(root: T): T {
    root.traverse((node) => {
      const mesh = node as Object3D & { geometry?: BufferGeometry; material?: Material | Material[] };
      if (mesh.geometry) this.track(mesh.geometry);
      if (mesh.material) {
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          this.track(material);
          for (const value of Object.values(material)) if (isTexture(value)) this.track(value);
        }
      }
    });
    return root;
  }

  /** Run on teardown: event listeners, subscriptions, observers. */
  onDispose(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  /** Free one resource before the rest. */
  release(item: Disposable): void {
    if (this.items.delete(item)) item.dispose();
  }

  disposeAll(): void {
    for (const cleanup of this.cleanups.splice(0).reverse()) cleanup();
    // Newest first: the renderer is created first and has to outlive what it uploaded.
    for (const item of [...this.items].reverse()) item.dispose();
    this.items.clear();
  }
}
