import {
  Color,
  DoubleSide,
  Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from "three";
import type { CanvasTexture, Texture, WebGLRenderer } from "three";
import { Puppet } from "../anim/Puppet";
import type { Pose } from "../anim/clips";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import type { Assets } from "../world/Assets";
import { NOISE_GLSL } from "./inkErosionShader";

interface Figure {
  who: "master" | "ronin";
  at: [number, number, number];
  yaw: number;
  /** Below 1 the ronin is a child. */
  size: number;
  pose: Pose;
  hat?: boolean;
  /** The katana is in his hand. */
  sword?: true;
  /** Upside down, in the water. */
  mirror?: boolean;
}

interface Memory {
  figures: Figure[];
  /** Shrinks the group until the lantern and the title both have room. */
  fit?: number;
  lift?: number;
  /** The brush circle stays, as a moon. */
  moon?: true;
}

const STAND: Pose = {
  torso: [4, 0, 0], arm_upper_L: [-6, 0, 6], arm_lower_L: [-14, 0, 0], arm_upper_R: [-6, 0, -6], arm_lower_R: [-14, 0, 0],
  leg_upper_L: [0, 4, 2], leg_lower_L: [0, 0, 0], leg_upper_R: [0, -4, -2], leg_lower_R: [0, 0, 0], lift: 0,
};
const KNEEL: Pose = {
  ...STAND, torso: [22, 0, 0], head: [14, 0, 0], arm_upper_L: [-52, -18, 0], arm_lower_L: [-40, 0, 0], arm_upper_R: [-52, 18, 0], arm_lower_R: [-40, 0, 0],
  leg_upper_L: [-84, 6, 4], leg_lower_L: [150, 0, 0], leg_upper_R: [-84, -6, -4], leg_lower_R: [150, 0, 0], lift: -0.52,
};
const GAZE: Pose = { ...KNEEL, torso: [44, 0, 0], head: [28, 0, 0] };

/** What each memory shows. Stolen moves have no scene: they were never his to remember. */
const MEMORIES: Record<string, Memory> = {
  // He bends down to a child he has just found.
  "ten-su-phu": {
    figures: [
      {
        who: "master", at: [-0.42, 0, 0], yaw: 1.25, size: 1,
        pose: { torso: [30, 0, 0], head: [16, 0, 0], arm_upper_L: [-64, -10, 6], arm_lower_L: [-14, 0, 0], arm_upper_R: [-40, -10, -14], arm_lower_R: [-46, 0, 0], weapon_grip: [118, 0, 8] },
      },
      { who: "ronin", at: [0.62, 0, 0.05], yaw: -1.35, size: 0.52, pose: { ...KNEEL, torso: [2, 0, 0], head: [-26, 0, 0], arm_upper_L: [-20, 0, 6] } },
    ],
  },
  // He swears on the sword he has just been given: upright, never towards the giver.
  "loi-the": {
    fit: 0.84,
    figures: [
      { who: "master", at: [-0.55, 0, 0], yaw: 1.4, size: 1, pose: { torso: [8, 0, 0], head: [12, 0, 0], arm_upper_L: [-70, -6, 0], arm_lower_L: [-10, 0, 0] } },
      {
        who: "ronin", at: [0.6, 0, 0], yaw: -1.5, size: 0.68,
        pose: { ...KNEEL, arm_upper_L: [-86, -10, 0], arm_lower_L: [-20, 0, 0], arm_upper_R: [-86, 10, 0], arm_lower_R: [-20, 0, 0], weapon_grip: [0, 0, 0], head: [22, 0, 0] },
        sword: true,
      },
    ],
  },
  // Two backs, hand in hand, and one of them pointing at the lights.
  "den-long": {
    fit: 0.84,
    figures: [
      { who: "master", at: [0.12, 0, 0], yaw: 3.0, size: 1, pose: { torso: [2, 0, 0], arm_upper_L: [0, 0, 24], arm_lower_L: [-6, 0, 0] } },
      { who: "ronin", at: [-0.66, 0, 0.02], yaw: 3.05, size: 0.55, pose: { ...STAND, arm_upper_L: [0, 0, 140], arm_lower_L: [0, 0, 0], arm_upper_R: [0, 0, -100], arm_lower_R: [0, 0, 0], head: [-18, -26, 0] } },
    ],
  },
  // The day he left.
  "hoang-hon": {
    fit: 0.84,
    figures: [
      { who: "master", at: [-0.34, 0, 0], yaw: 3.05, size: 1, pose: { torso: [4, 0, 0], head: [-6, 0, 0] } },
      { who: "ronin", at: [0.5, 0, 0.1], yaw: 3.3, size: 0.78, hat: true, pose: { ...STAND, head: [-10, 0, 0] } },
    ],
  },
  "ho-soi-trang": {
    fit: 0.9,
    lift: 0.36,
    figures: [
      { who: "ronin", at: [0, 0.75, 0], yaw: 1.35, size: 0.8, pose: GAZE },
      { who: "ronin", at: [0, 0.75, 0], yaw: 1.35, size: 0.8, mirror: true, pose: GAZE },
    ],
  },
  "nguyet-luan": {
    moon: true,
    figures: [
      {
        who: "ronin", at: [0.15, 0.1, 0], yaw: 0.7, size: 0.78, hat: true, sword: true,
        pose: {
          hips: [0, -20, 0], torso: [0, -46, 0], head: [0, 40, 0], arm_upper_R: [-112, -64, -10], arm_lower_R: [-6, 0, 0], arm_upper_L: [20, 0, 34], arm_lower_L: [-40, 0, 0],
          leg_upper_L: [-38, 4, 2], leg_lower_L: [36, 0, 0], leg_upper_R: [30, -10, -4], leg_lower_R: [14, 0, 0], weapon_grip: [90, 0, 0], lift: -0.1,
        },
      },
    ],
  },
  // The first cut he ever learned.
  "nhat-thiem": {
    fit: 0.86,
    figures: [
      {
        who: "ronin", at: [0.3, 0, 0.2], yaw: 1.2, size: 0.62, sword: true,
        pose: { ...STAND, arm_upper_R: [-92, 10, 0], arm_lower_R: [-6, 0, 0], arm_upper_L: [-80, -20, 0], arm_lower_L: [-30, 0, 0], leg_upper_L: [-34, 0, 2], leg_lower_L: [34, 0, 0], leg_upper_R: [26, 0, 0], lift: -0.1 },
      },
      { who: "master", at: [-0.5, 0, -0.15], yaw: 1.2, size: 1, pose: { torso: [22, 0, 0], head: [10, 0, 0], arm_upper_L: [-60, -14, 0], arm_lower_L: [-20, 0, 0] } },
    ],
  },
};

const vertex = /* glsl */ `
attribute vec4 color;
varying vec3 vNormalView, vToEye, vLocal, vPigment;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vToEye = normalize(-mv.xyz);
  vLocal = position;
  vPigment = color.rgb;
  gl_Position = projectionMatrix * mv;
}
`;

const fragment = /* glsl */ `
varying vec3 vNormalView, vToEye, vLocal, vPigment;
${NOISE_GLSL}
const vec3 PAPER = vec3(0.871, 0.823, 0.737);
const vec3 INK = vec3(0.0194, 0.0232, 0.0222);
void main() {
  vec3 n = normalize(vNormalView) * (gl_FrontFacing ? 1.0 : -1.0);
  float facing = clamp(dot(n, normalize(vToEye)), 0.0, 1.0);
  float light = 0.5 + 0.5 * dot(n, normalize(vec3(0.5, 0.7, 0.6)));
  // Three washes, one over the other, with fibre in their borders. Whatever turns away becomes a line.
  float fibre = ink_fbm(vLocal.xy * 9.0 + vLocal.z * 5.0) - 0.47;
  float body = dot(vPigment, vec3(0.3, 0.6, 0.1));
  float tone = light * 0.72 + sqrt(body) * 0.60 + fibre * 0.55 - 0.40;
  float wash = 0.40 * smoothstep(0.18, 0.30, tone) + 0.34 * smoothstep(0.40, 0.54, tone) + 0.26 * smoothstep(0.66, 0.84, tone);
  float line = smoothstep(0.42, 0.20, facing);
  vec3 ink = mix(INK, PAPER * 0.97, wash);
  ink = mix(ink, INK, line * 0.9);
  // Cinnabar stays cinnabar, as everywhere on paper.
  float seal = smoothstep(0.10, 0.25, vPigment.r - max(vPigment.g, vPigment.b));
  // Asked by hue: skin in a shadow is as dark as the scarf, but never as red.
  ink = mix(ink, vec3(0.42, 0.055, 0.034), seal * (1.0 - line) * step(vPigment.g, vPigment.r * 0.4));
  gl_FragColor = vec4(ink, 1.0);
}
`;

const WIDTH = 480;
const HEIGHT = 720;
const FOV = 24;
/** Distance of the printed page behind the figures. */
const BACK = 14;

/** The burning card is a window: in front of the page stands the memory itself, drawn in ink from the game's own models. */
export class MemoryWindow {
  /** Hold the camera still for whoever asked for less motion. */
  calm = false;
  private readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, WIDTH / HEIGHT, 0.1, 30);
  private readonly stage = new Group();
  private readonly ink: ShaderMaterial;
  private readonly assets: Assets;

  constructor(assets: Assets, page: CanvasTexture, registry: DisposalRegistry) {
    this.assets = assets;
    this.target = registry.track(new WebGLRenderTarget(WIDTH, HEIGHT, { type: HalfFloatType, samples: 4 }));
    this.ink = registry.track(new ShaderMaterial({ name: "ink-memory", vertexShader: vertex, fragmentShader: fragment, side: DoubleSide }));
    const paper = new Mesh(registry.track(new PlaneGeometry(1, 1)), registry.track(new MeshBasicMaterial({ map: page, toneMapped: false })));
    const height = 2 * Math.tan((FOV * Math.PI) / 360) * BACK;
    paper.position.z = -BACK;
    paper.scale.set((height * WIDTH) / HEIGHT, height, 1);
    this.camera.add(paper);
    this.scene.background = new Color("#F0EADF");
    this.scene.add(this.camera, this.stage);
  }

  get texture(): Texture {
    return this.target.texture;
  }

  static has(id: string): boolean {
    return id in MEMORIES;
  }

  /** True when the printed circle belongs into this memory. */
  static moon(id: string): boolean {
    return MEMORIES[id]?.moon === true;
  }

  /** Put the figures of a memory on the stage. */
  show(id: string): void {
    this.stage.clear();
    const { figures, fit = 1, lift = 0 } = MEMORIES[id]!;
    this.stage.scale.setScalar(fit);
    this.stage.position.y = lift;
    for (const { who, at, yaw, size, pose, hat = false, sword = false, mirror = false } of figures) {
      // Clones share geometry with the living characters. There is nothing to free afterwards.
      const root = this.assets.clone(who === "master" ? "npc_master" : "ronin");
      if (sword) root.getObjectByName("weapon_grip")!.add(this.assets.clone("blades", "blade_katana"));
      new Puppet(root, who === "master" ? "mentor" : "ronin", 0).settle({ speed: 0, forward: 1, left: 0, clip: null, phase: 0, held: null, stance: pose });
      root.position.set(...at);
      root.rotation.y = yaw;
      root.scale.set(size, mirror ? -size : size, size);
      root.traverse((node) => {
        if (node instanceof Mesh) node.material = this.ink;
      });
      const straw = root.getObjectByName("hat");
      if (straw) straw.visible = hat;
      this.stage.add(root);
    }
  }

  /** `t` 0..1 through the burn: the eye drifts past the edge of the card, so it reads as a window and not a print. */
  render(renderer: WebGLRenderer, t: number): void {
    this.camera.position.set(0.12 + (this.calm ? 0 : -0.37 + 0.7 * t), 1.3, 8.6);
    this.camera.lookAt(0.12, 0.34, 0);
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
  }
}
