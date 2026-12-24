import {
  BackSide,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  Points,
  PointLight,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import type { MeshBasicMaterial, Scene } from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import { NOISE_GLSL } from "../vfx/inkErosionShader";
import { INK_FRONT_GLSL, inkDream, inkOrigin, inkPond, inkSky, POND_KEEPS_GLSL, SKY_REACH } from "../vfx/inkFront";
import { inkShared } from "../vfx/inkMaterial";
import type { InkMaterials } from "../vfx/inkMaterial";
import type { WorldMemoryPass } from "../vfx/worldMemoryPass";
import { dress } from "./Assets";
import type { Assets, Dress } from "./Assets";
import { Blossoms } from "./Blossoms";
import { GatePlaque } from "./GatePlaque";

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const skyFragment = /* glsl */ `
uniform float uInk, uTime;
uniform float uWaits;  // how well the pond is remembered: it mirrors the moon, and whoever sits there
uniform vec3 uFog;
varying vec3 vDir;
${NOISE_GLSL}
${INK_FRONT_GLSL}
// Sampled on a circle, not on the angle, so the horizon has no seam behind the player.
float ridge(vec2 q, float scale, float seed) {
  return ink_fbm(q * scale + seed) * 0.72 + ink_noise(q * scale * 5.0 + seed) * 0.10;
}
float drawn_line(vec2 p, vec2 a, vec2 b, float w0, float w1) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return length(p - a - ab * t) - mix(w0, w1, t);
}
// The banyan on the moon and the man under it. p: -1..1 across the disc. x: the tree, y: the man.
vec2 moon_story(vec2 p) {
  float fray = (ink_fbm(p * 9.0 + 2.0) - 0.467) * 0.16;
  float ground = p.y + 0.30 + 0.07 * p.x - 0.05 * sin(p.x * 5.0) + fray * 0.5;
  float tree = max(ground, length(p * vec2(0.75, 1.0) - vec2(0.02, -0.62)) - 0.62);
  tree = min(tree, drawn_line(p, vec2(-0.20, -0.34), vec2(-0.10, 0.16), 0.105, 0.055));
  tree = min(tree, drawn_line(p, vec2(-0.12, 0.06), vec2(0.22, 0.30), 0.050, 0.022));
  tree = min(tree, drawn_line(p, vec2(-0.12, 0.10), vec2(-0.40, 0.34), 0.045, 0.020));
  tree = min(tree, drawn_line(p, vec2(0.12, 0.24), vec2(0.10, -0.30), 0.010, 0.016));
  tree = min(tree, drawn_line(p, vec2(-0.36, 0.26), vec2(-0.37, -0.28), 0.010, 0.016));
  float leaves = min(length((p - vec2(-0.12, 0.44)) * vec2(0.86, 1.25)) - 0.36, length((p - vec2(0.24, 0.36)) * vec2(1.0, 1.3)) - 0.23);
  leaves = min(leaves, length((p - vec2(-0.44, 0.36)) * vec2(1.0, 1.3)) - 0.20);
  tree = min(tree, leaves + fray * 1.5);
  float man = length(p - vec2(0.335, -0.085)) - 0.050;
  man = min(man, drawn_line(p, vec2(0.345, -0.155), vec2(0.36, -0.290), 0.045, 0.075));
  man = min(man, drawn_line(p, vec2(0.36, -0.300), vec2(0.235, -0.220), 0.045, 0.036));
  man = min(man, drawn_line(p, vec2(0.235, -0.215), vec2(0.215, -0.335), 0.034, 0.030));
  man = min(man, drawn_line(p, vec2(0.33, -0.115), vec2(0.255, -0.190), 0.022, 0.022));
  return smoothstep(0.018, -0.018, vec2(tree, man));
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // The mirror pass sees the same sky, so the front uses the direction only.
  float ink = uInk > 0.0 ? ink_front(vec3(0.0, 2.0, 0.0) + d * ${SKY_REACH.toFixed(1)}, uInk) : 0.0;
  vec2 q = normalize(d.xz + 1e-5);

  vec3 zenith = vec3(0.020, 0.026, 0.075);
  vec3 middle = vec3(0.105, 0.070, 0.180);
  vec3 low = vec3(0.60, 0.235, 0.215);
  vec3 sun = vec3(1.15, 0.52, 0.24);
  float west = 0.5 + 0.5 * dot(q, vec2(0.343, -0.939));
  vec3 dusk = mix(middle, zenith, smoothstep(0.16, 0.75, h));
  dusk = mix(mix(low * 0.55, mix(low, sun, west * 0.65), west), dusk, smoothstep(-0.02, 0.30, h));
  vec3 paper = mix(vec3(0.70, 0.655, 0.58), vec3(0.90, 0.855, 0.77), smoothstep(-0.05, 0.5, h));
  vec3 color = mix(dusk, paper, ink);

  // Moon, low beside the gate
  vec3 moonDir = normalize(vec3(0.50, 0.205, -1.0));
  float m = distance(d, moonDir);
  float disc = smoothstep(0.093, 0.089, m);
  float craters = ink_fbm(d.xy * 26.0 + 3.0);
  // A lamp behind paper, and not a hole in the sky: there is somebody on it.
  vec3 moon = mix(vec3(1.20, 1.02, 0.75), vec3(0.98, 0.81, 0.60), smoothstep(0.42, 0.72, craters)) * (1.0 - 0.14 * smoothstep(0.55, 1.0, m / 0.091));
  vec3 aside = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)));
  vec2 told = m < 0.10 ? moon_story(vec2(dot(d - moonDir, aside), dot(d - moonDir, cross(aside, moonDir))) / 0.091) : vec2(0.0);
  moon *= mix(vec3(1.0), vec3(0.52, 0.48, 0.56), told.x);
  moon *= mix(vec3(1.0), vec3(0.26, 0.23, 0.32), told.y * uWaits);
  moon = mix(moon, vec3(0.60, 0.075, 0.05), ink);
  color = mix(color, moon, disc);
  color += vec3(0.62, 0.40, 0.28) * exp(-m * 5.5) * 0.55 * (1.0 - ink) * (1.0 - 0.75 * disc);
  color += vec3(0.30, 0.20, 0.13) * exp(-max(m - 0.091, 0.0) * 34.0) * (1.0 - disc) * (1.0 - ink);

  // Cloud bands: broad horizontal strokes
  float band = ink_fbm(vec2(q.x * 2.2 + uTime * 0.004, h * 15.0 + q.y * 1.6));
  float cloud = smoothstep(0.50, 0.78, band) * smoothstep(0.02, 0.14, h) * smoothstep(0.62, 0.24, h);
  color = mix(color, mix(vec3(0.40, 0.17, 0.22), vec3(0.42, 0.40, 0.37), ink), cloud * 0.42);

  // Three layers of painted mountains, each paler with distance and dissolving into mist
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float top = 0.205 - f * 0.062 + (ridge(q, 2.3 + f * 1.5, 4.0 + f * 9.0) - 0.42) * (0.40 - f * 0.07);
    float body = smoothstep(top + 0.0035, top - 0.0035, h);
    float mist = smoothstep(-0.02, top, h);
    vec3 night = mix(vec3(0.165, 0.105, 0.205), vec3(0.035, 0.034, 0.075), f * 0.5);
    vec3 wash = mix(vec3(0.46, 0.445, 0.41), vec3(0.055, 0.060, 0.058), f * 0.5);
    float fibre = 0.82 + 0.36 * ink_fbm(vec2(q.x * 22.0, h * 34.0 + q.y * 9.0 + f * 5.0));
    color = mix(color, mix(night, wash, ink) * fibre, body * mix(0.10, 0.96, mist * mist));
  }
  color = mix(uFog, color, smoothstep(-0.015, 0.055, h));
  gl_FragColor = vec4(color, 1.0);
}
`;

/** The mist of the evening the ronin came back. */
const DUSK = new Color("#4a3f5e");

const pondVertex = /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vMirror;
varying vec3 vWorld;
void main() {
  vMirror = textureMatrix * vec4(position, 1.0);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const pondFragment = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec3 color;
uniform float uTime, uInk, uMirror;
uniform vec3 uFog;
varying vec4 vMirror;
varying vec3 vWorld;
${NOISE_GLSL}
${INK_FRONT_GLSL}
${POND_KEEPS_GLSL}
void main() {
  float ink = uInk > 0.0 ? ink_front(vWorld, uInk) : 0.0;
  // What burned up there is still down here, for as long as the pond itself is remembered.
  float keeps = uInk > 0.0 ? pond_keeps(vWorld) : 0.0;
  ink = min(ink, 1.0 - keeps);
  float dist = length(vWorld - cameraPosition);
  vec3 view = normalize(cameraPosition - vWorld);
  vec2 q = vWorld.xz * 0.55;
  float n1 = ink_fbm(q + vec2(uTime * 0.05, uTime * 0.03));
  float n2 = ink_fbm(q * 2.3 - vec2(uTime * 0.07, 0.0));
  vec2 ripple = (vec2(n1, n2) - 0.47) * 0.034 * smoothstep(60.0, 8.0, dist);
  // At the stone a coloured reflection would come apart into snakes.
  ripple *= mix(1.0, smoothstep(0.0, 2.5, length(vWorld.xz) - 11.6), keeps);
  float fresnel = 0.42 + 0.58 * pow(1.0 - clamp(view.y, 0.0, 1.0), 2.6);

  vec3 deep = mix(vec3(0.020, 0.030, 0.062), vec3(0.58, 0.545, 0.48), ink);
  vec3 mirror = texture2DProj(tDiffuse, vMirror + vec4(ripple * vMirror.w, 0.0, 0.0)).rgb;
  vec3 lit = mix(deep, mirror * mix(vec3(0.86, 0.90, 1.0), vec3(0.93), ink), fresnel * 0.92);
  // Without the memory the pond is a dry wash: brush marks, no sky in it.
  float strokes = ink_fbm(vec2(vWorld.x * 0.22 + n1, vWorld.z * 1.5));
  vec3 dry = deep * (0.62 + 0.75 * strokes) + mix(vec3(0.012, 0.014, 0.020), vec3(0.0), ink);
  float haze = 0.0;
  if (ink > 0.0 && uMirror < 1.0) {
    // On paper the forgotten water is drawn the way a brush does it: broken rings round the island,
    // and one dark wash where the stone goes in.
    float off = max(length(vWorld.xz) - 11.8, 0.0);
    float wave = off * 2.6 / (1.0 + 0.10 * off) + 2.2 * ink_fbm(vWorld.xz * 0.22 + 3.0) - uTime * 0.05;
    float ring = smoothstep(0.50, 0.92, sin(wave * 1.7));
    ring *= smoothstep(0.40, 0.56, ink_fbm(vWorld.xz * 0.26 + 11.0)) * exp(-off * 0.028);
    float pool = exp(-off * 0.75) * (0.7 + 0.7 * n1);
    float drawn = ink * (1.0 - uMirror);
    dry = mix(dry, vec3(0.160, 0.155, 0.145), clamp(pool, 0.0, 1.0) * drawn);
    dry = mix(dry, vec3(0.050, 0.055, 0.053), ring * drawn);
    haze = drawn;
  }
  vec3 c = mix(dry, lit, max(uMirror, keeps));
  float glint = smoothstep(0.62, 0.72, n2) * smoothstep(34.0, 6.0, dist) * 0.05 * uMirror * (1.0 - ink);
  c += glint;
  // Mist hides water. It would also hide a drawing of water, so it stands further off on paper.
  c = mix(c, mix(uFog, vec3(${DUSK.r.toFixed(4)}, ${DUSK.g.toFixed(4)}, ${DUSK.b.toFixed(4)}), keeps), smoothstep(mix(20.0, 34.0, haze), mix(56.0, 84.0, haze), dist));
  gl_FragColor = vec4(c, 1.0);
}
`;

const petalVertex = /* glsl */ `
uniform float uTime, uPixelHeight, uInk;
attribute vec4 aSeed;
varying float vGrow;
varying float vTone;
varying float vSpin;
void main() {
  float t = uTime * (0.35 + aSeed.w * 0.35);
  vec3 p = position;
  p.y = mod(position.y - t, 7.5) - 0.3;
  p.x += sin(t * 1.7 + aSeed.x * 6.28) * 0.9 + uTime * 0.45 + aSeed.y * 24.0;
  p.x = mod(p.x + 14.0, 28.0) - 14.0;
  // Both wraps, falling and drifting, happen while the petal has no size.
  vGrow = smoothstep(7.2, 6.4, p.y) * smoothstep(14.0, 12.8, abs(p.x));
  p.z += cos(t * 1.3 + aSeed.y * 6.28) * 0.7;
  vTone = aSeed.z;
  vSpin = t * 3.0 + aSeed.x * 6.28;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPixelHeight * 0.085 * (0.6 + 0.8 * aSeed.z) * vGrow / max(1.0, -mv.z);
  // On paper a petal of two pixels is dirt on the lens.
  if (uInk > 0.5 && gl_PointSize < 3.0) vGrow = 0.0;
}
`;

const petalFragment = /* glsl */ `
uniform float uInk;
varying float vTone;
varying float vSpin;
varying float vGrow;
void main() {
  if (vGrow < 0.02) discard;
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float s = sin(vSpin), k = cos(vSpin);
  c = mat2(k, -s, s, k) * c;
  c.y *= 1.7 + 1.1 * abs(sin(vSpin * 0.7));
  if (dot(c, c) > 0.8) discard;
  vec3 pink = mix(vec3(0.80, 0.32, 0.42), vec3(1.0, 0.70, 0.72), vTone);
  // Drawn with a dry brush, and one in seven with the seal.
  vec3 drawn = mix(vec3(0.45), vec3(0.62, 0.055, 0.035), step(0.85, vTone));
  gl_FragColor = vec4(mix(pink, drawn, uInk), 0.92);
}
`;

/** How many of them line the way down, two by two. */
const LANE = 36;
/** Seconds until the last pair of them is there. */
const LANE_TIME = 6;

const lampVertex = /* glsl */ `
#define LANE ${LANE.toFixed(1)}
uniform float uTime, uPixelHeight, uLit, uLane;
attribute vec4 aSeed;   // angle, ring, tone, turn in which it goes out
varying float vLit;
varying float vTone;
varying float vFar;
void main() {
  // They leave the gate and drift out, slowly, for ever.
  float along = fract(pow(aSeed.y, 1.3) + uTime * 0.0016);
  float r = mix(13.2, 46.0, along);
  float a = aSeed.x * 6.2832 + sin(uTime * 0.05 + aSeed.z * 20.0) * 0.03;
  vec3 p = vec3(sin(a) * r, 0.13 + 0.02 * sin(uTime * 0.9 + aSeed.x * 40.0), cos(a) * r);
  // Each light goes out at its own moment, not all of them a little.
  vLit = smoothstep(aSeed.w - 0.04, aSeed.w + 0.04, uLit) * (0.80 + 0.20 * sin(uTime * 5.0 + aSeed.z * 50.0));
  // A flame flares once before it goes.
  vLit += 0.9 * smoothstep(0.05, 0.0, abs(uLit - aSeed.w - 0.02)) * step(uLit, 0.985);
  vTone = aSeed.z;
  vFar = smoothstep(46.0, 40.0, r) * smoothstep(13.2, 14.4, r);
  float id = float(gl_VertexID);
  if (uLane > 0.0 && id < LANE) {
    // The way down is open. Pair after pair they are gone where they were, and there on both sides of it.
    float pair = floor(id * 0.5);
    float s = clamp(uLane * 1.6 - pair / (LANE * 0.5) * 1.2, 0.0, 0.4) / 0.4;
    float side = mod(id, 2.0) * 2.0 - 1.0;
    if (s > 0.5) {
      p = vec3(side * (1.35 + 0.10 * pair) + 0.10 * sin(uTime * 0.6 + aSeed.x * 40.0), p.y, -15.2 - pair * 1.15);
      vFar = 1.0;
    }
    vFar *= abs(2.0 * s - 1.0);
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPixelHeight * 0.95 * (0.75 + 0.5 * aSeed.z) * vFar / max(1.0, -mv.z);
}
`;

const lampFragment = /* glsl */ `
uniform float uInk;
varying float vLit;
varying float vTone;
varying float vFar;
void main() {
  if (vFar < 0.02) discard;
  vec2 c = (gl_PointCoord * 2.0 - 1.0) * 2.1;
  // A paper box on a small raft, and the light it throws round itself.
  float box = smoothstep(0.04, -0.04, abs(c.x) - 0.36 + 0.07 * c.y) * smoothstep(0.04, -0.04, abs(c.y + 0.10) - 0.50);
  float raft = smoothstep(0.04, -0.04, abs(c.x) - 0.56) * smoothstep(0.04, -0.04, abs(c.y - 0.46) - 0.08);
  float halo = pow(max(0.0, 1.0 - length(c - vec2(0.0, -0.05)) / 2.05), 2.6) * vLit * 0.42 * (1.0 - 0.6 * uInk);
  vec3 dead = mix(vec3(0.045, 0.042, 0.06), vec3(0.50, 0.47, 0.42), uInk);
  vec3 fire = mix(vec3(2.3, 0.80, 0.18), vec3(2.6, 1.15, 0.34), vTone) * (1.25 - 0.5 * abs(c.y + 0.1));
  float solid = max(box, raft);
  vec3 body = mix(mix(dead, fire, vLit), vec3(0.03), raft * (1.0 - box));
  float a = max(solid, halo) * vFar;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(1.5, 0.55, 0.16), body, solid), a);
}
`;

const PETALS = 170;
/** Paper lanterns on the water. The memory says a thousand; this many can be told apart. */
const FLOATING = 170;
const REFLECTION_SIZE = 768;

/** The courtyard, its light and everything the World memories keep alive in it. */
export class Arena {
  readonly group = new Group();
  readonly plaque: GatePlaque;
  readonly blossoms: Blossoms;
  readonly sockets = new Map<string, Vector3>();
  readonly fog = new Fog(DUSK.clone(), 24, 74);
  private readonly sun = new DirectionalLight("#ffc9a0", 2.7);
  private readonly sky = new HemisphereLight("#8f96d6", "#4a3c50", 1.9);
  private readonly lamps: PointLight[] = [];
  private readonly cores: MeshBasicMaterial;
  private readonly coreColor: Color;
  private readonly pond: Reflector;
  private readonly mirrorRender: Mesh["onBeforeRender"];
  /** Strength of the festival memory: which of the floating lanterns still burn. */
  private readonly lit = { value: 1 };
  private readonly mist = DUSK.clone();
  /** 0..1: the lanterns that line the way down the mountain. */
  private readonly lane = { value: 0 };
  private readonly uniforms = {
    uInk: inkShared.uInk,
    uTime: inkShared.uTime,
    uFog: { value: new Color() },
    uPixelHeight: inkShared.uPixelHeight,
    uInkOrigin: inkOrigin,
    uInkSky: inkSky,
    uInkDream: inkDream,
    uWaits: { value: 1 },
  };

  constructor(scene: Scene, assets: Assets, materials: InkMaterials, registry: DisposalRegistry, reflection = REFLECTION_SIZE) {
    const model = assets.clone("arena_diorama");
    const look: Dress = {
      ink: materials.surface("scenery"),
      steel: materials.surface("steel"),
      glow: materials.glow("#ffab55", 3.1, true),
      foliage: materials.surface("foliage"),
    };
    dress(model, look);
    this.cores = look.glow;
    this.coreColor = look.glow.color.clone();
    model.updateMatrixWorld(true);
    model.traverse((node) => {
      if (/^(spawn_|lantern_\d|mentor_watch)/.test(node.name)) this.sockets.set(node.name, node.getWorldPosition(new Vector3()));
    });
    const shore = model.getObjectByName("shore");
    if (shore) shore.castShadow = false;

    // The pond keeps its Blender geometry; Reflector wants its plane to face local +Z.
    const water = model.getObjectByName("pond") as Mesh;
    const level = water.getWorldPosition(new Vector3());
    water.removeFromParent();
    const surface = registry.track((water.geometry as BufferGeometry).clone());
    surface.computeBoundingBox();
    const y = level.y + surface.boundingBox!.max.y;
    surface.translate(0, -surface.boundingBox!.max.y, 0);
    surface.rotateX(Math.PI / 2);
    this.pond = new Reflector(surface, {
      textureWidth: reflection,
      textureHeight: Math.round(reflection * 0.6),
      clipBias: 0.002,
      multisample: 0,
      shader: {
        name: "ink-pond",
        uniforms: {
          color: { value: null },
          tDiffuse: { value: null },
          textureMatrix: { value: null },
          uTime: { value: 0 },
          uInk: { value: 0 },
          uMirror: { value: 1 },
          uFog: { value: new Color() },
          uInkOrigin: { value: null },
          uInkSky: { value: 0 },
          uInkDream: { value: 0 },
          uInkPond: { value: null },
        },
        vertexShader: pondVertex,
        fragmentShader: pondFragment,
      },
    });
    this.pondMaterial.side = DoubleSide;
    this.pond.rotation.x = -Math.PI / 2;
    this.pond.position.y = y;
    const pondUniforms = this.pondMaterial.uniforms;
    pondUniforms.uTime = this.uniforms.uTime;
    pondUniforms.uInk = this.uniforms.uInk;
    pondUniforms.uFog = this.uniforms.uFog;
    pondUniforms.uInkOrigin = this.uniforms.uInkOrigin;
    pondUniforms.uInkSky = this.uniforms.uInkSky;
    pondUniforms.uInkDream = this.uniforms.uInkDream;
    pondUniforms.uInkPond = inkPond;
    inkPond.value.set(y, 1);
    // Points are sized in pixels, and the mirror has fewer of them.
    const draw = this.pond.onBeforeRender;
    this.mirrorRender = (...args) => {
      const { uPixelHeight } = inkShared;
      const full = uPixelHeight.value;
      uPixelHeight.value = Math.round(reflection * 0.6);
      const { uInk } = inkShared;
      const [ink, sky] = [uInk.value, inkSky.value];
      // The mirror is drawn as if nothing had burned. How much of that the water keeps is decided where it is painted.
      if (ink > 0) this.evening(0, 0, DUSK);
      draw.apply(this.pond, args);
      if (ink > 0) this.evening(ink, sky, this.mist);
      uPixelHeight.value = full;
    };
    registry.track(this.pond);

    const skyMaterial = registry.track(
      new ShaderMaterial({
        name: "ink-sky",
        side: BackSide,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
      }),
    );
    const dome = new Mesh(registry.track(new SphereGeometry(90, 48, 24)), skyMaterial);
    dome.frustumCulled = false;
    dome.renderOrder = -10;

    this.sun.position.set(-11, 9.5, 1.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -13;
    cam.right = cam.top = 13;
    cam.near = 1;
    cam.far = 36;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    registry.track(this.sun);

    for (const [name, at] of this.sockets) {
      if (!name.startsWith("lantern_")) continue;
      const lamp = new PointLight("#ff9a4a", 0, 7.5, 1.7);
      lamp.position.copy(at);
      this.lamps.push(lamp);
    }

    this.group.add(model, this.pond, dome, this.sun, this.sun.target, this.sky, ...this.lamps, this.petals(registry), this.festival(registry, y));
    this.plaque = new GatePlaque(this.group, registry);
    this.blossoms = new Blossoms(this.group, model.getObjectByName("blossoms") as Mesh, this.uniforms, registry);
    scene.add(this.group);
    scene.fog = this.fog;
  }

  /** True while the mirror pass runs. Purging Hồ Soi Trăng switches it off. */
  get reflecting(): boolean {
    return this.pond.onBeforeRender === this.mirrorRender;
  }

  /** A new run: the water shows what is remembered now, without watching it go. */
  reset(pass: WorldMemoryPass): void {
    this.lit.value = pass.current.lantern;
    this.lane.value = 0;
  }

  /** How far the way down is lined with lanterns, for checks. */
  get lined(): number {
    return this.lane.value;
  }

  /** How many of the lights on the pond still burn, 0..1. */
  get lights(): number {
    return this.lit.value;
  }

  /** The lights go out in real time: behind the purge dialog the clock of the world stands still. */
  update(pass: WorldMemoryPass, time: number, realDt: number, way = false): void {
    this.lane.value = MathUtils.clamp(this.lane.value + (way ? realDt : -realDt) / LANE_TIME, 0, 1);
    const { ink, lantern, reflection } = pass.current;
    inkShared.uTime.value = time;
    this.mist.copy(pass.fogColor);
    inkPond.value.y = reflection;
    const flicker = 0.92 + 0.08 * Math.sin(time * 9.1) * Math.sin(time * 5.3);
    // Dead lanterns are grey paper, not black holes.
    this.cores.color.copy(this.coreColor).multiplyScalar(lantern * flicker).addScalar(0.05 + 0.35 * ink);
    // The stone lamps dim with the memory. Out on the water it takes longer, one flame after another.
    this.lit.value = Math.max(lantern, this.lit.value - realDt * 0.2);
    this.lamps.forEach((lamp, i) => {
      lamp.intensity = 13 * lantern * (0.9 + 0.1 * Math.sin(time * 7 + i * 2.4));
    });
    this.evening(ink, inkSky.value, this.mist);
    this.pondMaterial.uniforms.uMirror!.value = reflection;
    this.uniforms.uWaits.value = reflection;
    this.pond.onBeforeRender = reflection > 0.01 ? this.mirrorRender : NO_RENDER;
  }

  /** Light, air and ink of the evening he came back (0), or of what is left when it has burned (1). */
  private evening(ink: number, sky: number, mist: Color): void {
    inkShared.uInk.value = ink;
    inkSky.value = sky;
    this.uniforms.uFog.value.copy(mist);
    this.fog.color.copy(mist);
    this.sun.color.set("#ffc9a0").lerp(WHITE, ink);
    this.sun.intensity = 2.7 + 0.7 * ink;
    this.sky.color.set("#8f96d6").lerp(PAPER, ink);
    this.sky.groundColor.set("#4a3c50").lerp(GREY, ink);
    this.sky.intensity = 1.9 + 0.5 * ink;
    inkShared.uRim.value.set("#8fa6d8").lerp(WHITE, ink);
  }

  private get pondMaterial(): ShaderMaterial {
    return this.pond.material as ShaderMaterial;
  }

  /** The night of the festival, still out there. The far ones go out first, the last lights are near the gate. */
  private festival(registry: DisposalRegistry, level: number): Points {
    const geometry = registry.track(new BufferGeometry());
    const seed: number[] = [];
    let s = 7;
    const random = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
    for (let i = 0; i < FLOATING; i++) {
      const ring = random();
      seed.push(random(), ring, random(), 0.05 + 0.9 * (0.55 * ring + 0.45 * random()));
    }
    // The vertex shader places them. three only needs to know how many there are.
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(FLOATING * 3), 3));
    geometry.setAttribute("aSeed", new Float32BufferAttribute(seed, 4));
    const material = new ShaderMaterial({
      name: "ink-water-lamps",
      uniforms: { ...this.uniforms, uLit: this.lit, uLane: this.lane },
      vertexShader: lampVertex,
      fragmentShader: lampFragment,
      transparent: true,
      // With depth the outline pass would draw a ragged border round each of them.
      depthWrite: false,
    });
    const points = new Points(geometry, registry.track(material));
    points.position.y = level;
    points.frustumCulled = false;
    return points;
  }

  private petals(registry: DisposalRegistry): Points {
    const geometry = registry.track(new BufferGeometry());
    const position: number[] = [];
    const seed: number[] = [];
    let s = 1;
    const random = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
    for (let i = 0; i < PETALS; i++) {
      position.push((random() - 0.5) * 26, random() * 7.5, (random() - 0.5) * 24);
      seed.push(random(), random(), random(), random());
    }
    geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
    geometry.setAttribute("aSeed", new Float32BufferAttribute(seed, 4));
    const points = new Points(
      geometry,
      registry.track(
        new ShaderMaterial({
          name: "ink-petals",
          uniforms: this.uniforms,
          vertexShader: petalVertex,
          fragmentShader: petalFragment,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    points.frustumCulled = false;
    return points;
  }
}

const WHITE = new Color("#ffffff");
const PAPER = new Color("#efe9dd");
const GREY = new Color("#8c887f");
const NO_RENDER: Mesh["onBeforeRender"] = () => {};
