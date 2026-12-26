import { Mathf } from './mathf';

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

  get grayscale() { return 0.299 * this.r + 0.587 * this.g + 0.114 * this.b; }
  Equals(o: unknown) { return o instanceof Color && o.r === this.r && o.g === this.g && o.b === this.b && o.a === this.a; }
  ToString() { return `RGBA(${[this.r, this.g, this.b, this.a].map(c => c.toFixed(3)).join(', ')})`; }
  ToHex() { return '#' + [this.r, this.g, this.b].map(c => Math.round(Mathf.Clamp01(c) * 255).toString(16).padStart(2, '0')).join(''); }
  /** For the 2D canvas. */
  _css(alpha = 1) { return `rgba(${Math.round(this.r * 255)},${Math.round(this.g * 255)},${Math.round(this.b * 255)},${Mathf.Clamp01(this.a * alpha)})`; }
  $clone() { return new Color(this.r, this.g, this.b, this.a); }
  $hash() { return `${this.r},${this.g},${this.b},${this.a}`; }

  static Lerp(a: Color, b: Color, t: number) {
    t = Mathf.Clamp01(t);
    return new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t);
  }
  static HSVToRGB(h: number, s: number, v: number) {
    const f = (n: number) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return new Color(f(5), f(3), f(1), 1);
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

/** sRGB channel (what you pick) to linear light (what lighting maths needs). */
export const toLinear = (c: number) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
