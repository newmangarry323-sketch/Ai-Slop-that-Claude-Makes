// Something to draw the UI on without a screen.
import { type Color, Rect } from '../src/math/index';
import type { Texture2D } from '../src/render/index';
import type { FontUse, Surface } from '../src/ui/index';

/** Writes down what would be drawn. Every letter is half as wide as it is high. */
export class Paper implements Surface {
  readonly texts: { text: string; x: number; y: number; font: FontUse; color: Color }[] = []; readonly boxes: { r: Rect; color: Color; line: number }[] = []; readonly pictures: { t: Texture2D; from: Rect; to: Rect; tint: Color; clip: Rect | null }[] = [];
  private x = 0; private y = 0; private clip: Rect | null = null; private m = [1, 0, 0, 1, 0, 0];
  begin() { this.texts.length = this.boxes.length = this.pictures.length = 0; this.place(0, 0, null); } end() { }
  place(x: number, y: number, clip: Rect | null, m = [1, 0, 0, 1, 0, 0]) { this.x = x; this.y = y; this.clip = clip; this.m = m; }
  private at(r: Rect) { const [a, , , d, e, f] = this.m; return new Rect((r.x + this.x) * a + e, (r.y + this.y) * d + f, r.width * a, r.height * d); }
  box(r: Rect, color: Color, _round = 0, line = 0) { this.boxes.push({ r: this.at(r), color, line }); }
  picture(t: Texture2D, from: Rect, to: Rect, tint: Color) { this.pictures.push({ t, from, to: this.at(to), tint, clip: this.clip }); }
  write(text: string, x: number, y: number, font: FontUse, color: Color) { const p = this.at(new Rect(x, y, 0, 0)); this.texts.push({ text, x: p.x, y: p.y, font, color }); }
  width(text: string, font: FontUse) { return text.length * font.size / 2; }
  up(font: FontUse) { return font.size * 0.8; } down(font: FontUse) { return font.size * 0.2; }
  get said() { return this.texts.map(t => t.text).join('|'); }
}
