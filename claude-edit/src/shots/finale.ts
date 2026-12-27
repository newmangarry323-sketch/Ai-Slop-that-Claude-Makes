import { clawd } from "../clawd";
import type { Shot } from "../engine/engine";
import {
  clamp,
  fract,
  hex,
  lerp,
  mul3,
  outBack,
  outExpo,
  PALETTE,
  pulse,
  ramp,
  smooth,
  type RGB,
} from "../engine/math";
import type { Stage } from "../engine/stage";
import { TOTAL_SECONDS } from "../song";
import { youreRight } from "./break";
import { reveal, strut } from "./drop1";
import { army, giant } from "./drop2";
import {
  beat,
  CREAM,
  EYE_LIGHT,
  flash,
  hall,
  INK,
  menace,
  ORANGE,
  shakeWords,
  shockwave,
  title,
} from "./sets";
import { verbs } from "./verbs";

/** One moment borrowed from another shot. */
type Moment = (s: Stage, x: number) => void;
const from =
  (draw: (s: Stage, k: number) => void, k: number, look = 0): Moment =>
  (s, x) => {
    draw(s, k + x);
    s.post.look = look;
    s.post.flashAmount = 0;
  };
const HOT = mul3(ORANGE, 1.06);
const BACKGROUNDS: Moment[] = [
  from(giant, 2.3),
  from(verbs, 5.35),
  from(army, 7.25),
  from(strut, 4.3),
  from(strut, 1.3),
  from(giant, 3.55),
  from(reveal, 1.2, 1),
  from(army, 1.9, 1),
];
const WORDS = ["THIS", "EDIT", "IS ALSO", "CODE"];

/** The edit's own cut list, with the line that is playing picked out. */
const cutList = (s: Stage, shots: Shot[], playing: number, x: number) => {
  const b = beat(s.tick, 0.7);
  s.backdrop({ inner: [0.02, 0.009, 0.007], outer: [0.004, 0.0025, 0.0025], at: [0.5, 0.5], size: 0.6 });
  s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
  shakeWords(s, b, 1.1);
  const size = 42;
  const leading = 86;
  const step = s.words.measure("m", "mono", size);
  const left = -step * 19.4;
  const settle = 1 - outExpo(x * 1.6);
  shots.forEach((shot, i) => {
    const y = (playing - i + settle * 1.5) * leading;
    if (Math.abs(y) > 1050) return;
    const on = i === playing;
    if (on) s.panel(0, y + size * 0.34, 1080, leading, HOT);
    const text = `{ from: ${shot.from}, to: ${shot.to}, draw: ${shot.name} },`;
    s.word(text, left, y, {
      voice: on ? "monoBold" : "mono",
      size,
      align: "left",
      color: on ? INK : hex(PALETTE.grey, 0.75),
    });
  });
  Object.assign(s.post, {
    bloom: 0.35,
    bloomFrom: 0.6,
    scan: 0.12,
    fringe: 0.02 + 0.05 * b.d,
    split: 0.004 * b.d,
    grain: 0.04,
  });
};

/** How it was made. `shots` is the real timeline of this video. */
export const montage = (s: Stage, k: number, shots: Shot[]) => {
  if (k < 4) {
    const j = Math.floor(k * 2);
    s.captions = false;
    BACKGROUNDS[j](s, fract(k * 2) / 2);
    s.captions = true;
    const i = Math.floor(k);
    const x = fract(k);
    const b = beat(s.tick, 1);
    shakeWords(s, b, 1);
    const size = Math.min(560, (980 / s.words.measure(WORDS[i], "black", 100)) * 100);
    const slam = outExpo(x * 2.6);
    // Dim the borrowed picture so the word stands out.
    if (i < 3) s.panel(0, 0, 1400, 2300, [0, 0, 0], { alpha: 0.45 });
    s.word(WORDS[i], 0, -size * 0.35, {
      voice: "black",
      size: size * lerp(1.4, 1, slam),
      color: mul3(CREAM, 1.05),
      alpha: clamp(x * 12 + 0.4),
    });
    if (i === 3) s.post.exposure *= 1.25;
  } else {
    // A line of the list, then the shot it stands for.
    const pairs: [name: string, k: number][] = [
      ["reveal", 2.2],
      ["strut", 4.2],
      ["youreRight", 5.2],
      ["giant", 2.5],
    ];
    const i = Math.min(3, Math.floor(k - 4));
    const x = fract(k);
    const [name, at] = pairs[i];
    const draw = { reveal, strut, youreRight, giant }[name]!;
    if (x < 0.5)
      cutList(
        s,
        shots,
        shots.findIndex((shot) => shot.name === name),
        x,
      );
    else {
      draw(s, at + x);
      s.post.flashAmount = 0;
    }
  }
};

const TITLE = ["Ai Slop", "that", "Claude", "Makes"];

/** Everyone, once more, with the name of the repo. */
export const finale = (s: Stage, k: number) => {
  const i = Math.min(3, Math.floor(k));
  const x = k - i;
  const b = beat(s.tick, 1.25);
  const last = i === 3;
  const pull = [0, 0.4, 0.75, 1][i] + 0.12 * outExpo(x) + 0.05 * x;
  s.camera({
    from: [[-9, 8, -4, 0][i], lerp(9, 26, pull), lerp(50, 82, pull)],
    to: [0, lerp(9, 13, pull), lerp(0, -14, pull)],
    fov: 42 / b.zoom,
    roll: b.roll * (last ? 1.4 : 1),
    shake: [b.shake[0] * (last ? 1.8 : 1), b.shake[1] * (last ? 1.8 : 1)],
    lens: 0.15,
  });
  const lights = last ? Math.pow(1 - ramp(x, 0, 0.5), 2) : 1;
  hall(s, { power: 0.86 * lights + 0.001, burst: 62, y: 22, z: -120, rays: 0.16 * lights });
  // The crowd behind lights up one row per hit.
  const shut = last && x > 0.5;
  for (let r = 0; r < 5; r++)
    for (let c = -4; c <= 4; c++) {
      const awake = r <= i + 1;
      clawd(s, {
        at: [(c + (r % 2 ? 0 : 0.5)) * 18.5, 0, -15 - r * 16],
        detail: "crowd",
        gloss: 0.5,
        angry: 0.5,
        eyes: shut || !awake ? 0.05 : 1,
        eyeColor: EYE_LIGHT,
        eyeGlow: awake ? 1.5 * (last ? 1 - ramp(x, 0.4, 0.5) : 1) + 0.01 : 0.02,
      });
    }
  const blink = last ? 1 - smooth(x, 0.62, 0.7) : 1;
  menace(s, {
    at: [0, 0, 6],
    size: 1.15,
    armL: 0.9 * outBack(x * 2.4),
    armR: 0.9 * outBack(x * 2.4),
    squash: 1 - 0.18 * Math.exp(-x * 8),
    eyes: Math.max(0.05, blink),
    eyeGlow: blink > 0.1 ? 1.8 + 3 * pulse(x, 5) : 0.02,
  });
  shockwave(s, x, { reach: 90 });
  s.embers(100, { spread: [34, 50, 34], rise: 3.4, color: mul3([7, 2.1, 0.5], lights) });

  shakeWords(s, b, 1.1);
  title(s, TITLE[i], 590, x, { alpha: last ? 1 - smooth(x, 0.62, 0.7) : 1 });
  s.post.flash = [1, 0.75, 0.5];
  flash(s, x, last ? 1 : 0.6, last ? 0.25 : 0.2);
  Object.assign(s.post, { fringe: 0.02 + 0.09 * b.d, split: 0.006 * b.d, bulge: 0.18 * b.d });
};

/** The mascot as Claude Code really draws it: flat blocks in a terminal. */
const flatClawd = (s: Stage, x: number, y: number, u: number, open: number, hop: number) => {
  const block = (cx: number, cy: number, w: number, h: number, color: RGB) =>
    s.panel(x + cx * u, y + (cy + hop) * u, w * u, h * u, color);
  block(0, 6, 12, 8, ORANGE);
  block(-7, 5, 2.05, 2, ORANGE);
  block(7, 5, 2.05, 2, ORANGE);
  for (const leg of [-4.5, -2.5, 2.5, 4.5])
    s.panel(x + leg * u, y + (1 + hop / 2) * u, u, (2.1 + hop) * u, ORANGE);
  for (const eye of [-3.5, 3.5]) block(eye, 7, 1, 2 * open, [0.004, 0.003, 0.003]);
};

/** What Claude Code prints when it has finished. */
export const endCard = (s: Stage, k: number) => {
  s.backdrop({ inner: [0.0055, 0.004, 0.0038], outer: [0.003, 0.002, 0.002], at: [0.5, 0.55], size: 0.5 });
  s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
  if (k > 0.45) {
    const blink = (k > 2.2 && k < 2.4) || (k > 3.9 && k < 4.05) || (k > 4.2 && k < 4.35) ? 0.12 : 1;
    const hop = Math.max(0, Math.sin(ramp(k, 0.45, 1) * Math.PI)) * 0.8;
    flatClawd(s, 0, 40, 36, blink, hop);
  }
  if (k > 1) {
    const text = `Cooked for ${Math.floor(TOTAL_SECONDS)}s`;
    const size = 72;
    const width = s.words.measure(text, "mono", size) + size * 1.2;
    s.star(4, -width / 2 + size * 0.4, -165, size * 0.95, hex(PALETTE.grey));
    s.word(text, -width / 2 + size * 1.2, -190, {
      voice: "mono",
      size,
      align: "left",
      color: hex(PALETTE.grey),
    });
  }
  if (k > 2)
    s.word("song: HEART ATEKK (Slowed) by DJ TÖRKE", 0, -780, {
      voice: "mono",
      size: 38,
      color: hex(PALETTE.grey),
      alpha: smooth(k, 2, 2.6),
    });
  Object.assign(s.post, {
    bloom: 0.25,
    bloomFrom: 0.5,
    scan: 0.12,
    grain: 0.04,
    fringe: 0.006,
    vignette: 0.3,
  });
  s.post.fade = 1 - smooth(k, 4.7, 5.9);
};
