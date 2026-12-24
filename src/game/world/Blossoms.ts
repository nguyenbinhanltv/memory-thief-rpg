import { InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from "three";
import type { BufferGeometry, IUniform, Object3D } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import { NOISE_GLSL } from "../vfx/inkErosionShader";
import { CUTAWAY_GLSL, inkShared } from "../vfx/inkMaterial";

const vertex = /* glsl */ `
attribute vec3 aAt;
attribute vec3 aOut;
attribute vec4 aSeed;
uniform float uTime, uBare;
varying vec2 vAt;
varying vec3 vOut;
// Flat: interpolated, it differs in its last bit from picture to picture, and the hashes below make another flower of that.
flat varying vec4 vSeed;
varying vec3 vInkWorld;
varying float vFar;
void main() {
  vAt = position.xy;
  vOut = aOut;
  vSeed = aSeed;
  // Each cluster has its own moment. It thins out before it is gone.
  float left = 1.0 - smoothstep(aSeed.w - 0.05, aSeed.w + 0.05, uBare);
  vec3 at = aAt + aOut * 0.05 * sin(uTime * 0.9 + aSeed.x * 40.0);
  at.x += sin(uTime * 1.1 + at.y * 0.8 + at.z * 0.3) * 0.045;
  vec4 mv = viewMatrix * vec4(at, 1.0);
  float turn = aSeed.x * 6.2832 + 0.10 * sin(uTime * 1.3 + aSeed.y * 30.0);
  mv.xy += mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * position.xy * (0.34 + 0.22 * aSeed.y) * left;
  // Where this corner stands, so that the hole in front of the ronin cuts through a cluster and does not swallow it whole.
  vInkWorld = cameraPosition + transpose(mat3(viewMatrix)) * mv.xyz;
  vFar = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const fragment = /* glsl */ `
uniform float uInk, uTime;
uniform vec3 uFog;
varying vec2 vAt;
varying vec3 vOut;
flat varying vec4 vSeed;
varying vec3 vInkWorld;
varying float vFar;
${NOISE_GLSL}
${CUTAWAY_GLSL}
void main() {
  if (ink_front_of_stage(vInkWorld) || max(ink_blocks(vInkWorld, uSeeA), ink_blocks(vInkWorld, uSeeB)) > 0.5) discard;
  // Seven flowers in a loose clump, the later ones in front: five round petals each, seen from any side.
  vec3 color = vec3(0.0);
  float solid = 0.0;
  float lit = 0.5 + 0.5 * dot(normalize(vOut), normalize(vec3(-0.62, 0.66, 0.30)));
  for (int i = 0; i < 7; i++) {
    vec2 id = vec2(float(i) * 3.1 + vSeed.x * 17.0, vSeed.z * 23.0);
    float h = ink_hash(id), k = ink_hash(id + 4.7), g = ink_hash(id + 9.3);
    float round = 6.2832 * (float(i) + h) / 6.0;
    vec2 c = vAt - (i == 0 ? vec2(0.0) : vec2(cos(round), sin(round)) * (0.42 + 0.24 * k));
    // Turned away from us, each a little differently
    float tilt = 6.2832 * g;
    vec2 axis = vec2(cos(tilt), sin(tilt));
    c += axis * dot(c, axis) * (0.15 + 0.75 * k);
    float r = length(c) / (0.27 + 0.09 * g);
    float a = atan(c.y, c.x) + h * 6.2832;
    float petal = abs(cos(a * 2.5));
    float edge = 0.62 + 0.38 * pow(petal, 0.55);
    float inside = smoothstep(edge, edge - 0.10, r);
    if (inside < 0.5) continue;
    float shade = clamp(lit * 0.75 + 0.30 * h - 0.10, 0.0, 1.0);
    vec3 paint = mix(vec3(0.22, 0.085, 0.20), vec3(0.62, 0.29, 0.38), smoothstep(0.05, 0.55, shade));
    paint = mix(paint, vec3(0.88, 0.63, 0.62), smoothstep(0.55, 1.0, shade));
    // Washed out towards the rim, a fold between two petals, and a heart of cinnabar.
    paint *= 0.80 + 0.28 * r;
    paint *= 1.0 - 0.30 * smoothstep(0.30, 0.0, petal) * smoothstep(0.25, 0.8, r);
    paint = mix(paint, vec3(0.44, 0.055, 0.075), smoothstep(0.34, 0.16, r));
    color = paint;
    solid = 1.0;
  }
  if (solid < 0.5) discard;
  color = mix(color, uFog, smoothstep(24.0, 74.0, vFar));
  // Flowers cover the lines behind them, and are not outlined one by one themselves.
  gl_FragColor = vec4(color, 0.0);
}
`;

/**
 * The cherry trees in flower. Blender only says where the clusters are. A share of them falls with every memory, so
 * that whoever has forgotten everything stands under bare branches.
 */
export class Blossoms {
  private readonly bare = { value: 0 };

  constructor(parent: Object3D, source: Mesh, uniforms: Record<string, IUniform>, registry: DisposalRegistry) {
    const middles = this.middles(source);
    source.removeFromParent();
    const trees: Vector3[][] = [];
    for (const at of middles) {
      const tree = trees.find(([first]) => Math.hypot(first!.x - at.x, first!.z - at.z) < 6);
      if (tree) tree.push(at);
      else trees.push([at]);
    }
    const [spot, out, seed]: [number[], number[], number[]] = [[], [], []];
    let s = 11;
    const random = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
    const away = new Vector3();
    for (const tree of trees) {
      const heart = tree.reduce((sum, at) => sum.add(at), new Vector3()).divideScalar(tree.length);
      const reach = Math.max(...tree.map((at) => at.distanceTo(heart)));
      for (const at of tree) {
        away.copy(at).sub(heart).divideScalar(reach);
        spot.push(at.x, at.y, at.z);
        out.push(away.x, away.y, away.z);
        // The outermost flowers fall first, more or less.
        seed.push(random(), random(), random(), 0.06 + 0.88 * (0.45 * (1 - away.length()) + 0.55 * random()));
      }
    }
    const geometry = registry.track(new InstancedBufferGeometry());
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setAttribute("aAt", new InstancedBufferAttribute(new Float32Array(spot), 3));
    geometry.setAttribute("aOut", new InstancedBufferAttribute(new Float32Array(out), 3));
    geometry.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(seed), 4));
    const material = registry.track(
      new ShaderMaterial({
        name: "ink-blossoms",
        uniforms: { ...uniforms, uBare: this.bare, uSeeA: inkShared.uSeeA, uSeeB: inkShared.uSeeB, uClear: inkShared.uClear },
        vertexShader: vertex,
        fragmentShader: fragment,
      }),
    );
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    parent.add(mesh);
  }

  private middles(source: Mesh): Vector3[] {
    const geometry = source.geometry as BufferGeometry;
    const position = geometry.getAttribute("position");
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    const found: Vector3[] = [];
    const corner = new Vector3();
    for (let i = 0; i < count; i += 3) {
      const at = new Vector3();
      for (let k = 0; k < 3; k++) at.add(corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k));
      found.push(source.localToWorld(at.divideScalar(3)));
    }
    return found;
  }

  /** `gone` is the share of his own memories the ronin has lost, 0..1. Petals take their time. */
  update(realDt: number, gone: number): void {
    const { bare } = this;
    bare.value += Math.sign(gone - bare.value) * Math.min(Math.abs(gone - bare.value), realDt * 0.09);
  }

  reset(gone: number): void {
    this.bare.value = gone;
  }

  /** How bare the trees are, for checks. */
  get bareness(): number {
    return this.bare.value;
  }
}
