import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { Vec2 } from "../types";
import { angleDelta } from "../combat/moves";

export type CameraMode = "follow" | "mentor" | "overview" | "duel" | "pond" | "title" | "ending" | "witness" | "plea";

/** Modes that belong to a screen or to a scene. Nobody can choose them. */
export type StagedCamera = "title" | "ending" | "witness" | "plea";

/** Modes offered in the debug panel. */
export const CAMERA_MODES: Exclude<CameraMode, StagedCamera>[] = ["follow", "duel", "mentor", "overview", "pond"];

export interface CameraSubject {
  player: Vec2;
  playerYaw: number;
  /** Whoever was on his knees is getting up. */
  rises?: boolean;
  /** Soft-locked enemy, or the Mentor during a conversation. */
  focus: Vec2 | null;
  focusHeight: number;
  /** How close the lens has come to the master's face, 0..1. */
  witness?: number;
  /** Nobody to look at, but somewhere to go. */
  toward?: Vec2 | null;
  /** Another living enemy. The picture has to hold both. */
  threat: Vec2 | null;
  mentor: Vec2;
  /** 0..1 while the boss is being written into the world: the camera goes low and looks up at it. */
  reveal: number;
}

/** How far round the lens goes to see both of them from the side. */
const PLEA_SIDE = 1.35;

const stageAt = new Vector3();
const stageLook = new Vector3();
const crowdLook = new Vector3();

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

  /** Set by the wheel and by a pinch: 0.7 is close, 1.45 far. */
  zoom = 1;

  private readonly at = new Vector3(0, 2.6, 10);
  private readonly look = new Vector3(0, 1.2, 0);
  private readonly wantAt = new Vector3();
  private readonly wantLook = new Vector3();
  private orbit = 0;
  private trauma = 0;
  private clock = 0;
  private kick = 0;
  /** How much the second enemy counts, eased so that a death does not snap the view. */
  private crowd = 0;
  private readonly second = { x: 0, z: 0 };
  /** Which side the lens has taken between the ronin and the one on his knees. It keeps it, whoever walks where. */
  private beside = 0;
  /** From the ronin to the one on his knees, as long as that picture lasts. */
  private line = 0;
  /** Metres in front of the lens in which no scenery may stand. */
  clear = 0;

  /** 1 while a panel covers the lower part of the screen: the picture moves up to stay beside it. */
  lift = 0;
  private lifted = 0;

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
    // The staged picture does not turn, so the keys must not either.
    if (this.mode === "plea") return;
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
    this.raise();
  }

  reset(): void {
    this.lift = this.lifted = 0;
    this.raise();
    this.orbit = 0;
    this.zoom = 1;
    this.trauma = this.kick = this.clock = this.crowd = this.beside = this.clear = 0;
    this.yaw = Math.PI;
    this.mode = "follow";
  }

  /** Shows a window of the view that begins lower. Nothing but the projection changes. */
  private raise(): void {
    const { camera, lifted } = this;
    if (lifted > 0) camera.setViewOffset(camera.aspect * 1000, 1000, 0, 200 * lifted, camera.aspect * 1000, 1000);
    else if (camera.view) {
      camera.clearViewOffset();
      camera.view = null;
    }
  }

  /** Where a point of the world falls in the picture, in -1..1. */
  look3d(x: number, y: number, z: number): Vector3 {
    return new Vector3(x, y, z).project(this.camera);
  }

  /** Heading of the view the rig is on its way to. */
  private get wanted(): number {
    return Math.atan2(this.wantLook.x - this.wantAt.x, this.wantLook.z - this.wantAt.z);
  }

  /** `realDt` drives shake, so hits still rattle the frame during hit-stop. */
  update(simDt: number, realDt: number, subject: CameraSubject, cut = false): void {
    this.clock += realDt;
    if (subject.threat) Object.assign(this.second, subject.threat);
    const crowded = subject.threat && subject.focus ? 1 : 0;
    this.crowd = cut ? crowded : this.crowd + (crowded - this.crowd) * (1 - Math.exp(-simDt * 6));
    const before = this.wanted;
    // Between two pictures of a man on his knees there is nothing to see but the way there.
    const staged = this.mode === "plea" && this.beside === 0;
    if (this.mode !== "plea" && this.beside) {
      // They may have passed each other. Come back behind the ronin, or the other one stands in front of the lens.
      if (this.mode === "follow" && Math.abs(angleDelta(this.line, this.yaw)) > 1) this.yaw = this.line + 0.4 * this.beside;
      this.beside = 0;
    }
    this.frame(simDt, subject, cut);
    // Halfway between two opposite views lies only ground or sky. When the wanted view turns round in one step, cut.
    const flip = Math.abs(angleDelta(before, this.wanted)) > 1.2;
    const k = cut || flip || staged ? 1 : 1 - Math.exp(-realDt * (this.mode === "follow" ? 6.5 : 4));
    this.at.lerp(this.wantAt, k);
    this.look.lerp(this.wantLook, k);
    // While the lens still glides back it is nearer to them than it will be.
    if (this.clear > 0) this.clear = Math.max(0.01, this.clear - Math.hypot(this.wantAt.x - this.at.x, this.wantAt.z - this.at.z));

    if (this.lifted !== this.lift) {
      this.lifted += (this.lift - this.lifted) * (cut || this.calm ? 1 : 1 - Math.exp(-realDt * 6));
      if (Math.abs(this.lift - this.lifted) < 0.001) this.lifted = this.lift;
      this.raise();
    }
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

  /**
   * Looking along `angle` from behind `origin`: how far to the side the middle of the group is, how far back the
   * lens has to stand to hold all of them, and where to look.
   */
  private fit(origin: Vec2, group: readonly Vec2[], angle: number) {
    const fx = Math.sin(angle);
    const fz = Math.cos(angle);
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect * 0.84;
    const seen = group.map(({ x, z }) => ({
      across: (x - origin.x) * fz - (z - origin.z) * fx,
      along: (x - origin.x) * fx + (z - origin.z) * fz,
    }));
    const across = seen.map((p) => p.across);
    const middle = (Math.min(...across) + Math.max(...across)) / 2;
    return {
      middle,
      // Never with somebody's back against the lens either.
      needed: Math.max(...seen.map((p) => Math.max(Math.abs(p.across - middle) / half, 2.6) - p.along)),
      ahead: Math.max(1.5, seen.reduce((sum, p) => sum + p.along, 0) / 4),
    };
  }

  private frame(dt: number, s: CameraSubject, cut: boolean): void {
    this.clear = 0;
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
      // Narrow windows look more to the right, or the sword and the lamp fall off the page.
      const side = Math.min(1.9, 1.81 * Math.max(1.2, this.camera.aspect) - 0.95);
      this.wantAt.set(player.x - side, 1.5, player.z + 5.8);
      this.wantLook.set(player.x - side, 1.62, player.z - 6);
      return;
    }
    if (this.mode === "pond") {
      this.wantAt.set(-9.8, 1.35, 9.8);
      this.wantLook.set(-3.2, 1.9, -13);
      return;
    }
    if (this.mode === "witness") {
      // From where the ronin stands. The master has the left third, the burning memory the right one.
      const dx = player.x - mentor.x;
      const dz = player.z - mentor.z;
      const gap = Math.hypot(dx, dz) || 1;
      const [fx, fz] = [dx / gap, dz / gap];
      const k = this.calm ? 1 : (s.witness ?? 0);
      const d = MathUtils.lerp(3.1, 2.1, k);
      this.wantAt.set(mentor.x + fx * d, 1.5 + 0.12 * k, mentor.z + fz * d);
      // Narrow windows push him less to the side, or his lamp goes out where nobody can see it.
      const side = 0.31 * MathUtils.clamp(this.camera.aspect / (16 / 9), 0.65, 1) * d;
      this.wantLook.set(mentor.x + fz * side, 1.62 + 0.12 * k, mentor.z - fx * side);
      return;
    }
    if (this.mode === "plea" && focus) {
      // From the side, low, both faces in it. `yaw` stays as it was, and so does the meaning of the keys.
      const line = Math.atan2(focus.x - player.x, focus.z - player.z);
      const middle = { x: (focus.x + player.x) / 2, z: (focus.z + player.z) / 2 };
      // The master, who sees it, belongs in the background.
      const depth = (angle: number) => (mentor.x - middle.x) * Math.sin(angle) + (mentor.z - middle.z) * Math.cos(angle);
      this.beside ||= depth(line + PLEA_SIDE) > depth(line - PLEA_SIDE) ? 1 : -1;
      const a = line + PLEA_SIDE * this.beside;
      this.line = line;
      // He is taller than the ronin when he stands up again.
      const d = Math.max(s.rises ? 7.2 : 5.4, this.fit(middle, [player, focus], a).needed);
      this.clear = d - 1.1 - 0.11 * Math.hypot(focus.x - player.x, focus.z - player.z);
      this.wantAt.set(middle.x - Math.sin(a) * d, 1.3, middle.z - Math.cos(a) * d);
      this.wantLook.set(middle.x, s.rises ? 1.75 : 0.8, middle.z);
      return;
    }
    if (this.mode === "mentor") {
      const dx = player.x - mentor.x;
      const dz = player.z - mentor.z;
      const d = Math.hypot(dx, dz) || 1;
      const side = -1.7;
      // Past the ronin's free shoulder, so neither the hat nor the blade covers the Mentor.
      this.wantAt.set(player.x + (dx / d) * 2.1 + (dz / d) * side, 1.6, player.z + (dz / d) * 2.1 - (dx / d) * side);
      this.wantLook.set(mentor.x + dx * 0.12, 1.42, mentor.z + dz * 0.12);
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
      const focusYaw = Math.atan2(dx, dz);
      const aside = MathUtils.clamp(0.8 / Math.max(gap, 0.1), 0.3, 0.45);
      const now = angleDelta(focusYaw, this.yaw);
      let want = focusYaw + (now < 0 ? -aside : aside);
      let turn = MathUtils.clamp((gap - 1.2) / 3, 0, 1) * 1.5;
      // While he is still hidden behind the ronin, do not wait for distance: his blow has to be seen.
      if (Math.abs(now) < aside) turn = Math.max(turn, 2);
      if (this.crowd > 0.01) {
        // Two of them: look along the bisector, which is the same whichever one is the target.
        const tx = this.second.x - player.x;
        const tz = this.second.z - player.z;
        const off = angleDelta(focusYaw, Math.atan2(tx, tz));
        let both = focusYaw + off * 0.5 + 0.3 * (1 - Math.min(1, Math.abs(off) / 0.6));
        // From behind them the bisector shows both just as well. Take the nearer side.
        if (Math.abs(angleDelta(this.yaw, both)) > Math.PI / 2) both += Math.PI;
        want += angleDelta(want, both) * this.crowd;
        turn = Math.max(turn, 1.6 * this.crowd);
      }
      this.yaw += angleDelta(this.yaw, want) * (cut && this.crowd > 0 ? 1 : 1 - Math.exp(-dt * turn));
      distance = 5.4 + Math.min(gap, 9) * 0.36 + s.focusHeight * 0.45;
      height = 2.2 + gap * 0.08 + s.focusHeight * 0.14;
      const share = MathUtils.clamp(0.2 + gap * 0.035, 0.2, 0.44);
      this.wantLook.set(player.x + dx * share, 0.95 + s.focusHeight * 0.13, player.z + dz * share);
    } else {
      this.wantLook.set(player.x, 1.42, player.z);
      if (s.toward) {
        // Slowly enough to walk by, and not at all once he is nearly there.
        const [dx, dz] = [s.toward.x - player.x, s.toward.z - player.z];
        const off = angleDelta(this.yaw, Math.atan2(dx, dz));
        this.yaw += off * (1 - Math.exp(-dt * (cut ? 1e3 : 0.8)));
        this.orbit *= Math.exp(-dt * 0.4);
      }
    }
    if (this.mode === "duel") {
      // Low side view for combat pictures.
      const k = this.crowd;
      const points = [player, focus ?? player];
      let cx = (points[0]!.x + points[1]!.x) / 2;
      let cz = (points[0]!.z + points[1]!.z) / 2;
      let d = 4.6 + s.focusHeight * 0.8;
      let side = 1.12;
      if (k > 0.01) {
        const { second } = this;
        cx += ((points[0]!.x + points[1]!.x + second.x) / 3 - cx) * k;
        cz += ((points[0]!.z + points[1]!.z + second.z) / 3 - cz) * k;
        // Nobody may stand between the lens and the other two.
        const near = (angle: number) =>
          Math.max(...[player, points[1]!, second].map((p) => -(p.x - cx) * Math.sin(angle) - (p.z - cz) * Math.cos(angle)));
        if (near(this.yaw - side) < near(this.yaw + side)) side = -side;
        const a = this.yaw + side;
        const { middle, needed } = this.fit({ x: cx, z: cz }, [player, points[1]!, second], a);
        d += Math.max(0, needed - d) * k;
        cx += Math.cos(a) * middle * k;
        cz -= Math.sin(a) * middle * k;
      }
      const a = this.yaw + side;
      if (focus) d = Math.max(d, this.fit({ x: cx, z: cz }, [player, focus], a).needed);
      this.wantAt.set(cx - Math.sin(a) * d, 1.55 + s.focusHeight * 0.12 + 0.6 * k, cz - Math.cos(a) * d);
      this.wantLook.set(cx, 0.95 + s.focusHeight * 0.2, cz);
      return;
    }
    const a = this.heading;
    const fx = Math.sin(a);
    const fz = Math.cos(a);
    let shift = 0;
    if (focus && this.crowd > 0.01) {
      // Slide sideways and step back until the ronin and both enemies fit between the edges.
      const { middle, needed, ahead } = this.fit(player, [player, focus, this.second], a);
      const back = Math.max(0, needed - distance);
      distance += back * this.crowd;
      height += back * 0.1 * this.crowd;
      shift = middle * this.crowd;
      this.wantLook.lerp(
        crowdLook.set(player.x + fz * middle + fx * ahead, this.wantLook.y, player.z - fx * middle + fz * ahead),
        this.crowd,
      );
    }
    distance *= this.zoom;
    this.wantAt.set(
      player.x - fx * distance + fz * shift,
      height * (0.6 + 0.4 * this.zoom),
      player.z - fz * distance - fx * shift,
    );
    if (focus && s.reveal > 0 && !this.calm) {
      // A staged shot from the ground. He cannot be fought yet, so the ronin may leave the frame.
      const side = player.x >= focus.x ? -1.8 : 1.8;
      // The stage looks north. A view that looks south cannot be blended into it, only cut.
      const stage = Math.cos(a) < 0 ? s.reveal : Math.round(s.reveal);
      this.wantAt.lerp(stageAt.set(focus.x + side, 0.6, focus.z + 5.4), stage);
      this.wantLook.lerp(stageLook.set(focus.x, 2, focus.z), stage);
    }
  }
}
