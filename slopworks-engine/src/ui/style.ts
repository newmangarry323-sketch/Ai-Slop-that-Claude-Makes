// How the parts of `OnGUI` look: styles, the skin that has one of each, and fonts.
import { assetKind, EngineObject, plainName, state } from '../core/index';
import { Color, Rect, Vector2 } from '../math/index';
import { Texture2D } from '../render/index';
import type { FontUse, Surface } from './surface';
import { drawText, layout, type TextLook } from './text';

export const SYSTEM_FONT = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export class Font extends EngineObject {
  _family = SYSTEM_FONT;
  /** A font that is installed on the computer the game runs on, if it is. */
  static CreateDynamicFontFromOSFont(name: string, _size = 0) { const f = new Font(); f._name = name; f._family = `"${name.replace(/["\\]/g, '')}", ${SYSTEM_FONT}`; return f; }
}
let fonts = 0; const loaded = new WeakMap<object, { bytes: Uint8Array; family: string }>();
/** For whoever draws: called when a font has arrived. */
export const fontArrived = new Set<() => void>();
assetKind({
  type: 'Font', ends: ['.ttf', '.otf', '.woff', '.woff2'], lasting: true,
  async prepare(r) {
    if (!r.bytes || loaded.get(r)?.bytes === r.bytes || typeof FontFace === 'undefined') return; const family = `Slopworks font ${++fonts}`;
    try { const f = new FontFace(family, r.bytes as Uint8Array<ArrayBuffer>); await f.load(); document.fonts.add(f); loaded.set(r, { bytes: r.bytes, family }); for (const g of fontArrived) g(); } catch { state.engine.warn(`'${r.path}' isn't a font that can be read.`); }
  },
  load(r, _, known) { const f = new Font(); f._name = plainName(r.path); const l = loaded.get(r); if (l) f._family = `"${l.family}", ${SYSTEM_FONT}`; known(f); },
});

/** Text with a picture, and what to say when the mouse is over it. */
export class GUIContent {
  text: string; image: Texture2D | null; tooltip: string;
  constructor(text: string | Texture2D | GUIContent | null = '', image: Texture2D | string | null = null, tooltip = '') {
    if (text instanceof GUIContent) { this.text = text.text; this.image = text.image; this.tooltip = text.tooltip; return; }
    this.text = typeof text === 'string' ? text : ''; this.image = text instanceof Texture2D ? text : image instanceof Texture2D ? image : null; this.tooltip = typeof image === 'string' ? image : tooltip;
  }
  static get none() { return new GUIContent(); }
}
export type Content = string | Texture2D | GUIContent | null;
export const contentOf = (c: Content) => c instanceof GUIContent ? c : new GUIContent(c);

export class RectOffset {
  constructor(public left = 0, public right = 0, public top = 0, public bottom = 0) { }
  get horizontal() { return this.left + this.right; } get vertical() { return this.top + this.bottom; }
  _copy() { return new RectOffset(this.left, this.right, this.top, this.bottom); }
}
export class GUIStyleState {
  textColor = new Color(1, 1, 1); background: Texture2D | null = null; private readonly first = this.textColor;
  /** Whether a script chose this colour. States without one take that of `normal`. */
  get _chosen() { const c = this.textColor; return c !== this.first || c.r !== 1 || c.g !== 1 || c.b !== 1 || c.a !== 1; }
  _copy() { const s = new GUIStyleState(); if (this._chosen) s.textColor = this.textColor.$clone(); s.background = this.background; return s; }
}
const STATES = ['normal', 'hover', 'active', 'focused', 'onNormal', 'onHover', 'onActive', 'onFocused'] as const;
/** How parts without a picture of their own are drawn. */
type Shape = '' | 'box' | 'button' | 'field' | 'toggle' | 'track' | 'thumb';

const SHADES = { box: [18, 20, 26, 0.72], button: [58, 64, 78, 0.95], over: [78, 86, 104, 0.98], down: [38, 42, 52, 1], on: [52, 96, 160, 1], field: [12, 13, 17, 0.92], edge: [255, 255, 255, 0.13], focus: [104, 168, 255, 0.9], track: [10, 11, 14, 0.85], thumb: [170, 178, 196, 1], bright: [226, 232, 244, 1] };
const shade = (s: keyof typeof SHADES, by: Color) => { const [r, g, b, a] = SHADES[s]; return new Color(r / 255 * by.r, g / 255 * by.g, b / 255 * by.b, a * by.a); };

export class GUIStyle {
  name = ''; fontSize = 0; fontStyle = 0; alignment = 0; wordWrap = false; richText = true; font: Font | null = null; fixedWidth = 0; fixedHeight = 0; contentOffset = new Vector2();
  padding = new RectOffset(); margin = new RectOffset();
  /** How many pixels at each side of the background picture keep their size. */
  border = new RectOffset();
  normal = new GUIStyleState(); hover = new GUIStyleState(); active = new GUIStyleState(); focused = new GUIStyleState(); onNormal = new GUIStyleState(); onHover = new GUIStyleState(); onActive = new GUIStyleState(); onFocused = new GUIStyleState();
  _shape: Shape = '';
  /** The skin's font counts for styles without one. */
  static _font: Font | null = null;
  constructor(from: GUIStyle | string | null = null) { const s = typeof from === 'string' ? null : from; if (s) this._take(s); }
  _take(s: GUIStyle) {
    for (const k of ['name', 'fontSize', 'fontStyle', 'alignment', 'wordWrap', 'richText', 'font', 'fixedWidth', 'fixedHeight', '_shape'] as const) (this as Record<string, unknown>)[k] = s[k];
    this.contentOffset = s.contentOffset.$clone(); for (const k of ['padding', 'margin', 'border'] as const) this[k] = s[k]._copy(); for (const k of STATES) this[k] = s[k]._copy();
  }
  static get none() { return new GUIStyle(); }
  _use(): FontUse { return { family: (this.font ?? GUIStyle._font)?._family ?? SYSTEM_FONT, size: this.fontSize || 13, bold: (this.fontStyle & 1) > 0, italic: (this.fontStyle & 2) > 0 }; }
  _look(): TextLook { return { font: this._use(), wrap: this.wordWrap, rich: this.richText, alignment: this.alignment }; }

  CalcSize(c: Content): Vector2 {
    const { text, image } = contentOf(c), l = text ? layout(ruler(), text, { ...this._look(), wrap: false }, 0) : { width: 0, height: 0 }, gap = image && text ? 4 : 0; const w = l.width + (image ? image.width + gap : 0) + this.padding.horizontal, h = Math.max(l.height, image?.height ?? 0) + this.padding.vertical;
    return new Vector2(this.fixedWidth || w, this.fixedHeight || h);
  }
  CalcHeight(c: Content, width: number): number { const { text, image } = contentOf(c); return this.fixedHeight || Math.max(layout(ruler(), text, this._look(), width - this.padding.horizontal).height, image?.height ?? 0) + this.padding.vertical; }

  _state(hover: boolean, active: boolean, on: boolean, focus: boolean): Pick<GUIStyleState, 'textColor' | 'background'> {
    const pick = (a: GUIStyleState, b: GUIStyleState, c: GUIStyleState, d: GUIStyleState, n: GUIStyleState) => { const s = active ? c : focus ? d : hover ? b : a; return { textColor: s._chosen ? s.textColor : a._chosen ? a.textColor : this.normal.textColor, background: s.background ?? n.background }; };
    return on ? pick(this.onNormal, this.onHover, this.onActive, this.onFocused, this.onNormal.background ? this.onNormal : this.normal) : pick(this.normal, this.hover, this.active, this.focused, this.normal);
  }
  /** Draws the background and the content. `tint` is for all, `back` and `front` for the background and the content. */
  _draw(s: Surface, r: Rect, c: Content, how: { hover?: boolean; active?: boolean; on?: boolean; focus?: boolean }, tint: Color, back: Color, front: Color) {
    const { hover = false, active = false, on = false, focus = false } = how, st = this._state(hover, active, on, focus), b = times(tint, back); if (this.fixedWidth || this.fixedHeight) r = new Rect(r.x, r.y, this.fixedWidth || r.width, this.fixedHeight || r.height);
    if (st.background) slices(s, st.background, r, this.border, b); else shape(s, this._shape, r, b, hover, active, on, focus);
    const { text, image } = contentOf(c), p = this.padding, inner = new Rect(r.x + p.left + this.contentOffset.x, r.y + p.top + this.contentOffset.y, r.width - p.horizontal, r.height - p.vertical), f = times(tint, front);
    if (image) { const k = Math.min(1, inner.width / image.width, inner.height / image.height), w = image.width * k, h = image.height * k, x = text ? inner.x : inner.x + (inner.width - w) * (this.alignment % 3) / 2, y = inner.y + (inner.height - h) * Math.floor((text ? 3 : this.alignment) / 3) / 2; s.picture(image, WHOLE, new Rect(x, y, w, h), f); inner.xMin = x + w + 4; }
    if (text) { const look = this._look(); drawText(s, layout(s, text, look, inner.width), look, inner, times(f, st.textColor)); }
  }
  /** `style.Draw(rect, content, isHover, isActive, on, hasKeyboardFocus)` */
  Draw(r: Rect, c: Content, hover = false, active = false, on = false, focus = false) { drawNow?.(this, r, c, { hover, active, on, focus }); }
}
/** Set by gui.ts: draws a style right away, when it is time to draw. */
export let drawNow: ((style: GUIStyle, r: Rect, c: Content, how: object) => void) | null = null;
export const setDraw = (f: typeof drawNow) => { drawNow = f; };
/** Set by ui.ts: what measures text. */
let ruler: () => Surface; export const setRuler = (f: () => Surface) => { ruler = f; };

export const WHOLE = new Rect(0, 0, 1, 1);
export const times = (a: Color, b: Color) => new Color(a.r * b.r, a.g * b.g, a.b * b.b, a.a * b.a);
/** A picture whose edges keep their size. */
export function slices(s: Surface, t: Texture2D, r: Rect, b: RectOffset, tint: Color) {
  if (!b.horizontal && !b.vertical) { s.picture(t, WHOLE, r, tint); return; }
  const k = Math.min(1, r.width / Math.max(1, b.horizontal), r.height / Math.max(1, b.vertical)), xs = [0, b.left, t.width - b.right, t.width], ys = [0, b.bottom, t.height - b.top, t.height], X = [r.x, r.x + b.left * k, r.xMax - b.right * k, r.xMax], Y = [r.yMax, r.yMax - b.bottom * k, r.y + b.top * k, r.y];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const w = xs[i + 1] - xs[i], h = ys[j + 1] - ys[j]; if (w > 0 && h > 0 && X[i + 1] > X[i] && Y[j] > Y[j + 1]) s.picture(t, new Rect(xs[i] / t.width, ys[j] / t.height, w / t.width, h / t.height), new Rect(X[i], Y[j + 1], X[i + 1] - X[i], Y[j] - Y[j + 1]), tint); }
}
function shape(s: Surface, k: Shape, r: Rect, by: Color, hover: boolean, active: boolean, on: boolean, focus: boolean) {
  if (!k) return; const edge = () => s.box(r, shade('edge', by), 5, 1);
  if (k === 'box') { s.box(r, shade('box', by), 6); s.box(r, shade('edge', by), 6, 1); }
  else if (k === 'button') { s.box(r, shade(active ? 'down' : on ? 'on' : hover ? 'over' : 'button', by), 5); edge(); }
  else if (k === 'field') { s.box(r, shade('field', by), 5); if (focus) s.box(r, shade('focus', by), 5, 1.5); else edge(); }
  else if (k === 'track') s.box(r.width > r.height ? new Rect(r.x, r.y + r.height / 2 - 2.5, r.width, 5) : new Rect(r.x + r.width / 2 - 2.5, r.y, 5, r.height), shade('track', by), 2.5);
  else if (k === 'thumb') s.box(r, shade(active || hover ? 'bright' : 'thumb', by), Math.min(r.width, r.height) / 2);
  else { const q = new Rect(r.x, r.y + (r.height - 16) / 2, 16, 16); s.box(q, shade(on ? 'on' : hover ? 'over' : 'field', by), 4); s.box(q, shade('edge', by), 4, 1); if (on) s.box(new Rect(q.x + 4.5, q.y + 4.5, 7, 7), shade('bright', by), 2); }
}

const make = (name: string, set: Partial<GUIStyle>) => { const s = Object.assign(new GUIStyle(), set); s.name = name; return s; };
/** One style for each kind of control. */
export class GUISkin {
  font: Font | null = null;
  label = make('label', { wordWrap: true }); box = make('box', { _shape: 'box', alignment: 1, padding: new RectOffset(6, 6, 5, 5), wordWrap: true });
  button = make('button', { _shape: 'button', alignment: 4, padding: new RectOffset(6, 6, 3, 3) }); toggle = make('toggle', { _shape: 'toggle', alignment: 3, padding: new RectOffset(22, 0, 0, 0) });
  textField = make('textfield', { _shape: 'field', alignment: 3, padding: new RectOffset(7, 7, 3, 3), richText: false }); textArea = make('textarea', { _shape: 'field', padding: new RectOffset(7, 7, 5, 5), wordWrap: true, richText: false });
  horizontalSlider = make('horizontalslider', { _shape: 'track' }); horizontalSliderThumb = make('horizontalsliderthumb', { _shape: 'thumb', fixedWidth: 14 }); verticalSlider = make('verticalslider', { _shape: 'track' }); verticalSliderThumb = make('verticalsliderthumb', { _shape: 'thumb', fixedHeight: 14 });
  verticalScrollbar = make('verticalscrollbar', { fixedWidth: 12 }); verticalScrollbarThumb = make('verticalscrollbarthumb', { _shape: 'thumb' });
  FindStyle(name: string): GUIStyle | null { const n = name.toLowerCase(); return (Object.values(this) as unknown[]).find(s => s instanceof GUIStyle && s.name === n) as GUIStyle ?? null; }
  GetStyle(name: string): GUIStyle { return this.FindStyle(name) ?? this.label; }
}
