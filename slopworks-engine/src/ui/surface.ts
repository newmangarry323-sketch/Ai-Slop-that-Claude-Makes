// What the UI draws on. In the browser that is a 2D canvas on top of the 3D picture.
import { Color, Rect } from '../math/index';
import type { Texture2D } from '../render/index';

export interface FontUse { family: string; size: number; bold: boolean; italic: boolean }
/** Positions count from the top left, in the units of `Screen.width` and `Screen.height`. */
export interface Surface {
  /** A new, empty picture. */
  begin(): void;
  end(): void;
  /** From now on, everything is moved by this much and cut off at `clip`. All of that is seen through the matrix a b c d e f. */
  place(x: number, y: number, clip: Rect | null, matrix?: number[]): void;
  /** A filled box, or with `line` only its edge. `round`: how round the corners are. */
  box(r: Rect, color: Color, round?: number, line?: number): void;
  /** `from`: which part of the texture, from 0 to 1, counted from the bottom left. */
  picture(t: Texture2D, from: Rect, to: Rect, tint: Color): void;
  /** `y` is the line that letters stand on. */
  write(text: string, x: number, y: number, font: FontUse, color: Color): void;
  width(text: string, font: FontUse): number;
  /** How far letters go above and below their line. */
  up(font: FontUse): number;
  down(font: FontUse): number;
}

/** Draws nothing. Sizes are a guess. */
export const NOWHERE: Surface = { begin() { }, end() { }, place() { }, box() { }, picture() { }, write() { }, width: (t, f) => t.length * f.size * 0.52, up: f => f.size * 0.93, down: f => f.size * 0.24 };

const css = (c: Color) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${Math.max(0, Math.min(1, c.a))})`;
const fontOf = (f: FontUse) => `${f.italic ? 'italic ' : ''}${f.bold ? 'bold ' : ''}${f.size}px ${f.family}`;
type Picture = HTMLCanvasElement | OffscreenCanvas;
const canvas = (w: number, h: number): Picture => typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });

export class CanvasSurface implements Surface {
  private readonly c: CanvasRenderingContext2D;
  /** Pixels of the canvas for one unit. */
  private scale = 1; private font = '';
  private readonly metrics = new Map<string, { up: number; down: number }>(); private readonly widths = new Map<string, number>();
  private readonly plain = new WeakMap<Texture2D, { version: number; picture: Picture }>();
  private readonly tinted = new Map<string, Picture>();
  constructor(readonly canvas: HTMLCanvasElement, private readonly units: () => number) { this.c = canvas.getContext('2d')!; }

  begin() { this.scale = this.canvas.width / this.units(); this.c.restore(); this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.clearRect(0, 0, this.canvas.width, this.canvas.height); this.c.save(); this.font = ''; this.place(0, 0, null); }
  end() { this.c.restore(); this.c.save(); }
  place(x: number, y: number, clip: Rect | null, m: number[] = [1, 0, 0, 1, 0, 0]) {
    const { c, scale: k } = this; c.restore(); c.save(); this.font = ''; c.setTransform(m[0] * k, m[1] * k, m[2] * k, m[3] * k, m[4] * k, m[5] * k);
    if (clip) { c.beginPath(); c.rect(clip.x, clip.y, Math.max(0, clip.width), Math.max(0, clip.height)); c.clip(); } c.translate(x, y);
  }
  box(r: Rect, color: Color, round = 0, line = 0) {
    const { c } = this; if (color.a <= 0) return; if (line) { c.strokeStyle = css(color); c.lineWidth = line; } else c.fillStyle = css(color);
    if (!round && !line) { c.fillRect(r.x, r.y, r.width, r.height); return; }
    const i = line / 2; c.beginPath(); if (round && 'roundRect' in c) c.roundRect(r.x + i, r.y + i, Math.max(0, r.width - line), Math.max(0, r.height - line), round); else c.rect(r.x + i, r.y + i, r.width - line, r.height - line); if (line) c.stroke(); else c.fill();
  }
  picture(t: Texture2D, from: Rect, to: Rect, tint: Color) {
    if (tint.a <= 0 || t._dead || !to.width || !to.height) return; const { c } = this, p = this.tint(t, tint), w = t.width, h = t.height; c.globalAlpha = Math.min(1, tint.a); c.imageSmoothingEnabled = t.filterMode !== 0;
    c.drawImage(p, from.x * w, (1 - from.y - from.height) * h, from.width * w, from.height * h, to.x, to.y, to.width, to.height); c.globalAlpha = 1;
  }
  /** The texture as a canvas, the right way up. */
  private upright(t: Texture2D): Picture {
    const old = this.plain.get(t); if (old?.version === t._version) return old.picture; const w = t.width, h = t.height, p = canvas(w, h), x = p.getContext('2d') as CanvasRenderingContext2D, from = t._read(), d = x.createImageData(w, h);
    for (let y = 0; y < h; y++) d.data.set(from.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); x.putImageData(d, 0, 0); this.plain.set(t, { version: t._version, picture: p }); return p;
  }
  private tint(t: Texture2D, c: Color): Picture {
    const p = this.upright(t); if (c.r >= 1 && c.g >= 1 && c.b >= 1) return p; const rgb = css(new Color(c.r, c.g, c.b, 1)), key = `${t.GetInstanceID()} ${t._version} ${rgb}`; let q = this.tinted.get(key); if (q) return q;
    q = canvas(t.width, t.height); const x = q.getContext('2d') as CanvasRenderingContext2D; x.drawImage(p, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = rgb; x.fillRect(0, 0, t.width, t.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(p, 0, 0);
    if (this.tinted.size > 200) this.tinted.delete(this.tinted.keys().next().value!); this.tinted.set(key, q); return q;
  }
  private use(f: FontUse) { const s = fontOf(f); if (s !== this.font) this.c.font = this.font = s; return s; }
  write(text: string, x: number, y: number, font: FontUse, color: Color) { if (color.a <= 0) return; this.use(font); this.c.fillStyle = css(color); const k = this.scale; this.c.fillText(text, Math.round(x * k) / k, Math.round(y * k) / k); }
  width(text: string, font: FontUse) { const key = this.use(font) + '|' + text; let w = this.widths.get(key); if (w === undefined) { if (this.widths.size > 4000) this.widths.clear(); this.widths.set(key, w = this.c.measureText(text).width); } return w; }
  private lines(font: FontUse) { const key = this.use(font); let m = this.metrics.get(key); if (!m) { const t = this.c.measureText('Mg'); this.metrics.set(key, m = { up: t.fontBoundingBoxAscent ?? font.size * 0.93, down: t.fontBoundingBoxDescent ?? font.size * 0.24 }); } return m; }
  up(font: FontUse) { return this.lines(font).up; }
  down(font: FontUse) { return this.lines(font).down; }
  /** A font was added: sizes may be different now. */
  forget() { this.widths.clear(); this.metrics.clear(); }
}
