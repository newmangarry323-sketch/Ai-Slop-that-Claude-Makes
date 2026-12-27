/** Small helpers. Everything here is pure: same input, same output, every time. */

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before `a`, 1 after `b`, a straight line in between. */
export const ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const smooth = (x: number, a = 0, b = 1) => {
  const t = ramp(x, a, b);
  return t * t * (3 - 2 * t);
};
export const fract = (x: number) => x - Math.floor(x);

export const outExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t)));
export const outCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const inCubic = (t: number) => Math.pow(clamp(t), 3);
export const inOut = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
/** Overshoots the target, then settles. */
export const outBack = (t: number, s = 1.9) => {
  const c = clamp(t) - 1;
  return 1 + (s + 1) * c * c * c + s * c * c;
};

/** 1 at the start of every hit, fading to 0 before the next one. */
export const pulse = (tick: number, speed = 5) => Math.exp(-fract(tick) * speed);

/**
 * The "velocity edit" look: time rushes forward on every hit, then almost
 * stops. `amount` 0 is constant speed, 1 is all rush.
 */
export const velocity = (tick: number, amount = 0.85) => {
  const x = fract(tick);
  return Math.floor(tick) + lerp(x, outExpo(x * 1.15), amount);
};

/** Repeatable random number in 0..1 for whole numbers a, b, c. */
export const rand = (a: number, b = 0, c = 0) => {
  let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
/** Repeatable random number in -1..1. */
export const srand = (a: number, b = 0, c = 0) => rand(a, b, c) * 2 - 1;

export type RGB = [number, number, number];

/** "#D77757" to linear light, optionally brighter than white so it glows. */
export const hex = (color: string, intensity = 1): RGB => {
  const n = parseInt(color.slice(1), 16);
  const channel = (v: number) => {
    const s = v / 255;
    return (s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)) * intensity;
  };
  return [channel(n >> 16), channel((n >> 8) & 255), channel(n & 255)];
};
export const mix3 = (a: RGB, b: RGB, t: number): RGB => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const mul3 = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

export const PALETTE = {
  ink: "#0A0706",
  orange: "#D77757", // rgb(215,119,87), the mascot's colour in Claude Code
  hot: "#FF4A14",
  amber: "#FFB27A",
  cream: "#F0EEE6",
  grey: "#8C857B",
} as const;
