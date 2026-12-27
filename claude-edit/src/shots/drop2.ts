import { clawd } from "../clawd";
import {
  clamp,
  fract,
  inOut,
  lerp,
  mul3,
  outCubic,
  outExpo,
  pulse,
  rand,
  ramp,
  velocity,
  type RGB,
} from "../engine/math";
import type { Stage, V3 } from "../engine/stage";
import {
  beat,
  CREAM,
  danceFloor,
  debris,
  EYE_LIGHT,
  flash,
  hall,
  INK,
  menace,
  ORANGE,
  shakeWords,
  shockwave,
  stageLights,
} from "./sets";
import { label } from "./verbs";

/** A bar of light between two points. */
const beam = (s: Stage, a: V3, b: V3, width: number, color: RGB, glow = 0.06) => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(...d);
  const turn: V3 = [-Math.asin(d[1] / length), Math.atan2(d[0], d[2]), 0];
  const middle: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  s.box(s.place(middle, turn), [width, width, length], {
    color: mul3(color, 3),
    unlit: true,
    bevel: width * 0.4,
  });
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    s.glow([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], width * 4.5, width * 4.5, color, {
      alpha: glow,
    });
  }
};

/** Something burning where the light lands. */
const burn = (s: Stage, at: V3, k: number, power = 1) => {
  s.glow([at[0], at[1] + 0.6, at[2]], 7 * power, 7 * power, [4, 1.7, 0.6]);
  s.glow([at[0], 0.12, at[2]], 24 * power, 24 * power, [0.8, 0.17, 0.03], { flat: true });
  for (let i = 0; i < 46; i++) {
    const life = fract(k * (1.1 + rand(i, 1)) + rand(i, 2)) * 0.7;
    const a = rand(i, 3) * Math.PI * 2;
    const v = 9 + 20 * rand(i, 4);
    const y = at[1] + (14 + 20 * rand(i, 5)) * life - 34 * life * life;
    if (y < 0.1) continue;
    s.glow([at[0] + Math.cos(a) * v * life, y, at[2] + Math.sin(a) * v * life], 0.7, 0.7, [12, 4.6, 1.2], {
      alpha: 1 - life / 0.7,
    });
  }
};

/** The second drop: forty metres tall and in a mood. */
export const giant = (s: Stage, k: number) => {
  const b = beat(s.tick, 1.15);
  const i = Math.min(3, Math.floor(k));
  const x = fract(k);
  const run = outExpo(x * 1.2);
  const S = 2.5;
  const hum = 1 + 0.14 * Math.sin(k * 90);
  const light: RGB = [5.4 * hum, 2.5 * hum, 1.1 * hum];
  const eye = (side: number): V3 => [side * 3.5 * S, 6.9 * S, 3.6 * S];

  if (i < 2) {
    // Looking up at it from the floor.
    s.camera({
      from: [lerp(-4, 3, k / 2), 2.2, lerp(70, 84, outExpo(k)) - k * 2],
      to: [0, 17.5, 0],
      fov: 50 / b.zoom,
      roll: b.roll + 0.03 * Math.sin(k * 2),
      shake: [b.shake[0] * 1.3, b.shake[1] * 1.6],
      lens: 0.3,
    });
    hall(s, { power: 1.1, burst: 56, y: 34, z: -70 });
    s.post.rays = 0.13;
    menace(s, {
      size: S,
      angry: 0.95,
      eyeGlow: 1.5 + 2 * pulse(x, 7),
      armL: 0.35,
      armR: 0.35,
      squash: 1 - 0.1 * Math.exp(-x * 8),
    });
    // Into the lens first, then down to the floor and across it.
    const down = outExpo((k - 0.16) * 1.7);
    const sweep = lerp(-15, 15, inOut(ramp(k, 0.35, 1.8)));
    for (const side of [-1, 1]) {
      const target: V3 = [lerp(side * 3, sweep + side * 2.6, down), lerp(2.6, 0, down), lerp(60, 24, down)];
      beam(s, eye(side), target, 0.42, light, 0.035);
      if (down > 0.5) burn(s, target, k, 0.42);
    }
    debris(s, k, { count: 120, power: 1.4, color: [0.05, 0.014, 0.006], at: [0, 0, 6] });
    shockwave(s, k, { reach: 90 });
    s.embers(110, { spread: [34, 52, 30], rise: 3.4 });
    s.post.flash = k < 0.1 ? [1, 0.98, 0.93] : [1, 0.5, 0.22];
    flash(s, k, 1, 0.45);
  } else if (i === 2) {
    // From the side: two bars of light right across the picture.
    s.camera({
      from: [lerp(100, 84, run), 7, lerp(20, 48, run)],
      to: [0, 14.5, lerp(16, 6, run)],
      fov: 46 / b.zoom,
      roll: -0.1 + b.roll,
      shake: b.shake,
      lens: 0.3,
    });
    danceFloor(s, { reflect: 0.28, color: [2.2, 0.42, 0.07] });
    stageLights(s, { key: 0.35, rim: [5, 1.3, 0.3], shadow: false, from: [0.9, 0.3, 0.5] });
    menace(s, { size: S, angry: 0.95, eyeGlow: 6 });
    for (const side of [-1, 1]) beam(s, eye(side), [side * 8, 15.5, 150], 0.55, light, 0.05);
    s.embers(80, { spread: [30, 40, 40], rise: 3, center: [10, 0, 20] });
    s.post.flash = [1, 0.6, 0.35];
    flash(s, x, 0.5, 0.16);
  } else {
    // From above: it was drawing on the floor.
    s.camera({
      from: [lerp(-14, 0, run), lerp(120, 104, run), 34],
      to: [0, 0, 9],
      fov: 44 / b.zoom,
      roll: lerp(0.5, 0.12, run) + b.roll,
      shake: b.shake,
    });
    s.backdrop({ inner: INK, outer: INK });
    s.floor({ color: [0.012, 0.006, 0.005], reflect: 0 });
    stageLights(s, { key: 0.8, from: [0.3, 1, 0.4], rim: [3, 0.7, 0.15] });
    menace(s, { at: [0, 0, -18], size: 1.7, angry: 0.9, eyeGlow: 5, contact: 0.6 });
    const drawn = ramp(x, 0.02, 0.62) * 6;
    for (let n = 0; n < 6; n++) {
      const part = clamp(drawn - n);
      if (part <= 0) continue;
      const a = (n / 6) * Math.PI * 2 + 0.26;
      const length = 15 * part;
      const hot = 1 + 2.4 * Math.exp(-(drawn - n) * 1.4);
      s.box(
        s.place([Math.sin(a) * (length / 2 + 1), 0.1, 18 + Math.cos(a) * (length / 2 + 1)], [0, a, 0]),
        [3.1, 0.2, length],
        { color: mul3([1.6, 0.42, 0.1], hot), unlit: true, bevel: 0.08 },
      );
    }
    const n = Math.min(5, Math.floor(drawn));
    const a = (n / 6) * Math.PI * 2 + 0.26;
    const reach = 15 * clamp(drawn - n) + 1;
    if (drawn < 6) {
      const target: V3 = [Math.sin(a) * reach, 0, 18 + Math.cos(a) * reach];
      for (const side of [-1, 1]) beam(s, [side * 5.9, 11.8, -11.8], target, 0.5, light);
      burn(s, target, k, 0.6);
    }
    s.post.flash = [1, 0.6, 0.35];
    flash(s, x, 0.4, 0.16);
  }
  if (k >= 1) label(s, "Beaming…", k - 1, { color: CREAM });
  Object.assign(s.post, { fringe: 0.02 + 0.09 * b.d, split: 0.006 * b.d, bulge: 0.2 * b.d, bloom: 0.55 });
};

/** Rows and rows of them, in step. */
export const crowd = (
  s: Stage,
  o: {
    columns: number;
    rows: number;
    gapX?: number;
    gapZ?: number;
    walk: number;
    from?: number;
    hop?: number;
    eyes?: number;
    glow?: number;
    stagger?: number;
    ahead?: number;
    turn?: number;
  },
) => {
  const gx = o.gapX ?? 21;
  const gz = o.gapZ ?? 17;
  for (let r = o.from ?? 0; r < o.rows; r++)
    for (let c = 0; c < o.columns; c++) {
      const x = (c - (o.columns - 1) / 2 + (r % 2 ? 0.5 : 0) * (o.stagger ?? 1)) * gx;
      clawd(s, {
        at: [x, (o.hop ?? 0) * (0.75 + 0.5 * rand(r, c)), -r * gz + (o.ahead ?? 0)],
        turn: [0, o.turn ?? 0, 0],
        walk: o.walk,
        stride: 1.1,
        detail: "crowd",
        gloss: 0.15,
        eyes: o.eyes,
        eyeColor: o.glow ? EYE_LIGHT : undefined,
        eyeGlow: o.glow,
        armL: (o.hop ?? 0) > 0 ? 0.9 : 0,
        armR: (o.hop ?? 0) > 0 ? 0.9 : 0,
      });
    }
};

/** An all-orange world, so only light and shadow separate them. */
export const orangeRoom = (s: Stage, shadowAt: V3, size: number) => {
  const c = mul3(ORANGE, 0.94);
  s.backdrop({ inner: c, outer: c });
  s.light({
    key: { from: [-0.6, 0.85, 0.45], color: [1.12, 1.0, 0.9] },
    fill: { from: [0.8, 0.3, 0.6], color: [0.2, 0.14, 0.12] },
    sky: [0.36, 0.33, 0.33],
    ground: [0.22, 0.14, 0.12],
    fog: c,
    fogDensity: 0.0034,
    shadow: size,
    shadowAt,
    shadowSoftness: 0.05,
  });
  s.floor({ color: c, shadow: 0.55 });
  Object.assign(s.post, { bloom: 0.03, vignette: 0.16, contrast: 1.02, grain: 0.025, saturation: 1.08 });
};

export const army = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.85);
  const walk = velocity(k, 0.55);
  if (k < 3) {
    // One of them. Then the camera goes up.
    const up = outCubic(ramp(k, 0.85, 2.9));
    orangeRoom(s, [0, 0, lerp(-10, -90, up)], lerp(40, 130, up));
    s.camera({
      from: [lerp(-5, -16, up), lerp(5, 78, up), lerp(44, 66, up) - Math.min(k, 1) * 3],
      to: [0, lerp(7.5, -6, up), lerp(0, -48, up)],
      fov: lerp(38, 46, up) / b.zoom,
      roll: b.roll * 0.8 - 0.04 * up,
      shake: b.shake,
      lens: 0.4 * (1 - up),
    });
    crowd(s, { columns: 11, rows: 17, walk });
  } else if (k < 5) {
    // The world on its side: they march up the picture, then down it.
    const x = k - 3;
    const side = x < 1 ? 1 : -1;
    const along = -40 + velocity(x, 0.6) * 17;
    orangeRoom(s, [0, 0, along], 70);
    s.camera({
      from: [side * 92, 34, along + 8 - fract(x) * 5],
      to: [side * 30, 5, along],
      fov: 42 / b.zoom,
      roll: side * (Math.PI / 2 - 0.12 + 0.1 * outExpo(fract(x))) + b.roll,
      shake: b.shake,
      lens: 0.4,
    });
    crowd(s, {
      columns: 5,
      rows: 9,
      gapX: 17,
      gapZ: 16,
      walk,
      ahead: velocity(x, 0.6) * 17 + 12,
      stagger: 0,
    });
  } else if (k < 7) {
    // Straight down.
    const x = k - 5;
    orangeRoom(s, [0, 0, -60], 100);
    s.camera({
      from: [0, lerp(150, 176, x / 2), -59],
      to: [0, 0, -60],
      fov: 40 / b.zoom,
      roll: lerp(0.62, 0.35, outExpo(x * 0.7)) + b.roll,
      shake: b.shake,
    });
    crowd(s, {
      columns: 9,
      rows: 11,
      gapX: 19,
      gapZ: 14,
      walk,
      stagger: 1,
      turn: velocity(x, 0.8) * (Math.PI / 2),
    });
  } else {
    // Lights out. Every one of them looks at you.
    const x = k - 7;
    s.backdrop({ inner: [0.05, 0.009, 0.003], outer: [0.004, 0.002, 0.002], at: [0.5, 0.82], size: 0.4 });
    s.floor({ color: [0.003, 0.0015, 0.0013], reflect: 0.45 });
    s.light({
      rimA: { from: [-0.5, 0.75, -0.6], color: [1.5, 0.34, 0.08] },
      rimB: { from: [0.5, 0.75, -0.6], color: [1.5, 0.34, 0.08] },
      fog: [0.02, 0.004, 0.002],
      fogDensity: 0.004,
    });
    s.camera({ from: [0, 34, 62 - x * 5], to: [0, 2, -34], fov: 46 / b.zoom, roll: b.roll, shake: b.shake });
    const jump = 5 * Math.sin(Math.PI * clamp(x / 0.8)) * Math.exp(-x);
    crowd(s, { columns: 9, rows: 14, walk: 8, hop: jump, glow: 2.6 + 4 * pulse(x, 5) });
    s.post.bloom = 0.7;
    s.post.flash = [1, 0.7, 0.45];
    flash(s, x, 0.8, 0.25);
  }
  if (k >= 3 && k < 7 && Math.floor(k) % 2 === 1) {
    s.post.flash = [1, 0.9, 0.8];
    flash(s, fract(k), 0.35, 0.1);
  }
  shakeWords(s, b, 0.9);
  if (k < 3) {
    let y = 800;
    ["I RUN", "IN", "PARALLEL"].forEach((text, i) => {
      const size = Math.min(330, (940 / s.words.measure(text, "black", 100)) * 100);
      const since = k - i;
      y -= size * 0.72;
      if (since >= 0) {
        s.word(text, -470, y, {
          voice: "black",
          size,
          color: INK,
          align: "left",
          alpha: clamp(since * 10 + 0.4),
          stretchY: lerp(1.35, 1, outExpo(since * 2.4)),
        });
      }
      y -= 26;
    });
  }
  Object.assign(s.post, { fringe: 0.012 + 0.05 * b.d, split: 0.004 * b.d });
};
