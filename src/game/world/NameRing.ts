import { MathUtils, Quaternion, Vector3 } from "three";
import type { Object3D } from "three";

/** The ring of stolen names: how long it hangs in the air without him, how it lies, and its one hop. Seconds of his own clock. */
export const RING = { hangs: 0.5, lies: 0.05, wide: 1.45, hop: 0.12, hops: 0.34 } as const;

const GRAVITY = 9.8;
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

/** When it reaches the stone, dropped from `from` metres. */
export const lands = (from: number): number => RING.hangs + Math.sqrt((2 * Math.max(0, from - RING.lies)) / GRAVITY);

/** Its height `t` seconds after he has gone on his knees, and how far it has turned flat, 0..1. */
export function drop(t: number, from: number): { y: number; flat: number } {
  const air = t - RING.hangs;
  if (air <= 0) return { y: from, flat: 0 };
  const whole = lands(from) - RING.hangs;
  if (air < whole) return { y: from - (GRAVITY / 2) * air * air, flat: MathUtils.smoothstep(air / whole, 0, 1) };
  const hop = Math.min(1, (air - whole) / RING.hops);
  return { y: RING.lies + RING.hop * 4 * hop * (1 - hop), flat: 1 };
}

/**
 * He goes on his knees, and what he carried behind his head does not. It belongs to the scene from then on:
 * he may turn, and other people's names stay where they fell.
 */
export class NameRing {
  private readonly node: Object3D;
  private fallen = false;
  private from = 0;
  private readonly start = new Vector3();
  private readonly turned = new Quaternion();
  /** It has touched the stone in this update. */
  landed = false;
  private last = 0;

  constructor(node: Object3D) {
    this.node = node;
  }

  get height(): number {
    return this.node.getWorldPosition(new Vector3()).y;
  }

  /** On his back it turns by itself. */
  spin(angle: number): void {
    if (!this.fallen) this.node.rotation.z += angle;
  }

  /** `t` seconds after he let go, over the place where he kneels. */
  fall(t: number, body: Object3D): void {
    const { node } = this;
    if (!this.fallen) {
      this.fallen = true;
      body.updateWorldMatrix(true, true);
      body.parent!.attach(node);
      this.start.copy(node.position);
      this.turned.copy(node.quaternion);
      this.from = this.start.y;
      this.last = 0;
    }
    const { y, flat } = drop(t, this.from);
    node.position.set(MathUtils.lerp(this.start.x, body.position.x, flat), y, MathUtils.lerp(this.start.z, body.position.z, flat));
    node.quaternion.slerpQuaternions(this.turned, FLAT, flat);
    node.scale.setScalar(MathUtils.lerp(1, RING.wide, flat));
    const down = lands(this.from);
    this.landed = this.last < down && t >= down;
    this.last = t;
  }

  /** It lies where it lies, and is seen when he is. */
  show(visible: boolean): void {
    if (this.fallen) this.node.visible = visible;
  }

  dispose(): void {
    if (this.fallen) this.node.removeFromParent();
  }
}
