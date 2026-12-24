import { Color, DataTexture, DoubleSide, LinearFilter, MeshBasicMaterial, MeshDepthMaterial, MeshToonMaterial, RedFormat, Vector3 } from "three";
import type { DisposalRegistry } from "../engine/DisposalRegistry";
import { erosionShared, NOISE_GLSL } from "./inkErosionShader";

/** Uniforms every ink surface reads. Owned by WorldMemoryPass and the clock. */
export const inkShared = {
  uTime: { value: 0 },
  uInk: { value: 0 },
  uRim: { value: new Color("#8fa6d8") },
  /** Height in pixels of the target being drawn: point sizes depend on it, and the pond has its own. */
  uPixelHeight: { value: 800 },
  /** The two points the camera must always see: the ronin and the current opponent. */
  uSeeA: erosionShared.uSeeA,
  uSeeB: { value: new Vector3() },
  /** Metres in front of the lens in which no scenery is drawn: the staged pictures stand where the lanterns do. */
  uClear: { value: 0 },
};

/** Scenery that stands between the camera and those points is brushed away. */
export const CUTAWAY_GLSL = /* glsl */ `
uniform vec3 uSeeA, uSeeB;
uniform float uClear;
float ink_blocks(vec3 at, vec3 goal) {
  vec3 ray = goal - cameraPosition;
  float reach = length(ray);
  ray /= reach;
  vec3 q = at - cameraPosition;
  float along = dot(q, ray);
  float off = length(q - ray * along);
  return step(along, reach - 1.1) * step(off, 0.95 + 0.7 * ink_noise(at.xy * 3.1 + at.z * 2.3));
}
bool ink_front_of_stage(vec3 at) {
  return uClear > 0.0 && at.y > 0.06 && dot(cameraPosition - at, vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)) < uClear;
}
`;
const CUTAWAY_TEST = "if (ink_front_of_stage(vInkWorld)) discard;\nif (vInkWorld.y > 0.12 && (max(ink_blocks(vInkWorld, uSeeA), ink_blocks(vInkWorld, uSeeB)) > 0.5 || distance(vInkWorld, cameraPosition) < 1.6 + 0.6 * ink_noise(vInkWorld.xy * 3.1))) discard;";

/** How far the halved boss is burned away while he still stands, and where the seams run once he is whole again. */
export const SCAR = 0.12;

export interface InkUniforms {
  uErode: { value: number };
  /** 0..1: a robe that hung in the air lies on the stone, because the man in it kneels. */
  uFold: { value: number };
  /** How many of the names in his ring have burned, counted from the left. */
  uBurnt: { value: number };
  /** 0..1: burned places that have closed again, with gold in the seams. */
  uMend: { value: number };
  uFlash: { value: number };
  uFlashColor: { value: Color };
  /** Radius of the hole a theft has left, in metres, its middle, and the way it goes through the body. */
  uTorn: { value: number };
  uTornAt: { value: Vector3 };
  uTornDir: { value: Vector3 };
}

export type InkMaterial = MeshToonMaterial & { ink: InkUniforms; /** Shadow pass that dissolves with the body. */ shadow?: MeshDepthMaterial };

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

export type Surface = "ink" | "steel" | "cloth" | "foliage" | "scenery";

/** Which part of a surface is already gone. Shared by the picture and its shadow. */
const ERODE_GLSL = /* glsl */ `
uniform float uErode, uBurnt;
float ink_line(float e) { return mix(0.17, 0.86, e); }
float ink_eaten(vec3 at) { return ink_fbm(at.xy * 7.0 + at.z * 5.0); }
float ink_gone(vec3 at) {
  if (uBurnt <= 0.0) return uErode;
  // Eleven tablets, 25 degrees apart. The bronze they hang on lies further in and does not burn.
  float tablet = floor((atan(at.x, at.y) + 2.182) / 0.4363 + 0.5);
  return max(uErode, step(0.715, length(at.xy)) * clamp(uBurnt - tablet, 0.0, 1.0));
}
`;
/** The boss has no legs. When he kneels, the robe itself goes down: flat, wide, and wider behind him. */
const FOLD_GLSL = /* glsl */ `
#ifdef INK_INK
uniform float uFold;
vec3 ink_spread(float y) {
  float down = pow(clamp(-y / 1.4, 0.0, 1.0), 0.8);
  return vec3(1.0 + 0.45 * down, 0.42, 1.0 + 0.65 * down);
}
vec3 ink_fold(vec3 at) {
  vec3 to = at * ink_spread(at.y);
  to.z += step(0.0, at.z) * 0.25 * pow(clamp(-at.y / 1.4, 0.0, 1.0), 0.8);
  return mix(at, to, uFold);
}
#endif
`;
const FOLD_AT = "#ifdef INK_INK\nif (uFold > 0.0) transformed = ink_fold(transformed);\n#endif";
const LOCAL_GLSL = "#include <project_vertex>\n#ifdef INK_CLOTH\nvInkLocal = aRest;\n#else\nvInkLocal = position;\n#endif";
const LOCAL_HEAD = "varying vec3 vInkLocal;\n#ifdef INK_CLOTH\nattribute vec3 aRest;\n#endif";

/** Creates the shared painterly surface materials. One program per surface kind. */
export class InkMaterials {
  private readonly ramp: DataTexture;
  private readonly registry: DisposalRegistry;

  constructor(registry: DisposalRegistry) {
    this.registry = registry;
    this.ramp = registry.track(washRamp());
  }

  /** `body` shares what happens to all of him. A hole, a fold and burned names belong to one part. */
  surface(kind: Surface, body?: InkUniforms): InkMaterial {
    const uniforms: InkUniforms = {
      uErode: { value: 0 },
      uFold: { value: 0 },
      uBurnt: { value: 0 },
      uMend: { value: 0 },
      uFlash: { value: 0 },
      uFlashColor: { value: new Color("#ffffff") },
      uTorn: { value: 0 },
      uTornAt: { value: new Vector3() },
      uTornDir: { value: new Vector3(0, 0, 1) },
      ...(body && { uErode: body.uErode, uMend: body.uMend, uFlash: body.uFlash, uFlashColor: body.uFlashColor }),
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
        .replace("#include <common>", `#include <common>\nuniform float uTime;\nvarying vec3 vInkWorld;\n${LOCAL_HEAD}\n${FOLD_GLSL}`)
        .replace(
          "#include <beginnormal_vertex>",
          "#include <beginnormal_vertex>\n#ifdef INK_INK\nif (uFold > 0.0) objectNormal = normalize(mix(objectNormal, objectNormal / ink_spread(position.y), uFold));\n#endif",
        )
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          ${FOLD_AT}
          #ifdef INK_FOLIAGE
            float sway = smoothstep(0.5, 6.0, position.y);
            transformed.x += sin(uTime * 1.1 + position.x * 0.6 + position.y * 0.4) * 0.07 * sway;
            transformed.z += cos(uTime * 0.9 + position.z * 0.7) * 0.05 * sway;
          #endif`,
        )
        .replace(
          "#include <project_vertex>",
          `${LOCAL_GLSL}\nvInkWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
          uniform float uMend, uFlash, uInk, uTime, uTorn;
          uniform vec3 uFlashColor, uRim, uTornAt, uTornDir;
          varying vec3 vInkWorld;
          varying vec3 vInkLocal;
          ${NOISE_GLSL}
          ${ERODE_GLSL}
          ${CUTAWAY_GLSL}`,
        )
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          #if defined(INK_SCENERY) || defined(INK_FOLIAGE)
            ${CUTAWAY_TEST}
          #endif
          float inkEmber = 0.0;
          float inkGone = ink_gone(vInkLocal);
          if (inkGone > 0.0) {
            float eaten = ink_eaten(vInkLocal);
            float line = ink_line(inkGone);
            if (inkGone >= 1.0 || eaten < line - 0.04) discard;
            inkEmber = smoothstep(line + 0.032, line - 0.01, eaten);
            // Embers breathe, and the cloth ahead of them is already charcoal.
            inkEmber *= 0.62 + 0.55 * ink_noise(vInkLocal.xy * 19.0 + vec2(vInkLocal.z * 13.0, uTime * 5.0));
            float inkChar = smoothstep(line + 0.20, line + 0.045, eaten) * smoothstep(0.0, 0.08, inkGone);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.012), inkChar * 0.9);
          }
          float inkSeam = 0.0;
          #if !defined(INK_SCENERY) && !defined(INK_FOLIAGE)
          if (uMend > 0.0) {
            // What had burned away has closed again. Like a mended bowl: the break stays, and it is the brightest part.
            float scar = ink_eaten(vInkLocal) - ink_line(${SCAR.toFixed(2)});
            float vein = ink_noise(vInkLocal.xy * 31.0 + vInkLocal.z * 17.0);
            inkSeam = uMend * smoothstep(0.020 + 0.012 * vein, 0.004, abs(scar));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.36, 0.09), inkSeam);
          }
          if (uTorn > 0.0) {
            // Somebody took a memory out of here. The hole goes right through, and its edge never stops smouldering.
            vec3 to = vInkWorld - uTornAt;
            float through = dot(to, uTornDir);
            float reach = length(to - uTornDir * through) + (ink_noise(vInkLocal.xy * 23.0 + vInkLocal.z * 11.0) - 0.5) * 0.075;
            if (abs(through) < 0.30 + uTorn) {
              if (reach < uTorn) discard;
              float edge = smoothstep(uTorn + 0.030, uTorn + 0.004, reach);
              inkEmber = max(inkEmber, edge * (0.55 + 0.6 * ink_noise(vInkLocal.xy * 17.0 + vec2(0.0, uTime * 3.0))));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.012), 0.9 * smoothstep(uTorn + 0.11, uTorn + 0.025, reach));
            }
            // Whatever shows through it of the inside is burned black.
            if (!gl_FrontFacing) diffuseColor.rgb *= mix(0.06, 1.0, smoothstep(uTorn, uTorn + 0.25, reach));
          }
          #endif
          // Pigment pooling: broad wash plus fibre.
          #if defined(INK_SCENERY) || defined(INK_FOLIAGE)
            vec3 pigment = vInkWorld;
            float wide = 0.55;
          #else
            // Painted on the body, so it does not slide when somebody moves.
            vec3 pigment = vInkLocal;
            float wide = 2.4;
          #endif
          vec2 washUv = pigment.xz * wide + pigment.y * vec2(0.31, 0.47) * wide / 0.55;
          float wash = ink_fbm(washUv) * 0.7 + ink_noise(pigment.xy * 9.0 + pigment.z * 7.0) * 0.3;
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
            outgoingLight += uRim * rimBand * upward * 0.34 * (1.0 + 2.0 * uFlash) * (1.0 - 0.8 * uInk) * (0.25 + diffuseColor.g);
          #endif
          #ifdef INK_STEEL
            vec3 bounce = reflect(-inkView, normal);
            float sky = smoothstep(-0.15, 0.55, bounce.y) * 0.55 + smoothstep(0.72, 0.95, bounce.y) * 1.3;
            outgoingLight = outgoingLight * 0.45 + diffuseColor.rgb * (0.10 + sky * mix(vec3(0.72, 0.80, 1.05), vec3(0.9), uInk));
          #endif
          // The flash is a hot contour. The lacquer and lacing inside it stay as dark as they were.
          float grazing = 1.0 - facing;
          float hot = smoothstep(0.50, 0.92, grazing);
          outgoingLight = mix(outgoingLight, uFlashColor, uFlash * 0.9 * hot * hot);
          outgoingLight += uFlashColor * uFlash * smoothstep(0.72, 0.96, grazing) * 1.4;
          outgoingLight += vec3(2.3, 0.50, 0.09) * inkEmber * (1.0 - 0.6 * uInk);
          outgoingLight += vec3(1.25, 0.62, 0.16) * inkSeam * (0.75 + 0.25 * sin(uTime * 1.7 + vInkLocal.y * 5.0));
          #include <opaque_fragment>`,
        );
    };
    if (kind === "ink" || kind === "steel" || kind === "cloth") material.shadow = this.shadow(kind, uniforms);
    return this.registry.track(material);
  }

  /** A shadow that is torn wherever the body is torn, and lies down with it. */
  private shadow(kind: Surface, { uErode, uBurnt, uFold }: InkUniforms): MeshDepthMaterial {
    const material = new MeshDepthMaterial();
    material.defines = { ...material.defines, [`INK_${kind.toUpperCase()}`]: "" };
    material.customProgramCacheKey = () => `ink-shadow-${kind}`;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uErode, uBurnt, uFold });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${LOCAL_HEAD}\n${FOLD_GLSL}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${FOLD_AT}`)
        .replace("#include <project_vertex>", LOCAL_GLSL);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vInkLocal;\n${NOISE_GLSL}\n${ERODE_GLSL}`)
        .replace(
          "#include <alphatest_fragment>",
          "#include <alphatest_fragment>\nfloat inkGone = ink_gone(vInkLocal);\nif (inkGone > 0.0 && (inkGone >= 1.0 || ink_eaten(vInkLocal) < ink_line(inkGone) - 0.04)) discard;",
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
        Object.assign(shader.uniforms, { uSeeA: inkShared.uSeeA, uSeeB: inkShared.uSeeB, uClear: inkShared.uClear });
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
