import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";
import type { PerspectiveCamera, Scene } from "three";
import type { EnemyAI } from "../combat/EnemyAI";
import type { Projectile } from "../combat/CombatSystem";
import { angleDelta } from "../combat/moves";
import type { MoveDef } from "../combat/moves";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { Assets } from "../world/Assets";
import type { MemoryCard } from "../engine/MemoryEngine";
import { recall } from "../narrative/recall";
import { t } from "../../i18n";
import { DOMAIN_LABEL } from "../types";
import type { Decay } from "../types";
import { createErosionMaterial, erosionShared } from "./inkErosionShader";
import { inkShared } from "./inkMaterial";
import { MemoryWindow } from "./MemoryWindow";
import type { ErosionKind, ErosionMaterial } from "./inkErosionShader";

/** What had happened to a card before anybody set fire to it: is it cracked, and how much of its ink has gone. */
const WORN: Record<Decay, { cracked: number; pale: number }> = {
  Intact: { cracked: 0, pale: 0 }, Faded: { cracked: 0, pale: 1 }, Fractured: { cracked: 1, pale: 0.6 }, Voided: { cracked: 1, pale: 1 },
};

export const TONES = {
  moon: { color: "#e6eefc", edge: "#fff3d6" },
  dusk: { color: "#ffc98f", edge: "#fff0cf" },
  cinnabar: { color: "#d8432f", edge: "#ffb07a" },
  spirit: { color: "#a9a2ff", edge: "#f0ecff" },
  lamp: { color: "#ffb45e", edge: "#fff1c9" },
  ink: { color: "#1d2126", edge: "#c4452f" },
  /** A stroke of the ronin's that the boss has had in his mouth. */
  eaten: { color: "#dfe6fa", edge: "#8a74ff" },
} as const;

export type Tone = keyof typeof TONES;

interface SlashOptions {
  radius: number;
  pitch?: number;
  roll?: number;
  mirror?: boolean;
  tone?: Tone;
  life?: number;
  strength?: number;
  wide?: boolean;
  dry?: boolean;
}

interface Effect {
  mesh: Mesh<BufferGeometry, ErosionMaterial>;
  kind: ErosionKind;
  age: number;
  life: number;
  busy: boolean;
  billboard: boolean;
  tick: ((effect: Effect, t: number, dt: number) => void) | null;
}

interface Telegraph {
  enemy: EnemyAI;
  move: MoveDef;
  effect: Effect;
  glinted: boolean;
  /** Strength of the lantern memory: how early and how clearly the ground shows the blow. */
  light: number;
}

const DROPLETS = 420;

const dropletVertex = /* glsl */ `
attribute vec4 aColor;
attribute float aSize;
uniform float uPixelHeight;
varying vec4 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPixelHeight * 1.15 / max(0.6, -mv.z);
}
`;

const dropletFragment = /* glsl */ `
uniform float uInk;
varying vec4 vColor;
void main() {
  float d = length(gl_PointCoord * 2.0 - 1.0);
  float a = smoothstep(1.0, 0.55, d) * vColor.a;
  if (a < 0.02) discard;
  gl_FragColor = vec4(mix(vColor.rgb, vec3(0.02), uInk * 0.85), a);
}
`;

/** Annular sector in the XZ plane, centred on +Z. u runs with the cut, v from hilt to tip. */
function arcGeometry(degrees: number, inner: number, segments = 40): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const half = (degrees * Math.PI) / 360;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = -half + 2 * half * t;
    // The brush lifts at both ends, so the band narrows there.
    const lift = 0.34 * (1 - Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)));
    for (const [v, r] of [
      [0, inner + (1 - inner) * lift],
      [1, 1],
    ] as const) {
      position.push(Math.sin(a) * r, v * 0.05, Math.cos(a) * r);
      uv.push(t, v);
    }
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** A straight stroke along +Z, one unit long: fast attack, long tapering tail. */
function streakGeometry(segments = 28): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const width = Math.sin(Math.PI * t ** 1.6) ** 0.8 * 0.5;
    for (const v of [0, 1]) {
      position.push((v - 0.5) * 2 * width, (v - 0.5) * 0.06, t);
      uv.push(t, v);
    }
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Pooled, shader-driven effects. Nothing is allocated during a fight. */
export class Vfx {
  readonly group = new Group();
  private readonly pools = new Map<ErosionKind | "print", Effect[]>();
  private readonly telegraphs: Telegraph[] = [];
  private readonly shapes: Record<"arc" | "wide" | "streak" | "disc" | "lane" | "quad" | "card", BufferGeometry>;
  private readonly camera: PerspectiveCamera;
  private readonly cardCanvas = document.createElement("canvas");
  private readonly cardTexture: CanvasTexture;
  private readonly cardEffect: Effect;
  private phantom: Effect | null = null;
  private readonly droplets: Points<BufferGeometry, ShaderMaterial>;
  private readonly drop = {
    velocity: new Float32Array(DROPLETS * 3),
    life: new Float32Array(DROPLETS),
    span: new Float32Array(DROPLETS),
    homing: new Uint8Array(DROPLETS),
    next: 0,
  };
  private readonly home = new Vector3();
  /** How far the frame is between the last two ticks. */
  private alpha = 1;
  private seed = 0;

  /** The memory in the burning card, when it has one to show. */
  readonly window: MemoryWindow;

  constructor(scene: Scene, camera: PerspectiveCamera, assets: Assets, registry: DisposalRegistry) {
    this.camera = camera;
    const flat = (g: PlaneGeometry | CircleGeometry) => g.rotateX(Math.PI / 2);
    this.shapes = {
      arc: registry.track(arcGeometry(168, 0.42)),
      wide: registry.track(arcGeometry(232, 0.5, 52)),
      streak: registry.track(streakGeometry()),
      disc: registry.track(flat(new PlaneGeometry(2, 2))),
      lane: registry.track(flat(new PlaneGeometry(1, 1).translate(0, 0.5, 0))),
      quad: registry.track(new PlaneGeometry(2, 2)),
      card: registry.track(new PlaneGeometry(0.72, 1.08)),
    };
    const pool = (kind: ErosionKind, size: number, shape: BufferGeometry, billboard = false, name: ErosionKind | "print" = kind) => {
      const list: Effect[] = [];
      for (let i = 0; i < size; i++) {
        const mesh = new Mesh(shape, registry.track(createErosionMaterial(kind)));
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = kind === "sector" || kind === "lane" ? 2 : 5;
        mesh.rotation.order = "YXZ";
        this.group.add(mesh);
        list.push({ mesh, kind, age: 0, life: 1, busy: false, billboard, tick: null });
      }
      this.pools.set(name, list);
    };
    pool("ribbon", 14, this.shapes.arc);
    pool("ring", 8, this.shapes.disc);
    pool("splat", 14, this.shapes.quad, true);
    pool("sector", 5, this.shapes.disc);
    pool("lane", 5, this.shapes.lane);
    pool("vortex", 2, this.shapes.disc);
    // The same splat, lying down.
    pool("splat", 26, this.shapes.disc, false, "print");

    this.cardCanvas.width = 480;
    this.cardCanvas.height = 720;
    this.cardTexture = registry.track(new CanvasTexture(this.cardCanvas));
    this.cardTexture.colorSpace = SRGBColorSpace;
    this.window = new MemoryWindow(assets, this.cardTexture, registry);
    const card = new Mesh(
      this.shapes.card,
      registry.track(createErosionMaterial("card", { map: this.cardTexture, aspect: new Vector2(1, 1.5), onTop: true, edge: new Color("#ff5a22") })),
    );
    card.visible = false;
    card.renderOrder = 20;
    card.position.set(0.66, 0.12, -2.2);
    camera.add(card);
    this.cardEffect = { mesh: card, kind: "card", age: 0, life: 1, busy: false, billboard: false, tick: null };

    this.droplets = this.createDroplets(registry);
    this.group.add(this.droplets);
    scene.add(this.group);
  }

  /** Debug and screenshots: hold every stroke at one point of its erosion. `null` releases it. */
  scrub(value: number | null): void {
    erosionShared.uScrub.value = value ?? -1;
  }

  slash(at: Vector3, yaw: number, options: SlashOptions): void {
    this.stroke(at, yaw, options);
  }

  private stroke(at: Vector3, yaw: number, options: SlashOptions): Effect {
    const { radius, pitch = 0, roll = 0, mirror = false, tone = "moon", life = 0.42, strength = 1, wide = false, dry = false } = options;
    const effect = this.take("ribbon", life, tone, 0.35 + 0.65 * strength);
    effect.mesh.material.uniforms.uDry.value = dry ? 1 : 0;
    effect.mesh.geometry = wide ? this.shapes.wide : this.shapes.arc;
    effect.mesh.position.copy(at);
    effect.mesh.rotation.set(pitch, yaw, roll);
    // Without Combat memories the cut is a thin grey hair.
    effect.mesh.scale.set(mirror ? -radius : radius, radius, radius * (0.72 + 0.28 * strength));
    return effect;
  }

  /** `pitch` tips it down; `from` starts it part of the way, for a stroke that has already landed. */
  streak(at: Vector3, yaw: number, length: number, width: number, tone: Tone, life = 0.5, roll = 0, { pitch = 0, from = 0 } = {}): void {
    const effect = this.take("ribbon", life, tone);
    effect.age = from * life;
    effect.mesh.geometry = this.shapes.streak;
    effect.mesh.position.copy(at);
    effect.mesh.rotation.set(pitch, yaw, roll);
    effect.mesh.scale.set(width, 1, length);
  }

  ring(at: Vector3, radius: number, tone: Tone, life = 0.7): void {
    const effect = this.take("ring", life, tone);
    effect.mesh.position.set(at.x, 0.05, at.z);
    effect.mesh.rotation.set(0, this.next() * 6, 0);
    effect.mesh.scale.set(radius, 1, radius);
  }

  splat(at: Vector3, size: number, tone: Tone, life = 0.45): void {
    const effect = this.take("splat", life, tone);
    effect.mesh.position.copy(at);
    effect.mesh.scale.setScalar(size);
  }

  get prints(): number {
    return this.pools.get("print")!.filter((e) => e.busy).length;
  }

  /** On paper every step is a wet print that bleeds into the page and dries away. */
  footprint(at: Vector3, yaw: number): void {
    const effect = this.take("print", 5.5, "ink", 0.8);
    effect.mesh.material.uniforms.uFill.value = 1;
    effect.mesh.position.set(at.x, 0.05, at.z);
    effect.mesh.rotation.set(0, yaw, 0);
    effect.mesh.scale.set(0.15, 1, 0.25);
  }

  vortex(at: Vector3, radius: number, tone: Tone, life = 0.95): void {
    const effect = this.take("vortex", life, tone);
    effect.mesh.position.set(at.x, 0.07, at.z);
    effect.mesh.rotation.set(0, 0, 0);
    effect.mesh.scale.set(radius, 1, radius);
  }

  /** Flying crescent. The bolt is followed until it expires. */
  crescent({ pos, prev, yaw, life }: Pick<Projectile, "pos" | "prev" | "yaw" | "life">, height: number, tone: Tone): void {
    const effect = this.take("ribbon", life, tone);
    effect.mesh.geometry = this.shapes.arc;
    effect.mesh.rotation.set(0, yaw, 0.32);
    effect.mesh.scale.set(1.5, 1.5, 1.25);
    effect.tick = (e, t) => {
      const x = MathUtils.lerp(prev.x, pos.x, this.alpha);
      const z = MathUtils.lerp(prev.z, pos.z, this.alpha);
      e.mesh.position.set(x - Math.sin(yaw) * 0.6, height, z - Math.cos(yaw) * 0.6);
      // Hold the stroke fully laid, then let it erode at the end of the flight.
      e.mesh.material.uniforms.uProgress.value = 0.3 + 0.7 * t ** 2.2;
    };
  }

  /** Ink thrown from a point. Homing drops curl into the ronin: a stolen skill being swallowed. */
  spray(at: Vector3, count: number, tone: Tone, speed: number, options: { homing?: boolean; dir?: Vector3; size?: number } = {}): void {
    const { homing = false, dir, size = 1 } = options;
    const color = new Color(TONES[tone].color);
    const edge = new Color(TONES[tone].edge);
    const geometry = this.droplets.geometry;
    const position = geometry.getAttribute("position").array as Float32Array;
    const rgba = geometry.getAttribute("aColor").array as Float32Array;
    const sizes = geometry.getAttribute("aSize").array as Float32Array;
    for (let n = 0; n < count; n++) {
      const i = this.drop.next;
      this.drop.next = (i + 1) % DROPLETS;
      const a = this.next() * Math.PI * 2;
      const up = this.next() * 1.4 - 0.25;
      const s = speed * (0.35 + this.next() * 0.85);
      this.drop.velocity.set(
        [Math.sin(a) * s + (dir?.x ?? 0) * speed, up * s + (dir?.y ?? 0) * speed, Math.cos(a) * s + (dir?.z ?? 0) * speed],
        i * 3,
      );
      this.drop.span[i] = this.drop.life[i] = homing ? 0.75 + this.next() * 0.3 : 0.35 + this.next() * 0.5;
      this.drop.homing[i] = homing ? 1 : 0;
      at.toArray(position, i * 3);
      const c = this.next() < 0.3 ? edge : color;
      rgba.set([c.r * 1.4, c.g * 1.4, c.b * 1.4, 1], i * 4);
      sizes[i] = (0.03 + this.next() * 0.07) * size;
    }
    geometry.getAttribute("aSize").needsUpdate = true;
  }

  telegraph(enemy: EnemyAI, move: MoveDef, light: number): void {
    const lane = move.shape.kind === "lane";
    const effect = this.take(lane ? "lane" : "sector", 99, "cinnabar");
    const { uniforms } = effect.mesh.material;
    if (move.shape.kind === "lane") {
      effect.mesh.scale.set(move.shape.width, 1, move.shape.length);
      uniforms.uAspect.value.set(move.shape.width, move.shape.length);
    } else {
      effect.mesh.scale.set(move.shape.radius, 1, move.shape.radius);
      uniforms.uArc.value = move.shape.kind === "arc" ? (move.shape.angle * Math.PI) / 360 : Math.PI;
    }
    this.telegraphs.push({ enemy, move, effect, glinted: false, light });
  }

  /** Calls back once per attack when the parry window is about to open. */
  update(dt: number, alpha: number, home: Vector3, lead: number, onGlint: (enemy: EnemyAI, move: MoveDef) => void): void {
    this.alpha = alpha;
    this.home.copy(home);
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i]!;
      const { enemy, move, effect } = t;
      const live = enemy.alive && enemy.move === move && enemy.state === "windup";
      if (live) {
        const forward = move.shape.kind === "circle" ? (move.shape.forward ?? 0) : 0;
        const yaw = enemy.prevYaw + angleDelta(enemy.prevYaw, enemy.yaw) * alpha;
        const x = MathUtils.lerp(enemy.prev.x, enemy.pos.x, alpha);
        const z = MathUtils.lerp(enemy.prev.z, enemy.pos.z, alpha);
        effect.mesh.position.set(x + Math.sin(yaw) * forward, 0.045, z + Math.cos(yaw) * forward);
        effect.mesh.rotation.set(0, yaw, 0);
        effect.mesh.material.uniforms.uFill.value = enemy.phase;
        // Dim lanterns: the mark comes late and faint. On paper only late, or it would be gone.
        const late = 0.4 * (1 - t.light);
        effect.mesh.material.uniforms.uOpacity.value = enemy.phase < late ? 0 : Math.min(1, (enemy.phase - late) * 9) * MathUtils.lerp(0.6 + 0.4 * t.light, 1, erosionShared.uInk.value);
        effect.age = 0;
        if (!t.glinted && (enemy.strikeIn ?? 1) < lead) {
          t.glinted = true;
          onGlint(enemy, move);
        }
      } else {
        // Struck, parried or interrupted: wash the mark away.
        effect.life = 0.28;
        effect.age = 0;
        this.telegraphs.splice(i, 1);
      }
    }
    for (const pool of this.pools.values()) for (const effect of pool) if (effect.busy) this.advance(effect, dt);
    this.moveDroplets(dt);
  }

  /** The burning card runs on real time, because the world is nearly stopped around it. */
  updateCard(realDt: number): void {
    if (this.cardEffect.busy) this.advance(this.cardEffect, realDt);
  }

  /** How far the card in the lens has burned, 0..1, or null. */
  get burn(): number | null {
    return this.cardEffect.busy ? this.cardEffect.age / this.cardEffect.life : null;
  }

  /** Is there a scene behind the paper right now? */
  get remembering(): boolean {
    return this.cardEffect.busy && this.cardEffect.mesh.material.uniforms.uMap.value === this.window.texture;
  }

  /** A stroke that is only thought of: one dry grey ring of hairs that hangs in the air until it is taken back. */
  ghost(at: Vector3 | null, yaw = 0, wide = false): void {
    if (this.phantom) this.free(this.phantom);
    this.phantom = null;
    if (!at) return;
    const effect = this.stroke(at, yaw, { radius: 2.5, roll: -0.16, life: 1, dry: true, wide, tone: erosionShared.uInk.value > 0.2 ? "ink" : "moon" });
    // Time stands still behind the dialog, and so does the stroke.
    effect.age = 0.3;
    effect.mesh.material.uniforms.uProgress.value = 0.3;
    this.phantom = effect;
  }

  /** `hold` is the share of its life in which the card is only looked at. */
  burnCard(card: MemoryCard, life = 1.5, hold = 0.16): void {
    this.present(card, life, (material, t) => {
      material.uniforms.uProgress.value = Math.max(0, (t - hold) / (1 - hold));
      material.uniforms.uOpacity.value = Math.min(1, (t * life) / 0.18);
    });
  }

  /** Is the dry stroke of a considered lesson in the air? For checks. */
  get haunted(): boolean {
    return this.phantom !== null && this.phantom.busy;
  }

  /** How far the card has burned, `null` without one. For checks. */
  get charred(): number | null {
    return this.cardEffect.busy ? this.cardEffect.mesh.material.uniforms.uProgress.value : null;
  }

  /** What the last card held up says, for checks. */
  words = "";

  /** Holds a card up without burning it. */
  showCard(card: MemoryCard, life: number): void {
    this.present(card, life, (material, t) => {
      material.uniforms.uProgress.value = 0;
      material.uniforms.uOpacity.value = Math.min(1, (t * life) / 0.4, ((1 - t) * life) / 0.5);
    });
  }

  private present(card: MemoryCard, life: number, burn: (material: ErosionMaterial, t: number) => void): void {
    const scene = MemoryWindow.has(card.id);
    this.paintCard(card, !scene || MemoryWindow.moon(card.id));
    if (scene) this.window.show(card.id);
    const e = this.cardEffect;
    const { uniforms } = e.mesh.material;
    uniforms.uMap.value = scene ? this.window.texture : this.cardTexture;
    uniforms.uSeed.value = this.next() * 40;
    const { cracked, pale } = WORN[card.decay];
    uniforms.uDry.value = cracked;
    // What came out of the master's head is broken, but he had not forgotten a word of it.
    uniforms.uFill.value = card.origin === "stolen" && card.domain === "Bond" ? 0 : pale;
    e.age = 0;
    e.life = life;
    e.busy = true;
    e.mesh.visible = true;
    e.tick = (effect, t) => {
      burn(effect.mesh.material, t);
      effect.mesh.scale.setScalar(0.86 + 0.14 * Math.min(1, (t * life) / 0.18));
      effect.mesh.rotation.set(0, Math.sin(t * 5) * 0.05, -0.03 + t * 0.05);
    };
    e.tick(e, 0, 0);
  }

  /** For shader warm-up only. */
  showAll(visible: boolean): void {
    for (const pool of this.pools.values()) for (const e of pool) e.mesh.visible = visible;
    this.cardEffect.mesh.visible = visible;
    this.droplets.visible = visible;
  }

  reset(): void {
    this.telegraphs.length = 0;
    for (const pool of this.pools.values()) for (const e of pool) this.free(e);
    this.free(this.cardEffect);
    this.drop.life.fill(0);
    this.drop.next = 0;
    this.seed = 0;
    this.scrub(null);
  }

  private advance(effect: Effect, dt: number): void {
    effect.age += dt;
    const t = Math.min(1, effect.age / effect.life);
    const { uniforms } = effect.mesh.material;
    const telegraph = effect.kind === "sector" || effect.kind === "lane";
    uniforms.uProgress.value = telegraph && effect.life > 50 ? 0 : t;
    if (effect.billboard) effect.mesh.quaternion.copy(this.camera.quaternion);
    effect.tick?.(effect, t, dt);
    if (t >= 1) this.free(effect);
  }

  private free(effect: Effect): void {
    effect.busy = false;
    effect.mesh.visible = false;
    effect.tick = null;
  }

  private take(kind: ErosionKind | "print", life: number, tone: Tone, opacity = 1): Effect {
    const pool = this.pools.get(kind)!;
    // Reuse the oldest stroke when the pool is spent.
    const effect = pool.find((e) => !e.busy) ?? pool.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    effect.busy = true;
    effect.age = 0;
    effect.life = life;
    effect.tick = null;
    effect.mesh.visible = true;
    const { uniforms } = effect.mesh.material;
    uniforms.uProgress.value = 0;
    uniforms.uFill.value = 0;
    uniforms.uDry.value = 0;
    uniforms.uBite.value = tone === "eaten" ? 1 : 0;
    uniforms.uSeed.value = this.next() * 60;
    uniforms.uOpacity.value = opacity;
    uniforms.uColor.value.set(TONES[tone].color).multiplyScalar(0.82);
    uniforms.uEdge.value.set(TONES[tone].edge).multiplyScalar(1.55);
    return effect;
  }

  /** Cosmetic randomness, separate from the simulation's seeded stream. */
  private next(): number {
    this.seed = (this.seed * 16807 + 11) % 2147483647;
    return this.seed / 2147483647;
  }

  private moveDroplets(dt: number): void {
    const { velocity, life, span, homing } = this.drop;
    const geometry = this.droplets.geometry;
    const position = geometry.getAttribute("position").array as Float32Array;
    const rgba = geometry.getAttribute("aColor").array as Float32Array;
    const to = [this.home.x, this.home.y, this.home.z];
    let alive = false;
    for (let i = 0; i < DROPLETS; i++) {
      if (life[i]! <= 0) {
        rgba[i * 4 + 3] = 0;
        continue;
      }
      alive = true;
      life[i]! -= dt;
      const t = 1 - life[i]! / span[i]!;
      const pull = homing[i] && t > 0.3 ? Math.min(1, dt * 11 * (t - 0.2)) : 0;
      for (let a = 0; a < 3; a++) {
        const k = i * 3 + a;
        velocity[k]! *= Math.exp(-dt * (homing[i] ? 4.5 : 2.2));
        if (a === 1 && !homing[i]) velocity[k]! -= 9 * dt;
        position[k]! += velocity[k]! * dt + (to[a]! - position[k]!) * pull;
      }
      if (position[i * 3 + 1]! < 0.03) position[i * 3 + 1] = 0.03;
      rgba[i * 4 + 3] = Math.min(1, (1 - t) * 2.4);
    }
    this.droplets.visible = alive;
    if (!alive) return;
    geometry.getAttribute("position").needsUpdate = true;
    geometry.getAttribute("aColor").needsUpdate = true;
  }

  private createDroplets(registry: DisposalRegistry): Points<BufferGeometry, ShaderMaterial> {
    const geometry = registry.track(new BufferGeometry());
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(DROPLETS * 3), 3));
    geometry.setAttribute("aColor", new Float32BufferAttribute(new Float32Array(DROPLETS * 4), 4));
    geometry.setAttribute("aSize", new Float32BufferAttribute(new Float32Array(DROPLETS), 1));
    const points = new Points(
      geometry,
      registry.track(
        new ShaderMaterial({
          name: "ink-droplets",
          uniforms: { uPixelHeight: inkShared.uPixelHeight, uInk: erosionShared.uInk },
          vertexShader: dropletVertex,
          fragmentShader: dropletFragment,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    points.frustumCulled = false;
    points.visible = false;
    points.renderOrder = 6;
    return points;
  }

  private paintCard(card: MemoryCard, mark: boolean): void {
    const c = this.cardCanvas.getContext("2d")!;
    const { width: w, height: h } = this.cardCanvas;
    c.fillStyle = "#F0EADF";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#262A29";
    c.lineWidth = 5;
    c.strokeRect(24, 24, w - 48, h - 48);
    // A brush circle that never closes, the mark of every memory.
    c.lineCap = "round";
    for (let i = 0; mark && i < 90; i++) {
      const t = i / 89;
      const a = -1.2 + t * 5.6;
      c.lineWidth = 4 + 30 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.1)) ** 2;
      c.strokeStyle = `rgba(38,42,41,${0.92 - t * 0.55})`;
      c.beginPath();
      c.arc(w / 2, 262, 112, a, a + 0.09);
      c.stroke();
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = '700 24px "Phudu", serif';
    const stamp = c.measureText(t(DOMAIN_LABEL[card.domain])).width + 32;
    c.fillStyle = "#A8382B";
    c.fillRect(w - 50 - stamp, h - 98, stamp, 46);
    c.fillStyle = "#F0EADF";
    c.fillText(t(DOMAIN_LABEL[card.domain]), w - 50 - stamp / 2, h - 74);
    c.fillStyle = "#262A29";
    let size = 52;
    do c.font = `700 ${size}px "Phudu", serif`;
    while (c.measureText(t(card.name)).width > w - 90 && (size -= 2) > 24);
    c.fillText(t(card.name), w / 2, 462);
    c.font = '400 23px "Be Vietnam Pro", sans-serif';
    let line = "";
    let y = 522;
    this.words = t(recall(card));
    for (const word of this.words.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (c.measureText(next).width > w - 120) {
        c.fillText(line, w / 2, y);
        line = word;
        y += 32;
      } else line = next;
    }
    c.fillText(line, w / 2, y);
    this.cardTexture.needsUpdate = true;
  }
}
