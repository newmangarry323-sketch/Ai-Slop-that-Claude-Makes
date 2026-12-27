import type { Matrix4 } from "three";
import { clawd, voxelClawd } from "../clawd";
import {
  clamp,
  fract,
  hex,
  inCubic,
  lerp,
  mix3,
  mul3,
  outBack,
  outExpo,
  pulse,
  rand,
  smooth,
  srand,
  velocity,
  type RGB,
} from "../engine/math";
import type { Stage } from "../engine/stage";
import { beat, CREAM, danceFloor, flash, INK, ORANGE, shakeWords, stageLights, studio } from "./sets";

/** A line from Claude Code's spinner: a star and a word. */
export const label = (
  s: Stage,
  text: string,
  k: number,
  o: { color?: RGB; star?: RGB; y?: number; size?: number } = {},
) => {
  const b = beat(s.tick, 0.6);
  shakeWords(s, b);
  const size = Math.min(o.size ?? 104, (840 / s.words.measure(text, "monoBold", 100)) * 100);
  const width = s.words.measure(text, "monoBold", size) + size * 1.15;
  const y = o.y ?? -742;
  const frames = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];
  const frame = frames[(4 + Math.floor(k * 8)) % frames.length];
  const color = o.color ?? CREAM;
  s.star(frame, -width / 2 + size * 0.38, y + size * 0.34, size * 1.1, o.star ?? mul3(ORANGE, 1.3), k * 0.8);
  s.word(text, -width / 2 + size * 1.15, y, {
    voice: "monoBold",
    size,
    color,
    align: "left",
    glitch: 0.1 * Math.exp(-k * 14),
    seed: Math.floor(k * 20),
  });
};

const cutFlash = (s: Stage, k: number, amount = 0.35) => {
  s.post.flash = [1, 0.92, 0.84];
  flash(s, k, amount, 0.1);
};

const levitating = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.6);
  s.backdrop({
    inner: [0.03, 0.05, 0.2],
    outer: [0.003, 0.004, 0.014],
    at: [0.5, 0.55],
    size: 0.5,
    smoke: 0.6,
    time: s.tick,
  });
  s.floor({
    color: [0.003, 0.004, 0.01],
    reflect: 0.5,
    pool: [0.03, 0.09, 0.34],
    poolAt: [0, 0],
    poolSize: 16,
  });
  s.camera({
    from: [-9 + k * 3, 6, 60 - k * 2],
    to: [0, 12, 0],
    fov: 38 / b.zoom,
    roll: b.roll * 0.6,
    shake: b.shake,
    lens: 0.3,
  });
  s.light({
    key: { from: [-0.4, 0.5, 0.8], color: [0.95, 0.75, 0.72] },
    rimA: { from: [-0.7, 0.3, -0.5], color: [0.3, 0.9, 3.4] },
    rimB: { from: [0.7, 0.3, -0.5], color: [0.3, 0.9, 3.4] },
    sky: [0.02, 0.03, 0.08],
    ground: [0.04, 0.12, 0.5],
  });
  const y = 7 * outBack(k * 0.9, 1.1) + 0.7 * Math.sin(k * 3.2);
  clawd(s, {
    at: [0, y, 0],
    turn: [0.05, Math.sin(k * 1.5) * 0.25, 0.04],
    eyes: 0.1,
    armL: 0.55,
    armR: 0.55,
    gloss: 0.6,
  });
  s.contact(0, 0, 9, 7, 0.5);
  for (let i = 0; i < 4; i++) {
    const t = fract(k * 0.8 + i / 4);
    s.glow([0, 0.2 + t * (y + 1), 0], 12 * (1 - t * 0.35), 12 * (1 - t * 0.35), [0.5, 1.5, 5], {
      shape: 3,
      flat: true,
      alpha: Math.sin(t * Math.PI) * 0.9,
    });
  }
  for (let i = 0; i < 70; i++) {
    const a = rand(i, 1) * 6.28 + k * (0.3 + 0.4 * rand(i, 5));
    const r = 11 + 9 * rand(i, 2);
    const size = 0.35 + 0.8 * rand(i, 3);
    if (Math.sin(a) > 0.3 && Math.abs(Math.cos(a) * r) < 10) continue;
    s.box(
      s.place(
        [Math.cos(a) * r, 1 + 24 * rand(i, 4) + Math.sin(k * 2 + i) * 0.8, Math.sin(a) * r * 0.7],
        [i + k, i * 2 + k, 0],
      ),
      [size, size, size],
      { color: [0.16, 0.2, 0.42], detail: "dust", gloss: 0.6 },
    );
  }
  label(s, "Levitating…", k);
};

const spinning = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.8);
  studio(s);
  s.floor({ color: CREAM, shadow: 0.2 });
  s.camera({ from: [0, 9, 50], to: [0, 6, 0], fov: 36 / b.zoom, roll: b.roll });
  clawd(s, {
    turn: [0, (outExpo(k * 0.9) * 3 + k) * Math.PI * 2, 0.06],
    armL: 0.25,
    armR: 0.25,
    contact: 0.5,
    gloss: 0.2,
  });
  label(s, "Spinning…", k, { color: INK, star: INK, size: 142 });
  s.post.look = 2;
  s.post.ink = mul3(ORANGE, 0.85);
  s.post.paper = CREAM;
};

const MOON: [number, number][] = [];
for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) if (i * i + j * j < 100) MOON.push([i, j]);

/** A full moon made of blocks, and some stars. */
export const moon = (s: Stage) => {
  for (const [i, j] of MOON) {
    const crater = rand(i + 20, j + 20, 4) > 0.86 ? 0.62 : 1;
    s.box([i * 1.72, 21 + j * 1.72, -40], [1.68, 1.68, 1.68], {
      color: mul3([1.12, 1.04, 0.88], crater),
      unlit: true,
      bevel: 0.05,
      detail: "crowd",
    });
  }
  for (let i = 0; i < 60; i++)
    s.glow([srand(i, 1) * 60, 4 + rand(i, 2) * 90, -90], 0.7, 0.7, [1.4, 1.3, 1.5], { alpha: rand(i, 3) });
};

const moonwalking = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.6);
  s.backdrop({ inner: [0.012, 0.014, 0.05], outer: [0.002, 0.002, 0.008], at: [0.5, 0.65], size: 0.6 });
  s.floor({ color: [0.003, 0.003, 0.008], pool: [0.07, 0.066, 0.07], poolAt: [0, 4], poolSize: 18 });
  s.camera({
    from: [0, 3.2, 58],
    to: [0, 12, 0],
    fov: 40 / b.zoom,
    roll: b.roll * 0.5,
    shake: b.shake,
    lens: 0.25,
  });
  moon(s);
  s.light({
    key: { from: [-0.2, 0.4, 0.9], color: [0.5, 0.46, 0.5] },
    rimA: { from: [-0.6, 0.5, -0.6], color: [3, 2.8, 2.4] },
    rimB: { from: [0.6, 0.5, -0.6], color: [3, 2.8, 2.4] },
    sky: [0.02, 0.02, 0.04],
    ground: [0.02, 0.02, 0.03],
  });
  const slide = velocity(k * 2, 0.7) / 2;
  clawd(s, {
    at: [lerp(7, -7, slide), 0, 0],
    turn: [0.07, 1.25, 0],
    walk: -slide * 2 + 0.5,
    stride: 0.9,
    contact: 0.8,
    gloss: 0.7,
    eyes: 0.8,
  });
  label(s, "Moonwalking…", k);
};

const hyperspacing = (s: Stage, k: number) => {
  const b = beat(s.tick, 1);
  const go = outExpo((k - 0.9) * 1.6);
  s.backdrop({
    inner: mix3([0.02, 0.03, 0.09], [0.35, 0.42, 0.8], go * pulse(k, 1.5)),
    outer: [0.002, 0.003, 0.012],
    at: [0.5, 0.52],
    size: lerp(0.18, 0.3, go),
  });
  s.camera({
    from: [0, 6, lerp(52, 30, go)],
    to: [0, 6, -60],
    fov: lerp(44, 86, go) / b.zoom,
    roll: b.roll * 1.4 + k * 0.12,
    shake: [b.shake[0] * 1.3, b.shake[1] * 1.3],
  });
  const speed = k * 60 + go * (k - 0.9) * 420;
  const length = lerp(0.8, 62, go);
  for (let i = 0; i < 420; i++) {
    const a = rand(i, 1) * Math.PI * 2;
    const r = 9 + 46 * Math.sqrt(rand(i, 2));
    const z = 40 - ((((rand(i, 3) * 320 - speed) % 320) + 320) % 320);
    const c: RGB = i % 5 === 0 ? [3.6, 1.1, 0.28] : i % 3 === 0 ? [0.7, 1.3, 3.8] : [1.9, 1.9, 2.2];
    s.box([Math.cos(a) * r, 6 + Math.sin(a) * r, z - length / 2], [0.16, 0.16, length], {
      color: mul3(c, 0.75),
      unlit: true,
      bevel: 0.02,
      detail: "crowd",
    });
  }
  s.light({
    key: { from: [-0.4, 0.6, 0.8], color: [1.5, 1.3, 1.25] },
    rimA: { from: [-0.7, 0.2, -0.6], color: [0.8, 1.8, 5] },
    rimB: { from: [0.7, 0.2, -0.6], color: [0.8, 1.8, 5] },
    sky: [0.05, 0.06, 0.12],
    ground: [0.03, 0.03, 0.08],
  });
  const shiver = go * 0.12;
  clawd(s, {
    at: [Math.sin(k * 130) * shiver, Math.cos(k * 170) * shiver, 0],
    armL: -0.5 * go,
    armR: -0.5 * go,
    eyes: 1 + 0.35 * go,
    squash: 1 - 0.1 * go,
    gloss: 0.6,
  });
  label(s, "Hyperspacing…", k);
  Object.assign(s.post, { fringe: 0.02 + 0.1 * go, bulge: -0.25 * go, bloom: 0.6 });
};

const orbiting = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.6);
  s.backdrop({
    inner: [0.05, 0.009, 0.006],
    outer: [0.003, 0.002, 0.005],
    at: [0.5, 0.53],
    size: 0.34,
    smoke: 0.6,
    time: s.tick,
  });
  s.camera({
    from: [0, 44, 74],
    to: [0, 0, 0],
    fov: 42 / b.zoom,
    roll: 1.02 + b.roll + k * 0.12,
    shake: b.shake,
  });
  s.burst({
    at: [0, 1, 0],
    size: 9 + 1.6 * pulse(k, 5),
    spin: -k * 0.9,
    core: [2.6, 1.3, 0.55],
    tip: [1.7, 0.36, 0.06],
    tilt: -0.5,
  });
  s.glow([0, 1, 0], 20, 20, [0.5, 0.11, 0.02]);
  s.light({
    key: { from: [-0.3, 0.75, 0.6], color: [1.5, 1.15, 0.95] },
    rimA: { from: [-0.6, 0.1, -0.7], color: [3, 0.8, 0.2] },
    rimB: { from: [0.6, 0.1, -0.7], color: [3, 0.8, 0.2] },
    sky: [0.06, 0.04, 0.05],
    ground: [0.1, 0.03, 0.02],
  });
  const go = velocity(k, 0.35);
  [16, 29].forEach((R, i) => {
    const n = [3, 5][i];
    s.glow([0, 0, 0], R, R, [0.32, 0.09, 0.03], { shape: 3, flat: true });
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + go * [1.1, 0.7][i] + i * 0.4;
      clawd(s, {
        at: [Math.cos(a) * R, -3, Math.sin(a) * R],
        turn: [0, 0.35 * Math.sin(k * 5 + j), -0.75 + 0.2 * Math.sin(j * 2 + k * 4)],
        size: 0.66,
        detail: "crowd",
        armL: 0.7,
        armR: 0.7,
      });
    }
  });
  for (let i = 0; i < 90; i++)
    s.glow([srand(i, 1) * 90, -60, srand(i, 2) * 110 - 30], 0.6, 0.6, [1.5, 1.2, 1.1], { alpha: rand(i, 3) });
  label(s, "Orbiting…", k);
};

const julienning = (s: Stage, k: number) => {
  const j = Math.min(3, Math.floor(k * 2));
  const x = fract(k * 2);
  const b = beat(s.tick * 2, 0.7);
  studio(s, [0, 5, 0]);
  s.camera({
    from: [lerp(-16, 8, k / 2), 13, 72],
    to: [0, 7.6, 0],
    fov: 36 / b.zoom,
    roll: b.roll * 0.7,
    shake: b.shake,
    lens: 0.2,
  });
  const cut = (n: number) => (j > n ? 1 : j === n ? outExpo((x - 0.12) * 2) : 0);
  const [a, c, d] = [cut(1), cut(2), cut(3)];
  voxelClawd(s, { gloss: 0.3 }, (v) => {
    const slice = Math.floor((v.x + 8) / 2) - 3.5;
    const layer = Math.floor(v.y / 2) - 2;
    const front = Math.floor((v.z + 4) / 2) - 1.5;
    const jiggle = d * 0.35 * Math.sin(k * 14 + v.index);
    return {
      by: [slice * 1.15 * a, (layer + 2) * 1.2 * c + jiggle, front * 1.4 * d + (slice % 2 ? 0.6 : -0.6) * a],
      size: 1 - 0.12 * d,
    };
  });
  // The knife: a line of light on each cut.
  if (j > 0 && x < 0.3) {
    const f = Math.pow(1 - x / 0.3, 2);
    if (j === 2) s.panel(0, -60, 1300, 16 * f, INK);
    else
      for (let i = -2; i <= 2; i++)
        s.panel(i * 118, -60, 12 * f, 900 * outExpo(x * 6), INK, { spin: j === 3 ? 0.7 : 0.04 });
  }
  label(s, "Julienning…", k, { color: INK });
};

/** Every cube goes its own way; `k` 0 is whole, 1 is gone. */
const scatter = (s: Stage, k: number, seed = 0) => {
  const t = k * 1.1;
  voxelClawd(s, { gloss: 0.5 }, (v) => {
    const speed = 8 + 17 * rand(v.index, 1, seed);
    const dx = v.x + srand(v.index, 2, seed) * 5;
    const dy = v.y - 5 + srand(v.index, 3, seed) * 5;
    const dz = v.z + 2 + srand(v.index, 4, seed) * 6;
    const n = Math.hypot(dx, dy, dz) + 0.01;
    const out = speed * (1 - Math.exp(-t * 2.2));
    return {
      by: [(dx / n) * out, (dy / n) * out * 1.25 + 3 * t, (dz / n) * out],
      turn: [srand(v.index, 5) * 7 * t, srand(v.index, 6) * 7 * t, srand(v.index, 7) * 5 * t],
    };
  });
};

const scatterSet = (s: Stage, spin: number) => {
  const b = beat(s.tick, 1);
  s.backdrop({ inner: hex("#5A1230", 0.6), outer: [0.012, 0.002, 0.008], at: [0.5, 0.52], size: 0.5 });
  s.camera({
    from: [Math.sin(spin) * 62, 8, Math.cos(spin) * 62],
    to: [0, 6.5, 0],
    fov: 38 / b.zoom,
    roll: b.roll * 1.3,
    shake: b.shake,
    lens: 0.7,
  });
  s.light({
    key: { from: [-0.5, 0.7, 0.8], color: [1.9, 1.6, 1.5] },
    rimA: { from: [-0.7, 0.3, -0.5], color: [3.2, 0.5, 1.3] },
    rimB: { from: [0.7, 0.3, -0.5], color: [3.2, 0.5, 1.3] },
    sky: [0.12, 0.05, 0.09],
    ground: [0.12, 0.03, 0.06],
  });
  Object.assign(s.post, { fringe: 0.03 + 0.1 * b.d, split: 0.007 * b.d });
};

const discombobulating = (s: Stage, k: number) => {
  scatterSet(s, -0.3 + k * 0.3);
  const t = Math.max(0, k - 0.1);
  scatter(s, outExpo(t * 0.42) * 0.85 + t * 0.15);
  label(s, "Discombobulating…", k);
};

const combobulating = (s: Stage, k: number) => {
  scatterSet(s, k * 0.3);
  const back = 1 - inCubic(clamp(k / 0.72));
  if (back > 0.004) scatter(s, back);
  else
    clawd(s, {
      squash: 1 + 0.22 * Math.sin((k - 0.72) * 24) * Math.exp(-(k - 0.72) * 14),
      armL: 0.8,
      armR: 0.8,
      gloss: 0.5,
    });
  label(s, "Combobulating…", k);
};

const jitterbugging = (s: Stage, k: number) => {
  const b = beat(s.tick * 2, 1);
  const q = Math.floor(k * 2);
  const x = fract(k * 2);
  const side = q % 2 ? 1 : -1;
  danceFloor(s, { color: [2.4, 0.9, 0.3], reflect: 0.4, back: [0.09, 0.03, 0.02] });
  s.camera({
    from: [side * 5, 7, 50],
    to: [0, 7, 0],
    fov: 38 / b.zoom,
    roll: side * 0.08 + b.roll,
    shake: b.shake,
  });
  stageLights(s, { key: 1.1 });
  const hop = Math.sin(Math.PI * x) * 2.4;
  clawd(s, {
    at: [side * 1.8, hop, 0],
    turn: [0, side * 0.5, side * 0.2],
    armL: side > 0 ? 1.3 : -0.6,
    armR: side > 0 ? -0.6 : 1.3,
    walk: q * 0.5 + x * 0.5,
    stride: 1.4,
    squash: 1 - 0.16 * Math.exp(-x * 6),
  });
  label(s, "Jitterbugging…", k, { color: [1.6, 1.6, 1.6], star: [1.6, 1.6, 1.6] });
  s.post.look = 3;
};

const nebulizing = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.7);
  s.backdrop({
    inner: [0.09, 0.02, 0.16],
    outer: [0.004, 0.002, 0.014],
    at: [0.5, 0.56],
    size: 0.55,
    smoke: 1,
    time: s.tick * 2,
  });
  s.camera({
    from: [Math.sin(k * 0.7) * 12, 7, 58],
    to: [0, 7.5, 0],
    fov: 38 / b.zoom,
    roll: b.roll,
    shake: b.shake,
  });
  const melt = smooth(k, 0.04, 0.62);
  s.light({
    key: { from: [-0.4, 0.6, 0.8], color: [1.1, 0.9, 1.1] },
    rimA: { from: [-0.7, 0.3, -0.5], color: [1.4, 0.3, 3] },
    rimB: { from: [0.7, 0.3, -0.5], color: [0.3, 1, 3] },
    sky: [0.1, 0.05, 0.16],
  });
  const tilt = 0.95;
  voxelClawd(s, { gloss: 0.4 }, (v) => {
    // Each cube has a seat in a two-armed spiral.
    const far = Math.sqrt(rand(v.index, 1));
    const r = 1.5 + 25 * far;
    const a = (v.index % 2) * Math.PI + r * 0.17 + srand(v.index, 2) * 0.55 - k * 1.5;
    const flat = Math.sin(a) * r;
    const thick = srand(v.index, 3) * 2.2 * (1.2 - far);
    const goal = [Math.cos(a) * r, 8 + flat * Math.cos(tilt) + thick, -flat * Math.sin(tilt)];
    const x = lerp(v.x, goal[0], melt);
    const y = lerp(v.y, goal[1], melt);
    const z = lerp(v.z, goal[2], melt);
    const c = mix3(
      [1.7, 0.75, 0.32],
      v.index % 3 ? [0.5, 0.16, 1.5] : [0.1, 0.5, 1.5],
      clamp(far * 1.35 - 0.15),
    );
    const size = 1.4 + 3.6 * rand(v.index, 4);
    s.glow([x, y, z], size, size, c, { alpha: 0.12 * melt });
    s.glow([x, y, z], 0.55, 0.55, mul3(c, 3), { alpha: melt });
    return { by: [x - v.x, y - v.y, z - v.z], size: Math.max(0, 1 - melt * 1.1) };
  });
  s.glow([0, 8, 0], 8, 8, [1.1, 0.55, 0.3], { alpha: melt });
  for (let i = 0; i < 120; i++)
    s.glow([srand(i, 1) * 50, 6 + srand(i, 2) * 60, -40], 0.5, 0.5, [1.8, 1.5, 2], { alpha: rand(i, 3) });
  label(s, "Nebulizing…", k);
};

/** Flames as soft lights that rise and shrink. */
export const flames = (
  s: Stage,
  o: { count: number; wide: number; deep: number; size: number; y: number; z?: number },
) => {
  for (let i = 0; i < o.count; i++) {
    const t = fract(s.tick * (1.2 + rand(i, 1)) + rand(i, 2));
    const size = (5 + 4 * rand(i, 4)) * (1 - t) * o.size;
    s.glow(
      [srand(i, 3) * o.wide * (1 - t * 0.4), o.y + t * 6 * o.size, (o.z ?? 0) + srand(i, 5) * o.deep],
      size,
      size * 1.5,
      mix3([2.4, 1.0, 0.25], [2, 0.25, 0.03], t),
      { alpha: 0.2 },
    );
  }
};

const sauteing = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.7);
  const x = fract(k);
  const n = Math.floor(k);
  s.backdrop({ inner: [0.5, 0.14, 0.03], outer: [0.05, 0.008, 0.004], at: [0.5, 0.3], size: 0.55 });
  s.camera({
    from: [-14, 24, 66],
    to: [2, 7, 0],
    fov: 42 / b.zoom,
    roll: b.roll + 0.05,
    shake: b.shake,
    lens: 0.3,
  });
  s.light({
    key: { from: [-0.5, 0.8, 0.6], color: [1.8, 1.5, 1.3] },
    rimA: { from: [-0.6, -0.2, -0.6], color: [4, 1, 0.2] },
    rimB: { from: [0.6, -0.2, -0.6], color: [4, 1, 0.2] },
    sky: [0.12, 0.07, 0.05],
    ground: [0.9, 0.22, 0.04],
    shadow: 26,
    shadowAt: [0, 6, 0],
  });
  // The pan dips, then flicks up on the hit.
  const flick = 1.6 * Math.exp(-x * 7) - 1.1 * smooth(x, 0.7, 1);
  const pan = s.place([0, 1 + flick, 0], [0.12 * Math.exp(-x * 6), 0.5, 0]);
  const metal: RGB = [0.045, 0.045, 0.05];
  for (let i = -6; i <= 6; i++)
    for (let j = -6; j <= 6; j++) {
      const r = Math.hypot(i, j);
      if (r > 6.5) continue;
      const rim = r > 5.4;
      s.box(s.place([i * 1.9, rim ? 0.9 : 0, j * 1.9], [0, 0, 0], 1, pan), [1.88, rim ? 2.6 : 0.8, 1.88], {
        color: metal,
        gloss: 0.9,
        bevel: 0.12,
        detail: "crowd",
      });
    }
  s.box(s.place([19, 1.6, 0], [0, 0, 0.07], 1, pan), [15, 1.2, 2.2], {
    color: [0.03, 0.02, 0.018],
    gloss: 0.5,
    bevel: 0.4,
  });
  const h = 15 * 4 * x * (1 - x);
  const flip = outExpo(x * 0.9) * Math.PI * 2;
  clawd(s, {
    at: [0, 2 + h, 0],
    turn: n % 2 ? [0, 0, -flip] : [flip, 0, 0],
    size: 1.05,
    armL: 0.9,
    armR: 0.9,
    eyes: 1.25,
    squash: 1 - 0.18 * Math.exp(-x * 14),
    gloss: 0.6,
  });
  flames(s, { count: 54, wide: 11, deep: 6, size: 1, y: -6 });
  label(s, "Sautéing…", k);
  s.post.bloom = 0.5;
};

/** Sunglasses, in the traditional manner. */
const GLASSES = ["XXXXXXXXXXXX", ".XWXX..XWXX.", ".XXXX..XXXX.", "..XX....XX.."];
export const sunglasses = (s: Stage, body: Matrix4, drop = 0) =>
  GLASSES.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c === ".") return;
      s.box(s.place([(i - 5.5) * 1.02, 8.1 - j * 0.86 + drop, 3.85], [0, 0, 0], 1, body), [1.04, 0.88, 0.5], {
        color: c === "W" ? [1.3, 1.3, 1.3] : [0.004, 0.004, 0.005],
        unlit: true,
        bevel: 0.03,
        detail: "crowd",
      });
    }),
  );

const vibing = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.8);
  s.backdrop({ inner: hex("#FF6A3D", 0.95), outer: hex("#3A0B4F", 0.55), at: [0.5, 0.42], size: 0.42 });
  s.floor({
    color: [0.012, 0.003, 0.02],
    reflect: 0.2,
    tiles: 1,
    tileColor: [1.9, 0.22, 1.1],
    beat: pulse(s.tick, 3),
  });
  s.camera({
    from: [-3 + k * 2, 3.4, 52],
    to: [0, 8.6, 0],
    fov: 39 / b.zoom,
    roll: b.roll,
    shake: b.shake,
    lens: 0.3,
  });
  s.light({
    key: { from: [-0.4, 0.6, 0.85], color: [1.5, 1.25, 1.2] },
    rimA: { from: [-0.7, 0.3, -0.5], color: [4, 0.9, 0.9] },
    rimB: { from: [0.7, 0.3, -0.5], color: [4, 0.9, 0.9] },
    sky: [0.1, 0.05, 0.12],
    ground: [0.16, 0.03, 0.1],
  });
  const nod = 0.12 * Math.exp(-fract(k * 2) * 4);
  const body = clawd(s, {
    turn: [nod, 0, 0.03 * Math.sin(k * 6)],
    armL: 0.15,
    armR: 0.5,
    contact: 0.7,
    gloss: 0.6,
    squash: 1 - nod * 0.5,
  });
  sunglasses(s, body, 16 * (1 - outExpo(k * 2.4)));
  label(s, "Vibing…", k);
  s.post.bloom = 0.4;
};

/** Claude Code's spinner words, taken literally. `at` = hits into the shot. */
export const VERBS: { at: number; draw: (s: Stage, k: number) => void }[] = [
  { at: 0, draw: levitating },
  { at: 2, draw: spinning },
  { at: 3, draw: moonwalking },
  { at: 4, draw: hyperspacing },
  { at: 6, draw: orbiting },
  { at: 7, draw: julienning },
  { at: 9, draw: discombobulating },
  { at: 10, draw: combobulating },
  { at: 11, draw: jitterbugging },
  { at: 12, draw: nebulizing },
  { at: 13, draw: sauteing },
  { at: 15, draw: vibing },
];

export const verbs = (s: Stage, k: number) => {
  const current = VERBS.filter((v) => v.at <= k).at(-1)!;
  current.draw(s, k - current.at);
  cutFlash(s, k - current.at, current.at === 15 ? 0.7 : 0.35);
};
