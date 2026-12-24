import {
  BufferGeometry,
  Color,
  DepthTexture,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
import type { PerspectiveCamera, Texture, WebGLRenderer } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import { erosionShared, NOISE_GLSL } from "./inkErosionShader";
import { INK_FRONT_GLSL, inkDream, inkOrigin, inkPond, inkSky, POND_KEEPS_GLSL, SKY_REACH } from "./inkFront";
import { inkShared } from "./inkMaterial";
import { FULL_WORLD } from "./worldLayers";
import type { WorldLayers } from "./worldLayers";

const vertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const brightFragment = /* glsl */ `
uniform sampler2D tSource;
uniform int uMode;  // 0 blur, 1 shrink, 2 shrink and keep only what glows, 3 smooth the finished picture
uniform vec2 uStep;
varying vec2 vUv;
// The outlines are drawn from a depth buffer without samples, so they come out as stairs. Blend along
// the edge where the contrast is high (after FXAA 3 console); washes and paper grain stay untouched.
vec3 smoothed() {
  const vec3 L = vec3(0.299, 0.587, 0.114);
  vec3 here = texture2D(tSource, vUv).rgb;
  float c = dot(here, L);
  float nw = dot(texture2D(tSource, vUv + vec2(-1.0, 1.0) * uStep).rgb, L);
  float ne = dot(texture2D(tSource, vUv + vec2(1.0, 1.0) * uStep).rgb, L);
  float sw = dot(texture2D(tSource, vUv + vec2(-1.0, -1.0) * uStep).rgb, L);
  float se = dot(texture2D(tSource, vUv + vec2(1.0, -1.0) * uStep).rgb, L);
  float lo = min(c, min(min(nw, ne), min(sw, se)));
  float hi = max(c, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.06, hi * 0.12)) return here;
  vec2 dir = vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se));
  dir /= min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03125, 0.0078);
  dir = clamp(dir, -8.0, 8.0) * uStep;
  vec3 near = 0.5 * (texture2D(tSource, vUv - dir / 6.0).rgb + texture2D(tSource, vUv + dir / 6.0).rgb);
  vec3 wide = 0.5 * near + 0.25 * (texture2D(tSource, vUv - dir * 0.5).rgb + texture2D(tSource, vUv + dir * 0.5).rgb);
  float w = dot(wide, L);
  return w < lo || w > hi ? near : wide;
}
void main() {
  if (uMode == 3) {
    gl_FragColor = vec4(smoothed(), 1.0);
    return;
  }
  vec3 sum = vec3(0.0);
  if (uMode > 0) {
    for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++)
      sum += min(texture2D(tSource, vUv + (vec2(x, y) - 0.5) * uStep).rgb, vec3(6.0));
    sum *= 0.25;
    if (uMode == 2) sum *= smoothstep(0.75, 1.6, max(sum.r, max(sum.g, sum.b)));
  } else {
    float w[5];
    w[0] = 0.227; w[1] = 0.194; w[2] = 0.121; w[3] = 0.054; w[4] = 0.016;
    sum = texture2D(tSource, vUv).rgb * w[0];
    for (int i = 1; i < 5; i++) {
      sum += texture2D(tSource, vUv + uStep * float(i)).rgb * w[i];
      sum += texture2D(tSource, vUv - uStep * float(i)).rgb * w[i];
    }
  }
  gl_FragColor = vec4(sum, 1.0);
}
`;

const compositeFragment = /* glsl */ `
#include <packing>
uniform sampler2D tColor, tDepth, tGlow, tGlowWide;
uniform vec2 uTexel;
uniform float uNear, uFar, uPixel, uTime;
uniform float uSaturation, uInk, uWound, uFocus;
uniform float uRonin, uHalf;  // metres from the lens to the ronin, and the tangent of half the angle it sees
uniform mat4 uClipToWorld;
uniform vec3 uEye;
varying vec2 vUv;
${NOISE_GLSL}
${INK_FRONT_GLSL}
${POND_KEEPS_GLSL}
const vec3 PAPER = vec3(0.871, 0.823, 0.737);   // #F0EADF, linear
const vec3 INK = vec3(0.0194, 0.0232, 0.0222);  // #262A29, linear

float eyeDepth(vec2 uv) {
  return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar);
}
vec3 worldAt(vec2 uv) {
  vec4 p = uClipToWorld * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0);
  vec3 ray = p.xyz / p.w - uEye;
  float reach = length(ray);
  return uEye + ray / reach * min(reach, ${SKY_REACH.toFixed(1)});
}
float crease(vec2 uv, float d, vec2 o) {
  float w = 1.0 / d;
  float wx = 1.0 / eyeDepth(uv - vec2(o.x, 0.0)) + 1.0 / eyeDepth(uv + vec2(o.x, 0.0)) - 2.0 * w;
  float wy = 1.0 / eyeDepth(uv - vec2(0.0, o.y)) + 1.0 / eyeDepth(uv + vec2(0.0, o.y)) - 2.0 * w;
  return (abs(wx) + abs(wy)) * d;
}
vec3 filmic(vec3 x) {
  return clamp((x * (2.35 * x + 0.05)) / (x * (2.20 * x + 0.62) + 0.13), 0.0, 1.0);
}
vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec4 drawn = texture2D(tColor, vUv);
  vec3 hdr = drawn.rgb;
  vec3 glow = texture2D(tGlow, vUv).rgb * 0.55 + texture2D(tGlowWide, vUv).rgb * 0.75;
  // Paper spreads through the world as a torn wash. Lantern light that is still remembered holds
  // it back: warm bloom keeps its own colour, and goes with the lanterns when that card burns.
  vec3 at = worldAt(vUv);
  float ink = uInk > 0.0 ? ink_front(at, uInk) : 0.0;
  // The water has its own memory of the evening, and keeps its colours as long as that lasts.
  float keeps = uInk > 0.0 && abs(at.y - uInkPond.x) < 0.06 && length(at.xz) > 11.3 ? pond_keeps(at) : 0.0;
  ink = min(ink, 1.0 - keeps);
  float wet = 4.0 * ink * (1.0 - ink) * (1.0 - ink_far(at));
  wet *= 1.0 - smoothstep(0.02, 0.2, keeps) * smoothstep(16.0, 26.0, length(at - uEye));
  float warm = smoothstep(0.02, 0.26, glow.r - glow.b) * step(0.001, uInk);
  // So does gold, which is too thin to bloom. Embers have far less green in them, and stay seal red.
  float gold = smoothstep(0.70, 1.00, hdr.r - hdr.b) * smoothstep(0.28, 0.36, (hdr.g - hdr.b) / max(hdr.r - hdr.b, 1e-3)) * step(0.001, uInk);
  warm = max(warm, gold);
  ink *= 1.0 - warm;
  hdr += glow * mix(1.0, 0.25, ink);
  vec3 color = filmic(hdr * 1.12);

  // Brush outline from depth. 1/depth is linear in screen space across a plane, so its second
  // derivative is zero on flat ground at any angle and only real creases and silhouettes draw.
  float d = eyeDepth(vUv);
  vec2 o = uTexel * uPixel;
  vec2 px = vUv / uTexel / uPixel;
  float brush = 0.65 + 0.7 * ink_noise(px * 0.16);
  float line = smoothstep(0.012, 0.05, crease(vUv, d, o) * brush);
  if (ink > 0.0) {
    // On paper the brush presses harder in places.
    float press = smoothstep(0.35, 0.65, ink_noise(px * 0.035 + 7.0));
    line = max(line, smoothstep(0.024, 0.10, crease(vUv, d, o * 2.0) * brush) * press * ink);
  }
  line *= 1.0 - smoothstep(26.0, 58.0, d);
  if (at.y < 0.08 && length(at.xz) < 11.4) {
    // A joint in the paving is two centimetres wide. Where that is less than a pixel it would come out as dots.
    float wide = 0.022 / (d * 2.0 * uHalf * uTexel.y) * normalize(uEye - at).y;
    line *= smoothstep(0.12, 0.42, wide);
  }
  // Light painted over a line hides it. On paper the strokes are ink, so every line stays.
  line *= 1.0 - smoothstep(0.55, 0.95, max(hdr.r, max(hdr.g, hdr.b))) * (1.0 - ink);
  // So does any stroke of paint in front of it: alpha is what the strokes left uncovered.
  line *= mix(smoothstep(0.4, 1.0, drawn.a), 1.0, ink);

  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));

  // Drain the colour. Cinnabar holds on a little longer: it is the seal red that marks danger.
  float cinnabar = smoothstep(mix(0.22, 0.16, ink), mix(0.55, 0.40, ink), color.r - max(color.g, color.b));
  vec3 drained = mix(vec3(luma), color, max(max(uSaturation, max(warm, keeps)), cinnabar * 0.72));

  // Ink on parchment: tones pulled apart, with the wash edge broken by paper fibre.
  float fibre = ink_fbm(vUv / uTexel * 0.012 / uPixel) - 0.5;
  float tone = luma + fibre * 0.13;
  float washTone = 0.42 * smoothstep(0.05, 0.20, tone) + 0.33 * smoothstep(0.20, 0.42, tone) + 0.25 * smoothstep(0.42, 0.78, tone);
  vec3 painted = mix(INK, PAPER, washTone);
  // Seal red has as little green as blue. Skin under a lamp has clearly more green, and stays paper.
  float orange = (hdr.g - hdr.b) / max(hdr.r - hdr.b, 1e-3);
  float seal = cinnabar * (1.0 - smoothstep(0.14, 0.24, orange));
  painted = mix(painted, vec3(0.42, 0.055, 0.034), seal * 0.95);
  // Near is wet and far is water. Whoever fights is painted with a full brush, and what stands behind him
  // with what is left in it. Its foot is in the mist. Measured from the ronin: the lens may be anywhere.
  float air = ink > 0.0 ? smoothstep(uRonin + 5.0, uRonin + 20.0, d) * (1.0 - ink_far(at)) : 0.0;
  float low = smoothstep(3.2, -0.2, at.y + 1.6 * (ink_fbm(at.xz * 0.13 + vec2(uTime * 0.02, 0.0)) - 0.47));
  float mist = air * (0.22 + 0.40 * low) * (1.0 - seal);
  // The water is a drawing of its own, and thin enough.
  mist *= mix(1.0, 0.3, step(at.y, -0.3));
  painted = mix(painted, PAPER * 0.985, mist);
  line *= 1.0 - 0.75 * mist * ink;
  color = mix(drained, painted, ink);
  // The edge of a wash dries darker than the wash.
  color = mix(color, INK, wet * 0.42);

  color = mix(color, mix(vec3(0.006, 0.007, 0.012), INK, ink), line * mix(0.72, 0.94, ink));

  // Grain, vignette, and ink creeping in from the edges when the ronin is close to breaking.
  vec2 c = vUv * 2.0 - 1.0;
  float edge = dot(c * vec2(0.82, 0.92), c * vec2(0.82, 0.92));
  color *= mix(1.0 - 0.34 * smoothstep(0.35, 1.7, edge), 1.0 - 0.10 * smoothstep(0.6, 1.8, edge), uInk);
  float creep = uWound > 0.0 ? ink_fbm(vUv * vec2(7.0, 5.0) + vec2(0.0, uTime * 0.03)) * 0.9 : 0.0;
  float wound = smoothstep(1.55 - uWound * 1.25, 1.95 - uWound * 1.15, edge + creep * 0.75);
  color = mix(color, INK * 0.45, wound * min(1.0, uWound * 1.6) * 0.94);
  color = mix(color, INK, uFocus * (0.22 + 0.35 * smoothstep(0.1, 1.6, edge)));

  gl_FragColor = vec4(toSrgb(color) + (ink_hash(vUv * 917.0 + fract(uTime)) - 0.5) * 0.018, 1.0);
}
`;

const TWILIGHT_FOG = new Color("#4a3f5e");
const PAPER_FOG = new Color("#d8d0c1");

/**
 * Renders the scene to an HDR target and grades it by the World memories that are left: colour
 * saturation, lantern glow, fog tint, outline weight and finally ink on parchment. Values glide
 * to their targets, so a purge drains the world over about two seconds.
 */
export class WorldMemoryPass {
  readonly current: WorldLayers = { ...FULL_WORLD };
  readonly fogColor = TWILIGHT_FOG.clone();
  private target: WorldLayers = { ...FULL_WORLD };
  private readonly scenePlane = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly source: WebGLRenderTarget;
  private readonly glow: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly wide: [WebGLRenderTarget, WebGLRenderTarget];
  /** The graded picture, before its edges are smoothed on the way to the screen. */
  private readonly graded: WebGLRenderTarget;
  private readonly blur: ShaderMaterial;
  private readonly composite: ShaderMaterial;

  constructor(registry: DisposalRegistry, samples = 4) {
    const target = (depth: boolean) => {
      const rt = new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        samples: depth ? samples : 0,
        depthBuffer: depth,
      });
      if (depth) {
        rt.depthTexture = registry.track(new DepthTexture(1, 1));
        rt.depthTexture.type = UnsignedIntType;
      }
      return registry.track(rt);
    };
    this.source = target(true);
    this.glow = [target(false), target(false)];
    this.wide = [target(false), target(false)];
    this.graded = registry.track(new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }));

    const triangle = registry.track(new BufferGeometry());
    triangle.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    triangle.setAttribute("uv", new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

    this.blur = registry.track(
      new ShaderMaterial({
        name: "world-memory-blur",
        uniforms: { tSource: { value: null }, uMode: { value: 0 }, uStep: { value: new Vector2() } },
        vertexShader: vertex,
        fragmentShader: brightFragment,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.composite = registry.track(
      new ShaderMaterial({
        name: "world-memory-pass",
        uniforms: {
          tColor: { value: this.source.texture },
          tDepth: { value: this.source.depthTexture },
          tGlow: { value: this.glow[0].texture },
          tGlowWide: { value: this.wide[0].texture },
          uTexel: { value: new Vector2() },
          uNear: { value: 0.1 },
          uFar: { value: 100 },
          uPixel: { value: 1 },
          uTime: { value: 0 },
          uSaturation: { value: 1 },
          uInk: { value: 0 },
          uWound: { value: 0 },
          uFocus: { value: 0 },
          uRonin: { value: 8 },
          uHalf: { value: 0.4 },
          uClipToWorld: { value: new Matrix4() },
          uEye: { value: new Vector3() },
          uInkOrigin: inkOrigin,
          uInkSky: inkSky,
          uInkDream: inkDream,
          uInkPond: inkPond,
        },
        vertexShader: vertex,
        fragmentShader: compositeFragment,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh = new Mesh(triangle, this.composite);
    this.mesh.frustumCulled = false;
    this.scenePlane.add(this.mesh);
  }

  setTarget(layers: WorldLayers, immediate = false): void {
    this.target = { ...layers };
    if (immediate) Object.assign(this.current, layers);
  }

  /** The picture shows a choice that has not been made: the paper's edge breathes. */
  dreaming = false;

  /** The spot on the ground the ink spreads from. */
  setOrigin(x: number, z: number): void {
    inkOrigin.value.set(x, z);
  }

  set wound(value: number) {
    this.composite.uniforms.uWound!.value = value;
  }

  /** Metres from the lens to the ronin. On paper everything well behind him is paler. */
  set depth(value: number) {
    this.composite.uniforms.uRonin!.value = value;
  }

  /** Darkens the picture behind the purge dialog. */
  set focus(value: number) {
    this.composite.uniforms.uFocus!.value = value;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, Math.floor(width * pixelRatio));
    const h = Math.max(1, Math.floor(height * pixelRatio));
    this.source.setSize(w, h);
    this.graded.setSize(w, h);
    for (const rt of this.glow) rt.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    for (const rt of this.wide) rt.setSize(Math.ceil(w / 12), Math.ceil(h / 12));
    (this.composite.uniforms.uTexel!.value as Vector2).set(1 / w, 1 / h);
    this.composite.uniforms.uPixel!.value = Math.max(1, pixelRatio * 0.9);
  }

  update(dt: number, time: number): void {
    const k = 1 - Math.exp(-dt * 1.9);
    for (const key of Object.keys(this.target) as (keyof WorldLayers)[]) {
      const next = this.current[key] + (this.target[key] - this.current[key]) * k;
      this.current[key] = Math.abs(next - this.target[key]) < 0.002 ? this.target[key] : next;
    }
    inkDream.value.x += ((this.dreaming ? 1 : 0) - inkDream.value.x) * (1 - Math.exp(-dt * 4));
    if (inkDream.value.x < 0.002) inkDream.value.set(0, 0);
    else inkDream.value.y += dt;
    const { ink, saturation, sky } = this.current;
    this.fogColor.lerpColors(TWILIGHT_FOG, PAPER_FOG, sky);
    inkSky.value = sky;
    this.composite.uniforms.uSaturation!.value = saturation;
    this.composite.uniforms.uInk!.value = ink;
    this.composite.uniforms.uTime!.value = time;
    inkShared.uInk.value = ink;
    erosionShared.uInk.value = ink;
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    this.composite.uniforms.uNear!.value = camera.near;
    this.composite.uniforms.uFar!.value = camera.far;
    this.composite.uniforms.uHalf!.value = Math.tan((camera.fov * Math.PI) / 360);
    (this.composite.uniforms.uClipToWorld!.value as Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    (this.composite.uniforms.uEye!.value as Vector3).setFromMatrixPosition(camera.matrixWorld);
    renderer.setRenderTarget(this.source);
    renderer.render(scene, camera);
    this.blurInto(renderer, this.source.texture, this.source, this.glow);
    this.blurInto(renderer, this.glow[0].texture, this.glow[0], this.wide);
    this.mesh.material = this.composite;
    renderer.setRenderTarget(this.graded);
    renderer.render(this.scenePlane, this.camera);
    this.draw(renderer, this.graded.texture, 3, 1 / this.graded.width, 1 / this.graded.height, null);
  }

  private draw(renderer: WebGLRenderer, source: Texture, mode: number, x: number, y: number, to: WebGLRenderTarget | null): void {
    const { tSource, uMode, uStep } = this.blur.uniforms;
    this.mesh.material = this.blur;
    tSource!.value = source;
    uMode!.value = mode;
    (uStep!.value as Vector2).set(x, y);
    renderer.setRenderTarget(to);
    renderer.render(this.scenePlane, this.camera);
  }

  private blurInto(
    renderer: WebGLRenderer,
    from: Texture,
    size: WebGLRenderTarget,
    [a, b]: [WebGLRenderTarget, WebGLRenderTarget],
  ): void {
    this.draw(renderer, from, size === this.source ? 2 : 1, 2 / size.width, 2 / size.height, a);
    this.draw(renderer, a.texture, 0, 1 / a.width, 0, b);
    this.draw(renderer, b.texture, 0, 0, 1 / a.height, a);
  }
}
