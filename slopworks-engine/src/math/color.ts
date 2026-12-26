import { Mathf } from './mathf';
import { hashOf, type Ref } from './vector';

/** Colour with channels from 0 to 1, in the same (sRGB) space as colour pickers. */
export class Color {
  r: number; g: number; b: number; a: number;
  /** `new Color()` is fully transparent, `new Color(r, g, b)` fully solid, as in Unity. */
  constructor(r = 0, g = 0, b = 0, a = arguments.length ? 1 : 0) { this.r = r; this.g = g; this.b = b; this.a = a; }

  static get white() { return new Color(1, 1, 1); }
  static get black() { return new Color(0, 0, 0); }
  static get gray() { return new Color(0.5, 0.5, 0.5); }
  static get grey() { return new Color(0.5, 0.5, 0.5); }
  static get red() { return new Color(1, 0, 0); }
  static get green() { return new Color(0, 1, 0); }
  static get blue() { return new Color(0, 0, 1); }
  static get yellow() { return new Color(1, 0.92, 0.016); }
  static get cyan() { return new Color(0, 1, 1); }
  static get magenta() { return new Color(1, 0, 1); }
  static get clear() { return new Color(0, 0, 0, 0); }

  get maxColorComponent() { return Math.max(this.r, this.g, this.b); }
  get grayscale() { return 0.299 * this.r + 0.587 * this.g + 0.114 * this.b; }
  Equals(o: unknown) { return o instanceof Color && o.r === this.r && o.g === this.g && o.b === this.b && o.a === this.a; }
  GetHashCode() { return hashOf(this.r, this.g, this.b, this.a); }
  ToString() { return `RGBA(${[this.r, this.g, this.b, this.a].map(c => c.toFixed(3)).join(', ')})`; }
  ToHex() { return '#' + [this.r, this.g, this.b].map(c => Math.round(Mathf.Clamp01(c) * 255).toString(16).padStart(2, '0')).join(''); }
  /** For the 2D canvas. */
  _css(alpha = 1) { return `rgba(${Math.round(this.r * 255)},${Math.round(this.g * 255)},${Math.round(this.b * 255)},${Mathf.Clamp01(this.a * alpha)})`; }
  $clone() { return new Color(this.r, this.g, this.b, this.a); }

  static Lerp(a: Color, b: Color, t: number) {
    t = Mathf.Clamp01(t);
    return new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t);
  }
  static LerpUnclamped(a: Color, b: Color, t: number) { return new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t); }
  static HSVToRGB(h: number, s: number, v: number) {
    const f = (n: number) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return new Color(f(5), f(3), f(1), 1);
  }
  static RGBToHSV(c: Color, h: Ref<number>, s: Ref<number>, v: Ref<number>) {
    const { r, g, b } = c, most = Math.max(r, g, b), range = most - Math.min(r, g, b); v.v = most; s.v = most ? range / most : 0;
    h.v = !range ? 0 : (((most === r ? (g - b) / range : most === g ? 2 + (b - r) / range : 4 + (r - g) / range) + 6) % 6) / 6;
  }
  static FromHex(hex: string) {
    let h = hex.replace('#', '');
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
    return new Color(n(0), n(2), n(4), h.length >= 8 ? n(6) : 1);
  }

  static op_Addition(a: Color, b: Color) { return new Color(a.r + b.r, a.g + b.g, a.b + b.b, a.a + b.a); }
  static op_Subtraction(a: Color, b: Color) { return new Color(a.r - b.r, a.g - b.g, a.b - b.b, a.a - b.a); }
  static op_Multiply(a: Color | number, b: Color | number): Color {
    if (typeof a === 'number') return Color.op_Multiply(b, a);
    if (typeof b === 'number') return new Color(a.r * b, a.g * b, a.b * b, a.a * b);
    return new Color(a.r * b.r, a.g * b.g, a.b * b.b, a.a * b.a);
  }
  static op_Division(a: Color, k: number) { return new Color(a.r / k, a.g / k, a.b / k, a.a / k); }
  static op_Equality(a: Color, b: Color) { return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) + Math.abs(a.a - b.a) < 1e-5; }
  static op_Inequality(a: Color, b: Color) { return !Color.op_Equality(a, b); }
}

const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
/** A colour with channels from 0 to 255. */
export class Color32 {
  r: number; g: number; b: number; a: number;
  constructor(r = 0, g = 0, b = 0, a = 0) { this.r = r; this.g = g; this.b = b; this.a = a; }
  static Lerp(a: Color32, b: Color32, t: number) { t = Mathf.Clamp01(t); return new Color32(byte(a.r + (b.r - a.r) * t), byte(a.g + (b.g - a.g) * t), byte(a.b + (b.b - a.b) * t), byte(a.a + (b.a - a.a) * t)); }
  static op_Implicit_Color(c: Color32) { return new Color(c.r / 255, c.g / 255, c.b / 255, c.a / 255); }
  static op_Implicit_Color32(c: Color) { return new Color32(byte(c.r * 255), byte(c.g * 255), byte(c.b * 255), byte(c.a * 255)); }
  Equals(o: unknown) { return o instanceof Color32 && o.r === this.r && o.g === this.g && o.b === this.b && o.a === this.a; }
  GetHashCode() { return hashOf(this.r, this.g, this.b, this.a); }
  ToString() { return `RGBA(${this.r}, ${this.g}, ${this.b}, ${this.a})`; }
  $clone() { return new Color32(this.r, this.g, this.b, this.a); }
}

const NAMED: Record<string, string> = { aqua: '00ffff', black: '000000', blue: '0000ff', brown: 'a52a2a', cyan: '00ffff', darkblue: '0000a0', fuchsia: 'ff00ff', gray: '808080', green: '008000', grey: '808080', lightblue: 'add8e6', lime: '00ff00', magenta: 'ff00ff', maroon: '800000', navy: '000080', olive: '808000', orange: 'ffa500', purple: '800080', red: 'ff0000', silver: 'c0c0c0', teal: '008080', white: 'ffffff', yellow: 'ffff00' };
/** `#ff8800`, `#f80`, `#ff880080` or a name. Null if it isn't a colour. */
export function parseColor(s: string): Color | null {
  let h = NAMED[s.toLowerCase()] ?? (/^#[0-9a-f]+$/i.test(s) ? s.slice(1) : ''); if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join(''); if (h.length !== 6 && h.length !== 8) return null;
  const at = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255; return new Color(at(0), at(2), at(4), h.length === 8 ? at(6) : 1);
}
/** Colours as text, for scripts. */
export class ColorUtility {
  static TryParseHtmlString(text: string | null, color: Ref<Color>): boolean { const c = parseColor(text ?? ''); color.v = c ?? new Color(1, 1, 1); return c !== null; }
  static ToHtmlStringRGB(c: Color) { return c.ToHex().slice(1).toUpperCase(); }
  static ToHtmlStringRGBA(c: Color) { return ColorUtility.ToHtmlStringRGB(c) + byte(c.a * 255).toString(16).padStart(2, '0').toUpperCase(); }
}

/** sRGB channel (what you pick) to linear light (what lighting maths needs). */
export const toLinear = (c: number) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
