import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { Object3D } from "three";
import { BASE, JOINTS } from "./clips";
import type { BaseId, Clip, Joint, Pose } from "./clips";

interface Bone {
  node: Object3D;
  rest: Quaternion;
}

export interface PuppetInput {
  /** Ground speed in m/s and its direction relative to facing (forward, left). */
  speed: number;
  forward: number;
  left: number;
  clip: Clip | null;
  phase: number;
  /** A held pose (parry, dodge, hurt...) wins over the clip. */
  held: Pose | null;
  /** Replaces parts of the resting pose. Breathing and walking still play on top. */
  stance?: Pose;
  /** How fast joints chase the pose. Strikes need high values. */
  snap?: number;
}

const DEG = Math.PI / 180;
const euler = new Euler();
const quat = new Quaternion();
const angles: [number, number, number] = [0, 0, 0];
const sole = new Vector3();

/** Toe and heel under each shin's pivot, from scripts/blender/build_assets.py. */
const SOLES: Partial<Record<BaseId, readonly (readonly [number, number, number])[]>> = {
  ronin: [[0, -0.52, 0.19], [0, -0.52, -0.08]],
  grunt: [[0, -0.5, 0.18], [0, -0.5, -0.075]],
};

const ease = {
  out: (t: number) => 1 - (1 - t) ** 3,
  strike: (t: number) => 1 - (1 - t) ** 4,
  inOut: (t: number) => t * t * (3 - 2 * t),
};

/**
 * Drives the rigid-part hierarchy exported from Blender. Locomotion is procedural, actions are
 * short key lists on the combat phase, so an animation can never drift from its hit window.
 */
export class Puppet {
  readonly root: Object3D;
  private readonly bones = new Map<Joint, Bone>();
  private readonly base: Pose;
  private readonly baseId: BaseId;
  private readonly restY: number;
  private readonly hips: Object3D;
  private lift = 0;
  /** Correction that keeps the lowest sole on the stone. */
  private ground = 0;
  private cycle = 0;
  /** Where a foot came down in this update, or null. */
  footfall: Vector3 | null = null;
  /** The way that foot points. Somebody who circles does not walk where he looks. */
  footYaw = 0;
  private readonly fell = new Vector3();
  private strides = 0;
  private clock: number;
  private readonly phase: number;

  /** `phase` desynchronises the breathing of several characters without real randomness. */
  constructor(root: Object3D, base: BaseId, phase: number) {
    this.clock = this.phase = phase;
    this.root = root;
    this.baseId = base;
    this.base = BASE[base];
    for (const joint of JOINTS) {
      const node = root.getObjectByName(joint);
      if (node) this.bones.set(joint, { node, rest: node.quaternion.clone() });
    }
    this.hips = root.getObjectByName("hips")!;
    this.restY = this.hips.position.y;
  }

  update(dt: number, input: PuppetInput): void {
    if (dt <= 0) return;
    this.clock += dt;
    const pose = this.locomotion(dt, input);
    if (input.held) Object.assign(pose, input.held);
    else if (input.clip) this.applyClip(pose, input.clip, input.phase);

    const striking = input.clip !== null && input.phase > 0.9 && input.phase < 2;
    const rate = input.snap ?? (input.held ? 26 : striking ? 60 : input.clip ? 22 : 14);
    const k = 1 - Math.exp(-rate * dt);
    for (const [joint, bone] of this.bones) {
      const a = pose[joint];
      if (a) quat.setFromEuler(euler.set(a[0] * DEG, a[1] * DEG, a[2] * DEG, "YXZ")).multiply(bone.rest);
      else quat.copy(bone.rest);
      bone.node.quaternion.slerp(quat, k);
    }
    this.lift += ((pose.lift ?? 0) - this.lift) * k;
    this.hips.position.y = this.restY + this.lift;
    this.plant(dt, input.speed);
    this.listen(input);
  }

  /** Height of the lowest sole above the floor, or 0 for bodies without feet. */
  lowestSole(): number {
    const soles = SOLES[this.baseId];
    if (!soles) return 0;
    this.root.updateMatrixWorld(true);
    let low = Infinity;
    for (const joint of ["leg_lower_L", "leg_lower_R"] as const) {
      const shin = this.bones.get(joint)?.node;
      if (!shin) continue;
      for (const [x, y, z] of soles) low = Math.min(low, shin.localToWorld(sole.set(x, y, z)).y);
    }
    return low - this.root.position.y;
  }

  /**
   * Poses are written by hand and their lifts are only guesses. Standing, the lowest foot goes onto
   * the floor from either side; running, it is only kept from sinking.
   */
  private plant(dt: number, speed: number): void {
    if (!SOLES[this.baseId]) return;
    const low = this.lowestSole();
    const want = low < 0 || speed < 0.3 ? -low : 0;
    // Ease, but never below the floor: a fast strike outruns any easing.
    this.ground = Math.max(this.ground + (want - this.ground) * (1 - Math.exp(-28 * dt)), -low);
    this.hips.position.y += this.ground;
  }

  /** A foot lands when its leg is furthest forward. */
  private listen(input: PuppetInput): void {
    this.footfall = null;
    const strides = Math.floor(this.cycle / Math.PI + 0.5);
    if (strides === this.strides) return;
    this.strides = strides;
    const shin = this.bones.get(strides % 2 ? "leg_lower_L" : "leg_lower_R")?.node;
    const soles = SOLES[this.baseId];
    if (!shin || !soles || input.speed < 0.6) return;
    this.footfall = shin.localToWorld(this.fell.set(0, soles[0]![1], 0.05));
    sole.set(0, 0, 1).transformDirection(shin.matrixWorld);
    this.footYaw = Math.atan2(sole.x, sole.z);
  }

  /** Put every joint on its pose at once: spawns, resets and screenshots. */
  settle(input: PuppetInput): void {
    this.clock = this.phase;
    this.cycle = 0;
    this.lift = 0;
    this.ground = 0;
    this.update(1, { ...input, snap: 1e3 });
  }

  private locomotion(dt: number, input: PuppetInput): Pose {
    const pose: Pose = { ...this.base, ...input.stance };
    const breathe = Math.sin(this.clock * 1.7);
    const add = (joint: Joint, x: number, y = 0, z = 0) => {
      const a = pose[joint] ?? [0, 0, 0];
      pose[joint] = [a[0] + x, a[1] + y, a[2] + z];
    };
    add("torso", breathe * 1.4);
    add("arm_upper_L", breathe * 1.5, 0, breathe);
    add("arm_upper_R", breathe * 1.2);

    const run = MathUtils.clamp(input.speed / 4.6, 0, 1);
    if (this.baseId === "boss") {
      pose.lift = Math.sin(this.clock * 1.3) * 0.07;
      add("hips", input.forward * run * 16, 0, -input.left * run * 10);
      add("torso", input.forward * run * 5);
      return pose;
    }
    if (this.baseId === "mentor") {
      this.cycle += input.speed * dt * 3.1;
      add("hips", input.forward * run * 5, Math.sin(this.cycle) * 5 * run, 0);
      pose.lift = -Math.abs(Math.sin(this.cycle)) * 0.03 * run;
      return pose;
    }
    if (run > 0.02) {
      this.cycle += (input.speed * dt * Math.PI * 2) / MathUtils.lerp(1.25, 2.25, run);
      const swing = MathUtils.lerp(20, 44, run);
      const s = Math.sin(this.cycle);
      const c = Math.cos(this.cycle);
      const back = input.forward < -0.2 ? -1 : 1;
      const blend = Math.min(1, run * 2.4);
      const mix = (joint: Joint, x: number, y: number, z: number) => {
        const a = pose[joint] ?? [0, 0, 0];
        pose[joint] = [
          MathUtils.lerp(a[0], x, blend),
          MathUtils.lerp(a[1], y, blend),
          MathUtils.lerp(a[2], z, blend),
        ];
      };
      // Legs swing along the travel direction, so strafing reads as strafing.
      const yaw = Math.atan2(input.left, Math.abs(input.forward) + 1e-3) * MathUtils.RAD2DEG * 0.75 * back;
      const legYaw = MathUtils.clamp(yaw, -62, 62);
      mix("leg_upper_L", -s * swing * back - 6, legYaw, 2);
      mix("leg_upper_R", s * swing * back - 6, legYaw, -2);
      mix("leg_lower_L", 14 + Math.max(0, c * back) * swing * 1.35, 0, 0);
      mix("leg_lower_R", 14 + Math.max(0, -c * back) * swing * 1.35, 0, 0);
      add("torso", run * 9 * input.forward, s * 8 * run, input.left * run * -4);
      add("hips", 0, -s * 7 * run, 0);
      add("arm_upper_L", s * 26 * run);
      add("arm_upper_R", -s * 9 * run);
      pose.lift = (pose.lift ?? 0) - 0.02 - Math.abs(c) * 0.045 * run + 0.03 * run;
    }
    return pose;
  }

  private applyClip(pose: Pose, clip: Clip, phase: number): void {
    let i = 0;
    while (i < clip.length && clip[i]![0] < phase) i += 1;
    const from = i > 0 ? clip[i - 1]! : ([0, pose] as const);
    const to = i < clip.length ? clip[i]! : ([3, pose] as const);
    const t = MathUtils.clamp((phase - from[0]) / Math.max(1e-4, to[0] - from[0]), 0, 1);
    const k = i === 0 ? ease.out(t) : i === 1 ? ease.strike(t) : ease.inOut(t);
    const joints = new Set([...Object.keys(from[1]), ...Object.keys(to[1])]) as Set<Joint | "lift">;
    const result: Pose = {};
    for (const joint of joints) {
      if (joint === "lift") {
        result.lift = MathUtils.lerp(from[1].lift ?? pose.lift ?? 0, to[1].lift ?? pose.lift ?? 0, k);
        continue;
      }
      const a = from[1][joint] ?? pose[joint] ?? [0, 0, 0];
      const b = to[1][joint] ?? pose[joint] ?? [0, 0, 0];
      for (let n = 0; n < 3; n++) angles[n] = MathUtils.lerp(a[n]!, b[n]!, k);
      result[joint] = [angles[0], angles[1], angles[2]];
    }
    Object.assign(pose, result);
  }
}
