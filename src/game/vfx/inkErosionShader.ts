import {
  AlwaysDepth,
  Color,
  CustomBlending,
  DoubleSide,
  LessEqualDepth,
  NormalBlending,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector3,
  ZeroFactor,
} from "three";
import type { Texture } from "three";

/**
 * One GLSL program for everything that is painted and then forgotten: slash ribbons, shock rings,
 * stolen-skill bursts, telegraphs and the burning memory card. `uProgress` runs 0 -> 1: the stroke
 * is laid down first, then the dry-brush erosion eats it.
 */
export const NOISE_GLSL = /* glsl */ `
float ink_hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float ink_noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ink_hash(i), ink_hash(i + vec2(1, 0)), f.x),
             mix(ink_hash(i + vec2(0, 1)), ink_hash(i + vec2(1, 1)), f.x), f.y);
}
float ink_fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * ink_noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
`;

export const EROSION_KIND = {
  ribbon: 0,
  ring: 1,
  splat: 2,
  card: 3,
  sector: 4,
  lane: 5,
  vortex: 6,
} as const;

export type ErosionKind = keyof typeof EROSION_KIND;

const vertexShader = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform float uProgress;
uniform float uScrub;     // < 0: off. Otherwise replaces uProgress everywhere (debug).
uniform float uInk;       // shared: how far the world has turned to ink on paper
uniform float uSeed;
uniform float uOpacity;
uniform float uFill;      // telegraph charge 0..1. Card: how much of its ink had gone before the fire
uniform float uArc;       // telegraph half angle, radians
uniform float uDry;       // 1 = a stroke whose memory is gone: a few stray hairs and falling ash. Card: 1 = cracked
uniform vec2 uAspect;
uniform vec3 uColor;
uniform vec3 uEdge;
uniform sampler2D uMap;
uniform float uBite;      // 0 or 1: the boss has had this stroke in his mouth
uniform vec3 uSeeA;       // shared: the ronin's chest
varying vec2 vUv;
varying vec3 vWorld;
${NOISE_GLSL}
const float PI = 3.14159265;
const vec3 INK = vec3(0.0194, 0.0232, 0.0222);  // #262A29, linear

void main() {
  float p = uScrub < 0.0 ? uProgress : uScrub;
  float body = 0.0;   // painted density
  float rim = 0.0;    // where the stroke is being eaten
  vec3 paint = uColor;
  vec2 c = vUv * 2.0 - 1.0;
  float r = length(c);
  float a = atan(c.x, c.y);
  // Noise is sampled on the circle: on the angle itself it would tear where atan wraps.
  vec2 dir = c / max(r, 1e-4);

#if KIND == 0
  // Brush ribbon: u runs along the swing, v from the inner to the outer edge.
  float head = smoothstep(0.0, 0.34, p) * 1.15;
  float laid = smoothstep(head, head - 0.10, vUv.x);
  float eat = smoothstep(0.22, 1.0, p);
  float bristle = ink_fbm(vec2(vUv.x * 3.0 + uSeed, vUv.y * 24.0 + uSeed));
  float grain = ink_fbm(vec2(vUv.x * 11.0 - uSeed, vUv.y * 7.0));
  float shape = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.94, vUv.y) * smoothstep(0.0, 0.12, vUv.x);
  float need = eat * 1.15 + (1.0 - vUv.x) * eat * 0.6 + (1.0 - shape) * 0.75;
  float density = bristle * 0.62 + grain * 0.38 + 0.36;
  // Hairs of the brush stay visible even in a fresh stroke: dense at the tip, dry towards the hilt.
  float hairs = smoothstep(0.30, 0.58, bristle + 0.26 * vUv.y - 0.05);
  body = laid * smoothstep(need, need + 0.10, density) * step(0.001, shape) * mix(0.16, 0.94, hairs) * mix(0.45, 1.0, vUv.y);
  if (uDry > 0.0) {
    // The hand makes the cut and the brush has no ink. Lone hairs drag, break up and drift inward.
    float drift = vUv.y + p * 0.35;
    float hair = smoothstep(0.80, 0.90, ink_noise(vec2(vUv.x * 5.0 + uSeed, drift * 46.0)));
    float broken = smoothstep(0.46, 0.60, ink_noise(vec2(vUv.x * 38.0 - p * 9.0, drift * 30.0 + uSeed)));
    float ash = smoothstep(0.86, 0.93, ink_noise(vec2(vUv.x * 60.0, drift * 42.0 - uSeed)));
    body = mix(body, laid * shape * max(hair * broken, ash) * (1.0 - eat) * 0.85, uDry);
  }
  rim = laid * smoothstep(0.20, 0.0, density - need) * body;
  rim = max(rim, smoothstep(0.84, 0.955, vUv.y) * laid * (1.0 - eat)) * (1.0 - uDry);
  if (uBite > 0.0) {
    // Chewed: big bites out of the outer edge, a few small holes inside. They go on opening while it hangs there.
    vec2 q = vec2(vUv.x * 13.0, vUv.y * 3.0);
    float gap = 1.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 cell = floor(q) + vec2(i, j);
      float h = ink_hash(cell + uSeed);
      vec2 mouth = cell + 0.2 + 0.6 * vec2(h, ink_hash(cell + uSeed + 4.7));
      float k = ink_hash(cell + uSeed + 8.1);
      float size = mix(mix(-0.25, 0.20, k), mix(0.15, 0.80, k), smoothstep(1.3, 2.7, mouth.y)) * (0.75 + 0.6 * p);
      gap = min(gap, length(q - mouth) - size);
    }
    // Tooth marks
    gap += (ink_noise(q * 9.0 + uSeed) - 0.5) * 0.07;
    float left = smoothstep(0.0, 0.035, gap);
    body *= left;
    rim = max(rim * left, laid * (1.0 - eat) * left * smoothstep(0.15, 0.02, gap) * step(0.02, body));
    body = max(body, rim * 0.9);
  }
#elif KIND == 1
  // Ground shock ring.
  float radius = 0.96 * (1.0 - pow(1.0 - p, 3.0));
  float width = mix(0.34, 0.05, p);
  float wobble = (ink_fbm(dir * 2.6 + uSeed + r * vec2(1.7, -2.3)) - 0.5) * 0.22;
  float d = abs(r + wobble * (0.3 + p) - radius + width * 0.5);
  float streak = ink_fbm(dir * 14.0 + uSeed + vec2(0.0, r * 2.0 - p));
  body = smoothstep(width * 0.5, 0.0, d) * smoothstep(p * 0.95 - 0.12, p * 0.95 + 0.10, streak + 0.18);
  rim = body * smoothstep(width * 0.18, 0.0, d);
  body *= step(r, 1.0);
#elif KIND == 2
  // Splat: one wet mass, fingers that end in a bead, and beads that broke off.
  float grow = 1.0 - pow(1.0 - min(1.0, p * 2.4), 3.0);
  float d = r - (0.17 + 0.20 * ink_fbm(dir * 2.2 + uSeed * 3.0)) * grow;
  for (int i = 0; i < 9; i++) {
    vec2 id = vec2(float(i) * 3.7, uSeed);
    float h = ink_hash(id), k = ink_hash(id + 5.3), b = ink_hash(id + 9.1);
    float turn = (float(i) + 0.9 * h) * 0.6981;
    vec2 axis = vec2(cos(turn), sin(turn));
    float len = mix(0.30, 0.78, k * k) * grow;
    float t = clamp(dot(c, axis) / max(len, 0.01), 0.0, 1.0);
    float finger = length(c - axis * len * t) - mix(0.060, 0.014, t) - 0.045 * b * smoothstep(0.80, 1.0, t);
    // Smooth union: surface tension rounds the joints
    float join = max(0.07 - abs(d - finger), 0.0) / 0.07;
    d = min(d, finger) - join * join * 0.0175;
    d = min(d, length(c - axis * (len + 0.07 + 0.13 * h) * grow) - 0.034 * b * step(0.45, h));
  }
  d += (ink_noise(c * 15.0 + uSeed) - 0.5) * 0.022;
  float mass = smoothstep(0.012, -0.012, d);
  // The wet edge dries darker
  paint *= mix(1.0, 0.55, smoothstep(-0.055, -0.012, d));
  float grit = ink_fbm(c * 5.0 + uSeed);
  float need = smoothstep(0.25, 1.0, p) * 1.1;
  // Thin in the middle so the body that was hit still reads, pooled along the fingers.
  float pool = mix(0.30, 1.0, smoothstep(0.05, 0.36, r)) * mix(0.45, 1.0, smoothstep(0.28, 0.58, grit));
  body = mass * smoothstep(need, need + 0.12, grit + 0.32) * step(r, 0.98) * pool;
  rim = body * smoothstep(0.24, 0.0, grit + 0.32 - need);
  // The instant of contact: a hot heart with a few rays, gone before the ink has finished flying.
  float rays = 0.10 + 0.34 * pow(ink_noise(dir * 5.0 + uSeed * 2.0), 2.0);
  float heart = smoothstep(rays, rays * 0.25, r) * smoothstep(0.55, 0.10, p);
  body = max(body, heart);
  rim = max(rim, heart);
  if (uFill > 0.5) {
    // A straw sandal on wet paper: sole and heel, crisp at first, then the ink creeps along the fibres.
    float foot = min(length((c - vec2(0.0, 0.26)) / vec2(0.58, 0.50)), length((c + vec2(0.0, 0.52)) / vec2(0.46, 0.30))) - 1.0;
    float creep = smoothstep(0.0, 0.4, p) * (0.12 + 0.42 * ink_fbm(c * 4.0 + uSeed)) + 0.10 * (ink_noise(c * 9.0 + uSeed) - 0.5);
    float wet = smoothstep(0.10, -0.06, foot - creep);
    float straw = 0.80 + 0.20 * sin(c.y * 34.0 + ink_noise(c * 5.0) * 3.0);
    float dries = smoothstep(0.30, 1.0, p) * 1.15;
    body = wet * straw * smoothstep(dries, dries + 0.18, grit + 0.38) * mix(0.9, 0.5, smoothstep(0.0, 0.5, p));
    rim = 0.0;
  }
#elif KIND == 3
  // Memory card: burns from the lower corner, ember line first, then nothing.
  vec2 q = vUv * uAspect;
  vec2 at = vUv;
  float whole = 1.0;
  if (uDry > 0.0) {
    // It was cracked long before the fire: straight breaks, and pieces that no longer quite fit.
    vec2 s = q * 1.9 + uSeed;
    vec2 shard = vec2(0.0);
    float d1 = 9.0, d2 = 9.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 cell = floor(s) + vec2(i, j);
      float d = length(s - cell - vec2(ink_hash(cell), ink_hash(cell + 3.1)));
      if (d < d1) { d2 = d1; d1 = d; shard = cell; } else d2 = min(d2, d);
    }
    whole = smoothstep(0.010, 0.026, d2 - d1);
    at += (vec2(ink_hash(shard + 1.7), ink_hash(shard + 6.3)) - 0.5) * 0.024;
  }
  vec4 face = texture2D(uMap, at);
  // What had already been forgotten: the ink has sunk back into the paper, patch by patch.
  float sunk = uFill * smoothstep(0.47, 0.73, ink_fbm(q * 3.4 + uSeed * 1.7));
  // The sentence has already lost its words. What is left of it can be read.
  sunk *= 1.0 - 0.6 * smoothstep(0.12, 0.15, vUv.y) * (1.0 - smoothstep(0.30, 0.33, vUv.y));
  face.rgb = mix(face.rgb, max(face.rgb, vec3(0.871, 0.823, 0.737)), sunk * 0.78);
  float fray = (ink_noise(q * vec2(52.0, 38.0) + uSeed) - 0.5) * 0.045;
  float front = ink_fbm(q * 4.0 + uSeed) * 0.75 + (vUv.y * 0.75 + vUv.x * 0.25) * 0.72 + fray;
  float need = p * 1.5 - 0.06;
  body = face.a * whole * smoothstep(need, need + 0.015, front);
  float near = front - need;
  // Four bands from paper to hole: brown scorch, black char, one thin live ember, nothing.
  float burning = step(0.001, p);
  float scorch = smoothstep(0.24, 0.08, near) * burning;
  float charr = smoothstep(0.095, 0.040, near) * burning;
  float ember = smoothstep(0.030, 0.008, near) * burning;
  float flick = 0.65 + 0.7 * ink_noise(q * 34.0 + vec2(p * 46.0, -p * 31.0));
  paint = face.rgb * mix(vec3(1.0), vec3(0.42, 0.24, 0.13), scorch * 0.85);
  paint = mix(paint, INK * 0.5, charr);
  // A few sparks still alive inside the char
  float spark = step(0.93, ink_noise(q * 60.0 + floor(p * 40.0)));
  rim = body * (ember * flick + charr * (1.0 - ember) * spark * 0.6);
#elif KIND == 4 || KIND == 5
  // Telegraphs: a thin outline that fills with ink until the strike lands.
  float inside, along, edge;
  #if KIND == 4
    inside = step(r, 1.0) * step(abs(a), uArc);
    along = r;
    float sideGap = (uArc < 3.1) ? (uArc - abs(a)) * r : 1.0;
    edge = min(1.0 - r, sideGap);
  #else
    vec2 m = vUv * uAspect;
    inside = 1.0;
    along = vUv.y;
    edge = min(min(m.x, uAspect.x - m.x), min(m.y, uAspect.y - m.y)) / uAspect.x * 2.0;
  #endif
  float wash = ink_fbm(vec2(vUv * 9.0 + uSeed));
  float filled = smoothstep(uFill + 0.02, uFill - 0.05, along + (wash - 0.5) * 0.10);
  float line = smoothstep(0.035, 0.012, edge) * mix(0.55 + 0.45 * step(0.35, wash), 1.0, uInk);
  float charge = smoothstep(0.05, 0.0, abs(along - uFill)) * step(0.02, uFill);
  body = inside * max(line, max(filled * (mix(0.20, 0.62, uInk) + 0.30 * wash), charge * 0.8));
  rim = inside * max(charge, line * smoothstep(0.7, 1.0, uFill));
  body *= 1.0 - smoothstep(0.0, 1.0, p);
#elif KIND == 6
  // Vortex: spiral arms pulled into the centre.
  float swirl = a * 3.0 + log(max(r, 0.02)) * 5.0 - p * 16.0;
  float arms = 0.5 + 0.5 * sin(swirl + ink_fbm(c * 3.0 + uSeed) * 3.0);
  float env = smoothstep(1.0, 0.72, r) * smoothstep(0.02, 0.16, r);
  float life = smoothstep(0.0, 0.18, p) * smoothstep(1.0, 0.62, p);
  body = env * smoothstep(0.42, 0.72, arms * (0.55 + 0.6 * ink_fbm(dir * 4.0 + vec2(0.0, r * 9.0 + p * 6.0)))) * life;
  rim = body * smoothstep(0.55, 0.05, r);
#endif

#if KIND == 0 || KIND == 2
  // Paint between the lens and the ronin thins out around him. Strokes behind him keep their weight.
  vec3 ray = uSeeA - cameraPosition;
  float len = length(ray);
  ray /= len;
  vec3 q3 = vWorld - cameraPosition;
  float along3 = dot(q3, ray);
  vec3 off3 = q3 - ray * along3;
  off3.y *= 0.45;  // a standing figure, not a ball
  float veil = max(uFill, smoothstep(0.42, 0.92, length(off3)));
  // The paint is brighter than white: even one percent of it would read as a film over his coat.
  body *= mix(veil, 1.0, step(len - 0.15, along3));
#endif

  body *= uOpacity;
  if (body < 0.004) discard;
#if KIND == 3
  vec3 color = paint + uEdge * rim * 2.2;
#else
  #if KIND == 4 || KIND == 5
    // Danger is the one thing that is never allowed to turn to ink: a seal stamped on the page.
    paint = mix(paint, vec3(0.34, 0.014, 0.009), uInk);
  #else
    // On paper the stroke is ink; in the dusk it is light.
    paint = mix(paint, INK, uInk * 0.92);
  #endif
  vec3 color = mix(paint, uEdge, clamp(rim, 0.0, 1.0) * mix(1.0, 0.45, uInk));
#endif
  gl_FragColor = vec4(color, clamp(body, 0.0, 1.0));
}
`;

/** Uniforms shared by reference between every erosion material. */
export const erosionShared = {
  uScrub: { value: -1 },
  uInk: { value: 0 },
  uSeeA: { value: new Vector3() },
};

export interface ErosionOptions {
  color?: Color;
  edge?: Color;
  map?: Texture | null;
  aspect?: Vector2;
  /** Draw over everything and own the depth buffer, so scene outlines do not cross it. */
  onTop?: boolean;
}

export type ErosionMaterial = ShaderMaterial & {
  uniforms: {
    uProgress: { value: number };
    uSeed: { value: number };
    uOpacity: { value: number };
    uFill: { value: number };
    uArc: { value: number };
    uDry: { value: number };
    uBite: { value: number };
    uAspect: { value: Vector2 };
    uColor: { value: Color };
    uEdge: { value: Color };
    uMap: { value: Texture | null };
  };
};

export function createErosionMaterial(kind: ErosionKind, options: ErosionOptions = {}): ErosionMaterial {
  return new ShaderMaterial({
    name: `ink-erosion-${kind}`,
    defines: { KIND: EROSION_KIND[kind] },
    uniforms: {
      uProgress: { value: 0 },
      uScrub: erosionShared.uScrub,
      uInk: erosionShared.uInk,
      uSeeA: erosionShared.uSeeA,
      uSeed: { value: 0 },
      uOpacity: { value: 1 },
      uFill: { value: 0 },
      uArc: { value: Math.PI },
      uDry: { value: 0 },
      uBite: { value: 0 },
      uAspect: { value: options.aspect ?? new Vector2(1, 1) },
      uColor: { value: options.color ?? new Color("#dfe8f2") },
      uEdge: { value: options.edge ?? new Color("#ffb45e") },
      uMap: { value: options.map ?? null },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: options.onTop ?? false,
    depthFunc: options.onTop ? AlwaysDepth : LessEqualDepth,
    side: DoubleSide,
    // The alpha of the HDR target means "not painted over": opaque things write 1 and strokes eat it away.
    // The grade reads it to keep outlines off the paint.
    blending: options.onTop ? NormalBlending : CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    toneMapped: false,
  }) as unknown as ErosionMaterial;
}
