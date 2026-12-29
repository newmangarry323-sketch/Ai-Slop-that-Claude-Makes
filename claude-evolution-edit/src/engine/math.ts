/** Small maths helpers. Every animation in the edit is a pure function of the beat. */
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Where is x between a and b? 0 at a, 1 at b, clamped. */
export const span = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const fract = (x: number) => x - Math.floor(x);
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const inExpo = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, 10 * t - 10));
export const inCubic = (t: number) => t * t * t;
export const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const outBack = (t: number, s = 1.9) =>
  t <= 0 ? 0 : t >= 1 ? 1 : 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);

/**
 * The house easing. `t` is beats since the hit. Arrives in about a quarter of a
 * beat (5 frames), overshoots a little, then settles. Snappy, like a good edit.
 */
export const hit = (t: number, speed = 13, wobble = 10) =>
  t <= 0 ? 0 : 1 - Math.exp(-speed * t) * Math.cos(wobble * t);

/** Exponential decay after each whole beat: 1 on the beat, near 0 before the next. */
export const pulse = (b: number, decay = 6) => Math.exp(-decay * fract(b));
/** Same, but only once, starting at beat `at`. */
export const after = (b: number, at: number, decay = 6) => (b < at ? 0 : Math.exp(-decay * (b - at)));

/** Counts beats, but each step lands with the house easing: 0..1 on beat 0, 1..2 on beat 1... */
export const snap = (b: number, speed = 11, wobble = 8) => (b < 0 ? 0 : Math.floor(b) + hit(fract(b), speed, wobble));

/** Move through keyframes [beat, value]; each change starts exactly on its beat. */
export const track = (b: number, keys: ReadonlyArray<readonly [number, number]>, speed = 13, wobble = 10) => {
  let v = keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (b < keys[i][0]) break;
    v = lerp(v, keys[i][1], hit(b - keys[i][0], speed, wobble));
  }
  return v;
};

/** Repeatable "random": same input, same output, on every machine. */
export const hash = (n: number) => {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

/** Smooth 1D noise in -1..1. */
export const noise = (x: number, seed = 0) => {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash(i + seed * 7919) * 2 - 1;
  const b = hash(i + 1 + seed * 7919) * 2 - 1;
  return lerp(a, b, smooth(f));
};
