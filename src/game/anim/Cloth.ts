import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3 } from "three";
import type { Object3D } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { InkMaterial } from "../vfx/inkMaterial";

export interface ClothOptions {
  columns: number;
  rows: number;
  width: number;
  /** Width at the free end, for tapering or flaring. */
  widthEnd?: number;
  length: number;
  color: string;
  colorEnd: string;
  /** Resting offset of the free end, in the socket's frame. */
  drape: Vector3;
  wind: number;
  /** Extra distance from the body, so one cloth can lie on top of another. */
  layer?: number;
}

const STEP = 1 / 60;
const GRAVITY = -7.5;
const pinned = new Vector3();

/**
 * A small verlet cloth pinned to a socket: the scarf tails and the sect cloak. It keeps its points
 * in world space and pushes them out of a capsule around the wearer.
 */
export class Cloth {
  readonly mesh: Mesh<BufferGeometry, InkMaterial>;
  private readonly now: Float32Array;
  private readonly old: Float32Array;
  private readonly socket: Object3D;
  private readonly options: ClothOptions;
  private carry = 0;
  private time = 0;
  private started = false;

  constructor(socket: Object3D, material: InkMaterial, options: ClothOptions, registry: DisposalRegistry) {
    this.socket = socket;
    this.options = options;
    const { columns, rows } = options;
    const count = columns * rows;
    this.now = new Float32Array(count * 3);
    this.old = new Float32Array(count * 3);
    const geometry = registry.track(new BufferGeometry());
    const colors: number[] = [];
    const index: number[] = [];
    // Each point's place on the flat cloth: holes and pigment are painted there, not in the world.
    const flat: number[] = [];
    const top = new Color(options.color);
    const end = new Color(options.colorEnd);
    const c = new Color();
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < columns; k++) {
        const fold = columns > 2 ? 0.82 + 0.3 * Math.sin(k * 2.1) : 1;
        c.lerpColors(top, end, r / (rows - 1)).multiplyScalar(fold);
        colors.push(c.r, c.g, c.b);
        const t = r / (rows - 1);
        const { width, widthEnd = width, length } = options;
        flat.push((columns > 1 ? k / (columns - 1) - 0.5 : 0) * (width + (widthEnd - width) * t), -t * length, 0);
        if (r < rows - 1 && k < columns - 1) {
          const a = r * columns + k;
          index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
        }
      }
    }
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setAttribute("aRest", new Float32BufferAttribute(flat, 3));
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, material);
    if (material?.shadow) this.mesh.customDepthMaterial = material.shadow;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /** Snap to the resting drape: after a teleport, a reset or the first frame. */
  reset(): void {
    this.started = false;
    this.carry = 0;
    this.time = 0;
  }

  /** `yaw` is the wearer's facing: cloth never swings round to the chest. */
  update(dt: number, body: Vector3, yaw: number): void {
    this.socket.updateWorldMatrix(true, false);
    if (!this.started) {
      this.place();
      this.started = true;
    }
    this.carry = Math.min(this.carry + dt, STEP * 3);
    while (this.carry >= STEP) {
      this.carry -= STEP;
      this.time += STEP;
      this.simulate(body, yaw);
    }
    const position = this.mesh.geometry.getAttribute("position") as Float32BufferAttribute;
    this.settleOnSocket(position.array as Float32Array);
    position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  /**
   * The solver moves in whole 1/60 s steps. Draw the cloth between the last two, like the body, and
   * shift each column so its pinned point sits exactly on the socket, fading to nothing at the free end.
   */
  private settleOnSocket(out: Float32Array): void {
    const { columns, rows } = this.options;
    const { now, old } = this;
    const a = this.carry / STEP;
    for (let i = 0; i < out.length; i++) out[i] = old[i]! + (now[i]! - old[i]!) * a;
    for (let k = 0; k < columns; k++) {
      this.rest(k, 0, pinned);
      const dx = pinned.x - out[k * 3]!;
      const dy = pinned.y - out[k * 3 + 1]!;
      const dz = pinned.z - out[k * 3 + 2]!;
      for (let r = 0; r < rows; r++) {
        const i = (r * columns + k) * 3;
        const hold = 1 - r / (rows - 1);
        out[i]! += dx * hold;
        out[i + 1]! += dy * hold;
        out[i + 2]! += dz * hold;
      }
    }
  }

  private rest(k: number, r: number, out: Vector3): Vector3 {
    const { columns, rows, width, widthEnd = width, drape } = this.options;
    const t = r / (rows - 1);
    const u = columns > 1 ? k / (columns - 1) - 0.5 : 0;
    const w = width + (widthEnd - width) * t;
    return this.socket.localToWorld(out.set(u * w + drape.x * t, drape.y * t, drape.z * t + Math.abs(u) * width * 0.3));
  }

  private place(): void {
    const v = new Vector3();
    for (let r = 0; r < this.options.rows; r++) {
      for (let k = 0; k < this.options.columns; k++) {
        this.rest(k, r, v).toArray(this.now, (r * this.options.columns + k) * 3);
      }
    }
    this.old.set(this.now);
  }

  private simulate(body: Vector3, yaw: number): void {
    const { columns, rows, width, widthEnd = width, length, wind, layer = 0 } = this.options;
    const { now, old } = this;
    const v = new Vector3();
    const gust = wind * (0.7 + 0.5 * Math.sin(this.time * 0.9) + 0.3 * Math.sin(this.time * 2.7));
    // The pinned row is moved by the socket, not by the solver. It still has a place it came from.
    for (let i = 0; i < columns * 3; i++) old[i] = now[i]!;
    const accel = [0, GRAVITY, 0];
    for (let i = columns * 3; i < now.length; i += 3) {
      const flutter = Math.sin(this.time * 5 + now[i]! * 3 + now[i + 1]! * 4) * 0.5 * wind;
      accel[0] = gust * 0.9 + flutter;
      accel[2] = gust * 0.35 + flutter * 0.6;
      for (let a = 0; a < 3; a++) {
        const p = now[i + a]!;
        const next = p + (p - old[i + a]!) * 0.965 + accel[a]! * STEP * STEP;
        old[i + a] = p;
        now[i + a] = next;
      }
    }
    for (let k = 0; k < columns; k++) this.rest(k, 0, v).toArray(now, k * 3);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const segment = length / (rows - 1);
    for (let pass = 0; pass < 5; pass++) {
      for (let r = 0; r < rows; r++) {
        const gap = (width + (widthEnd - width) * (r / (rows - 1))) / Math.max(1, columns - 1);
        for (let k = 0; k < columns; k++) {
          const i = r * columns + k;
          if (r > 0) this.link(i - columns, i, segment, r === 1);
          if (r > 0 && k > 0) this.link(i - 1, i, gap, false);
        }
      }
      // Keep the cloth outside the wearer.
      for (let i = columns * 3; i < now.length; i += 3) {
        const dx = now[i]! - body.x;
        const dz = now[i + 2]! - body.z;
        const h = now[i + 1]! - body.y;
        const radius = layer + (h > 1.05 ? 0.2 : 0.2 + (1.05 - h) * 0.12);
        const d = Math.hypot(dx, dz);
        if (d < radius && d > 1e-4) {
          now[i] = body.x + (dx / d) * radius;
          now[i + 2] = body.z + (dz / d) * radius;
        }
        const front = (now[i]! - body.x) * sin + (now[i + 2]! - body.z) * cos + 0.03 + layer;
        if (front > 0) {
          now[i]! -= sin * front;
          now[i + 2]! -= cos * front;
        }
        if (h < 0.04) now[i + 1] = body.y + 0.04;
      }
    }
  }

  private link(a: number, b: number, rest: number, pinned: boolean): void {
    const n = this.now;
    const i = a * 3;
    const j = b * 3;
    const dx = n[j]! - n[i]!;
    const dy = n[j + 1]! - n[i + 1]!;
    const dz = n[j + 2]! - n[i + 2]!;
    const d = Math.hypot(dx, dy, dz) || 1e-5;
    const k = (d - rest) / d;
    const wa = pinned ? 0 : 0.5;
    const wb = 1 - wa;
    n[i]! += dx * k * wa;
    n[i + 1]! += dy * k * wa;
    n[i + 2]! += dz * k * wa;
    n[j]! -= dx * k * wb;
    n[j + 1]! -= dy * k * wb;
    n[j + 2]! -= dz * k * wb;
  }
}
