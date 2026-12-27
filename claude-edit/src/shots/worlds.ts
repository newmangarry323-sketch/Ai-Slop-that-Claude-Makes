import { clawd, type Pose } from "../clawd";
import { fract, hex, lerp, mix3, mul3, pulse, rand, srand, type RGB } from "../engine/math";
import type { Stage, V3 } from "../engine/stage";
import { computer, officeRoom, spectrum } from "./drop1";
import { crowd, orangeRoom } from "./drop2";
import { beat, danceFloor, EYE_LIGHT } from "./sets";
import { flames, moon, sunglasses } from "./verbs";

/** The same light on its face everywhere, so it looks like one long walk. */
const lamps = (s: Stage, edges: RGB, room: RGB, shadowAt?: number) =>
  s.light({
    key: { from: [-0.45, 0.7, 0.85], color: [1.75, 1.5, 1.35] },
    rimA: { from: [-0.75, 0.35, -0.5], color: edges },
    rimB: { from: [0.75, 0.35, -0.5], color: edges },
    sky: room,
    ground: room,
    shadow: shadowAt === undefined ? 0 : 26,
    shadowAt: [0, 2, shadowAt ?? 0],
  });

/** Builds one place. `z` is how far the mascot has walked. May change its pose. */
type World = (s: Stage, z: number, k: number) => Pose | void;

const minecraftBase: World = (s, z) => {
  s.backdrop({ inner: hex("#9DBBF2"), outer: hex("#9DBBF2") });
  s.picture("mod-1", s.place([2, 15, z - 62]), 128, { round: 0 });
  // Grass blocks that stay put, from in front of the camera to the picture.
  for (let row = Math.floor(z / 4) - 13; row < Math.floor(z / 4) + 11; row++)
    for (let i = -6; i <= 6; i++) {
      const green = mul3(hex("#4F8A2C"), 0.45 + 0.3 * rand(i + 9, row + 99));
      s.box([i * 4, -2, row * 4], [4, 4, 4], { color: green, gloss: 0, bevel: 0.02, detail: "crowd" });
    }
  lamps(s, [0.12, 0.14, 0.16], [0.22, 0.24, 0.22], z);
};

const welding: World = (s, z, k) => {
  const arc = 0.6 + 0.4 * rand(Math.floor(k * 34), 7);
  const torch: V3 = [6.5, 25, z - 16];
  s.backdrop({
    inner: [0.012 * arc, 0.022 * arc, 0.055 * arc],
    outer: [0.002, 0.002, 0.003],
    at: [0.72, 0.8],
    size: 0.45,
  });
  s.floor({ color: [0.006, 0.006, 0.008], reflect: 0.12 });
  s.glow(torch, 6 * arc, 6 * arc, [5, 7, 12]);
  s.glow(torch, 26 * arc, 1.1, [3, 4.4, 8], { shape: 1 });
  // Sparks fly off to all sides, then fall.
  for (let i = 0; i < 140; i++) {
    const life = fract(k * (0.9 + rand(i, 1)) + rand(i, 2)) * 0.95;
    const a = rand(i, 3) * Math.PI * 2;
    const speed = 5 + 22 * rand(i, 4);
    const y = torch[1] + Math.sin(a) * speed * life - 34 * life * life;
    if (y < 0.1) continue;
    s.glow(
      [torch[0] + Math.cos(a) * speed * life, y, torch[2] + srand(i, 5) * 9 * life],
      0.6,
      0.6,
      [14, 6.4, 1.8],
      {
        alpha: 1 - life,
      },
    );
  }
  lamps(s, [0.6 * arc, 1.5 * arc, 3.8 * arc], [0.02, 0.03, 0.06]);
};

const blueRings: World = (s, z, k) => {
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
    pool: [0.02, 0.06, 0.26],
    poolAt: [0, z],
    poolSize: 16,
  });
  for (let i = 0; i < 4; i++) {
    const r = 9 + ((k * 24 + i * 7) % 28);
    s.glow([0, 0.2, z], r, r, [0.3, 0.9, 3.2], { shape: 3, flat: true, alpha: 1 - (r - 9) / 28 });
  }
  lamps(s, [0.3, 0.9, 3.4], [0.02, 0.05, 0.16]);
};

const terminal: World = (s) => {
  danceFloor(s, { color: [2.4, 0.9, 0.3] });
  lamps(s, [3.2, 0.7, 0.16], [0.09, 0.04, 0.03]);
  s.post.look = 1;
};

const moonlight: World = (s, z) => {
  s.backdrop({ inner: [0.012, 0.014, 0.05], outer: [0.002, 0.002, 0.008], at: [0.5, 0.65], size: 0.6 });
  s.floor({ color: [0.003, 0.003, 0.008], pool: [0.07, 0.066, 0.07], poolAt: [0, z], poolSize: 18 });
  moon(s);
  lamps(s, [3, 2.8, 2.4], [0.02, 0.02, 0.04]);
};

const desktop: World = (s, z) => {
  s.backdrop({ inner: [0.03, 0.005, 0.008], outer: [0.003, 0.0015, 0.002] });
  s.floor({
    color: [0.004, 0.002, 0.0025],
    pool: [0.09, 0.016, 0.02],
    poolAt: [0, z - 6],
    poolSize: 24,
    reflect: 0.2,
  });
  s.picture("os-03", s.place([1, 21, z - 34]), 38, { crop: [0, 0, 0.42, 1], bright: 1.4 });
  lamps(s, [2.4, 0.5, 0.5], [0.05, 0.014, 0.016]);
};

const looseCubes: World = (s, z, k) => {
  s.backdrop({ inner: hex("#5A1230", 0.6), outer: [0.012, 0.002, 0.008], at: [0.5, 0.52], size: 0.5 });
  s.floor({ color: [0.012, 0.002, 0.007], reflect: 0.3 });
  for (let i = 0; i < 130; i++) {
    const size = 0.5 + 1.6 * rand(i, 1);
    const side = i % 2 ? 1 : -1;
    s.box(
      s.place(
        [side * (9 + 20 * rand(i, 2)), 26 * rand(i, 3) + Math.sin(k * 5 + i), z + 6 - 46 * rand(i, 4)],
        [i + k * 3, i * 2 + k * 2, 0],
      ),
      [size, size, size],
      { color: hex("#D77757"), detail: "dust", gloss: 0.5 },
    );
  }
  lamps(s, [3.2, 0.5, 1.3], [0.12, 0.04, 0.08]);
};

const heatCamera: World = (s) => {
  danceFloor(s, { color: [2.4, 0.9, 0.3], reflect: 0.4, back: [0.09, 0.03, 0.02] });
  lamps(s, [3.2, 0.7, 0.16], [0.09, 0.04, 0.03]);
  s.post.look = 3;
};

const kitchen: World = (s, z) => {
  s.backdrop({ inner: [0.5, 0.14, 0.03], outer: [0.05, 0.008, 0.004], at: [0.5, 0.34], size: 0.55 });
  s.floor({ color: [0.02, 0.006, 0.003], reflect: 0.3 });
  flames(s, { count: 150, wide: 24, deep: 5, size: 2.6, y: 0, z: z - 20 });
  lamps(s, [4, 1, 0.2], [0.3, 0.09, 0.03]);
};

const office: World = (s, z) => {
  officeRoom(s, [0, 2, z]);
  computer(s, s.place([2, 0, z - 36], [0, 0.22, 0], 1.75));
  s.post.exposure *= 0.85;
};

const mediaPlayer: World = (s, z) => {
  s.backdrop({ inner: [0.012, 0.03, 0.07], outer: [0.002, 0.003, 0.006], at: [0.5, 0.6], size: 0.5 });
  s.floor({ color: [0.002, 0.003, 0.006] });
  spectrum(s, { y: 0, z: z - 16, height: 26, light: 0.55 });
  lamps(s, [0.4, 1.3, 3.8], [0.03, 0.05, 0.1]);
};

const outlines: World = (s, z, k) => {
  orangeRoom(s, [0, 0, z - 30], 60);
  crowd(s, { columns: 7, rows: 7, walk: k * 2, ahead: z - 18 });
  s.post.look = 5;
};

const sunset: World = (s) => {
  s.backdrop({ inner: hex("#FF6A3D", 0.95), outer: hex("#3A0B4F", 0.55), at: [0.5, 0.42], size: 0.42 });
  s.floor({
    color: [0.012, 0.003, 0.02],
    reflect: 0.2,
    tiles: 1,
    tileColor: [1.9, 0.22, 1.1],
    beat: pulse(s.tick, 3),
  });
  lamps(s, [4, 0.9, 0.9], [0.12, 0.04, 0.1]);
};

const lightSpeed: World = (s, z, k) => {
  s.backdrop({ inner: [0.05, 0.07, 0.2], outer: [0.002, 0.003, 0.012], at: [0.5, 0.52], size: 0.3 });
  for (let i = 0; i < 260; i++) {
    const a = rand(i, 1) * Math.PI * 2;
    const r = 12 + 34 * Math.sqrt(rand(i, 2));
    const far = (rand(i, 3) * 260 + 1000 - k * 300) % 260;
    const c: RGB = i % 5 === 0 ? [2.6, 0.8, 0.2] : i % 3 === 0 ? [0.5, 1, 2.8] : [1.4, 1.4, 1.6];
    s.box([Math.cos(a) * r, 7 + Math.sin(a) * r, z + 30 - far], [0.16, 0.16, 46], {
      color: c,
      unlit: true,
      bevel: 0.02,
      detail: "crowd",
    });
  }
  lamps(s, [0.8, 1.8, 5], [0.05, 0.06, 0.12]);
};

const bigPixels: World = (s, z) => {
  s.backdrop({ inner: hex("#3A0B4F", 0.9), outer: hex("#12082A", 0.6), at: [0.5, 0.5], size: 0.5 });
  s.floor({ color: [0.02, 0.17, 0.045] });
  for (let i = 0; i < 40; i++)
    s.box([srand(i, 1) * 34, 1.5 + 9 * rand(i, 2), z - 22 - 30 * rand(i, 3)], [6, 3 + 18 * rand(i, 2), 6], {
      color: mix3(hex("#26456B"), hex("#6B2650"), rand(i, 4)),
      detail: "crowd",
      bevel: 0.05,
    });
  lamps(s, [1.6, 0.6, 2.4], [0.1, 0.07, 0.14]);
  s.post.look = 4;
};

const everyone: World = (s, z, k) => {
  s.backdrop({ inner: [0.05, 0.009, 0.003], outer: [0.004, 0.002, 0.002], at: [0.5, 0.7], size: 0.4 });
  s.floor({ color: [0.003, 0.0015, 0.0013], reflect: 0.45 });
  s.light({
    rimA: { from: [-0.5, 0.75, -0.6], color: [2, 0.46, 0.1] },
    rimB: { from: [0.5, 0.75, -0.6], color: [2, 0.46, 0.1] },
    fog: [0.02, 0.004, 0.002],
    fogDensity: 0.004,
  });
  // Stacked like a choir, so every pair of eyes shows.
  for (let row = 0; row < 7; row++)
    for (let c = -3; c <= 3; c++)
      clawd(s, {
        at: [(c + (row % 2 ? 0 : 0.5)) * 15.5, row * 9, z - 20 - row * 5],
        walk: k * 2,
        detail: "crowd",
        angry: 0.6,
        eyeColor: EYE_LIGHT,
        eyeGlow: 2.2,
      });
  s.post.bloom = 0.7;
  return { eyeColor: EYE_LIGHT, eyeGlow: 4, angry: 0.6 };
};

/**
 * Four worlds for each hit. The brightest comes first, so the picture gets
 * lighter once per hit at most, however fast it cuts.
 */
const WORLDS: World[] = [
  minecraftBase,
  blueRings,
  desktop,
  terminal,
  moonlight,
  welding,
  looseCubes,
  heatCamera,
  kitchen,
  office,
  mediaPlayer,
  outlines,
  sunset,
  lightSpeed,
  bigPixels,
  everyone,
];

/** A match cut: it never stops walking, but the world around it keeps changing. */
export const worlds = (s: Stage, k: number) => {
  const b = beat(s.tick, 1);
  const world = WORLDS[Math.min(WORLDS.length - 1, Math.floor(k * 4))];
  const z = lerp(-11, 11, k / 4);
  s.camera({
    from: [-7, 4.6, z + lerp(56, 45, k / 4)],
    to: [0, 7.6, z],
    fov: 38 / b.zoom,
    roll: b.roll,
    shake: b.shake,
    lens: 0.2,
  });
  const pose = world(s, z, k);
  const body = clawd(s, { at: [0, 0, z], walk: k * 2, stride: 1.15, contact: 0.75, gloss: 0.5, ...pose });
  if (world === sunset) sunglasses(s, body);
  Object.assign(s.post, { fringe: 0.02 + 0.08 * b.d, split: 0.005 * b.d });
};
