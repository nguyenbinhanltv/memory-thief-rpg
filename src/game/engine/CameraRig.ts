import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { Vec2 } from "../types";
import { angleDelta } from "../combat/moves";

export type CameraMode = "follow" | "mentor" | "overview" | "duel" | "pond" | "title" | "ending";

/** Modes offered in the debug panel. "title" and "ending" belong to their screens. */
export const CAMERA_MODES: Exclude<CameraMode, "title" | "ending">[] = ["follow", "duel", "mentor", "overview", "pond"];

export interface CameraSubject {
  player: Vec2;
  playerYaw: number;
  /** Soft-locked enemy, or the Mentor during a conversation. */
  focus: Vec2 | null;
  focusHeight: number;
  mentor: Vec2;
  /** 0..1 while the boss is being written into the world: the camera goes low and looks up at it. */
  reveal: number;
}

/** Third-person framing that keeps the ronin and the current opponent in one picture. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(42, 1, 0.1, 140);
  mode: CameraMode = "follow";
  /** Direction the camera looks along, on the ground plane. Movement input is relative to it. */
  yaw = Math.PI;
  /** `yaw` plus the player's own orbit offset. */
  get heading(): number {
    return this.yaw + this.orbit;
  }

  private readonly at = new Vector3(0, 2.6, 10);
  private readonly look = new Vector3(0, 1.2, 0);
  private readonly wantAt = new Vector3();
  private readonly wantLook = new Vector3();
  private orbit = 0;
  private zoom = 1;
  private trauma = 0;
  private clock = 0;
  private kick = 0;

  /** Less motion was asked for: no shake, no roll, no drift. */
  calm = false;

  shake(amount: number): void {
    if (this.calm) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Brief push-in on heavy contact. */
  punch(amount: number): void {
    if (this.calm) return;
    this.kick = Math.max(this.kick, amount);
  }

  centre(): void {
    this.orbit = 0;
  }

  turn(radians: number): void {
    this.orbit = MathUtils.clamp(this.orbit + radians, -Math.PI, Math.PI);
  }

  dolly(factor: number): void {
    this.zoom = MathUtils.clamp(this.zoom * factor, 0.7, 1.45);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    // Portrait screens see the same width of courtyard as a 4:3 window.
    this.camera.fov = aspect >= 1.2 ? 42 : MathUtils.radToDeg(2 * Math.atan((Math.tan(MathUtils.degToRad(21)) * 1.2) / aspect));
    this.camera.updateProjectionMatrix();
  }

  reset(): void {
    this.orbit = 0;
    this.zoom = 1;
    this.trauma = this.kick = this.clock = 0;
    this.yaw = Math.PI;
    this.mode = "follow";
  }

  /** Where a point of the world falls in the picture, in -1..1. */
  look3d(x: number, y: number, z: number): Vector3 {
    return new Vector3(x, y, z).project(this.camera);
  }

  /** `realDt` drives shake, so hits still rattle the frame during hit-stop. */
  update(simDt: number, realDt: number, subject: CameraSubject, cut = false): void {
    this.clock += realDt;
    this.frame(simDt, subject);
    const k = cut ? 1 : 1 - Math.exp(-realDt * (this.mode === "follow" ? 6.5 : 4));
    this.at.lerp(this.wantAt, k);
    this.look.lerp(this.wantLook, k);

    this.trauma = Math.max(0, this.trauma - realDt * 1.9);
    this.kick = Math.max(0, this.kick - realDt * 0.9);
    const s = this.trauma ** 2;
    const n = (f: number, o: number) => Math.sin(this.clock * f + o) * Math.sin(this.clock * f * 0.63 + o * 2.1);
    this.camera.position.set(this.at.x + n(43, 1) * s * 0.34, this.at.y + n(51, 4) * s * 0.28, this.at.z + n(47, 7) * s * 0.34);
    this.camera.lookAt(this.look);
    this.camera.rotateZ(n(39, 9) * s * 0.035);
    this.camera.translateZ(-this.kick);
    this.camera.updateMatrixWorld();
  }

  private frame(dt: number, s: CameraSubject): void {
    const { player, focus, mentor } = s;
    if (this.mode === "overview") {
      this.wantAt.set(13.5, 9.5, 16.5);
      this.wantLook.set(-0.5, 0.6, -2);
      return;
    }
    if (this.mode === "title") {
      // Both figures on the right, the left half free for the name of the game.
      const drift = this.calm ? 0 : Math.sin(this.clock * 0.13) * 0.35;
      this.wantAt.set(-0.7 + drift, 1.55, 9.1);
      this.wantLook.set(-4.5 + drift * 0.6, 1.75, -2);
      return;
    }
    if (this.mode === "ending") {
      // Always due north: the ronin on the right third, the gate behind him and the moon above.
      this.wantAt.set(player.x - 1.9, 1.5, player.z + 5.8);
      this.wantLook.set(player.x - 1.9, 1.62, player.z - 6);
      return;
    }
    if (this.mode === "pond") {
      this.wantAt.set(-9.8, 1.35, 9.8);
      this.wantLook.set(-3.2, 1.9, -13);
      return;
    }
    if (this.mode === "mentor") {
      const dx = player.x - mentor.x;
      const dz = player.z - mentor.z;
      const d = Math.hypot(dx, dz) || 1;
      const side = -1.35;
      // Past the ronin's free shoulder, so neither the hat nor the blade covers the Mentor.
      this.wantAt.set(player.x + (dx / d) * 1.5 + (dz / d) * side, 1.78, player.z + (dz / d) * 1.5 - (dx / d) * side);
      this.wantLook.set(mentor.x + dx * 0.12, 1.02, mentor.z + dz * 0.12);
      return;
    }
    let distance = 6.6;
    let height = 2.45;
    if (focus) {
      this.orbit *= Math.exp(-dt * 0.7);
      const dx = focus.x - player.x;
      const dz = focus.z - player.z;
      const gap = Math.hypot(dx, dz);
      // Swing behind the ronin, slowly enough that movement keys stay predictable.
      // A little off the line between the two, so the ronin does not hide the opponent.
      const want = Math.atan2(dx, dz) + 0.3;
      const turn = MathUtils.clamp((gap - 1.2) / 3, 0, 1) * (1.5 + 2.2 * s.reveal);
      this.yaw += angleDelta(this.yaw, want) * (1 - Math.exp(-dt * turn));
      distance = 5.4 + Math.min(gap, 9) * 0.36 + s.focusHeight * 0.45;
      height = 2.2 + gap * 0.08 + s.focusHeight * 0.14;
      const share = MathUtils.clamp(0.2 + gap * 0.035, 0.2, 0.44);
      this.wantLook.set(player.x + dx * share, 0.95 + s.focusHeight * 0.13, player.z + dz * share);
      if (s.reveal > 0) {
        const k = s.reveal;
        height = MathUtils.lerp(height, 1.0, k);
        distance *= 1 - 0.34 * k;
        const far = MathUtils.lerp(share, 0.7, k);
        this.wantLook.set(player.x + dx * far, MathUtils.lerp(this.wantLook.y, 1.95, k), player.z + dz * far);
      }
    } else {
      this.wantLook.set(player.x, 1.42, player.z);
    }
    if (this.mode === "duel") {
      // Low side view for combat pictures.
      const a = this.yaw + 1.12;
      const mid = focus ? 0.5 : 0;
      const cx = player.x + ((focus?.x ?? player.x) - player.x) * mid;
      const cz = player.z + ((focus?.z ?? player.z) - player.z) * mid;
      const d = 4.6 + s.focusHeight * 0.8;
      this.wantAt.set(cx - Math.sin(a) * d, 1.55 + s.focusHeight * 0.12, cz - Math.cos(a) * d);
      this.wantLook.set(cx, 0.95 + s.focusHeight * 0.2, cz);
      return;
    }
    const a = this.heading;
    distance *= this.zoom;
    this.wantAt.set(player.x - Math.sin(a) * distance, height * (0.6 + 0.4 * this.zoom), player.z - Math.cos(a) * distance);
  }
}
