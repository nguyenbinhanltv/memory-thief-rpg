import { Color, DataTexture, DoubleSide, LinearFilter, MeshBasicMaterial, MeshToonMaterial, RedFormat, Vector3 } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import { NOISE_GLSL } from "./inkErosionShader";

/** Uniforms every ink surface reads. Owned by WorldMemoryPass and the clock. */
export const inkShared = {
  uTime: { value: 0 },
  uInk: { value: 0 },
  uRim: { value: new Color("#8fa6d8") },
  /** The two points the camera must always see: the ronin and the current opponent. */
  uSeeA: { value: new Vector3() },
  uSeeB: { value: new Vector3() },
};

/** Scenery that stands between the camera and those points is brushed away. */
const CUTAWAY_GLSL = /* glsl */ `
uniform vec3 uSeeA, uSeeB;
float ink_blocks(vec3 at, vec3 goal) {
  vec3 ray = goal - cameraPosition;
  float reach = length(ray);
  ray /= reach;
  vec3 q = at - cameraPosition;
  float along = dot(q, ray);
  float off = length(q - ray * along);
  return step(along, reach - 1.1) * step(off, 0.95 + 0.7 * ink_noise(at.xy * 3.1 + at.z * 2.3));
}
`;
const CUTAWAY_TEST = "if (vInkWorld.y > 0.12 && max(ink_blocks(vInkWorld, uSeeA), ink_blocks(vInkWorld, uSeeB)) > 0.5) discard;";

export interface InkUniforms {
  uErode: { value: number };
  uFlash: { value: number };
  uFlashColor: { value: Color };
}

export type InkMaterial = MeshToonMaterial & { ink: InkUniforms };

/** Soft three-tone wash: shadow, body, light, with bleeding borders instead of hard cel steps. */
function washRamp(): DataTexture {
  const n = 64;
  const data = new Uint8Array(n);
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    data[i] = Math.round(255 * (0.1 + 0.34 * smooth(0.42, 0.56, x) + 0.4 * smooth(0.66, 0.82, x) + 0.16 * x));
  }
  const texture = new DataTexture(data, n, 1, RedFormat);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export type Surface = "ink" | "steel" | "foliage" | "scenery";

/** Creates the shared painterly surface materials. One program per surface kind. */
export class InkMaterials {
  private readonly ramp: DataTexture;
  private readonly registry: DisposalRegistry;

  constructor(registry: DisposalRegistry) {
    this.registry = registry;
    this.ramp = registry.track(washRamp());
  }

  surface(kind: Surface): InkMaterial {
    const uniforms: InkUniforms = {
      uErode: { value: 0 },
      uFlash: { value: 0 },
      uFlashColor: { value: new Color("#ffffff") },
    };
    const material = new MeshToonMaterial({
      vertexColors: true,
      gradientMap: this.ramp,
      side: DoubleSide,
    }) as InkMaterial;
    material.ink = uniforms;
    material.defines = { ...material.defines, [`INK_${kind.toUpperCase()}`]: "" };
    material.customProgramCacheKey = () => `ink-${kind}`;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, inkShared);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec3 vInkWorld;\nvarying vec3 vInkLocal;")
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          #ifdef INK_FOLIAGE
            float sway = smoothstep(0.5, 6.0, position.y);
            transformed.x += sin(uTime * 1.1 + position.x * 0.6 + position.y * 0.4) * 0.07 * sway;
            transformed.z += cos(uTime * 0.9 + position.z * 0.7) * 0.05 * sway;
          #endif`,
        )
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvInkLocal = position;\nvInkWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
          uniform float uErode, uFlash, uInk, uTime;
          uniform vec3 uFlashColor, uRim;
          varying vec3 vInkWorld;
          varying vec3 vInkLocal;
          ${NOISE_GLSL}
          ${CUTAWAY_GLSL}`,
        )
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          #if defined(INK_SCENERY) || defined(INK_FOLIAGE)
            ${CUTAWAY_TEST}
          #endif
          float inkEmber = 0.0;
          if (uErode > 0.0) {
            float eaten = ink_fbm(vInkLocal.xy * 7.0 + vInkLocal.z * 5.0);
            float line = uErode * 1.05;
            if (eaten < line - 0.04) discard;
            inkEmber = smoothstep(line + 0.032, line - 0.01, eaten);
            // Embers breathe, and the cloth ahead of them is already charcoal.
            inkEmber *= 0.62 + 0.55 * ink_noise(vInkLocal.xy * 19.0 + vec2(vInkLocal.z * 13.0, uTime * 5.0));
            float inkChar = smoothstep(line + 0.20, line + 0.045, eaten) * smoothstep(0.0, 0.08, uErode);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.012), inkChar * 0.9);
          }
          // Pigment pooling: broad wash plus fibre.
          vec2 washUv = vInkWorld.xz * 0.55 + vInkWorld.y * vec2(0.31, 0.47);
          float wash = ink_fbm(washUv) * 0.7 + ink_noise(vInkWorld.xy * 9.0 + vInkWorld.z * 7.0) * 0.3;
          diffuseColor.rgb *= 0.74 + 0.52 * wash;`,
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `
          vec3 inkView = normalize(vViewPosition);
          float facing = clamp(dot(normal, inkView), 0.0, 1.0);
          float rimBand = smoothstep(0.62, 0.92, 1.0 - facing);
          float upward = 0.35 + 0.65 * smoothstep(-0.2, 0.9, normal.y);
          #ifndef INK_FOLIAGE
            outgoingLight += uRim * rimBand * upward * 0.34 * (1.0 - 0.8 * uInk) * (0.25 + diffuseColor.g);
          #endif
          #ifdef INK_STEEL
            vec3 bounce = reflect(-inkView, normal);
            float sky = smoothstep(-0.15, 0.55, bounce.y) * 0.55 + smoothstep(0.72, 0.95, bounce.y) * 1.3;
            outgoingLight = outgoingLight * 0.45 + diffuseColor.rgb * (0.10 + sky * mix(vec3(0.72, 0.80, 1.05), vec3(0.9), uInk));
          #endif
          // The flash wraps the silhouette and leaves the middle readable.
          outgoingLight = mix(outgoingLight, uFlashColor, uFlash * (0.16 + 0.84 * smoothstep(0.25, 0.85, 1.0 - facing)));
          outgoingLight += vec3(2.3, 0.50, 0.09) * inkEmber * (1.0 - 0.6 * uInk);
          #include <opaque_fragment>`,
        );
    };
    return this.registry.track(material);
  }

  /** Unlit HDR colour: lantern cores, eyes, the boss's second mouth. */
  glow(color: string, power: number, scenery = false): MeshBasicMaterial {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), toneMapped: false });
    if (scenery) {
      material.customProgramCacheKey = () => "ink-glow-scenery";
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { uSeeA: inkShared.uSeeA, uSeeB: inkShared.uSeeB });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vInkWorld;")
          .replace("#include <project_vertex>", "#include <project_vertex>\nvInkWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\nvarying vec3 vInkWorld;\n${NOISE_GLSL}\n${CUTAWAY_GLSL}`)
          .replace("#include <color_fragment>", `#include <color_fragment>\n${CUTAWAY_TEST}`);
      };
    }
    return this.registry.track(material);
  }
}
