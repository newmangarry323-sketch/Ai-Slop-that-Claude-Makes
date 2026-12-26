// `OnGUI`: buttons, labels and so on that a script draws by calling them. OnGUI runs once for
// everything that happened (a click, a key), and then once more to draw. That is why
// `if (GUI.Button(...))` works: it draws in one round and says yes in another.
import { ArgumentException, fail } from '../csharp/lib/exceptions';
import { Color, mat4, Matrix4x4, Rect, Vector2 } from '../math/index';
import { KeyCode } from '../input/index';
import type { Texture2D } from '../render/index';
import type { Surface } from './surface';
import { type Content, GUISkin, GUIStyle, setDraw, times, WHOLE } from './style';
import { layout } from './text';

export const EventType = { MouseDown: 0, MouseUp: 1, MouseMove: 2, MouseDrag: 3, KeyDown: 4, KeyUp: 5, ScrollWheel: 6, Repaint: 7, Layout: 8, Used: 12 } as const;
const { MouseDown, MouseUp, MouseDrag, KeyDown, KeyUp, ScrollWheel, Repaint, Used } = EventType;

/** What OnGUI is being called for. */
export class Event {
  static current: Event | null = null;
  button = 0; keyCode = 0; character = '\0'; shift = false; control = false; alt = false; clickCount = 0; delta = new Vector2();
  /** On the screen, from the top left. */
  _at = new Vector2(); /** All that was typed or pasted. */ _text = ''; rawType: number;
  constructor(public type: number = Repaint) { this.rawType = type; }
  /** From the top left of the group it is asked in. */
  get mousePosition(): Vector2 { const p = seen(this._at); return new Vector2(p.x - here.x, p.y - here.y); }
  get isKey() { return this.type === KeyDown || this.type === KeyUp; } get isMouse() { return this.type <= MouseDrag; }
  /** Nobody else gets to see it. */
  Use() { if (this.type !== Repaint) this.type = Used; }
}

/** Where a group is: its corner and what it cuts off, both on the screen (before the matrix). */
interface Place { x: number; y: number; clip: Rect | null }
let here: Place = { x: 0, y: 0, clip: null }, groups: Place[] = [];
let matrix = Matrix4x4.identity, flat = [1, 0, 0, 1, 0, 0], back = [1, 0, 0, 1, 0, 0], paper: Surface | null = null, ids = 0, named = '';
/** What the mouse holds on to, with which button, and what the keyboard writes into. Numbers count the controls in the order they are called. */
const grip = { hot: 0, button: 0, focus: 0, caret: 0, from: 0, wanted: '', found: false, name: '' };
const names = new Map<number, string>();
const seen = (p: Vector2) => new Vector2(back[0] * p.x + back[2] * p.y + back[4], back[1] * p.x + back[3] * p.y + back[5]);
const place = () => paper?.place(here.x, here.y, here.clip, flat);
const cut = (a: Rect | null, b: Rect) => { if (!a) return b; const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return new Rect(x, y, Math.max(0, Math.min(a.xMax, b.xMax) - x), Math.max(0, Math.min(a.yMax, b.yMax) - y)); };

function next() { const id = ++ids; if (named) { names.set(id, named); if (grip.wanted === named) { grip.focus = id; grip.wanted = ''; grip.caret = 1e9; } named = ''; } return id; }
/** Is the mouse there? Not when that part is cut off. */
function over(r: Rect): boolean { const e = Event.current!; if (!GUI._mouse) return false; const p = seen(e._at); return (!here.clip || here.clip.Contains(p)) && r.Contains(new Vector2(p.x - here.x, p.y - here.y)); }
const styleOf = (s: GUIStyle | string | null | undefined, usual: GUIStyle) => typeof s === 'string' ? GUI.skin.GetStyle(s) : s ?? usual;

export class GUI {
  static color = new Color(1, 1, 1); static backgroundColor = new Color(1, 1, 1); static contentColor = new Color(1, 1, 1);
  static enabled = true; static changed = false; static depth = 0; static tooltip = '';
  static skin = new GUISkin();
  /** The mouse belongs to the UI, not to looking around. */
  static _mouse = true;
  static get matrix() { return matrix.$clone(); }
  static set matrix(m: Matrix4x4) { matrix = m.$clone(); const i = mat4.invert(m.m); flat = [m.m[0], m.m[1], m.m[4], m.m[5], m.m[12], m.m[13]]; back = [i[0], i[1], i[4], i[5], i[12], i[13]]; place(); }

  // --- for ui.ts --------------------------------------------------------------------------
  static _round(e: Event, s: Surface | null, mouse: boolean) { Event.current = e; paper = s; GUI._mouse = mouse; ids = 0; names.clear(); grip.found = false; if (e.type === Repaint) GUI.tooltip = ''; }
  /** Every script starts with fresh settings, whatever the one before did. */
  static _script() { here = { x: 0, y: 0, clip: null }; groups = []; named = ''; matrix = Matrix4x4.identity; flat = [1, 0, 0, 1, 0, 0]; back = [1, 0, 0, 1, 0, 0]; GUI.color = new Color(1, 1, 1); GUI.backgroundColor = new Color(1, 1, 1); GUI.contentColor = new Color(1, 1, 1); GUI.enabled = true; GUI.changed = false; GUI.depth = 0; GUIStyle._font = GUI.skin.font; place(); }
  static _done() { const e = Event.current!; if (e.rawType === MouseUp) grip.hot = 0; if (e.type === MouseDown) grip.focus = 0; if (e.rawType === Repaint && !grip.found) grip.focus = 0; Event.current = null; paper = null; }
  static _reset() { GUI.skin = new GUISkin(); grip.hot = grip.focus = 0; grip.wanted = ''; }
  static get _hot() { return grip.hot; }

  // --- showing things -----------------------------------------------------------------------

  /** Draws in the right round, and remembers the tooltip. */
  private static show(r: Rect, c: Content, s: GUIStyle, how: { hover?: boolean; active?: boolean; on?: boolean; focus?: boolean } = {}) {
    if (Event.current!.type !== Repaint) return; if (c && typeof c === 'object' && 'tooltip' in c && c.tooltip && over(r)) GUI.tooltip = c.tooltip;
    const t = GUI.enabled ? GUI.color : new Color(GUI.color.r, GUI.color.g, GUI.color.b, GUI.color.a * 0.45); if (paper) s._draw(paper, r, c, how, t, GUI.backgroundColor, GUI.contentColor);
  }
  static { setDraw((s, r, c, how) => { if (Event.current) GUI.show(r, c, s, how); }); }
  static Label(r: Rect, c: Content, s?: GUIStyle | string | null) { GUI.show(r, c, styleOf(s, GUI.skin.label), { hover: !!s && over(r) }); }
  static Box(r: Rect, c: Content = '', s?: GUIStyle | string | null) { GUI.show(r, c, styleOf(s, GUI.skin.box), { hover: over(r) }); }
  /** `mode`: 0 fills the rectangle, 1 fills it and cuts off what doesn't fit, 2 shows all of the picture. */
  static DrawTexture(r: Rect, t: Texture2D | null, mode = 0, _blend = true, aspect = 0) {
    if (Event.current!.type !== Repaint || !paper || !t) return; const a = (aspect || t.width / t.height) / (r.width / r.height); let to = r, from = WHOLE;
    if (mode === 2) to = a > 1 ? new Rect(r.x, r.y + (r.height - r.height / a) / 2, r.width, r.height / a) : new Rect(r.x + (r.width - r.width * a) / 2, r.y, r.width * a, r.height); else if (mode === 1) from = a > 1 ? new Rect(0.5 - 0.5 / a, 0, 1 / a, 1) : new Rect(0, 0.5 - a / 2, 1, a);
    paper.picture(t, from, to, GUI.color);
  }
  /** `part`: which part of the picture, from 0 to 1, counted from its bottom left. */
  static DrawTextureWithTexCoords(r: Rect, t: Texture2D | null, part: Rect) { if (Event.current!.type === Repaint && t) paper?.picture(t, part, r, GUI.color); }

  // --- things to click -------------------------------------------------------------------------

  /** One control that can be pressed. Yes in the round in which it is let go. */
  private static press(id: number, r: Rect): boolean {
    const e = Event.current!; if (e.type === MouseDown && GUI.enabled && over(r)) { grip.hot = id; grip.button = e.button; e.Use(); }
    else if (e.type === MouseUp && grip.hot === id && e.button === grip.button) { grip.hot = 0; e.Use(); if (GUI.enabled && over(r)) { GUI.changed = true; return true; } } else if (e.type === MouseDrag && grip.hot === id) e.Use(); return false;
  }
  private static how(id: number, r: Rect, on = false) { const o = over(r), held = grip.hot === id; return { hover: GUI.enabled && o && (!grip.hot || held), active: held && o, on }; }
  static Button(r: Rect, c: Content, s?: GUIStyle | string | null): boolean { const id = next(), hit = GUI.press(id, r); GUI.show(r, c, styleOf(s, GUI.skin.button), GUI.how(id, r)); return hit; }
  /** Yes for as long as it is held. */
  static RepeatButton(r: Rect, c: Content, s?: GUIStyle | string | null): boolean { const id = next(); GUI.press(id, r); GUI.show(r, c, styleOf(s, GUI.skin.button), GUI.how(id, r)); return Event.current!.type === Repaint && grip.hot === id && over(r); }
  static Toggle(r: Rect, on: boolean, c: Content, s?: GUIStyle | string | null): boolean { const id = next(); if (GUI.press(id, r)) on = !on; GUI.show(r, c, styleOf(s, GUI.skin.toggle), GUI.how(id, r, on)); return on; }
  static Toolbar(r: Rect, selected: number, all: Content[], s?: GUIStyle | string | null) { return GUI.SelectionGrid(r, selected, all, all.length, s); }
  static SelectionGrid(r: Rect, selected: number, all: Content[], columns: number, s?: GUIStyle | string | null): number {
    if (columns < 1) fail(ArgumentException, 'SelectionGrid needs at least one column.'); const rows = Math.ceil(all.length / columns), gap = 4, w = (r.width - gap * (columns - 1)) / columns, h = (r.height - gap * (rows - 1)) / Math.max(1, rows), look = styleOf(s, GUI.skin.button);
    all.forEach((c, i) => { const id = next(), q = new Rect(r.x + i % columns * (w + gap), r.y + Math.floor(i / columns) * (h + gap), w, h); if (GUI.press(id, q)) selected = i; GUI.show(q, c, look, GUI.how(id, q, i === selected)); }); return selected;
  }
  static HorizontalSlider(r: Rect, value: number, left: number, right: number, s: GUIStyle | null = null, thumb: GUIStyle | null = null) { return GUI.slide(r, value, left, right, false, s ?? GUI.skin.horizontalSlider, thumb ?? GUI.skin.horizontalSliderThumb); }
  static VerticalSlider(r: Rect, value: number, top: number, bottom: number, s: GUIStyle | null = null, thumb: GUIStyle | null = null) { return GUI.slide(r, value, top, bottom, true, s ?? GUI.skin.verticalSlider, thumb ?? GUI.skin.verticalSliderThumb); }
  private static slide(r: Rect, value: number, a: number, b: number, down: boolean, look: GUIStyle, thumb: GUIStyle): number {
    const id = next(), e = Event.current!, size = 14, room = (down ? r.height : r.width) - size, at = room > 0 && b !== a ? Math.max(0, Math.min(1, (value - a) / (b - a))) * room : 0, knob = down ? new Rect(r.x + (r.width - size) / 2, r.y + at, size, size) : new Rect(r.x + at, r.y + (r.height - size) / 2, size, size);
    const mouse = () => { const p = e.mousePosition; return down ? p.y - r.y : p.x - r.x; }, set = () => { const v = a + (b - a) * Math.max(0, Math.min(1, (mouse() - grip.from) / Math.max(1, room))); if (v !== value) { value = v; GUI.changed = true; } };
    if (e.type === MouseDown && GUI.enabled && over(r)) { grip.hot = id; grip.button = e.button; grip.from = over(knob) ? mouse() - at : size / 2; set(); e.Use(); } else if (e.type === MouseDrag && grip.hot === id) { set(); e.Use(); } else if (e.type === MouseUp && grip.hot === id) { grip.hot = 0; e.Use(); }
    GUI.show(r, null, look); GUI.show(knob, null, thumb, { hover: over(knob), active: grip.hot === id }); return Math.fround(value);
  }

  // --- typing --------------------------------------------------------------------------------------

  static TextField(r: Rect, text: string | null, max: number | GUIStyle = -1, s?: GUIStyle | null) { return GUI.type(r, text ?? '', typeof max === 'number' ? max : -1, (typeof max === 'number' ? s : max) ?? GUI.skin.textField, ''); }
  static PasswordField(r: Rect, text: string | null, mask: string, max = -1, s?: GUIStyle | null) { return GUI.type(r, text ?? '', max, s ?? GUI.skin.textField, mask); }
  static TextArea(r: Rect, text: string | null, max: number | GUIStyle = -1, s?: GUIStyle | null) { return GUI.type(r, text ?? '', typeof max === 'number' ? max : -1, (typeof max === 'number' ? s : max) ?? GUI.skin.textArea, '', true); }
  private static type(r: Rect, text: string, max: number, s: GUIStyle, mask: string, many = false): string {
    const id = next(), e = Event.current!, mine = grip.focus === id && GUI.enabled, font = s._use(), p = s.padding, inner = r.width - p.horizontal, first = text;
    if (mine) { grip.found = true; grip.name = names.get(id) ?? ''; } grip.caret = mine ? Math.max(0, Math.min(text.length, grip.caret)) : grip.caret;
    const shown = mask ? mask.repeat(text.length) : text, wide = (n: number) => measure().width(shown.slice(0, n), font), shift = !many && mine ? Math.min(0, inner - 2 - wide(grip.caret)) : 0;
    if (e.type === MouseDown && GUI.enabled && over(r)) { grip.focus = id; grip.found = true; const x = e.mousePosition.x - r.x - p.left - shift; let n = 0; while (n < shown.length && (wide(n) + wide(n + 1)) / 2 < x) n++; grip.caret = many ? text.length : n; e.Use(); }
    if (e.type === KeyDown && mine) {
      const put = (t: string) => { const room = max >= 0 ? Math.max(0, max - text.length) : Infinity, u = t.slice(0, room); text = text.slice(0, grip.caret) + u + text.slice(grip.caret); grip.caret += u.length; };
      let used = true; switch (e.keyCode) {
        case KeyCode.Backspace: if (grip.caret) { text = text.slice(0, grip.caret - 1) + text.slice(grip.caret); grip.caret--; } break;
        case KeyCode.Delete: text = text.slice(0, grip.caret) + text.slice(grip.caret + 1); break;
        case KeyCode.LeftArrow: grip.caret = Math.max(0, grip.caret - 1); break; case KeyCode.RightArrow: grip.caret = Math.min(text.length, grip.caret + 1); break; case KeyCode.Home: grip.caret = 0; break; case KeyCode.End: grip.caret = text.length; break;
        case KeyCode.Return: case KeyCode.KeypadEnter: if (many) put('\n'); else used = false; break; case KeyCode.Escape: case KeyCode.Tab: used = false; break;
        default: if (e._text) put(many ? e._text : e._text.replace(/\s*[\r\n]+\s*/g, ' ')); else used = false;
      }
      if (used) { GUIUtility._typed = GUIUtility._time; e.Use(); }
    }
    if (e.type === Repaint && paper) {
      const style = new GUIStyle(s); style.contentOffset = new Vector2(shift, 0); GUI.show(r, null, s, { focus: mine, hover: over(r) }); const q = new Rect(r.x + p.left - 1, r.y, inner + 2, r.height), keep = here; here = { x: here.x, y: here.y, clip: cut(here.clip, new Rect(here.x + q.x, here.y + q.y, q.width, q.height)) }; place();
      style._shape = ''; for (const k of ['normal', 'hover', 'focused'] as const) style[k].background = null; GUI.show(r, shown, style, { focus: mine });
      if (mine && (GUIUtility._time - GUIUtility._typed) % 1 < 0.55) { const up = paper.up(font), h = up + paper.down(font), lines = many ? layout(paper, shown.slice(0, grip.caret), style._look(), inner).lines : null, x = lines ? lines.at(-1)!.width : wide(grip.caret) + shift, y = lines ? p.top + (lines.length - 1) * Math.max(h, font.size * 1.2) : (r.height - h) / 2; paper.box(new Rect(r.x + p.left + x, r.y + y, 1.5, h), times(GUI.color, s.normal.textColor)); }
      here = keep; place();
    }
    if (text !== first) GUI.changed = true; return text;
  }
  /** Gives the next control a name, for FocusControl. */
  static SetNextControlName(name: string) { named = name; }
  static FocusControl(name: string | null) { if (name) grip.wanted = name; else grip.focus = 0; }
  static GetNameOfFocusedControl() { return grip.focus ? grip.name : ''; }

  // --- groups -----------------------------------------------------------------------------------------

  private static enter(r: Rect, x: number, y: number) { groups.push(here); const a = new Rect(here.x + r.x, here.y + r.y, r.width, r.height); here = { x: a.x + x, y: a.y + y, clip: cut(here.clip, a) }; place(); }
  private static leave() { here = groups.pop() ?? here; place(); }
  /** What comes until EndGroup is placed inside this rectangle, and cut off at its edges. */
  static BeginGroup(r: Rect, c: Content = null, s?: GUIStyle | null) { if (c || s) GUI.Box(r, c, s ?? GUIStyle.none); GUI.enter(r, 0, 0); }
  static EndGroup() { GUI.leave(); }
  /** `content`: how large everything inside is. Gives back how far it is scrolled now. */
  static BeginScrollView(r: Rect, at: Vector2, content: Rect): Vector2 {
    const id = next(), e = Event.current!, max = Math.max(0, content.height - r.height), bar = GUI.skin.verticalScrollbar.fixedWidth || 12; let y = Math.max(0, Math.min(max, at.y));
    if (e.type === ScrollWheel && over(r) && max > 0) { y = Math.max(0, Math.min(max, y + e.delta.y / 3 * 40)); e.Use(); }
    if (max > 0) {
      const track = new Rect(r.xMax - bar, r.y, bar, r.height), size = Math.max(24, r.height * r.height / content.height), room = r.height - size, top = r.y + y / max * room, thumb = new Rect(track.x + 2, top, bar - 4, size), my = e.mousePosition.y;
      if (e.type === MouseDown && over(track) && GUI.enabled) { grip.hot = id; grip.button = e.button; grip.from = over(thumb) ? my - top : size / 2; y = Math.max(0, Math.min(1, (my - grip.from - r.y) / Math.max(1, room))) * max; e.Use(); } else if (e.type === MouseDrag && grip.hot === id) { y = Math.max(0, Math.min(1, (my - grip.from - r.y) / Math.max(1, room))) * max; e.Use(); } else if (e.type === MouseUp && grip.hot === id) { grip.hot = 0; e.Use(); }
      GUI.show(new Rect(track.x + 2, r.y + y / max * room, bar - 4, size), null, GUI.skin.verticalScrollbarThumb, { hover: over(thumb), active: grip.hot === id });
    }
    GUI.enter(new Rect(r.x, r.y, r.width - (max > 0 ? bar : 0), r.height), -content.x, -content.y - y); return new Vector2(at.x, y);
  }
  static EndScrollView() { GUI.leave(); }
}

let measure: () => Surface; export const setMeasure = (f: () => Surface) => { measure = f; };
export class GUIUtility {
  static _time = 0; static _typed = 0;
  static get hotControl() { return grip.hot; } static set hotControl(v: number) { grip.hot = v; }
  static get keyboardControl() { return grip.focus; } static set keyboardControl(v: number) { grip.focus = v; }
  /** Makes everything that comes now larger or smaller, seen from this point. */
  static ScaleAroundPivot(s: Vector2, p: Vector2) { GUIUtility.apply(s.x, 0, 0, s.y, p); }
  static RotateAroundPivot(angle: number, p: Vector2) { const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); GUIUtility.apply(c, s, -s, c, p); }
  private static apply(a: number, b: number, c: number, d: number, p: Vector2) { const m = mat4.identity(), x = p.x + here.x, y = p.y + here.y; m[0] = a; m[1] = b; m[4] = c; m[5] = d; m[12] = x - a * x - c * y; m[13] = y - b * x - d * y; GUI.matrix = new Matrix4x4(mat4.multiply(GUI.matrix.m, m)); }
}
