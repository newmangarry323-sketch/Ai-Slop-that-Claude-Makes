import { clawd, type Pose } from "../clawd";
import { fract, hex, lerp, mul3, outExpo, PALETTE, pulse, ramp, srand, type RGB } from "../engine/math";
import type { Stage, V3 } from "../engine/stage";

export const CREAM = hex(PALETTE.cream);
export const INK = hex(PALETTE.ink);
export const ORANGE = hex(PALETTE.orange);
export const EYE_LIGHT: RGB = [1, 0.84, 0.6];

/** The jolt on every drum hit: a push in, a shake and a tilt that die away. */
export const beat = (tick: number, power = 1) => {
  const x = fract(tick);
  const id = Math.floor(tick);
  const d = Math.exp(-x * 7) * power;
  const wobble = Math.cos(x * Math.PI * 2 * 2.3);
  const shake: [number, number] = [
    srand(id, 1) * 0.02 * d * wobble,
    (srand(id, 2) * 0.5 - 0.8) * 0.018 * d * wobble,
  ];
  return {
    d,
    id,
    x,
    shake,
    roll: srand(id, 3) * 0.034 * d * wobble,
    zoom: 1 + 0.075 * d,
  };
};

/** Shakes flat words together with the 3D picture behind them. */
export const shakeWords = (s: Stage, b: ReturnType<typeof beat>, k = 1) =>
  s.shakeOverlay(b.shake[0] * 1920 * k, b.shake[1] * 1920 * k, b.roll * k, 1 + (b.zoom - 1) * k);

/** Blackletter title, slammed in, with an outline and a blocky shadow so it reads on fire. */
export const title = (
  s: Stage,
  text: string,
  y: number,
  k: number,
  o: { color?: RGB; alpha?: number } = {},
) => {
  const size =
    Math.min(470, (950 / s.words.measure(text, "gothic", 100)) * 100) * lerp(1.65, 1, outExpo(k * 2.3));
  const alpha = Math.min(1, k * 9 + 0.3) * (o.alpha ?? 1);
  const look = { voice: "gothic", size, glitch: 0.12 * Math.exp(-k * 9), seed: Math.floor(k * 14) } as const;
  // One font pixel is 1/43 of the size: an outline two pixels wide, then a shadow.
  const px = size / 43;
  const dark = { ...look, color: [0.006, 0.003, 0.002] as RGB, alpha };
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) if (Math.abs(i) + Math.abs(j) < 4) s.word(text, i * px, y + j * px, dark);
  for (let i = 3; i < 6; i++) s.word(text, i * px, y - i * px, dark);
  s.word(text, 0, y, { ...look, color: mul3(o.color ?? CREAM, 1.05 + 0.5 * pulse(k, 6)), alpha });
};

/** White-out on a hit: full for a frame, gone a moment later. */
export const flash = (s: Stage, k: number, amount = 1, length = 0.22) => {
  s.post.flashAmount = Math.max(s.post.flashAmount, amount * Math.pow(1 - ramp(k, 0, length), 2));
};

/** Big light behind, wet floor in front. The mascot is a shadow with eyes. */
export const hall = (
  s: Stage,
  o: {
    spin?: number;
    power?: number;
    burst?: number;
    y?: number;
    z?: number;
    rays?: number;
    tiles?: number;
  } = {},
) => {
  const t = s.tick;
  const p = (o.power ?? 1) * (0.72 + 0.5 * pulse(t, 5));
  const at: V3 = [0, o.y ?? 15, o.z ?? -70];
  s.backdrop({
    inner: mul3([0.2, 0.026, 0.005], p),
    outer: [0.005, 0.0025, 0.0025],
    at: s.project(at),
    size: 0.36,
    smoke: 0.75,
    time: t,
  });
  s.light({
    key: { from: [-0.3, 0.5, 0.9], color: [0.022, 0.015, 0.013] },
    rimA: { from: [-0.75, 0.6, -0.5], color: mul3([4.6, 1.15, 0.28], p) },
    rimB: { from: [0.8, 0.65, -0.45], color: mul3([4.6, 1.0, 0.22], p) },
    sky: [0.012, 0.006, 0.005],
    ground: [0.022, 0.006, 0.003],
    fog: [0.02, 0.0045, 0.002],
    fogDensity: 0.0042,
  });
  const size = (o.burst ?? 30) * (1 + 0.07 * pulse(t, 6));
  s.burst({
    at,
    size,
    spin: o.spin ?? (Math.floor(t) + outExpo(fract(t) * 1.4)) * 0.26,
    core: mul3([3.4, 1.7, 0.8], p),
    tip: mul3([1.5, 0.22, 0.03], p),
    mirror: 0.4,
  });
  s.floor({
    color: [0.0025, 0.0012, 0.001],
    pool: mul3([0.06, 0.011, 0.003], p),
    poolAt: [0, -30],
    poolSize: 45,
    reflect: 0.5,
    tiles: o.tiles ?? 0,
    tileColor: [1.5, 0.28, 0.05],
    beat: pulse(t, 3.5),
  });
  s.post.rays = o.rays ?? 0.3;
  s.post.raysFrom = s.project(at);
  s.post.bloom = 0.5;
  s.post.grain = 0.032;
};

/** A dark dance floor whose tiles light up on the beat. */
export const danceFloor = (s: Stage, o: { color?: RGB; reflect?: number; back?: RGB; fog?: number } = {}) => {
  const t = s.tick;
  const c = o.color ?? [1.7, 0.3, 0.05];
  s.backdrop({
    inner: o.back ?? [0.03, 0.006, 0.003],
    outer: [0.004, 0.002, 0.002],
    at: [0.5, 0.55],
    size: 0.5,
  });
  s.floor({
    color: [0.004, 0.002, 0.002],
    reflect: o.reflect ?? 0.45,
    tiles: 1,
    tileColor: c,
    tileSize: 5,
    beat: pulse(t, 3),
  });
  s.post.grain = 0.032;
};

/** A soft, clean, cream-coloured room. */
export const studio = (s: Stage, shadowAt: V3 = [0, 4, 0]) => {
  s.backdrop({ inner: CREAM, outer: CREAM });
  s.light({
    key: { from: [-0.55, 0.9, 0.6], color: [1.05, 1.01, 0.93] },
    fill: { from: [0.8, 0.3, 0.6], color: [0.24, 0.23, 0.21] },
    sky: [0.42, 0.4, 0.36],
    ground: [0.3, 0.23, 0.18],
    fog: CREAM,
    fogDensity: 0.0042,
    shadow: 24,
    shadowAt,
    shadowSoftness: 0.13,
  });
  s.floor({ color: CREAM, shadow: 0.32 });
  Object.assign(s.post, {
    bloom: 0.05,
    vignette: 0.1,
    contrast: 1,
    saturation: 1.04,
    grain: 0.02,
    fringe: 0.003,
  });
};

/** Lights for a coloured stage: a strong key and two coloured edges. */
export const stageLights = (s: Stage, o: { key?: number; shadow?: boolean; rim?: RGB; from?: V3 } = {}) => {
  const k = o.key ?? 1;
  s.light({
    key: { from: o.from ?? [-0.5, 0.9, 0.75], color: [2.1 * k, 1.75 * k, 1.5 * k] },
    rimA: { from: [-0.8, 0.4, -0.55], color: o.rim ?? [3.2, 0.7, 0.16] },
    rimB: { from: [0.85, 0.5, -0.5], color: o.rim ?? [3.2, 0.7, 0.16] },
    sky: [0.07, 0.05, 0.045],
    ground: [0.09, 0.025, 0.012],
    fog: [0.004, 0.002, 0.002],
    fogDensity: 0.004,
    shadow: o.shadow === false ? 0 : 26,
    shadowSoftness: 0.09,
  });
};

/** The mascot in a bad mood. */
export const menace = (s: Stage, p: Pose = {}) =>
  clawd(s, { angry: 0.6, eyeColor: EYE_LIGHT, eyeGlow: 2.6, gloss: 0.75, contact: 0.8, ...p });

/** Voxels thrown out by an impact `k` hits ago. */
export const debris = (
  s: Stage,
  k: number,
  o: { at?: V3; count?: number; power?: number; seed?: number; color?: RGB; glow?: number } = {},
) => {
  const at = o.at ?? [0, 0, 0];
  const n = o.count ?? 90;
  const power = o.power ?? 1;
  const time = k * 0.374;
  for (let i = 0; i < n; i++) {
    const seed = o.seed ?? 0;
    const a = (i / n) * Math.PI * 2 + srand(i, 21, seed) * 0.3;
    const out = (14 + 26 * Math.abs(srand(i, 22, seed))) * power;
    const up = (12 + 34 * Math.abs(srand(i, 23, seed))) * power;
    const slow = 1 - Math.exp(-time * 2.6);
    const y = at[1] + up * time - 46 * time * time;
    if (y < -1) continue;
    const size = 0.35 + 0.75 * Math.abs(srand(i, 24, seed));
    s.box(
      s.place(
        [
          at[0] + Math.cos(a) * (3 + (out * slow) / 2.6),
          Math.max(size / 2, y),
          at[2] + Math.sin(a) * (3 + (out * slow) / 2.6),
        ],
        [srand(i, 25) * 9 * time, srand(i, 26) * 9 * time, 0],
      ),
      [size, size, size],
      { color: o.color ?? [0.12, 0.05, 0.035], glow: o.glow ?? 0, detail: "dust", gloss: 0.4 },
    );
  }
};

/** A ring of light racing outwards along the floor. */
export const shockwave = (
  s: Stage,
  k: number,
  o: { at?: [number, number]; reach?: number; color?: RGB } = {},
) => {
  const r = 5 + (o.reach ?? 60) * outExpo(k * 0.55);
  const fade = Math.pow(1 - ramp(k, 0, 1.7), 2);
  if (fade <= 0) return;
  s.glow([o.at?.[0] ?? 0, 0.15, o.at?.[1] ?? 0], r, r, o.color ?? [4, 1, 0.22], {
    shape: 3,
    flat: true,
    alpha: fade,
  });
};

/** A flat two-colour print of the mascot, caught mid-step. */
export const poster = (
  s: Stage,
  o: { x: number; ink: RGB; paper: RGB; eye: RGB; walk?: number; arms?: number; angle?: number },
) => {
  const b = beat(s.tick * 2, 0.9);
  s.backdrop({ inner: o.paper, outer: o.paper });
  s.camera({
    from: [-20 + o.x * 2, 4, 48 - o.x * 3],
    to: [0, 6.2, 0],
    fov: 36 / b.zoom,
    roll: (o.angle ?? -0.12) + b.roll,
    shake: b.shake,
  });
  // Flat light from everywhere: no shading, just the shape.
  s.light({ sky: [1, 1, 1], ground: [1, 1, 1] });
  clawd(s, {
    color: o.ink,
    gloss: 0,
    walk: o.walk ?? 0,
    stride: 1.5,
    armL: o.arms ?? 0.5,
    armR: o.arms ?? -0.3,
    angry: 0.7,
    eyeColor: o.eye,
  });
  Object.assign(s.post, {
    bloom: 0,
    vignette: 0.05,
    fringe: 0.01 + 0.05 * b.d,
    split: 0.006 * b.d,
    contrast: 1,
    saturation: 1,
    grain: 0.03,
  });
};
