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
  pulse,
  ramp,
  smooth,
  type RGB,
} from "../engine/math";
import type { Stage } from "../engine/stage";
import { beat, CREAM, EYE_LIGHT, INK, menace, ORANGE, shakeWords } from "./sets";

/** The prompt, exactly as it was typed. Each word starts on a drum hit. */
const PROMPT: { text: string; line: number; column: number; at: number }[] = [
  { text: "create", line: 0, column: 2, at: 1 },
  { text: "an", line: 0, column: 9, at: 2 },
  { text: "edit", line: 1, column: 2, at: 3 },
  { text: "about", line: 1, column: 7, at: 4 },
  { text: "yourself", line: 2, column: 2, at: 5 },
];
const LETTER = 0.1; // hits per typed letter
const ENTER = 8;

export const typing = (s: Stage, k: number) => {
  const b = beat(s.tick, k < 1 ? 0 : 0.3);
  const sent = ramp(k, ENTER, ENTER + 0.25);
  const push = smooth(k, 0, 9);
  s.backdrop({
    inner: mix3([0.022, 0.012, 0.009], [0.075, 0.022, 0.009], sent),
    outer: [0.0035, 0.0025, 0.0025],
    at: [0.5, 0.52],
    size: 0.5,
  });
  s.camera({
    from: [lerp(-17, -5, push), lerp(-8, -1.5, push), lerp(64, 58, push) - inCubic(ramp(k, ENTER, 9)) * 26],
    to: [lerp(-1.2, -0.2, push), 0, 0],
    fov: 35 / b.zoom,
    roll: lerp(-0.05, -0.012, push) + b.roll,
    shake: b.shake,
    lens: 2.2,
  });

  const size = 2.65;
  const step = s.words.measure("m", "mono", size);
  const leading = 4.3;
  const left = -step * 6.3;
  const y = (line: number) => 2.2 - line * leading;
  const ink = mul3(CREAM, 0.95 + sent * 0.8);

  s.sign("~/Ai-Slop-that-Claude-Makes", s.place([left, 7.7, 0]), 1.12, {
    voice: "mono",
    color: hex(PALETTE.grey, 0.55),
    align: "left",
  });
  s.sign(">", s.place([left, y(0), 0]), size, {
    voice: "monoBold",
    color: mix3(hex(PALETTE.grey, 0.8), mul3(ORANGE, 2), sent),
    align: "left",
  });
  let cursor: [number, number] = [2, 0];
  for (const w of PROMPT) {
    const typed = Math.floor(clamp((k - w.at) / LETTER + 1, 0, w.text.length));
    if (typed <= 0) continue;
    s.sign(w.text.slice(0, typed), s.place([left + w.column * step, y(w.line), 0]), size, {
      voice: "mono",
      color: ink,
      align: "left",
    });
    cursor = [w.column + typed, w.line];
  }
  const moving = PROMPT.some((w) => k >= w.at && k < w.at + w.text.length * LETTER);
  const on = moving || fract(k) < 0.55;
  if (on && k < ENTER) {
    const at = s.place([left + (cursor[0] + 0.5) * step, y(cursor[1]) + size * 0.36, 0]);
    s.box(at, [step * 0.86, size * 1.12, 0.05], { color: mul3(ORANGE, 1.7), unlit: true, bevel: 0.01 });
  }
  Object.assign(s.post, { bloom: 0.8, bloomFrom: 0.6, scan: 0.22, fringe: 0.03, bulge: 0.12, grain: 0.05 });
  s.post.fade = smooth(k, 0, 0.8);
};

const SPINNER = [0, 1, 2, 3, 4, 5, 4, 5];
const VERBS = ["Pondering…", "Reticulating…", "Flibbertigibbeting…", "Clauding…"];

export const spinner = (s: Stage, k: number) => {
  const i = Math.min(7, Math.floor(k));
  const x = fract(k);
  const b = beat(s.tick, 0.35 + k * 0.09);
  const last = inCubic(ramp(k, 7.1, 8));
  const heat = k / 8;
  s.backdrop({
    inner: mul3([0.16, 0.026, 0.006], heat * heat * (0.4 + pulse(k, 4))),
    outer: [0.004, 0.0025, 0.0025],
    at: [0.5, 0.56],
    size: 0.3 + heat * 0.2,
  });
  s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
  shakeWords(s, b, 1.2);
  const size = (300 + 46 * k) * (0.72 + 0.28 * outBack(x * 2.4, 3)) * (1 + last * 16);
  const spin = -(i + outExpo(x)) * 0.12 - last * 2.2;
  s.star(SPINNER[i], 0, 130, size, mul3(ORANGE, 1.25 + heat * 1.6 + pulse(k, 6)), spin);
  const verb = VERBS[Math.floor(i / 2)];
  const fit = Math.min(108, (900 / s.words.measure(verb, "monoBold", 100)) * 100);
  s.word(verb, 0, -430, {
    voice: "monoBold",
    size: fit,
    color: mul3(ORANGE, 1.1 + 0.5 * pulse(k, 5)),
    alpha: 1 - ramp(last, 0.05, 0.3),
    glitch: i % 2 === 0 ? 0.08 * pulse(k, 14) : 0,
    seed: i,
  });
  Object.assign(s.post, {
    bloom: 0.75,
    bloomFrom: 0.55,
    scan: 0.18,
    fringe: 0.02 + 0.05 * b.d,
    split: 0.003 * b.d,
    grain: 0.045,
  });
};

const TITLE = ["Ai", "Slop", "that", "Claude", "Makes"];

/** The real name of the repo this video lives in, one word per hit. */
export const repoName = (s: Stage, k: number) => {
  const b = beat(s.tick, 0.9);
  const zoomSteps = k < 7 ? 0 : k < 7.5 ? 1 : k < 8 ? 2 : 3;
  const since = k < 7 ? 0 : k < 7.5 ? k - 7 : k < 8 ? k - 7.5 : k - 8;
  const scales = [1, 1.35, 1.95, 3.1];
  const from = scales[Math.max(0, zoomSteps - 1)];
  let zoom = zoomSteps ? lerp(from, scales[zoomSteps], outExpo(since * 2.6)) : 1 + 0.012 * k;
  zoom *= 1 + inCubic(ramp(k, 8.45, 9)) * 10;
  const lone = smooth(k, 5.95, 6.3);
  const night = k >= 8;

  const paper = night ? INK : mul3(ORANGE, 1.06);
  s.backdrop({ inner: paper, outer: mul3(paper, 0.92), at: [0.5, 0.5], size: 0.8 });
  s.camera({ from: [0, 0, 60], to: [0, 0, 0] });

  const size = 360;
  const leading = 306;
  const slopY = leading - 26;
  // Zoom towards the hole in the "o" of Slop.
  const aimX = size * 0.146;
  const aimY = slopY + size * 0.135;
  const pull = zoomSteps || k > 6 ? clamp((zoom - 1) / 0.35) : 0;
  const X = -aimX * zoom * pull;
  const Y = -aimY * zoom * pull;
  s.shakeOverlay(X + b.shake[0] * 1700, Y + b.shake[1] * 1700, b.roll, zoom * (1 + (b.zoom - 1) * 0.7));

  TITLE.forEach((w, i) => {
    if (k < i) return;
    const slam = outExpo((k - i) * 2.4);
    const y = (2 - i) * leading - 26;
    const isSlop = i === 1;
    const color: RGB = isSlop
      ? mix3(INK, night ? mul3(ORANGE, 1.7) : CREAM, lone)
      : mix3(INK, mul3(ORANGE, 0.72), lone);
    if (night && !isSlop) return;
    s.word(w, 0, y, {
      voice: "gothic",
      size: size * lerp(1.5, 1, slam),
      color,
      spin: (1 - slam) * (i % 2 ? 0.12 : -0.12),
      alpha: clamp((k - i) * 8 + 0.4),
    });
  });
  const note = smooth(k, 4.9, 5.2) * (1 - smooth(k, 6.9, 7));
  s.word("(actual repo name)", 0, -806, { voice: "monoBold", size: 50, color: INK, alpha: note });
  Object.assign(s.post, {
    bloom: night ? 0.6 : 0.04,
    vignette: 0.22,
    fringe: 0.006 + 0.03 * b.d,
    split: 0.004 * b.d,
    contrast: 1.02,
    grain: 0.035,
  });
};

/** Two eyes in the dark, one step closer on each hit. */
export const darkEyes = (s: Stage, k: number) => {
  const i = Math.min(2, Math.floor(k));
  const x = fract(k);
  const b = beat(s.tick, 0.5);
  const distance = [66, 47, 33][i] - 1.6 * outExpo(x);
  const open =
    i === 0
      ? outExpo(x * 1.6)
      : i === 1
        ? 1 - Math.pow(Math.sin(clamp((x - 0.35) * 2.6) * Math.PI), 2) * 0.95
        : 1;
  s.backdrop({ inner: [0.006, 0.003, 0.0025], outer: [0.002, 0.0012, 0.0012], at: [0.5, 0.55], size: 0.3 });
  s.camera({
    from: [0, 5.4, distance],
    to: [0, 6.6, 0],
    fov: 35 / b.zoom,
    roll: b.roll,
    shake: b.shake,
    lens: 0.3,
  });
  s.light({
    rimA: { from: [-0.75, 0.75, -0.35], color: [0.5, 0.11, 0.03] },
    rimB: { from: [0.8, 0.8, -0.35], color: [0.5, 0.11, 0.03] },
    sky: [0.004, 0.002, 0.002],
    ground: [0.002, 0.001, 0.001],
  });
  menace(s, {
    eyes: Math.max(0.05, open),
    angry: [0.1, 0.35, 0.8][i],
    eyeGlow: 2 + pulse(k, 4),
    contact: 0,
    eyeColor: EYE_LIGHT,
  });
  Object.assign(s.post, { bloom: 0.6, grain: 0.05, fringe: 0.02 + 0.03 * b.d, vignette: 0.5 });
};

/** The calm before the drop. */
export const okThen = (s: Stage, k: number) => {
  s.backdrop({ inner: [0.0035, 0.002, 0.0018], outer: [0.002, 0.0012, 0.0012] });
  s.camera({ from: [0, 0, 60], to: [0, 0, 0] });
  const creep = 1 + 0.03 * k + inOut(ramp(k, 2.6, 3.6)) * 0.05;
  s.shakeOverlay(0, 0, 0, creep);
  if (k < 1.95)
    s.word("“slop”?", 0, 0, {
      voice: "serif",
      size: 118,
      alpha: smooth(k, 0.1, 0.5) * (1 - smooth(k, 1.75, 1.95)),
    });
  else s.word("ok.", 0, 0, { voice: "serif", size: 118, alpha: smooth(k, 2, 2.2) * (k < 3.55 ? 1 : 0) });
  Object.assign(s.post, { bloom: 0.35, bloomFrom: 0.5, grain: 0.05, vignette: 0.3, fringe: 0.004 });
};
