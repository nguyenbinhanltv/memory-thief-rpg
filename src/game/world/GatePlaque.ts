import { BoxGeometry, CanvasTexture, Float32BufferAttribute, LinearMipmapLinearFilter, Mesh, ShaderMaterial, SRGBColorSpace } from "three";
import type { Object3D } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import { NOISE_GLSL } from "../vfx/inkErosionShader";
import { inkShared } from "../vfx/inkMaterial";
import { letterGone, PLAQUE } from "../narrative/plaque";

const WIDE = 3.5;
const HIGH = 0.92;
const CANVAS_W = 1024;
const CANVAS_H = 270;
/** Seconds in which a letter burns, and in which it is written again. */
const BURNS = 2.4;
const RETURNS = 1.1;
/** How far a letter is eaten that would go with the memory the player is looking at. */
const SMOULDERS = 0.42;

const vertex = /* glsl */ `
varying vec2 vAt;
varying vec3 vFace;
varying vec3 vNormalW;
void main() {
  vAt = position.xy;
  vFace = normal;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragment = /* glsl */ `
#define LETTERS ${PLAQUE.length}
uniform sampler2D uWords;
uniform float uGone[LETTERS];
uniform float uEdge[LETTERS];
uniform float uTime, uInk;
varying vec2 vAt;
varying vec3 vFace;
varying vec3 vNormalW;
${NOISE_GLSL}
void main() {
  vec2 size = vec2(${WIDE.toFixed(2)}, ${HIGH.toFixed(2)});
  vec2 uv = vAt / size + 0.5;
  float light = 0.42 + 0.58 * max(0.0, dot(vNormalW, normalize(vec3(-0.45, 0.55, 0.70))));
  // Black lacquer, worn along the edges, with a line of gold inside the frame.
  float worn = ink_fbm(vAt * vec2(3.0, 9.0));
  vec3 lacquer = mix(vec3(0.020, 0.016, 0.022), vec3(0.075, 0.040, 0.034), smoothstep(0.45, 0.80, worn));
  vec3 gold = mix(vec3(0.42, 0.24, 0.075), vec3(0.98, 0.68, 0.30), smoothstep(0.30, 0.66, ink_fbm(vAt * 13.0 + 4.0)));
  vec3 color = lacquer;
  vec3 fire = vec3(0.0);
  if (vFace.z > 0.5) {
    vec2 rim = size * 0.5 - abs(vAt);
    float frame = min(rim.x, rim.y);
    color = mix(color, gold * 0.62, smoothstep(0.034, 0.044, frame) * smoothstep(0.072, 0.062, frame) * smoothstep(0.30, 0.42, worn + 0.10));
    float ink = texture2D(uWords, uv).r;
    float gone = 0.0, which = 0.0;
    for (int i = 0; i < LETTERS; i++) if (uv.x > uEdge[i]) { gone = uGone[i]; which = float(i); }
    // Gold leaf comes off the way everything here is forgotten: in torn patches, with a live edge while it burns.
    float eaten = ink_fbm(vAt * 11.0 + which * 3.7);
    float line = mix(0.12, 0.90, gone);
    float left = gone <= 0.0 ? 1.0 : 1.0 - step(0.999, gone);
    left *= gone <= 0.0 ? 1.0 : smoothstep(line - 0.012, line + 0.012, eaten);
    float live = smoothstep(line + 0.075, line + 0.004, eaten) * left * step(0.001, gone) * step(gone, 0.998);
    // Where a letter was, the lacquer is scorched: it can be made out by whoever knows it.
    color = mix(color, lacquer * 0.35 + vec3(0.030, 0.026, 0.024), ink * (1.0 - left) * 0.75);
    color = mix(color, gold, ink * left);
    fire = vec3(2.4, 0.62, 0.12) * ink * live * (0.7 + 0.5 * ink_noise(vAt * 26.0 + vec2(0.0, uTime * 4.0))) * (1.0 - 0.6 * uInk);
  }
  gl_FragColor = vec4(color * light + fire, 1.0);
}
`;

/**
 * The board over the gate carries the name of the mountain, and it has as many letters as the ronin has things to
 * lose, and one. Nobody has a health bar here. This is the closest there is to one.
 */
export class GatePlaque {
  private readonly gone = new Float32Array(PLAQUE.length);
  private readonly material: ShaderMaterial;

  constructor(parent: Object3D, registry: DisposalRegistry) {
    const { texture, edges } = this.write();
    registry.track(texture);
    this.material = registry.track(
      new ShaderMaterial({
        name: "ink-plaque",
        uniforms: { uWords: { value: texture }, uGone: { value: this.gone }, uEdge: { value: edges }, uTime: inkShared.uTime, uInk: inkShared.uInk },
        vertexShader: vertex,
        fragmentShader: fragment,
      }),
    );
    const geometry = registry.track(new BoxGeometry(WIDE, HIGH, 0.1));
    geometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 3).fill(1), 3));
    const board = new Mesh(geometry, this.material);
    // Boards over gates lean towards whoever comes in.
    board.position.set(0, 4.09, -13.16);
    board.rotation.x = 0.13;
    board.castShadow = true;
    parent.add(board);
  }

  /** The name in the display face, and where each letter begins, 0..1. */
  private write(): { texture: CanvasTexture; edges: number[] } {
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#000";
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);
    c.fillStyle = "#fff";
    c.font = '700 172px "Phudu", serif';
    c.textBaseline = "middle";
    const space = 46;
    const gap = 12;
    const widths = PLAQUE.map(({ letter }) => c.measureText(letter).width);
    const total = widths.reduce((sum, w) => sum + w + gap, 0) - gap + space;
    const fit = Math.min(1, (CANVAS_W - 120) / total);
    let x = (CANVAS_W - total * fit) / 2;
    c.setTransform(fit, 0, 0, 1, 0, 0);
    const edges = PLAQUE.map(({ letter, word }, i) => {
      if (i > 0 && PLAQUE[i - 1]!.word !== word) x += space * fit;
      const from = x;
      c.fillText(letter, x / fit, CANVAS_H * 0.54);
      x += (widths[i]! + gap) * fit;
      return (from - (gap / 2) * fit) / CANVAS_W;
    });
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    return { texture, edges };
  }

  /** `lost` own memories are gone, and `thought` of them only in the mind of whoever is choosing. */
  update(realDt: number, lost: number, thought = lost): void {
    for (let i = 0; i < this.gone.length; i++) {
      const want = letterGone(i, lost) ? 1 : letterGone(i, thought) ? SMOULDERS : 0;
      const now = this.gone[i]!;
      if (now === want) continue;
      const step = realDt / (want > now ? BURNS : RETURNS);
      this.gone[i] = want > now ? Math.min(want, now + step) : Math.max(want, now - step);
    }
  }

  /** A new run: the board says what is known now. */
  reset(lost: number): void {
    for (let i = 0; i < this.gone.length; i++) this.gone[i] = letterGone(i, lost) ? 1 : 0;
  }

  /** How far the letter that is only in danger is eaten, for checks. */
  get smoulder(): number {
    return Math.max(0, ...[...this.gone].filter((k) => k < 1));
  }

  /** The letters that can still be read, for checks. */
  get reads(): string {
    return PLAQUE.map(({ letter }, i) => (this.gone[i]! < 0.5 ? letter : "")).join("");
  }
}
