import { clawd } from "../clawd";
import {
  clamp,
  fract,
  hex,
  inCubic,
  inOut,
  lerp,
  mix3,
  mul3,
  outBack,
  outExpo,
  PALETTE,
  ramp,
  smooth,
  type RGB,
} from "../engine/math";
import type { Stage, V3 } from "../engine/stage";
import { beat, CREAM, EYE_LIGHT, INK, menace, ORANGE, poster, shakeWords, studio } from "./sets";

/** Puffs of dust from something heavy landing `k` hits ago. */
const puff = (s: Stage, k: number, at: V3) => {
  if (k < 0 || k > 1.6) return;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 5 + 8 * outExpo(k * 0.8);
    const size = 1.5 * (1 - ramp(k, 0.1, 1.4)) * (0.6 + 0.4 * Math.sin(i * 2.3));
    if (size <= 0.02) continue;
    s.box(
      s.place(
        [at[0] + Math.cos(a) * r, size / 2 + outExpo(k) * 1.2, at[2] + Math.sin(a) * r * 0.8],
        [k * 2, a, 0],
      ),
      [size, size, size],
      { color: mul3(CREAM, 0.92), gloss: 0, detail: "crowd" },
    );
  }
};

/** Where the mascot ends up when it tips over sideways like a wardrobe. */
const fallen = (x: number, a: number): { at: V3; turn: V3 } => {
  const pivot = 6;
  return { at: [x + pivot - pivot * Math.cos(a), pivot * Math.sin(a), 0], turn: [0, 0, -a] };
};
const FALLEN_X = -6;

const line = (s: Stage, text: string, x: number, y: number, k: number, size: number, color: RGB = INK) => {
  if (k <= 0) return;
  const rise = 1 - outExpo(k * 1.6);
  s.word(text, x, y - rise * 46, { voice: "serif", size, color, align: "left", alpha: clamp(k * 5) });
};

/** Words appear on the hits, set as two centred lines. */
const sentence = (
  s: Stage,
  rows: { text: string; at: number }[][],
  k: number,
  y: number,
  size: number,
  color: RGB = INK,
) => {
  const space = s.words.measure("a b", "serif", size) - s.words.measure("ab", "serif", size);
  rows.forEach((row, j) => {
    const widths = row.map((w) => s.words.measure(w.text, "serif", size));
    let x = -(widths.reduce((a, b) => a + b, 0) + space * (row.length - 1)) / 2;
    row.forEach((w, i) => {
      line(s, w.text, x, y - j * size * 1.12, k - w.at, size, color);
      x += widths[i] + space;
    });
  });
};

/** "Claude can make mistakes." Then it does. */
export const mistakes = (s: Stage, k: number) => {
  const LAND = 7;
  const tip = inCubic(ramp(k, 5.9, LAND));
  const settle = k > LAND ? Math.exp(-(k - LAND) * 5) * Math.abs(Math.sin((k - LAND) * 9)) * 0.14 : 0;
  const wobble = k > 5 && k < 5.95 ? Math.sin((k - 5) * 22) * 0.03 * smooth(k, 5, 5.9) : 0;
  const angle = (Math.PI / 2) * tip - settle + wobble;
  const pan = inOut(ramp(k, 6, 7.3)) * 6;
  const thud = k >= LAND ? beat(k - LAND < 1 ? s.tick : LAND, 1.1) : beat(0.999, 0);
  studio(s, [pan, 4, 0]);
  s.camera({
    from: [FALLEN_X + pan, 9.5, 74 - k * 0.6],
    to: [FALLEN_X + pan, 14, 0],
    fov: 33,
    roll: thud.roll * 0.6,
    shake: [thud.shake[0] * 0.8, thud.shake[1] * 1.4],
    lens: 0.15,
  });
  const blink = (k > 0.9 && k < 1.12) || (k > 5.05 && k < 5.25) ? 0.08 : 1;
  const up = smooth(k, 3.9, 4.1) * (1 - smooth(k, 4.85, 5));
  const pose = fallen(FALLEN_X, angle);
  clawd(s, {
    ...pose,
    eyes: blink,
    look: [0, 0.75 * up],
    knockedOut: k >= LAND,
    armL: 0.9 * tip,
    armR: 1.5 * tip,
    squash: 1 + 0.012 * Math.sin(k * 3),
    gloss: 0.3,
    contact: 0.35 * (1 - tip),
  });
  puff(s, k - LAND, [6, 0, 0]);
  s.shakeOverlay(thud.shake[0] * 1300, thud.shake[1] * 2600, thud.roll * 0.8, 1);
  sentence(
    s,
    [
      [
        { text: "Claude", at: 0.9 },
        { text: "can", at: 2 },
      ],
      [
        { text: "make", at: 3 },
        { text: "mistakes.", at: 4 },
      ],
    ],
    k + 0.1,
    520,
    138,
  );
};

/** Someone points out the mistake. */
export const youreRight = (s: Stage, k: number) => {
  const UP = 3;
  const hop = k >= UP ? Math.abs(Math.sin((k - UP) * Math.PI)) * (k < 6 ? 2.6 : 0) : 0;
  const rise = k < UP ? 0 : outBack((k - UP) * 2.2, 1.4);
  const angle = (Math.PI / 2) * (1 - rise);
  const dark = k >= 7;
  const b = beat(s.tick, k >= UP && k < 6 ? 0.35 : 0);
  studio(s, [0, 4, 0]);
  if (dark) {
    // The lights go out. It is about to get loud.
    s.backdrop({ inner: [0.006, 0.003, 0.0025], outer: [0.002, 0.0012, 0.0012], at: [0.5, 0.45], size: 0.3 });
    s.light({
      rimA: { from: [-0.75, 0.75, -0.35], color: [0.55, 0.12, 0.03] },
      rimB: { from: [0.8, 0.8, -0.35], color: [0.55, 0.12, 0.03] },
    });
    s.floor({ color: [0.002, 0.001, 0.001], reflect: 0.4 });
    s.camera({ from: [0, 6, 58 - (k - 7) * 6], to: [0, 6.6, 0], fov: 33, lens: 0.2 });
    const open = outExpo((k - 7.3) * 3);
    menace(s, {
      eyes: Math.max(0.05, open),
      angry: smooth(k, 7.45, 7.8) * 0.9,
      eyeGlow: k < 7.3 ? 0.02 : 2.4,
      contact: 0,
      eyeColor: EYE_LIGHT,
    });
    Object.assign(s.post, { bloom: 0.6, vignette: 0.45, grain: 0.05, fringe: 0.02, contrast: 1.06 });
    return;
  }
  const back = fallen(FALLEN_X, angle);
  const x = lerp(back.at[0], 0, rise);
  s.camera({
    from: [0, 9.5, 69.8 - k * 0.3],
    to: [0, 14, 0],
    fov: 33 / b.zoom,
    roll: b.roll * 0.5,
    shake: [b.shake[0] * 0.5, b.shake[1] * 0.5],
    lens: 0.15,
  });
  const happy = k >= UP ? 0.9 + 0.35 * Math.cos((k - UP) * Math.PI * 2) : 0;
  clawd(s, {
    at: [x, back.at[1] * (1 - rise) + hop, 0],
    turn: [0, 0, back.turn[2] + (k >= UP ? Math.sin((k - UP) * Math.PI) * 0.09 : 0)],
    knockedOut: k < 1.4,
    eyes: k < 1.55 || (k > 6.35 && k < 6.55) ? 0.08 : 1,
    look: k < UP ? [0, 0] : [0, 0.15],
    armL: k < UP ? 0.9 : happy,
    armR: k < UP ? 1.5 : happy,
    squash: k >= UP ? 1 - 0.14 * Math.exp(-fract(k) * 8) + hop * 0.02 : 1,
    contact: k < UP ? 0 : 0.4 * (1 - hop * 0.18),
    gloss: 0.3,
  });
  shakeWords(s, b, 0.6);

  // The message, as in any chat app.
  const pop = outBack(k * 3, 2.2);
  const bubble = (w: number, h: number) =>
    s.panel(490 - (w * pop) / 2, 690, w * pop, h * pop, mix3(CREAM, INK, 0.94), { round: 58 });
  bubble(540, 128);
  s.word("that’s wrong", 490 - 270, 672, {
    voice: "serif",
    size: 72 * pop,
    color: CREAM,
    alpha: clamp(k * 6),
  });

  if (k > 1 && k < UP) {
    const f = Math.floor(k * 6) % 10;
    s.star(f < 6 ? f : 10 - f, -440, 470, 74, ORANGE);
    s.word("Pondering…", -384, 448, { voice: "mono", size: 52, color: hex(PALETTE.grey), align: "left" });
  }
  sentence(
    s,
    [[{ text: "You’re", at: UP }], [{ text: "absolutely", at: UP + 1 }], [{ text: "right!", at: UP + 2 }]],
    k + 0.08,
    462,
    168,
  );
};

const heavy = (
  s: Stage,
  text: string | string[],
  o: { paper: RGB; ink: RGB; tall?: boolean; stretch?: number },
) => {
  const b = beat(s.tick * 2, 1);
  s.backdrop({ inner: o.paper, outer: o.paper });
  s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
  // Gently: letters this big flicker if they shake.
  shakeWords(s, b, 0.3);
  const fill = o.stretch ?? 1;
  const gap = 44;
  const lines = [text].flat().map((line) => {
    const size = ((o.tall ? 1780 : 990) / s.words.measure(line, "black", 100)) * 100;
    return { line, size, height: 0.7 * size * fill };
  });
  let y = (lines.reduce((sum, l) => sum + l.height, 0) + gap * (lines.length - 1)) / 2;
  for (const { line, size, height } of lines) {
    const look = { voice: "black", size, color: o.ink, stretchY: fill } as const;
    if (o.tall) s.word(line, height / 2, 0, { ...look, spin: Math.PI / 2 });
    else s.word(line, 0, y - height, look);
    y -= height + gap;
  }
  Object.assign(s.post, {
    bloom: 0.02,
    vignette: 0.05,
    fringe: 0.01 + 0.06 * b.d,
    split: 0.008 * b.d,
    contrast: 1,
    grain: 0.03,
  });
};

/** The drum roll: a cut on every half hit. */
export const drumRoll = (s: Stage, k: number) => {
  const j = Math.min(7, Math.floor(k * 2));
  const x = fract(k * 2);
  const hot = mul3(ORANGE, 1.06);
  if (j === 0) heavy(s, "YOU’RE", { paper: hot, ink: INK, stretch: 3.6 });
  else if (j === 1) poster(s, { x, ink: INK, paper: CREAM, eye: hot, walk: 0.4, arms: 0.9, angle: 0.2 });
  else if (j === 2) heavy(s, "ABSOLUTELY", { paper: INK, ink: CREAM, tall: true, stretch: 2.9 });
  else if (j === 3) poster(s, { x, ink: hot, paper: INK, eye: INK, walk: 1.4, arms: -0.5, angle: -0.3 });
  else if (j === 4) heavy(s, "RIGHT", { paper: CREAM, ink: hot, stretch: 3 });
  else if (j === 5) {
    const b = beat(s.tick * 2, 1);
    s.backdrop({ inner: hot, outer: hot });
    s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
    shakeWords(s, b);
    s.star(5, 0, 0, 1500 + 900 * outExpo(x * 0.7), INK, 0.2);
    Object.assign(s.post, { bloom: 0, vignette: 0, grain: 0.03, fringe: 0.05 * b.d });
  } else if (j === 6) {
    heavy(s, ["YOU’RE", "ABSOLUTELY", "RIGHT"], { paper: INK, ink: CREAM, stretch: 1.75 });
  } else {
    s.backdrop({ inner: [0.002, 0.001, 0.001], outer: [0.001, 0.0006, 0.0006] });
    s.camera({ from: [0, 6.8, 58 - x * 10], to: [0, 6.8, 0], fov: 33 });
    menace(s, { angry: 0.95, eyeGlow: 2 + 6 * x, contact: 0, eyeColor: EYE_LIGHT });
    Object.assign(s.post, { bloom: 0.7, grain: 0.05, vignette: 0.4 });
  }
};
