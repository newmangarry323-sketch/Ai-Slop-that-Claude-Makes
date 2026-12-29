/**
 * Text as geometry.
 *
 * fontdata.json holds the variable font's master outlines (see tools/bake_font.py).
 * Blending them gives any width/weight, so letters can stretch on the beat instead
 * of just being scaled.
 */
import raw from "./fontdata.json";
import { clamp } from "./math";

type Glyph = { o: string; p: number[][]; a: number[] };
type Face = {
  upem: number;
  cap: number;
  x: number;
  glyphs: Record<string, Glyph>;
  kern: Record<string, number[]>;
};
const faces = raw as unknown as { display: Face; serif: Face; italic: Face };
export type FaceName = keyof typeof faces;
export const CAP = faces.display.cap;

type Outline = { ops: string; pts: Float32Array; adv: number };
const cache = new Map<string, Outline>();

/** Blend factor per master. display: width -1..1 (50%..150%), weight 0..1. */
const weights = (face: FaceName, w: number, g: number): number[] => {
  if (face !== "display") return [1 - g, g];
  const lo = w < 0 ? -w : 0;
  const hi = w > 0 ? w : 0;
  const mid = 1 - lo - hi;
  return [lo * (1 - g), mid * (1 - g), hi * (1 - g), lo * g, mid * g, hi * g];
};
const mix = (v: number[], k: number[]) => {
  let s = 0;
  for (let i = 0; i < k.length; i++) s += v[i] * k[i];
  return s;
};

const outline = (face: FaceName, ch: string, w: number, g: number): Outline => {
  const wq = Math.round(clamp(w, -1, 1) * 512) / 512;
  const gq = Math.round(clamp(g) * 256) / 256;
  const key = `${face}|${ch}|${wq}|${gq}`;
  const hitCache = cache.get(key);
  if (hitCache) return hitCache;
  const G = faces[face].glyphs[ch] ?? faces[face].glyphs[" "];
  const k = weights(face, wq, gq);
  const n = G.p[0].length;
  const pts = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let m = 0; m < k.length; m++) if (k[m]) s += G.p[m][i] * k[m];
    pts[i] = s;
  }
  const out = { ops: G.o, pts, adv: mix(G.a, k) };
  if (cache.size > 6000) cache.clear();
  cache.set(key, out);
  return out;
};

const kern = (face: FaceName, a: string, b: string, w: number, g: number) => {
  const k = faces[face].kern[a + b];
  return k ? mix(k, weights(face, clamp(w, -1, 1), clamp(g))) : 0;
};

export type TextOpts = {
  face?: FaceName;
  /** -1 = ultra condensed, 0 = normal, 1 = ultra expanded */
  w?: number;
  /** 0 = thin, 1 = black (serif and italic: 0 = regular, 1 = extra bold) */
  g?: number;
  tracking?: number;
};
type Placed = { ch: string; x: number; o: Outline };
export type Line = { glyphs: Placed[]; left: number; right: number; adv: number };

/** Lay a string out in font units. left/right are the real ink edges. */
export const layout = (s: string, opt: TextOpts = {}): Line => {
  const { face = "display", w = 0, g = 1, tracking = 0 } = opt;
  const glyphs: Placed[] = [];
  let x = 0;
  let left = Infinity;
  let right = -Infinity;
  const chars = Array.from(s);
  chars.forEach((ch, i) => {
    const o = outline(face, ch, w, g);
    if (i > 0) x += kern(face, chars[i - 1], ch, w, g) + tracking;
    glyphs.push({ ch, x, o });
    for (let k = 0; k < o.pts.length; k += 2) {
      const px = o.pts[k] + x;
      if (px < left) left = px;
      if (px > right) right = px;
    }
    x += o.adv;
  });
  if (left === Infinity) {
    left = 0;
    right = x;
  }
  return { glyphs, left, right, adv: x };
};

/** Letters with diagonals stretch evenly; the rest stretch only along their straight sides. */
const DIAGONAL = new Set("NMKYVWXAZ472/%&".split(""));
const Z1 = [0.3, 0.42] as const;
const Z2 = [0.6, 0.72] as const;
const stretchY = (y: number, cap: number, target: number, diagonal: boolean) => {
  if (diagonal || target <= cap) return (y * target) / cap;
  const extra = target - cap;
  const f = y / cap;
  const c1 = clamp((f - Z1[0]) / (Z1[1] - Z1[0]));
  const c2 = clamp((f - Z2[0]) / (Z2[1] - Z2[0]));
  return y + extra * 0.5 * (c1 + c2);
};

export type Pen = Pick<CanvasRenderingContext2D, "moveTo" | "lineTo" | "quadraticCurveTo" | "closePath">;
/** Optional per-point warp, applied in pixels: lets a scene bend text around things. */
export type Warp = (x: number, y: number) => [number, number];

const trace = (pen: Pen, o: Outline, mx: (x: number) => number, my: (y: number) => number, warp?: Warp) => {
  const p = o.pts;
  let i = 0;
  const P = (): [number, number] => {
    const x = mx(p[i]);
    const y = my(p[i + 1]);
    i += 2;
    return warp ? warp(x, y) : [x, y];
  };
  for (const op of o.ops) {
    if (op === "M") {
      const [x, y] = P();
      pen.moveTo(x, y);
    } else if (op === "L") {
      const [x, y] = P();
      pen.lineTo(x, y);
    } else if (op === "Q") {
      const [cx, cy] = P();
      const [x, y] = P();
      pen.quadraticCurveTo(cx, cy, x, y);
    } else pen.closePath();
  }
};

/** Add ordinary text to the current path. (x, y) is the baseline start; size is font-size px. */
export const textPath = (
  pen: Pen,
  s: string,
  x: number,
  y: number,
  size: number,
  opt: TextOpts & { align?: "left" | "center" | "right"; warp?: Warp } = {},
) => {
  const face = opt.face ?? "display";
  const k = size / faces[face].upem;
  const line = layout(s, { ...opt, tracking: (opt.tracking ?? 0) / k });
  const width = (line.right - line.left) * k;
  const x0 = x - line.left * k - (opt.align === "center" ? width / 2 : opt.align === "right" ? width : 0);
  for (const gl of line.glyphs)
    trace(
      pen,
      gl.o,
      (u) => x0 + (gl.x + u) * k,
      (v) => y - v * k,
      opt.warp,
    );
  return width;
};
/**
 * Elastic row: make `s` fill the box exactly. The width axis does the work; if the box is
 * taller than the font can go, only the straight parts of the letters grow, so
 * bars and corners keep their thickness.
 */
export const rowPath = (
  pen: Pen,
  s: string,
  x: number,
  y: number,
  W: number,
  H: number,
  opt: { g?: number; gap?: number; maxStretchX?: number; warp?: Warp; only?: number } = {},
) => {
  if (W < 2 || H < 2) return;
  const g = opt.g ?? 1;
  const cap = CAP;
  const k = H / cap;
  const at = (w: number) => {
    const l = layout(s, { w, g });
    return (l.right - l.left) * k;
  };
  const wl = at(-1);
  const wm = at(0);
  const wh = at(1);
  let w: number;
  let sx = 1;
  let extraTrack = 0;
  if (W <= wl) {
    w = -1;
    sx = W / wl;
  } else if (W <= wm) w = -1 + (W - wl) / (wm - wl);
  else if (W <= wh) w = (W - wm) / (wh - wm);
  else {
    w = 1;
    sx = Math.min(W / wh, opt.maxStretchX ?? 1.35);
    const n = Array.from(s).length;
    if (n > 1) extraTrack = (W - wh * sx) / (n - 1) / (k * sx);
  }
  const line = layout(s, { w, g, tracking: extraTrack });
  const kx = k * sx;
  // Vertical: keep stroke scale equal to the horizontal scale, stretch the rest.
  const ky = Math.min(k, kx);
  const target = H / ky;
  const single = Array.from(s).length === 1 && W > wh;
  const inkW = (line.right - line.left) * kx;
  const x0 = x - line.left * kx + (single ? (W - inkW) / 2 : 0);
  line.glyphs.forEach((gl, i) => {
    if (opt.only !== undefined && opt.only !== i) return;
    const diag = DIAGONAL.has(gl.ch);
    trace(
      pen,
      gl.o,
      (u) => x0 + (gl.x + u) * kx,
      (v) => y + H - stretchY(v, cap, target, diag) * ky,
      opt.warp,
    );
  });
};
