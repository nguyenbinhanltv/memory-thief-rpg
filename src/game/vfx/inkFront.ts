import { Vector2 } from "three";

/** Where the last World memory burned, on the ground. The ink spreads from there. */
export const inkOrigin = { value: new Vector2(0, 0) };

/** How far the sky has turned. The ground has its own value: see WorldLayers. */
export const inkSky = { value: 0 };

/** The pond: the height of its water, and how much of its memory is left. */
export const inkPond = { value: new Vector2(0, 0) };

/** 0..1: the loss on screen is only being thought about, and how far that thought has breathed. */
export const inkDream = { value: new Vector2(0, 0) };

/**
 * How much of a point in the world has turned to paper: 0 or 1 almost everywhere, with a torn
 * edge between. The sky, the pond and the final grade share it, so they agree on one front.
 * Exactly 0 when `ink` is 0 and exactly 1 when it is 1. Needs NOISE_GLSL first.
 */
export const INK_FRONT_GLSL = /* glsl */ `
uniform vec2 uInkOrigin;
uniform float uInkSky;
uniform vec2 uInkDream;  // x: imagined, not burned. y: a clock that runs while the world stands still
// 0 on the island, 1 at the horizon and in the sky
float ink_far(vec3 w) {
  return smoothstep(30.0, 54.0, length(w));
}
float ink_front(vec3 w, float ink) {
  float far = ink_far(w);
  ink = mix(ink, uInkSky, far);
  // A loss that is only imagined will not lie still: the edge comes and goes like water on a beach.
  float lap = sin(uInkDream.y * 1.15 + ink_noise(w.xz * 0.35 + w.y * 0.3) * 5.0);
  // Only what lies flat breathes. Whoever stands at the edge would blink between ink and colour.
  float lies = mix(1.0 - smoothstep(0.12, 0.40, w.y), 1.0, far);
  ink += uInkDream.x * lap * lies * 0.075 * 4.0 * ink * (1.0 - ink);
  // On the ground: torn puddles that spread from where the memory burned.
  float patchy = clamp((ink_fbm(w.xz * 0.16 + w.y * 0.22) - 0.467) * 1.9 + 0.5, 0.0, 1.0);
  float torn = (ink_noise(w.xz * 1.3 + w.y * 1.7) - 0.5) * 0.10;
  float away = length(w.xz - uInkOrigin);
  float ground = 0.13 + 0.64 * patchy + 0.28 * away / (away + 11.0) + torn;
  // In the sky: one broad wash that rises from the horizon.
  float sky = 0.16 + max(w.y, 0.0) / 60.0 * 2.4 + (ink_fbm(w.xz * 0.045 + w.y * 0.06) - 0.467) * 0.55;
  float reach = clamp(mix(ground, sky, far), 0.0, 1.0);
  float soft = mix(0.06, 0.20, far);
  return smoothstep(reach - soft, reach + soft, ink * (1.04 + 2.0 * soft) - soft - 0.02);
}
`;

/**
 * How much of the water still shows the evening that has burned: 1 is all of it. The pond remembers for itself. As it
 * forgets, only pools are left along the stone, and then nothing. The pond and the final grade share it, so that both
 * have one edge. Needs NOISE_GLSL first.
 */
export const POND_KEEPS_GLSL = /* glsl */ `
uniform vec2 uInkPond;
float pond_keeps(vec3 w) {
  if (uInkPond.y <= 0.0) return 0.0;
  float off = max(length(w.xz) - 11.6, 0.0);
  float pools = ink_fbm(w.xz * 0.17 + 5.0) * 0.75 + ink_noise(w.xz * 1.1) * 0.08;
  float need = 0.04 + pools * 0.70 + 0.62 * smoothstep(2.0, 40.0, off);
  float soft = 0.03 + 0.12 * smoothstep(10.0, 34.0, off);
  // The mist over the far water has no memory, or its edge would be a line across the picture.
  return smoothstep(need - soft, need + soft, uInkPond.y * 1.06) * (1.0 - smoothstep(28.0, 40.0, off));
}
`;

/** World distance at which the sky joins the front. */
export const SKY_REACH = 60;
