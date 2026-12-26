// Things on screen that are objects in the scene: Text, Image and Button.
import { Behaviour, callMethod, type GameObject, isScript, state } from '../core/index';
import { Obj, sameDelegate } from '../csharp/runtime';
import { Color, Rect, Vector2 } from '../math/index';
import { Screen, type Texture2D } from '../render/index';
import { type Font, SYSTEM_FONT, WHOLE } from './style';
import type { Surface } from './surface';
import { drawText, layout } from './text';

/** What happens when something is clicked: calls that are set up in the Inspector, and ones that scripts add. */
export class UnityEvent extends Obj {
  calls: { target: GameObject | null; method: string }[] = [];
  private listeners: ((...a: unknown[]) => void)[] = [];
  AddListener(f: (...a: never[]) => void) { this.listeners.push(f as never); }
  RemoveListener(f: (...a: never[]) => void) { this.listeners = this.listeners.filter(l => !sameDelegate(l as never, f as never)); }
  /** Only forgets what scripts added. */
  RemoveAllListeners() { this.listeners = []; }
  GetPersistentEventCount() { return this.calls.length; }
  GetPersistentTarget(i: number) { return this.calls[i]?.target ?? null; }
  GetPersistentMethodName(i: number) { return this.calls[i]?.method ?? ''; }
  _add(target: GameObject, method: string) { this.calls.push({ target, method }); }
  Invoke(...a: unknown[]) {
    const e = state.engine;
    for (const { target, method } of this.calls) { if (!target || target._dead || !method) continue; const n = target._components.filter(c => isScript(c) && callMethod(c, method, a[0])).length; if (!n) e.warn(`Nothing on '${target.name}' has a method called '${method}'.`, target); }
    for (const f of [...this.listeners]) try { f(...a); } catch (x) { e.fail(x, null); }
  }
}

/** Sizes of things on screen are meant for a picture of this size, and grow and shrink with the real one. */
export const DESIGN = { width: 1280, height: 720 };
export const uiScale = () => Math.min(Screen.width / DESIGN.width, Screen.height / DESIGN.height);

/** Something on screen. It sits at its anchor: a corner, an edge or the middle of the screen, or of the element it is inside of. */
export class Graphic extends Behaviour {
  /** Rows from the top, in each left, middle, right: 0 is the top left, 4 the middle, 8 the bottom right. */
  anchor = 4;
  /** From the anchor; y goes up. */
  position = new Vector2(0, 0);
  /** 0 or less: as large as what it is in, less this much. */
  size = new Vector2(100, 100);
  color = new Color(1, 1, 1, 1);
  /** Higher ones are in front. */
  order = 0;

  /** Where it is, counted from the top left. */
  _rect(): Rect {
    let area: Rect | null = null; for (let t = this._go._t._parent; t && !area; t = t._parent) { const g = t._go._components.find(c => c instanceof Graphic) as Graphic | undefined; if (g) area = g._rect(); }
    const k = uiScale(), a = area ?? new Rect(0, 0, Screen.width / k, Screen.height / k), w = this.size.x > 0 ? this.size.x : Math.max(0, a.width + this.size.x), h = this.size.y > 0 ? this.size.y : Math.max(0, a.height + this.size.y);
    return new Rect(a.x + (a.width - w) * (this.anchor % 3) / 2 + this.position.x, a.y + (a.height - h) * Math.floor(this.anchor / 3) / 2 - this.position.y, w, h);
  }
  /** Whether it is in the way of the mouse. */
  get _solid() { return false; }
  _draw(_s: Surface, _r: Rect) { }
}

export class Text extends Graphic {
  text = 'New Text'; font: Font | null = null; fontSize = 24;
  /** 0 normal, 1 bold, 2 italic, 3 both. */
  fontStyle = 0; alignment = 0; wrap = true;
  /** A dark copy behind it, so that it can be read on anything. */
  shadow = false;
  constructor() { super(); this.size = new Vector2(200, 40); }
  override _draw(s: Surface, r: Rect) { write(s, r, this.text ?? '', { font: this.font, size: this.fontSize, style: this.fontStyle, alignment: this.alignment, wrap: this.wrap }, this.color, this.shadow); }
}
function write(s: Surface, r: Rect, text: string, o: { font: Font | null; size: number; style: number; alignment: number; wrap: boolean }, color: Color, shadow: boolean) {
  if (!text) return; const look = { font: { family: o.font?._family ?? SYSTEM_FONT, size: Math.max(1, o.size), bold: (o.style & 1) > 0, italic: (o.style & 2) > 0 }, wrap: o.wrap, rich: true, alignment: o.alignment }, l = layout(s, text, look, r.width);
  if (shadow) { const d = Math.max(1, o.size / 14), dark = { ...l, lines: l.lines.map(x => ({ ...x, pieces: x.pieces.map(p => ({ ...p, color: null })) })) }; drawText(s, dark, look, new Rect(r.x + d, r.y + d, r.width, r.height), new Color(0, 0, 0, color.a * 0.7)); } drawText(s, l, look, r, color);
}

export class Image extends Graphic {
  /** Without one: a plain rectangle in its colour. */
  texture: Texture2D | null = null;
  preserveAspect = false;
  /** How much of it is shown, from 0 to 1. For health bars. */
  fillAmount = 1; /** 0 from the left, 1 from the bottom. */ fillMethod = 0;
  /** The mouse doesn't get through it. */
  raycastTarget = false;
  override get _solid() { return this.raycastTarget; }
  override _draw(s: Surface, r: Rect) { face(s, r, this.texture, this.color, this.preserveAspect, this.fillAmount, this.fillMethod); }
}
function face(s: Surface, r: Rect, t: Texture2D | null, c: Color, keep: boolean, fill = 1, up = 0) {
  const f = Math.max(0, Math.min(1, fill)); if (!f) return; if (t && keep) { const k = Math.min(r.width / t.width, r.height / t.height), w = t.width * k, h = t.height * k; r = new Rect(r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h); }
  const to = up ? new Rect(r.x, r.y + r.height * (1 - f), r.width, r.height * f) : new Rect(r.x, r.y, r.width * f, r.height); if (t) s.picture(t, f < 1 ? up ? new Rect(0, 0, 1, f) : new Rect(0, 0, f, 1) : WHOLE, to, c); else s.box(to, c);
}

export class Button extends Graphic {
  text = 'Button'; font: Font | null = null; fontSize = 22; fontStyle = 0; textColor = new Color(1, 1, 1, 1);
  texture: Texture2D | null = null;
  /** Whether it can be clicked. */
  interactable = true;
  onClick = new UnityEvent();
  /** Under the mouse, and pressed. */
  _hover = false; _down = false;
  constructor() { super(); this.size = new Vector2(200, 50); this.color = new Color(0.23, 0.26, 0.32, 1); }
  override get _solid() { return true; }
  override _detach() { this._hover = this._down = false; }
  override _draw(s: Surface, r: Rect) {
    const c = this.color, k = !this.interactable ? 0.8 : this._down && this._hover ? 0.72 : this._hover ? 1.35 : 1, a = this.interactable ? 1 : 0.5, by = this.texture ? Math.min(1, k * 0.8) : k, tint = new Color(Math.min(1, c.r * by), Math.min(1, c.g * by), Math.min(1, c.b * by), c.a * a);
    if (this.texture) s.picture(this.texture, WHOLE, r, tint); else { s.box(r, tint, 7); s.box(r, new Color(1, 1, 1, 0.13 * a), 7, 1); }
    write(s, r, this.text ?? '', { font: this.font, size: this.fontSize, style: this.fontStyle, alignment: 4, wrap: true }, new Color(this.textColor.r, this.textColor.g, this.textColor.b, this.textColor.a * a), false);
  }
}
