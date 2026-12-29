/**
 * 2023. Before the drop everything is a quiet book: paper, ink, one orange, a serif.
 * The one trick here is honest scale: a page is 250 x 400 cells = 100,000, one cell per
 * token, so Claude 2's context window is drawn at true size and Claude 2.1 gets two pages.
 */
import { type G, CX, CY, H, W, at, circle, fill, rrect, spark, text } from "../engine/draw";
import {
  TAU,
  clamp,
  fract,
  hash,
  hit,
  inCubic,
  inExpo,
  lerp,
  outCubic,
  pulse,
  smooth,
  snap,
  span,
  track,
} from "../engine/math";
import { petalPath } from "./trillium";
import { textPath } from "../engine/font";
import { CLAY, INK, LEAF, LEAF_DARK, PAPER } from "../engine/palette";
import { launch, prettyDate } from "../timeline";
import type { Scene } from "./index";

const FAINT = "#DDD7C9";
const longDate = (iso: string) => {
  const [m, rest] = [prettyDate(iso).slice(0, 3), prettyDate(iso).slice(3)];
  const full: Record<string, string> = { MAR: "March", JUL: "July", AUG: "August", NOV: "November" };
  return full[m] + rest;
};

/** Launch 1. A title page. The starburst grows by one step on every kick until it swallows the page. */
export const first: Scene = {
  id: "1. Claude",
  color: CLAY,
  at: 0,
  len: 8,
  draw: (g, b) => {
    const l = launch(1);
    fill(g, PAPER);
    const grow = [1, 1, 1, 1, 1.22, 1.55, 2.1, 3.1][Math.min(7, Math.floor(b))];
    const was = [2.6, 1, 1, 1, 1, 1.22, 1.55, 2.1][Math.min(7, Math.floor(b))];
    const out = inExpo(span(b, 7.55, 8));
    const s = lerp(was, grow, hit(fract(b), b < 1 ? 9 : 12, 8)) * (1 + out * 14);
    const cy = lerp(700, CY, smooth(span(b, 4, 7.4)));
    // wordmark, one letter per sixteenth
    const word = "Claude";
    const size = 306;
    const base = 1322;
    const leave = inCubic(span(b, 5.6, 6.4));
    let x = 0;
    const adv: number[] = [];
    for (const ch of word) {
      adv.push(x);
      x += measure(g, ch, size);
    }
    const x0 = CX - x / 2;
    g.save();
    g.beginPath();
    g.rect(0, base - 330, W, 420);
    g.clip();
    Array.from(word).forEach((ch, i) => {
      const e = hit(b - 1 - i * 0.25, 9, 6);
      if (e > 0) text(g, ch, x0 + adv[i], base + (1 - e) * 340 + leave * 460, size, INK, { face: "serif", g: 0.12 });
    });
    g.restore();
    const line = hit(b - 3, 8, 3);
    const gone = 1 - leave;
    if (line > 0 && gone > 0) {
      rrect(g, CX - 60 * line, 1436 + leave * 500, 120 * line, 5, 2.5, CLAY);
      g.globalAlpha = clamp((b - 3) * 5);
      text(g, longDate(l.date), CX, 1532 + leave * 500, 66, INK, { face: "serif", align: "center", g: 0.2 });
      text(g, l.fact[0], CX, 1612 + leave * 500, 58, INK, { face: "italic", align: "center", g: 0.1 });
      g.globalAlpha = 1;
    }
    spark(g, CX, cy, 330 * s, (snap(b) * TAU) / 12, CLAY);
    if (out > 0) circle(g, CX, cy, 1500 * Math.pow(out, 2.2), CLAY);
  },
};
const widths = new Map<string, number>();
const measure = (g: G, ch: string, size: number) => {
  const k = ch + size;
  let w = widths.get(k);
  if (w === undefined) {
    w = SERIF_ADV[ch] * size;
    widths.set(k, w);
  }
  void g;
  return w;
};
import raw from "../engine/fontdata.json";
const serif = (raw as unknown as { serif: { upem: number; glyphs: Record<string, { a: number[] }> } }).serif;
const SERIF_ADV: Record<string, number> = Object.fromEntries(
  Array.from("Claude").map((c) => [c, lerp(serif.glyphs[c].a[0], serif.glyphs[c].a[1], 0.12) / serif.upem]),
);

/** A numeral rendered as a 250 x 400 bitmap: ink cells inside the glyph, faint cells outside. */
const pages = new Map<string, HTMLCanvasElement>();
const page = (s: string, size: number, dx: number, dy: number, on: string, off: string) => {
  const key = [s, size, dx, dy, on, off].join("|");
  let c = pages.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = 250;
  c.height = 400;
  const p = c.getContext("2d", { willReadFrequently: true }) as G;
  p.fillStyle = "#fff";
  p.fillRect(0, 0, 250, 400);
  p.fillStyle = "#000";
  p.beginPath();
  textPath(p, s, 125 + dx, 200 + dy, size, { face: "serif", align: "center", g: 0.55 });
  p.fill();
  const d = p.getImageData(0, 0, 250, 400);
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = rgb(on);
  const B = rgb(off);
  for (let i = 0; i < d.data.length; i += 4) {
    const inside = d.data[i] < 128;
    const m = inside ? A : B;
    const n = (hash(i) - 0.5) * (inside ? 74 : 30); // every cell gets its own shade
    d.data[i] = m[0] + n;
    d.data[i + 1] = m[1] + n;
    d.data[i + 2] = m[2] + n;
  }
  p.putImageData(d, 0, 0);
  pages.set(key, c);
  return c;
};
let gapTile: HTMLCanvasElement | null = null;
/** Draw a page at (x, y) with s px per cell, filled in reading order up to `n` cells. */
const drawPage = (g: G, img: HTMLCanvasElement, x: number, y: number, s: number, n: number, gapColor: string) => {
  const cells = clamp(n, 0, 100000);
  const rows = Math.floor(cells / 250);
  const rest = cells - rows * 250;
  g.imageSmoothingEnabled = s < 3;
  if (rows > 0) g.drawImage(img, 0, 0, 250, rows, x, y, 250 * s, rows * s);
  if (rest > 1) g.drawImage(img, 0, rows, rest, 1, x, y + rows * s, rest * s, s);
  g.imageSmoothingEnabled = true;
  if (!gapTile) {
    gapTile = document.createElement("canvas");
    gapTile.width = gapTile.height = 4;
  }
  const t = gapTile.getContext("2d") as G;
  t.clearRect(0, 0, 4, 4);
  t.fillStyle = gapColor;
  t.fillRect(3, 0, 1, 4);
  t.fillRect(0, 3, 4, 1);
  const pat = g.createPattern(gapTile, "repeat") as CanvasPattern;
  pat.setTransform(new DOMMatrix([s / 4, 0, 0, s / 4, x, y]));
  // faint at small scale: strong gridlines shimmer when the video itself is scaled
  g.globalAlpha = s >= 9 ? 1 : s >= 3 ? 0.3 : 0.4;
  g.fillStyle = pat;
  g.fillRect(x, y, 250 * s, (rows + (rest > 1 ? 1 : 0)) * s);
  g.globalAlpha = 1;
};
const count = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Launch 2. 100,000 tokens, one cell each, read in from the top. Together they draw the 2. */
export const second: Scene = {
  id: "2. Claude 2",
  color: CLAY,
  at: 8,
  len: 8,
  steady: true,
  draw: (g, b) => {
    const l = launch(2);
    fill(g, PAPER);
    // a quarter of the page on each of the first four kicks
    const n = b < 0 ? 0 : 25000 * Math.min(4, Math.floor(b) + outCubic(span(fract(b), 0, 0.5)));
    const beat = Math.floor(b);
    const ink = b >= 4 && beat % 2 === 1 ? CLAY : INK;
    // last two kicks: go in close enough to see single tokens
    const z =
      track(
        b,
        [
          [-1, 1],
          [6, 3.4],
          [7, 13],
        ],
        9,
        5,
      ) *
      (1 + 3 * inExpo(span(b, 7.7, 8)));
    const s = 4 * z;
    const fx = 716;
    const fy = 940;
    const x = fx - (fx - 40) * z;
    const y = fy - (fy - 306) * z;
    drawPage(g, page(" ", 10, 0, 0, FAINT, "#F0ECE2"), x, y, s, 100000, PAPER);
    drawPage(g, page("2", 418, 0, 140, ink, FAINT), x, y, s, n, PAPER);
    if (n < 99999) rrect(g, x - 24, y + Math.floor(n / 250) * s - 5, 1048, 10, 5, CLAY);
    const up = (1 - hit(b, 10, 6)) * -330 - inCubic(span(b, 5.9, 6.3)) * 420;
    g.fillStyle = PAPER;
    if (b > 5.8 && b < 6.4) g.fillRect(-100, -300, W + 200, 600 + up);
    text(g, "Claude 2", 40, 186 + up, 168, INK, { face: "serif", g: 0.15 });
    text(g, longDate(l.date), 46, 272 + up, 62, INK, { face: "serif", g: 0.25 });
    text(g, `${count(n)} tokens`, W - 42, 272 + up, 66, CLAY, { face: "serif", align: "right", g: 0.75 });
  },
  fx: () => ({ slip: 0 }),
};

/** Launch 3. The kick doubles; so does the pace. */
export const instant: Scene = {
  id: "3. Claude Instant 1.2",
  color: CLAY,
  at: 16,
  len: 8,
  draw: (g, b) => {
    const l = launch(3);
    fill(g, PAPER);
    const tick = b < 0 ? 0 : Math.floor(b * 2) + hit(fract(b * 2) * 0.5, 16, 9);
    const rows = 9;
    const rh = 232;
    const lean = -0.1 * hit(b - 4, 8, 5);
    const mid = hit(b - 4, 9, 6);
    at(g, CX, CY, lean, 1 + 0.12 * mid, () => {
      for (let r = 0; r < rows; r++) {
        const y = (r - (rows - 1) / 2) * rh;
        const dir = r % 2 ? 1 : -1;
        const seen = clamp((b * 8 - Math.abs(r - 4) * 0.8 + 1) * 1.5);
        if (seen <= 0) continue;
        const step = 214;
        const shift = ((tick * step * dir * (1 + mid * 0.5)) % 880) + dir * (1 - seen) * 900;
        for (let k = -2; k < 3; k++)
          text(g, "Instant", k * 880 + shift - 340 + r * 97, y + 78, 268, r % 3 === 1 ? CLAY : INK, {
            face: "italic",
            g: 0.25,
          });
      }
    });
    // plate
    const e = hit(b - 0.5, 10, 7);
    if (e > 0) {
      const h = 640 * e;
      g.save();
      g.beginPath();
      g.rect(0, CY - h / 2, W, h);
      g.clip();
      fill(g, CLAY);
      const n = pulse(b * 2, 3.4);
      text(g, "Instant 1.2", CX + (1 - e) * 500, CY + 6, 192, PAPER, { face: "italic", align: "center", g: 0.5 });
      text(g, longDate(l.date), CX, CY + 122, 72, PAPER, { face: "serif", align: "center", g: 0.35 });
      text(g, "86.7% on GSM8K", CX, CY + 214, 62, PAPER, { face: "italic", align: "center", g: 0.3 });
      [-292, -262, -226, 252, 276, 300].forEach((dy, i) => {
        const v = fract(hash(i) + tick * 0.37);
        rrect(g, -300 + v * 1700, CY + dy, 420 * (0.35 + n) * (0.4 + hash(i * 3)), 7, 3.5, "rgba(250,249,245,.7)");
      });
      g.restore();
    }
  },
};

/** Launch 4. Drum roll: the second 100,000 cells arrive in sixteen chunks. */
export const twoPages: Scene = {
  id: "4. Claude 2.1",
  color: CLAY,
  at: 24,
  len: 4,
  steady: true,
  draw: (g, b) => {
    const l = launch(4);
    const heat = span(b, 0, 4);
    fill(g, INK);
    const step = b < 0 ? 0 : Math.min(16, Math.floor(b * 4) + 1);
    const z = lerp(1.9, 1, hit(b, 6, 2));
    const jx = (hash(step * 3) - 0.5) * 34 * heat * Math.exp(-6 * fract(b * 4));
    const jy = (hash(step * 5) - 0.5) * 34 * heat * Math.exp(-6 * fract(b * 4));
    g.save();
    // start on page one, pull back until both pages are in frame
    g.translate(lerp(CX, 282, (z - 1) / 0.9 > 0 ? 1 - (z - 1) / 0.9 : 1) + jx, 700 + jy);
    g.scale(z, z);
    g.translate(-282, -700);
    const s = 2;
    drawPage(g, page("2", 330, 4, 108, INK, "#EDE8DC"), 32, 300, s, 100000, "rgba(20,20,19,.16)");
    drawPage(g, page(".1", 330, 2, 108, CLAY, "#EDE8DC"), 548, 300, s, step * 6250, "rgba(20,20,19,.16)");
    g.restore();
    text(g, "Claude 2.1", CX, 1352, 196, PAPER, { face: "serif", align: "center", g: 0.15 });
    text(g, longDate(l.date), CX, 1462, 70, PAPER, { face: "serif", align: "center", g: 0.25 });
    text(g, `${count(100000 + step * 6250)} tokens`, CX, 1600, 104 + 10 * Math.exp(-7 * fract(b * 4)), "#E9906F", {
      face: "serif",
      align: "center",
      g: 0.75,
    });
  },
  fx: (b, base) => ({ slip: base.slip * 0.6 + b * 0.8, bulge: base.bulge + b * 0.01 }),
};

/** The music stops. Everything falls into a seed; the seed becomes a trillium in bud. Then half a beat of dark. */
export const bud: Scene = {
  id: "the break: a bud",
  color: LEAF,
  at: 28,
  len: 4,
  steady: true,
  draw: (g, b) => {
    fill(g, LEAF_DARK);
    const cy = 1000;
    if (b < 0.7) {
      // the token cells collapse into one point
      const fall = inCubic(span(b, -0.1, 0.62));
      for (let i = 0; i < 1100; i++) {
        const x0 = 32 + hash(i) * 1016;
        const y0 = 300 + hash(i + 999) * 800;
        const d = clamp(fall * 1.3 - hash(i * 7) * 0.3);
        const q = 13 * (1 - d * 0.7);
        const a = d * 2.2;
        const dx = (x0 - CX) * (1 - d);
        const dy = (y0 - cy) * (1 - d);
        rrect(
          g,
          CX + dx * Math.cos(a) - dy * Math.sin(a) - q / 2,
          cy + dx * Math.sin(a) + dy * Math.cos(a) - q / 2,
          q,
          q,
          2,
          i % 4 ? PAPER : CLAY,
        );
      }
    }
    const rise = hit(b - 0.62, 4.2, 2.2);
    const swell = smooth(span(b, 1.9, 3.5));
    const shake = swell * 10 * Math.sin(b * 71);
    const clench = hit(b - 3.55, 9, 3);
    // stem: one fixed curve, revealed from the ground up; the bud rides its tip
    const curve = (t: number): [number, number] => [
      CX - 70 * Math.sin(t * Math.PI) * (1 - t * 0.3),
      lerp(H + 80, cy + 70, t),
    ];
    if (rise > 0) {
      const tip = curve(Math.min(1, rise));
      g.strokeStyle = LEAF;
      g.lineWidth = 34;
      g.lineCap = "round";
      g.beginPath();
      for (let i = 0; i <= 24; i++) {
        const [x, y] = curve((i / 24) * Math.min(1, rise));
        if (i) g.lineTo(x + shake * 0.4 * (i / 24), y);
        else g.moveTo(x, y);
      }
      g.stroke();
      // the whorl of three leaves under every trillium
      const leaf = hit(b - 1.0, 5, 4) * 640;
      for (const [rot, c] of [
        [0.02, "#0A4A35"],
        [-1.16, "#0F6B4B"],
        [1.2, "#0F6B4B"],
      ] as const)
        at(g, tip[0] + shake * 0.3, tip[1] + 210, rot + Math.sin(b * 40) * 0.006 * swell, leaf, () => {
          petalPath(g, 0.36);
          g.fillStyle = c;
          g.fill();
          g.strokeStyle = "rgba(7,53,42,.55)";
          g.lineWidth = 0.012;
          for (const k of [-0.5, -0.2, 0.1, 0.4]) {
            g.beginPath();
            g.moveTo(0, -0.06);
            g.quadraticCurveTo(k * 0.55, -0.45, k * 0.24, -0.9);
            g.stroke();
          }
        });
      const size = (150 + 330 * swell) * hit(b - 0.7, 7, 6) * (1 - 0.8 * clench);
      if (size > 1)
        at(g, tip[0] + shake, tip[1], 0.03 * Math.sin(b * 63) * swell, size, () => {
          // white petal tips held inside green sepals
          for (const [dx, r] of [
            [-0.12, -0.13],
            [0.12, 0.13],
            [0, 0],
          ] as const)
            sliver(g, dx, r, 0.42, 1.16 + swell * 0.14, r ? "#E4DFD0" : PAPER);
          for (const [dx, r] of [
            [-0.24, -0.2],
            [0.24, 0.2],
            [0, 0.02],
          ] as const)
            sliver(g, dx, r, 0.36, 0.86, r === 0.02 ? "#1B9468" : "#137A55");
        });
    }
    const night = smooth(span(b, 3.5, 3.95));
    g.fillStyle = `rgba(3,16,12,${0.9 * night})`;
    g.fillRect(-100, -100, W + 200, H + 200);
    circle(g, CX, cy - 40, 8 * night, PAPER);
  },
  fx: (b) => ({ slip: 0.6 + 3 * span(b, 2, 3.5) }),
};
const sliver = (g: G, dx: number, rot: number, fat: number, len: number, color: string) =>
  at(g, dx, 0, rot, 1, () => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-fat, -0.2, -fat * 0.75, -len * 0.7, 0, -len);
    g.bezierCurveTo(fat * 0.75, -len * 0.7, fat, -0.2, 0, 0);
    g.fill();
  });
