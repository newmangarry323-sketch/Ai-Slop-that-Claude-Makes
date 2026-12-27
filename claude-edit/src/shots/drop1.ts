import type { Matrix4 } from "three";
import { clawd } from "../clawd";
import {
  clamp,
  fract,
  hex,
  inCubic,
  lerp,
  mul3,
  outBack,
  outCubic,
  outExpo,
  pulse,
  rand,
  smooth,
  srand,
  velocity,
  type RGB,
} from "../engine/math";
import type { Stage, V3 } from "../engine/stage";
import {
  beat,
  CREAM,
  danceFloor,
  debris,
  flash,
  hall,
  INK,
  menace,
  ORANGE,
  poster,
  shakeWords,
  shockwave,
  stageLights,
  title,
} from "./sets";

/** The drop: straight out of the eyes to the whole silhouette. */
export const reveal = (s: Stage, k: number) => {
  const b = beat(s.tick, 1.1);
  const out = outExpo(k * 0.85);
  s.camera({
    from: [lerp(-2.5, 0, out) + k * 0.25, lerp(6.4, 1.5, out), lerp(13, 47, out) - k * 0.7],
    to: [lerp(-2.5, 0, out), lerp(6.9, 11.2, out), 0],
    fov: lerp(30, 42, out) / b.zoom,
    roll: b.roll + (1 - out) * 0.25,
    shake: b.shake,
    lens: 0.12,
  });
  hall(s, { power: 1.25, burst: 34, y: 17, rays: 0.36 });
  const land = 1 - 0.3 * Math.exp(-k * 7) * Math.cos(k * 16);
  menace(s, {
    squash: land,
    armL: 0.25 * pulse(k, 5),
    armR: 0.25 * pulse(k, 5),
    eyeGlow: 2.4 + 3 * pulse(k, 6),
  });
  debris(s, k, { count: 130, power: 1.25, color: [0.05, 0.014, 0.006] });
  shockwave(s, k, { reach: 80 });
  s.embers(120, { spread: [30, 46, 30], rise: 3.2 });
  if (k >= 2) {
    shakeWords(s, b);
    title(s, "Claude", 590, k - 2);
  }
  s.post.fringe = 0.02 + 0.09 * b.d;
  s.post.split = 0.005 * b.d;
  s.post.bulge = 0.2 * b.d;
  s.post.flash = k < 0.12 ? [1, 0.97, 0.9] : [1, 0.55, 0.3];
  flash(s, k, 1, 0.5);
};

/** Four one-hit close-ups. */
export const closeUps = (s: Stage, k: number) => {
  const i = Math.min(3, Math.floor(k));
  const x = k - i;
  const b = beat(s.tick, 1);
  const run = outExpo(x * 1.3);
  if (i === 0) {
    // The eyes, in a slit across the picture.
    s.backdrop({ inner: [0.05, 0.009, 0.004], outer: [0.003, 0.0015, 0.0015], at: [0.8, 0.6], size: 0.5 });
    s.camera({
      from: [lerp(-7, 2.5, run), 7.6, lerp(33, 36, run) - x * 1.5],
      to: [0, 6.75, 3.5],
      fov: 30 / b.zoom,
      roll: lerp(-0.16, -0.07, run) + b.roll * 0.6,
      shake: b.shake,
      lens: 0.3,
    });
    s.light({
      key: { from: [0.9, 0.5, 0.35], color: [1.5, 0.55, 0.22] },
      rimA: { from: [-0.6, 0.8, -0.3], color: [3, 0.6, 0.12] },
      rimB: { from: [0.9, 0.5, -0.3], color: [4, 1, 0.25] },
      sky: [0.02, 0.008, 0.006],
      ground: [0.03, 0.008, 0.004],
    });
    menace(s, {
      angry: 0.9,
      eyes: 0.1 + 0.9 * outExpo((x - 0.04) * 4),
      eyeGlow: 2.4 + 5 * pulse(x, 4),
      contact: 0,
      gloss: 0.85,
    });
    s.embers(40, { spread: [9, 10, 6], rise: 3, size: 0.2, center: [0, 1, 12] });
    const slit = lerp(120, 330, outExpo(x * 2.2));
    for (const side of [-1, 1]) s.panel(0, side * (slit + 800), 1500, 1600, [0, 0, 0], { spin: -0.07 });
  } else if (i === 1) {
    // The stomp.
    danceFloor(s, { reflect: 0.55 });
    const fall = clamp(x / 0.1);
    s.camera({
      from: [-9, 1.1, lerp(21, 17, run)],
      to: [-3.6, lerp(3.4, 2.4, run), 0],
      fov: 44 / b.zoom,
      roll: 0.12 + b.roll,
      shake: [b.shake[0] * 1.6, b.shake[1] * 1.8],
      lens: 0.3,
    });
    stageLights(s, { key: 0.8, from: [-0.7, 0.8, 0.7] });
    menace(s, {
      at: [0, (1 - fall) * 2.4, 0],
      squash: 1 - 0.2 * Math.exp(-x * 9) * fall,
      turn: [0, -0.35, 0],
      armL: 0.5,
      armR: 0.5,
    });
    if (fall >= 1) {
      debris(s, (x - 0.1) * 1.1, { count: 80, power: 0.75, seed: 3, color: [0.3, 0.09, 0.04] });
      shockwave(s, x - 0.1, { reach: 50, color: [6, 1.6, 0.4] });
    }
  } else if (i === 2) {
    // The profile, whipping past.
    s.camera({
      from: [lerp(-52, -30, run), 5, lerp(8, 21, run)],
      to: [lerp(8, 0, run), 7.6, 0],
      fov: 36 / b.zoom,
      roll: b.roll - 0.06,
      shake: b.shake,
      lens: 0.2,
    });
    hall(s, { power: 1.1, z: -60, y: 12, burst: 26, rays: 0.3 });
    s.burst({
      at: [52, 12, -34],
      size: 24,
      spin: s.tick * 0.4,
      tilt: 0,
      core: [3.4, 1.7, 0.8],
      tip: [1.5, 0.22, 0.03],
      mirror: 0.3,
    });
    menace(s, { turn: [0, -0.9, 0], eyeGlow: 3.5 });
    s.embers(70, { spread: [30, 26, 20], rise: 3 });
  } else {
    // From above, arms up.
    danceFloor(s, { color: [2.6, 0.5, 0.09], reflect: 0.3 });
    s.camera({
      from: [lerp(6, 1, run), lerp(66, 44, run), lerp(30, 22, run)],
      to: [0, 3, 1.5],
      fov: 36 / b.zoom,
      roll: lerp(1.1, 0.24, run) + b.roll,
      shake: b.shake,
    });
    stageLights(s, { from: [0.3, 1, 0.35], key: 1.15 });
    clawd(s, {
      armL: 1.1 * outBack(x * 2.2),
      armR: 1.1 * outBack(x * 2.2),
      contact: 0.7,
      squash: 1 + 0.12 * Math.exp(-x * 6),
      eyes: 1,
      angry: 0.35,
      gloss: 0.55,
    });
    shockwave(s, x, { reach: 46, color: [5, 1.4, 0.3] });
  }
  s.post.fringe = 0.02 + 0.08 * b.d;
  s.post.split = 0.004 * b.d;
  s.post.flash = [1, 0.6, 0.35];
  flash(s, x, 0.5, 0.16);
};

/** Light gates that sweep past, one on every hit. */
const gates = (s: Stage, posts: boolean) => {
  const gap = 26;
  const count = 9;
  const [w, h] = [22, 27];
  const run = fract(velocity(s.tick, 0.55));
  for (let i = -2; i < count; i++) {
    const z = -(i - run) * gap;
    const near = clamp(1 - Math.abs(z) / (gap * count));
    const color = mul3([3.2, 0.75, 0.16], near * near * (0.45 + 0.75 * pulse(s.tick, 4)));
    const bar = (at: V3, size: V3) => s.box(at, size, { color, unlit: true, bevel: 0.05, detail: "crowd" });
    if (posts) bar([-w, h / 2, z], [0.5, h, 0.5]);
    bar([w, h / 2, z], [0.5, h, 0.5]);
    bar([0, h, z], [w * 2, 0.5, 0.5]);
  }
};

/** Walking at the camera, one step per hit. */
export const strut = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.95);
  const steps = velocity(k, 0.6);
  const side = k >= 4;
  const freeze = k >= 7;
  const x = freeze ? k - 7 : side ? k - 4 : k;
  if (freeze) {
    // Stopped mid-step and printed in two colours.
    const flip = x >= 0.5;
    const ink = flip ? mul3(ORANGE, 1.06) : INK;
    const paper = flip ? INK : mul3(ORANGE, 1.06);
    poster(s, { x, ink, paper, eye: flip ? INK : CREAM, walk: 7.4 });
    return;
  }
  danceFloor(s, { reflect: 0.6, back: [0.05, 0.009, 0.004] });
  // From the side, the near posts would pass right in front of the lens.
  gates(s, !side);
  stageLights(s, { key: 0.42, rim: [4.2, 0.95, 0.2], shadow: false, from: [-0.35, 0.7, 0.9] });
  const orbit = side ? lerp(-0.95, -0.62, outCubic(x / 3)) : lerp(0.16, -0.06, x / 4);
  const r = side ? 43 - x * 1.4 : 46 - velocity(k, 0.5) * 2.2;
  s.camera({
    from: [Math.sin(orbit) * r, side ? 6.5 : 2.2, Math.cos(orbit) * r],
    to: [0, side ? 7.4 : 8.4, 0],
    fov: (side ? 40 : 42) / b.zoom,
    roll: b.roll * 1.2 + (b.id % 2 ? 0.03 : -0.03) * outExpo(b.x * 2),
    shake: b.shake,
    lens: 0.35,
  });
  menace(s, { walk: steps, stride: 1.15, angry: 0.5, armL: -0.15, armR: -0.15 });
  shockwave(s, fract(k), { reach: 16, color: [1.6, 0.36, 0.07] });
  s.post.flash = [1, 0.6, 0.35];
  if (side) flash(s, x, 0.45, 0.16);
  s.embers(90, { spread: [26, 30, 40], rise: 2.4 });
  s.post.rays = 0.14;
  s.post.raysFrom = [0.5, 0.55];
  s.post.fringe = 0.02 + 0.07 * b.d;
  s.post.split = 0.004 * b.d;
};

/** Heavy words filling the frame, one line per hit. */
const slab = (
  s: Stage,
  lines: { text: string; at: number; color?: RGB }[],
  k: number,
  o: { paper: RGB; ink: RGB },
) => {
  const b = beat(s.tick, 0.8);
  s.backdrop({ inner: o.paper, outer: mul3(o.paper, 0.9), size: 0.9 });
  s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
  s.shakeOverlay(b.shake[0] * 1900, b.shake[1] * 1900, b.roll, 1 + (b.zoom - 1) * 0.6 + k * 0.012);
  const W = 930;
  const sized = lines.map((l) => ({ ...l, size: (W / s.words.measure(l.text, "black", 100)) * 100 }));
  const cap = 0.7; // capital height of the font
  const gap = 34;
  const total = sized.reduce((h, l) => h + l.size * cap, 0) + gap * (lines.length - 1);
  let y = total / 2;
  for (const l of sized) {
    y -= l.size * cap;
    if (k >= l.at) {
      const slam = outExpo((k - l.at) * 2.6);
      s.word(l.text, 0, y, {
        voice: "black",
        size: l.size * lerp(1.35, 1, slam),
        color: l.color ?? o.ink,
        alpha: clamp((k - l.at) * 10 + 0.5),
      });
    }
    y -= gap;
  }
  Object.assign(s.post, {
    bloom: 0.03,
    vignette: 0.16,
    fringe: 0.006 + 0.03 * b.d,
    split: 0.005 * b.d,
    contrast: 1.02,
    grain: 0.03,
  });
};

export const wroteAnOS = (s: Stage, k: number) =>
  slab(
    s,
    [
      { text: "I WROTE", at: 0 },
      { text: "AN", at: 0.5 },
      { text: "OPERATING", at: 1 },
      { text: "SYSTEM", at: 1.5 },
    ],
    k,
    { paper: CREAM, ink: INK },
  );

export const noLinux = (s: Stage, k: number) =>
  slab(
    s,
    [
      { text: "NO", at: 0, color: CREAM },
      { text: "LINUX", at: 0.5, color: CREAM },
      { text: "UNDERNEATH", at: 1, color: INK },
    ],
    k,
    { paper: mul3(ORANGE, 1.06), ink: INK },
  );

const CINEMA = ["os-01", "os-02", "os-03", "os-12"];
/** Its windows, cut out of the screenshots: left, bottom, right, top (0..1). */
const WINDOWS: [name: string, crop: [number, number, number, number]][] = [
  ["os-04", [0.197, 0.475, 0.613, 0.938]],
  ["os-06", [0.224, 0.43, 0.638, 0.9]],
  ["os-07", [0.255, 0.375, 0.656, 0.862]],
  ["os-08", [0.292, 0.385, 0.671, 0.824]],
  ["os-10", [0.0, 0.055, 0.5, 0.285]],
];

/** The real thing: first on a cinema screen, then right up close. */
export const osScreens = (s: Stage, k: number) => {
  const b = beat(s.tick * 2, 0.6);
  const x = fract(k * 2);
  const lit = 0.75 + 0.5 * pulse(k * 2, 5);
  s.backdrop({ inner: [0.03, 0.005, 0.008], outer: [0.003, 0.0015, 0.002] });
  if (k < 2) {
    const i = Math.min(3, Math.floor(k * 2));
    const drift = k / 2;
    s.floor({
      color: [0.004, 0.002, 0.0025],
      pool: [0.09 * lit, 0.018 * lit, 0.022 * lit],
      poolAt: [0, -8],
      poolSize: 26,
      reflect: 0.5,
    });
    s.light({
      rimA: { from: [-0.6, 0.5, -0.7], color: [1.7 * lit, 0.42 * lit, 0.44 * lit] },
      rimB: { from: [0.6, 0.6, -0.7], color: [1.7 * lit, 0.42 * lit, 0.44 * lit] },
      sky: [0.008, 0.004, 0.005],
      ground: [0.012, 0.004, 0.005],
      fog: [0.004, 0.002, 0.002],
      fogDensity: 0.002,
    });
    s.camera({
      from: [lerp(-7, 3, drift), 3.6, lerp(64, 57, drift)],
      to: [0, 15, -14],
      fov: 42 / b.zoom,
      roll: b.roll * 0.7,
      shake: b.shake,
      lens: 0.2,
    });
    const W = 30.5;
    s.picture(CINEMA[i], s.place([0, 21.5, -16]), W, {
      bright: 1.35 * lit,
      round: 0.02,
      glitch: 0.1 * Math.exp(-x * 14),
      seed: i,
    });
    s.picture(CINEMA[i], s.place([0, -21.5, -16], [0, 0, 0], [1, -1, 1]), W, { bright: 0.1, round: 0.02 });
    s.glow([0, 21, -18], 30, 20, [0.32 * lit, 0.05 * lit, 0.06 * lit]);
    clawd(s, {
      turn: [0, Math.PI, 0],
      contact: 0.6,
      gloss: 0.7,
      armL: 0.5 * pulse(k, 4),
      armR: 0.5 * pulse(k, 4),
    });
  } else {
    // A wall of its windows; the camera drops one window every half hit.
    const j = Math.min(3, Math.floor((k - 2) * 2));
    const run = outExpo(x * 1.3);
    const gap = 14.6;
    const dir = j % 2 ? 1 : -1;
    const y = -(j - 1 + run) * gap;
    s.camera({
      from: [dir * lerp(-9, 7, run), y - 3, lerp(50, 43, run) - x * 2],
      to: [0, y - 1, 0],
      fov: 40 / b.zoom,
      roll: dir * 0.05 + b.roll,
      shake: b.shake,
      lens: 0.5,
    });
    WINDOWS.forEach(([name, crop], i) => {
      const on = i === j ? 1.5 * lit : 0.5;
      s.picture(name, s.place([(i % 2 ? 1 : -1) * 0.5, -i * gap, i === j ? 1.5 * run : 0]), 20.5, {
        crop,
        bright: on,
        round: 0.02,
        aspect: i === 4 ? undefined : 1.55,
      });
    });
    s.picture("os-05", s.place([0, gap, 0]), 20.5, {
      crop: [0.2, 0.4, 0.8, 0.98],
      aspect: 1.55,
      bright: 0.4,
    });
  }
  shakeWords(s, b, 0.5);
  if (k >= 2) s.panel(0, -774, 470, 104, [0.012, 0.004, 0.005], { round: 52, alpha: 0.9 });
  s.word("SkarletOS", 0, -794, { voice: "monoBold", size: 62, color: CREAM, alpha: clamp((k - 0.1) * 6) });
  Object.assign(s.post, {
    bloom: 0.4,
    scan: 0.1,
    fringe: 0.02 + 0.06 * b.d,
    split: 0.005 * b.d,
    vignette: 0.4,
  });
  s.post.flash = [1, 0.8, 0.75];
  flash(s, x / 2, 0.3, 0.07);
};

const caption = (s: Stage, small: string, big: string[], y: number, k: number, ink: RGB = CREAM) => {
  const b = beat(s.tick, 0.7);
  shakeWords(s, b, 0.8);
  s.word(small, -465, y + 40, {
    voice: "monoBold",
    size: 50,
    color: ink,
    align: "left",
    alpha: clamp(k * 8),
  });
  let top = y;
  big.forEach((text, i) => {
    const size = Math.min(430, (930 / s.words.measure(text, "black", 100)) * 100);
    top -= size * 0.72;
    if (k < i * 0.5) return;
    const slam = outExpo((k - i * 0.5) * 2.4);
    s.word(text, 0, top, {
      voice: "black",
      size: size * lerp(1.3, 1, slam),
      color: ink,
      alpha: clamp((k - i * 0.5) * 10 + 0.4),
    });
    top -= 26;
  });
};

/** Real screenshots of the Minecraft mod; the first arrives as blocks. */
export const minecraft = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.9);
  const i = k < 1 ? 0 : k < 1.5 ? 1 : 2;
  const x = k < 1 ? k : fract(k * 2) / 2;
  const name = ["mod-1", "mod-2", "mod-3"][i];
  const run = outExpo(x * 1.4);
  s.backdrop({ inner: INK, outer: INK });
  s.camera({ from: [0, 0, 30], to: [0, 0, 0], fov: 35 / b.zoom, roll: b.roll, shake: b.shake });
  const crop: [number, number, number, number] =
    i === 0 ? [0.33, 0, 0.67, 1] : i === 1 ? [0.3, 0, 0.64, 1] : [0.32, 0, 0.66, 1];
  const w = 12.6 * lerp(1.35, 1.04, run);
  s.picture(name, s.place([0, 0, 0]), w, { crop, aspect: 0.6, bright: 1.05, round: 0 });
  s.post.look = k < 0.42 ? 4 : 0;
  s.panel(0, -625, 1300, 800, INK);
  caption(s, "also me:", ["A MINECRAFT", "MOD"], -330, k);
  Object.assign(s.post, {
    bloom: 0.1,
    fringe: 0.015 + 0.06 * b.d,
    split: 0.004 * b.d,
    saturation: 1.15,
    contrast: 1.1,
  });
  flash(s, x, 0.4, 0.1);
};

/** Bars that jump to a new height on every half hit. */
export const spectrum = (s: Stage, o: { y: number; z: number; height: number; light?: number }) => {
  for (let i = 0; i < 26; i++) {
    const h = 0.6 + o.height * Math.pow(rand(i, Math.floor(s.tick * 2)), 1.6) * pulse(s.tick * 2, 2.2);
    s.box([(i - 12.5) * 1.05, o.y + h / 2, o.z], [0.72, h, 0.72], {
      color: mul3([0.12, 0.5, 1.5], o.light ?? 1),
      unlit: true,
      glow: 0.4,
      detail: "crowd",
      bevel: 0.08,
    });
  }
};

export const player = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.9);
  const run = outExpo(k * 0.8);
  s.backdrop({ inner: [0.012, 0.03, 0.07], outer: [0.002, 0.003, 0.006], at: [0.5, 0.65], size: 0.5 });
  s.camera({
    from: [lerp(26, 8, run) - k * 1.5, lerp(-12, -3, run), lerp(42, 39, run)],
    to: [0, 1.5, 0],
    fov: 38 / b.zoom,
    roll: lerp(0.35, 0.07, run) + b.roll,
    shake: b.shake,
    lens: 0.5,
  });
  // Its window, taken apart: the track list, and the controls floating in front.
  s.picture("cadence", s.place([0, 8.4, 0]), 15.4, { crop: [0.221, 0.467, 0.599, 0.898], bright: 1.6 });
  s.picture("cadence", s.place([0, 1.2, 4]), 13.6, {
    crop: [0.221, 0.026, 0.56, 0.09],
    bright: 1.8,
    round: 0.2,
  });
  spectrum(s, { y: -7, z: -2, height: 9 });
  caption(s, "me again:", ["A MEDIA", "PLAYER"], -330, k);
  Object.assign(s.post, { bloom: 0.45, fringe: 0.02 + 0.06 * b.d, split: 0.004 * b.d });
  flash(s, k, 0.35, 0.12);
};

/** The welding tool: an arm, a torch and a shower of sparks. */
export const welder = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.8);
  const arc = 0.55 + 0.45 * rand(Math.floor(k * 34), 7);
  const run = outExpo(k * 1.2);
  const blue: RGB = [0.7 * arc, 1.7 * arc, 4.2 * arc];
  s.backdrop({
    inner: [0.01 * arc, 0.017 * arc, 0.04 * arc],
    outer: [0.002, 0.002, 0.003],
    at: [0.6, 0.45],
    size: 0.45,
  });
  s.floor({
    color: [0.006, 0.006, 0.008],
    reflect: 0.4,
    pool: [0.1 * arc, 0.16 * arc, 0.32 * arc],
    poolAt: [11, 6],
    poolSize: 13,
  });
  s.camera({
    from: [lerp(16, 9, run), 6, lerp(62, 57, run)],
    to: [4.6, 3.2, 1],
    fov: 38 / b.zoom,
    roll: b.roll - 0.05,
    shake: b.shake,
    lens: 0.25,
  });
  s.light({
    key: { from: [0.95, -0.05, 0.45], color: blue },
    fill: { from: [-0.6, 0.6, 0.8], color: [0.5, 0.36, 0.28] },
    rimA: { from: [-0.7, 0.6, -0.4], color: [2.6, 0.6, 0.14] },
    rimB: { from: [0.9, 0.3, -0.2], color: mul3(blue, 0.7) },
    sky: [0.01, 0.01, 0.016],
    ground: [0.02, 0.02, 0.03],
  });
  clawd(s, {
    turn: [0, 0.5, 0],
    armR: -0.12 + 0.05 * Math.sin(k * 40),
    eyes: 0.35,
    contact: 0.7,
    gloss: 0.6,
  });
  const tip: V3 = [11.6, 4.4, 4.4];
  s.box(s.place([10, 4.7, 3.6], [0, -0.45, -0.25]), [3, 0.45, 0.45], {
    color: [0.12, 0.12, 0.14],
    gloss: 0.8,
  });
  s.box([15.5, 2.2, 4.4], [6.5, 4.4, 5], { color: [0.2, 0.21, 0.24], gloss: 0.85 });
  s.glow(tip, 5 * arc, 5 * arc, [5, 7, 12]);
  s.glow(tip, 22 * arc, 1.1, [3, 4.4, 8], { shape: 1 });
  for (let i = 0; i < 90; i++) {
    const life = fract(k * (0.9 + rand(i, 1)) + rand(i, 2)) * 0.62;
    const a = rand(i, 3) * Math.PI * 1.1 + 0.2;
    const v = 16 + 26 * rand(i, 4);
    const x = tip[0] + Math.cos(a) * v * life;
    const y = tip[1] + Math.sin(a) * v * life - 38 * life * life;
    const z = tip[2] + srand(i, 5) * 13 * life;
    if (y < 0.1) continue;
    s.glow([x, y, z], 0.62, 0.62, [14, 6.4, 1.8], { alpha: 1 - life / 0.62 });
  }
  caption(s, "and:", ["A WELDER"], -560, k);
  Object.assign(s.post, { bloom: 0.75, fringe: 0.02 + 0.06 * b.d, split: 0.004 * b.d });
  flash(s, k, 0.35, 0.12);
};

/** A beige 90s computer built from boxes. Guess who is on the screen. */
export const computer = (s: Stage, root: Matrix4) => {
  const beige = hex("#CFC3A6");
  const look = { color: beige, gloss: 0.25, bevel: 0.5 };
  const box = (at: V3, size: V3, o: Parameters<Stage["box"]>[2]) =>
    s.box(s.place(at, [0, 0, 0], 1, root), size, o);
  box([0, 2.2, 0], [21, 4.2, 15], look);
  box([5.8, 2.6, 7.55], [6.4, 0.5, 0.3], { color: mul3(beige, 0.32), bevel: 0.1 });
  box([-8, 2.2, 7.6], [1.2, 1.2, 0.4], { color: [0.2, 1.6, 0.3], unlit: true, bevel: 0.2 });
  box([0, 5.2, 0], [8, 2, 8], look);
  box([0, 14, -0.5], [18.5, 16, 13], look);
  box([0, 14.3, 6.1], [15, 12.2, 0.6], { color: mul3(beige, 0.55), bevel: 0.6 });
  box([0, 14.3, 6.35], [13.4, 10.6, 0.4], { color: [0.0, 0.012, 0.09], unlit: true, bevel: 0.5 });
  // The mascot, in glowing square pixels.
  const px = 0.62;
  const rows = [
    "..XXXXXXXXXXXX..",
    "..XX.XXXXXX.XX..",
    "XXXXXXXXXXXXXXXX",
    "..XXXXXXXXXXXX..",
    "...X.X....X.X...",
  ];
  rows.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c === "X")
        box([(i - 7.5) * px, 16.6 - j * px * 2, 6.62], [px * 0.94, px * 1.94, 0.1], {
          color: mul3(ORANGE, 1.7),
          unlit: true,
          bevel: 0.02,
          detail: "crowd",
        });
    }),
  );
  s.sign("C:\\>_", s.place([-6, 9.9, 6.7], [0, 0, 0], 1, root), 1.5, {
    voice: "monoBold",
    color: [1.2, 1.2, 1.15],
    align: "left",
  });
};

/** Its teal room. */
export const officeRoom = (s: Stage, shadowAt: V3) => {
  s.backdrop({ inner: hex("#0E7C7B", 0.75), outer: hex("#0E7C7B", 0.25), at: [0.5, 0.6], size: 0.6 });
  s.floor({ color: hex("#0E7C7B", 0.3), shadow: 0.6 });
  s.light({
    key: { from: [-0.5, 0.8, 0.7], color: [1.5, 1.4, 1.2] },
    fill: { from: [0.8, 0.2, 0.5], color: [0.16, 0.22, 0.22] },
    sky: [0.3, 0.34, 0.34],
    ground: [0.12, 0.16, 0.16],
    shadow: 26,
    shadowAt,
  });
};

export const retroPC = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.8);
  const run = outExpo(k * 1.2);
  officeRoom(s, [0, 8, 0]);
  s.camera({
    from: [lerp(-34, -19, run), 19, lerp(72, 68, run)],
    to: [0, 7.2, 0],
    fov: 38 / b.zoom,
    roll: b.roll + 0.04,
    shake: b.shake,
    lens: 0.3,
  });
  computer(s, s.place([0, 0, 0]));
  caption(s, "and:", ["A 90s PC"], -560, k);
  Object.assign(s.post, { bloom: 0.25, fringe: 0.012 + 0.05 * b.d, split: 0.004 * b.d, grain: 0.03 });
  flash(s, k, 0.35, 0.12);
};

/** "Slop." */
export const deadpan = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.5);
  if (k < 1) {
    s.backdrop({ inner: [0.003, 0.002, 0.002], outer: [0.002, 0.001, 0.001] });
    s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
    shakeWords(s, b, 0.6);
    s.word("“slop.”", 0, 0, { voice: "serif", size: 128 });
    Object.assign(s.post, { bloom: 0.3, bloomFrom: 0.5, grain: 0.05 });
    return;
  }
  const x = k - 1;
  s.backdrop({ inner: [0.03, 0.007, 0.004], outer: [0.003, 0.002, 0.002], at: [0.5, 0.6], size: 0.4 });
  s.floor({ color: [0.004, 0.002, 0.002], reflect: 0.4 });
  s.camera({ from: [0, 7.5, 53 - inCubic(x) * 8], to: [0, 6.4, 0], fov: 36, lens: 0.2 });
  stageLights(s, { key: 0.75, from: [-0.45, 0.75, 0.8] });
  clawd(s, { eyes: smooth(x, 0.05, 0.3) > 0.5 ? 0.42 : 1, contact: 0.6, gloss: 0.5, look: [0, 0.35] });
};
