// The fields of the Inspector, one for every kind of value that a component can have. A field can stand for several things at the same time, and then changes all of them.
import type { FieldInfo, FieldType } from '../csharp/compiler';
import { build, builtinIds, copy, type EngineObject, fileName, fresh, GameObject, isScript, itemsOf, state } from '../engine';
import { Bounds, Color, Quaternion, Rect, Vector3 } from '../math/index';
import { chooser, type Choice, clear, draggable, h, hold, iconButton, type Items, type Load, menu, popup, say, set, zone } from './dom';
import type { Desk } from './desk';
import { fileIcon, icon } from './icons';
import { calc, labelOf, tidy } from './words';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
/** One value on one or more things. */
export interface Slot {
  name: string; /** What stands in front of it, if that is shorter. */ short?: string; type: FieldType; info: Partial<FieldInfo>;
  get(): Any[];
  /** `f` makes the new value out of the old one. `more`: there is more to come, and all of it is one step. */
  set(f: (old: Any, i: number) => Any, more?: boolean): void;
  /** What the menu on its name offers besides copying. */
  menu?(): Items;
  /** It isn't what the prefab says. */
  own?(): boolean;
}
export interface Field { el: HTMLElement; /** Shows what the value is now. */ update(): void }
const same = (a: Any, b: Any): boolean => a === b || a !== a && b !== b || !!a && !!b && typeof a === 'object' && typeof a.Equals === 'function' && a.Equals(b), one = (v: Any[]) => v.every(x => same(x, v[0]));
const clamp = (x: number, lo = -Infinity, hi = Infinity) => Math.max(lo, Math.min(hi, x));
/** So that the menu of one field can put its value into another. */
let copied: { type: string; value: Any } | null = null;
const kindName = (t: FieldType): string => t.k === 'list' ? `list of ${kindName(t.of)}` : 'name' in t ? t.name : t.k === 'float' || t.k === 'double' || t.k === 'int' ? 'number' : t.k;

// --- parts that fields are made of --------------------------------------------------------------------

interface Num { el: HTMLInputElement; update(): void; /** Pulling at this changes the number. */ grab(handle: HTMLElement): void }
interface Limits { whole?: boolean; min?: number; max?: number }
/** A field for a number. It can calculate, and the arrow keys change it a little. */
function number(name: string, get: () => number[], to: (f: (old: number) => number, more?: boolean) => void, o: Limits, done: () => void): Num {
  const el = h('input', { type: 'text', class: 'num', inputmode: 'decimal', 'aria-label': name, autocomplete: 'off', spellcheck: 'false' }); let shown = '';
  const fix = (n: number) => { n = clamp(n, o.min, o.max); return o.whole ? Math.round(n) : n; }, update = () => { if (document.activeElement === el && el.value !== shown) return; const v = get(), t = v.length && one(v) ? tidy(v[0]) : ''; el.placeholder = t ? '' : '–'; if (el.value !== t || shown !== t) { shown = el.value = t; if (document.activeElement === el) el.select(); } };
  const take = () => { if (el.value === shown) return; const t = el.value, now = get()[0] ?? 0; if (calc(t, now) === null) { el.value = shown; return; } shown = ''; to(old => fix(calc(t, old)!)); el.value = shown = tidy(get()[0]); };
  el.addEventListener('focus', () => el.select()); el.addEventListener('blur', () => { take(); update(); });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') { take(); el.select(); } else if (e.key === 'Escape') { el.value = shown; el.blur(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { take(); const by = (e.key === 'ArrowUp' ? 1 : -1) * (o.whole ? e.shiftKey ? 10 : 1 : e.shiftKey ? 1 : e.altKey ? 0.01 : 0.1); to(old => fix(Number(tidy(old + by))), true); shown = el.value = tidy(get()[0]); el.select(); } else return; e.preventDefault(); e.stopPropagation();
  });
  return {
    el, update, grab(handle) {
      handle.classList.add('grab'); handle.addEventListener('pointerdown', d => {
        if (d.button) return; d.preventDefault(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); const start = get(), size = Math.abs(start[0] ?? 0), step = o.whole ? 0.1 : o.max !== undefined && o.min !== undefined ? (o.max - o.min) / 250 : size > 20 ? 0.1 : 0.02; let moved = 0, i = 0;
        hold(d, m => { moved += (m.clientX - d.clientX - moved); i = 0; const by = moved * step * (m.shiftKey ? 5 : m.altKey ? 0.1 : 1); to(() => fix(Number((start[i++] + by).toFixed(m.altKey ? 3 : 2))), true); update(); }, done, 'ew-resize');
      });
    },
  };
}
const check = (name: string, get: () => boolean[], to: (v: boolean) => void) => { const el = h('input', { type: 'checkbox', 'aria-label': name, onchange: () => to(el.checked) }); return { el, update() { const v = get(); el.indeterminate = !one(v); el.checked = !!v[0]; } }; };
/** One of several. */
export function select(name: string, all: [value: string, text: string][], get: () => string[], to: (v: string) => void): { el: HTMLSelectElement; update(): void } {
  const el = h('select', { 'aria-label': name, onchange: () => { if (el.value !== '\0') to(el.value); } }, all.map(([v, t]) => h('option', { value: v }, t))), mixed = h('option', { value: '\0' }, '–');
  return { el, update() { const v = get(); if (one(v) && all.some(([x]) => x === v[0])) { mixed.remove(); if (el.value !== v[0]) el.value = v[0]; } else { if (!mixed.isConnected) el.prepend(mixed); el.value = '\0'; } } };
}
/** A button that shows a choice of several and opens a menu with check marks. */
function choices(name: string, text: () => string, items: () => Items) { const words = h('span', {}), el = h('button', { type: 'button', class: 'pick', 'aria-label': name, 'aria-haspopup': 'menu', onclick: () => menu(el, items(), { label: name }) }, words, icon('open')); return { el, update() { say(words, text()); el.title = text(); } }; }

const label = (s: Slot) => h('span', { class: 'label', title: s.info.tooltip ?? s.info.doc ?? '' }, s.short ?? s.name);
/** A name on the left, and what belongs to it on the right. */
function row(s: Slot, control: HTMLElement | HTMLElement[], parts: { update(): void }[], name = label(s)): Field {
  const el = h('div', { class: 'field' }, name, h('div', { class: 'value' }, control)); if (s.info.space) el.style.marginTop = `${s.info.space}px`;
  el.addEventListener('contextmenu', e => { if ((e.target as Element).closest('input[type=text], textarea')) return; e.preventDefault(); fieldMenu(s, e); }); return { el, update() { for (const p of parts) p.update(); el.classList.toggle('own', !!s.own?.()); } };
}
function fieldMenu(s: Slot, e: MouseEvent) {
  const t = kindName(s.type), v = s.get()[0]; menu({ x: e.clientX, y: e.clientY }, [{ text: 'Copy value', do: () => { copied = { type: t, value: copy(v, s.type, x => x) }; } }, { text: 'Paste value', off: copied?.type !== t, do: () => s.set(() => copy(copied!.value, s.type, x => x)) }, '-', ...s.menu?.() ?? []]);
}

// --- colours -----------------------------------------------------------------------------------------------

const hex2 = (n: number) => Math.round(clamp(n, 0, 1) * 255).toString(16).padStart(2, '0');
export const css = (c: Color) => `rgb(${[c.r, c.g, c.b].map(x => Math.round(clamp(x, 0, 1) * 255)).join(' ')} / ${clamp(c.a, 0, 1)})`, hexOf = (c: Color) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}${c.a < 1 ? hex2(c.a) : ''}`;
/** `#fa0`, `#ffaa00` or `#ffaa0080`. */
export function colorFrom(text: string): Color | null { let t = text.trim().replace(/^#/, ''); if (/^[\da-f]{3,4}$/i.test(t)) t = [...t].map(c => c + c).join(''); if (!/^([\da-f]{6}|[\da-f]{8})$/i.test(t)) return null; const n = [0, 2, 4, 6].map(i => i < t.length ? parseInt(t.slice(i, i + 2), 16) / 255 : 1); return new Color(n[0], n[1], n[2], n[3]); }
function toHsv(c: Color): [number, number, number] { const { r, g, b } = c, hi = Math.max(r, g, b), d = hi - Math.min(r, g, b), a = !d ? 0 : hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d; return [(a / 6 + 1) % 1, hi ? d / hi : 0, hi]; }
function fromHsv(a: number, s: number, v: number, alpha: number): Color { const f = (n: number) => { const k = (n + a * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return new Color(f(5), f(3), f(1), alpha); }
function colorPicker(at: Element, name: string, now: Color, to: (c: Color) => void, done: () => void) {
  let [a, s, v] = toHsv(now), alpha = now.a; const dot = h('i'), area = h('div', { class: 'area', role: 'slider', tabindex: 0, 'aria-label': 'Strength and brightness', 'aria-valuetext': '' }, dot), text = h('input', { type: 'text', class: 'hex', 'aria-label': 'Colour code', spellcheck: 'false', autocomplete: 'off' }), old = h('button', { type: 'button', class: 'old', title: 'Back to this one', 'aria-label': 'Back to the old colour', onclick: () => use(now, true) }), fresh = h('i', { class: 'new' });
  const bar = (label: string, cls: string, get: () => number, put: (x: number) => void) => { const el = h('input', { type: 'range', min: 0, max: 1, step: 0.001, class: cls, 'aria-label': label, oninput: () => { put(Number(el.value)); change(); } }); return { el, update() { el.value = String(get()); } }; }, hue = bar('Hue', 'hue', () => a, x => { a = x; }), clearer = bar('How solid', 'alpha', () => alpha, x => { alpha = x; });
  const show = () => { const c = fromHsv(a, s, v, alpha), solid = css(fromHsv(a, s, v, 1)); area.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${css(fromHsv(a, 1, 1, 1))})`; dot.style.left = `${s * 100}%`; dot.style.top = `${(1 - v) * 100}%`; dot.style.background = solid; clearer.el.style.setProperty('--c', solid); fresh.style.background = css(c); if (document.activeElement !== text) text.value = hexOf(c); hue.update(); clearer.update(); };
  const change = () => { to(fromHsv(a, s, v, alpha)); show(); }, use = (c: Color, all = false) => { const [x, y, z] = toHsv(c); if (y && z) a = x; s = y; v = z; if (all) alpha = c.a; change(); }; old.style.background = css(now);
  area.addEventListener('pointerdown', d => { d.preventDefault(); area.focus(); const r = area.getBoundingClientRect(), go = (e: PointerEvent) => { s = clamp((e.clientX - r.left) / r.width, 0, 1); v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1); change(); }; go(d); hold(d, go); });
  area.addEventListener('keydown', e => { const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!by) return; e.preventDefault(); s = clamp(s + by[0] * 0.02, 0, 1); v = clamp(v + by[1] * 0.02, 0, 1); change(); }); text.addEventListener('input', () => { const c = colorFrom(text.value); if (c) use(c, text.value.replace('#', '').length > 7); }); text.addEventListener('focus', () => text.select());
  const Dropper = (window as Any).EyeDropper; popup(at, name, h('div', { class: 'colours' }, area, hue.el, clearer.el, h('div', { class: 'line' }, old, fresh, text, Dropper && iconButton('drop', 'Take a colour from the screen', () => { new Dropper().open().then((r: Any) => { const c = colorFrom(r.sRGBHex); if (c) use(c); }, () => { }); }))), done); show(); text.focus(); text.select();
}

// --- one field for each kind of value --------------------------------------------------------------------------

const AXES: Record<string, string[]> = { Vector2: ['x', 'y'], Vector2Int: ['x', 'y'], Vector3: ['x', 'y', 'z'], Vector3Int: ['x', 'y', 'z'], Quaternion: ['x', 'y', 'z'], Rect: ['x', 'y', 'width', 'height'] };
/** Two to four numbers next to each other. */
export function numbers(s: Slot, axes: string[], seal: () => void, whole = false, read = (v: Any, k: string): number => v[k], write = (v: Any, k: string, n: number): Any => { const c = v.$clone(); c[k] = n; return c; }): Field {
  const all = axes.map(k => { const name = h('b', { class: k }, k.length > 1 ? k[0].toUpperCase() : k.toUpperCase()), n = number(`${s.name} ${k.length > 1 ? k : k.toUpperCase()}`, () => s.get().map(v => read(v, k)), (f, more) => s.set(v => write(v, k, f(read(v, k))), more), { whole }, seal); n.grab(name); return { el: h('span', { class: 'axis' }, name, n.el), update: n.update }; });
  return row(s, h('div', { class: `axes n${axes.length}` }, all.map(a => a.el)), all);
}

export function field(s: Slot, d: Desk): Field {
  const { type: t, info } = s, seal = () => d.ed.history.seal();
  switch (t.k) {
    case 'bool': { const c = check(s.name, s.get, v => s.set(() => v)); return row(s, c.el, [c]); }
    case 'string': { const lines = info.widget === 'lines' || info.textArea, el = lines ? h('textarea', { rows: 3, 'aria-label': s.name, spellcheck: 'false' }) : h('input', { type: 'text', 'aria-label': s.name, autocomplete: 'off', spellcheck: 'false' }); el.addEventListener('input', () => s.set(() => el.value, true)); el.addEventListener('blur', () => { seal(); update(); }); el.addEventListener('keydown', e => { const k = e as KeyboardEvent; if (k.key === 'Escape' || k.key === 'Enter' && !lines) { k.stopPropagation(); el.blur(); } }); const update = () => { if (document.activeElement === el) return; const v = s.get(), text = one(v) ? v[0] ?? '' : ''; el.placeholder = one(v) ? '' : '–'; if (el.value !== text) el.value = text; }; return row(s, el, [{ update }]); }
    case 'char': { const el = h('input', { type: 'text', maxlength: 1, 'aria-label': s.name, class: 'num' }), get = () => { const v = s.get()[0]; return typeof v === 'number' ? String.fromCharCode(v) : v ?? ''; }; el.addEventListener('change', () => { const was = s.get()[0]; s.set(() => typeof was === 'number' ? el.value.charCodeAt(0) || 0 : el.value); }); return row(s, el, [{ update() { if (document.activeElement !== el) el.value = get(); } }]); }
    case 'enum': {
      if (t.flags) { const on = () => s.get()[0] as number, bits = t.names.map((n, i) => [labelOf(n), t.values[i]] as const).filter(([, v]) => v), c = choices(s.name, () => bits.filter(([, v]) => (on() & v) === v).map(([n]) => n).join(', ') || 'None', () => bits.map(([text, v]) => ({ text, on: (on() & v) === v, do: () => s.set(old => (old & v) === v ? old & ~v : old | v) }))); return row(s, c.el, [c]); }
      const c = select(s.name, t.names.map((n, i) => [String(t.values[i]), labelOf(n)]), () => s.get().map(String), v => s.set(() => Number(v))); return row(s, c.el, [c]);
    }
    case 'ref': { const r = reference(s, t.name, d); return row(s, r.el, [r]); }
    case 'value': return valueField(s, t.name, d);
    case 'list': return listField(s, t, d);
    case 'object': return info.widget === 'event' ? eventField(s, d) : objectField(s, t, d);
    default: {
      if (info.widget === 'layers') return layers(s, d); if (info.widget === 'constraints') return constraints(s);
      const whole = t.k !== 'float' && t.k !== 'double', log = info.widget === 'log', [lo, hi] = info.range ?? [info.min ?? (t.k.startsWith('u') || t.k === 'byte' ? 0 : -Infinity), Infinity], fix = (n: number) => t.k === 'float' ? Math.fround(n) : n, name = label(s), n = number(s.name, s.get, (f, more) => s.set(v => fix(f(v)), more), { whole, min: lo === -Infinity ? undefined : lo, max: hi === Infinity ? undefined : hi }, seal); n.grab(name); if (!info.range) return row(s, n.el, [n], name);
      const at = (v: number) => log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo), from = (x: number) => log ? lo * (hi / lo) ** x : lo + (hi - lo) * x, el = h('input', { type: 'range', min: 0, max: 1, step: whole ? 1 / Math.max(1, hi - lo) : 0.001, 'aria-label': `${s.name} slider`, tabindex: -1, oninput: () => { const v = from(Number(el.value)); s.set(() => fix(whole ? Math.round(v) : Number(v.toPrecision(3))), true); n.update(); el.style.setProperty('--at', el.value); }, onchange: seal });
      return row(s, h('div', { class: 'slide' }, el, n.el), [n, { update() { const x = String(clamp(at(s.get()[0] ?? 0), 0, 1)); if (el.value !== x) el.value = x; el.style.setProperty('--at', x); } }], name);
    }
  }
}

function valueField(s: Slot, type: string, d: Desk): Field {
  const seal = () => d.ed.history.seal();
  if (type === 'Color') {
    const sheet = h('i'), code = h('span', {}), el = h('button', { type: 'button', class: 'colour', 'aria-label': s.name, onclick: () => colorPicker(el, s.name, s.get()[0] as Color, c => s.set(() => c.$clone(), true), seal) }, sheet, code);
    return row(s, el, [{ update() { const v = s.get() as Color[], c = v[0]; if (!c) return; sheet.style.background = one(v) ? css(c) : ''; say(code, one(v) ? hexOf(c) : '–'); set(el, 'data-value', hexOf(c)); } }]);
  }
  if (type === 'Quaternion') return numbers(s, AXES[type], seal, false, (q: Quaternion, k) => (q.eulerAngles as Any)[k], (q: Quaternion, k, n) => { const e = q.eulerAngles as Any; e[k] = n; return Quaternion.Euler(e); });
  if (type === 'Bounds') { const part = (name: 'center' | 'size') => numbers({ ...s, name: `${s.name} ${name}`, get: () => s.get().map((b: Bounds) => b[name]), set: (f, more) => s.set((b: Bounds, i) => { const v = f(b[name], i) as Vector3; return name === 'center' ? new Bounds(v, b.size) : new Bounds(b.center, v); }, more) }, AXES.Vector3, seal), a = part('center'), b = part('size'); return { el: h('div', {}, a.el, b.el), update() { a.update(); b.update(); } }; }
  if (type === 'Rect') return numbers(s, AXES.Rect, seal, false, undefined, (r: Rect, k, n) => { const c = new Rect(r.x, r.y, r.width, r.height) as Any; c[k] = n; return c; });
  if (type === 'LayerMask') return layers({ ...s, get: () => s.get().map(m => m?.value ?? m), set: (f, more) => s.set((m, i) => { const v = f(m?.value ?? m, i); if (m && typeof m === 'object') { const c = m.$clone(); c.value = v; return c; } return v; }, more) }, d);
  return AXES[type] ? numbers(s, AXES[type], seal, type.endsWith('Int')) : row(s, h('span', { class: 'faint' }, type), []);
}
function layers(s: Slot, d: Desk): Field {
  const names = () => d.ed.project.settings.layers.map((n, i) => [n, i] as const).filter(([n]) => n), now = () => s.get()[0] as number, text = () => { const v = now(); if (v === -1) return 'Everything'; if (!v) return 'Nothing'; const on = names().filter(([, i]) => v >>> i & 1).map(([n]) => n); return on.length > 3 ? `${on.length} layers` : on.join(', ') || 'Nothing'; };
  const c = choices(s.name, text, () => [{ text: 'Everything', on: now() === -1, do: () => s.set(() => -1) }, { text: 'Nothing', on: !now(), do: () => s.set(() => 0) }, '-', ...names().map(([text, i]) => ({ text, on: !!(now() >>> i & 1), do: () => s.set(v => v ^ 1 << i) }))]); return row(s, c.el, [c]);
}
/** A Rigidbody can be kept from moving or turning along each axis. */
function constraints(s: Slot): Field {
  const line = (name: string, from: number) => { const all = ['x', 'y', 'z'].map((k, i) => { const bit = from << i, c = check(`${name} ${k.toUpperCase()}`, () => s.get().map(v => !!(v & bit)), on => s.set(v => on ? v | bit : v & ~bit)); return { el: h('label', { class: 'axis' }, c.el, h('b', { class: k }, k.toUpperCase())), update: c.update }; }); return row({ ...s, name }, h('div', { class: 'axes n3' }, all.map(a => a.el)), all); };
  const a = line('Freeze position', 2), b = line('Freeze rotation', 16); return { el: h('div', {}, a.el, b.el), update() { a.update(); b.update(); } };
}

// --- objects and assets ----------------------------------------------------------------------------------------------

/** What of something that is dragged fits into a field: an object of the scene, one of its components, or a file. */
export function fitting(l: Load, type: string, d: Desk): EngineObject | null { const e = d.ed; if (l.kind !== 'objects' && l.kind !== 'files' && l.kind !== 'component') return null; for (const x of l.list) { const o = l.kind === 'files' ? e.project.get(x as string) : x as EngineObject, fits = o && e.engine.fit(o, type); if (fits) return fits; } return null; }
export const nameOf = (o: EngineObject | null) => !o ? '' : (o instanceof GameObject ? o : (o as Any)._go ?? o)._name as string;
/** Everything that fits, to choose from. */
export function candidates(type: string, d: Desk, now: EngineObject | null, take: (o: EngineObject | null) => void): Choice[] {
  const { ed } = d, { engine, project } = ed, out: Choice[] = [{ text: 'None', icon: 'close', on: !now, do: () => take(null) }], inPrefab = ed.inPrefab;
  for (const g of engine.scene.objects()) { const o = engine.fit(g, type); if (o) out.push({ text: g._name, more: above(g), group: inPrefab ? 'In this prefab' : 'In the scene', icon: 'object', on: o === now, do: () => take(o) }); }
  for (const r of project.all()) { if (r.path.endsWith('.cs') || r.path.endsWith('.scene')) continue; const o = project.get(r.id), fits = o && engine.fit(o, type); if (fits) out.push({ text: o._name, more: r.path.slice(0, r.path.lastIndexOf('/') + 1).replace(/\/$/, ''), group: 'In the project', icon: fileIcon(r.path), picture: () => d.picture(r.id), on: fits === now, do: () => take(fits) }); if (r.path.endsWith('.glb')) for (const [text, x] of project.parts(r.id)) if (engine.fit(x, type)) out.push({ text, more: fileName(r.path), group: 'In the project', icon: 'mesh', on: x === now, do: () => take(x) }); }
  for (const id of builtinIds()) { const o = project.get(id), fits = o && engine.fit(o, type); if (fits) out.push({ text: o._name, group: 'Always there', icon: type === 'Mesh' ? 'mesh' : 'asset', on: fits === now, do: () => take(fits) }); } return out;
}
const above = (g: GameObject) => { const names: string[] = []; for (let t = g._t._parent; t; t = t._parent) names.unshift(t._go._name); return names.join(' / '); };
function reference(s: Slot, type: string, d: Desk) {
  const mark = h('span', { class: 'mark' }), words = h('span', { class: 'what' }), take = (o: EngineObject | null) => s.set(() => o), el = h('button', { type: 'button', class: 'ref', 'aria-haspopup': 'dialog', onclick: (e: MouseEvent) => { const now = s.get()[0]; if ((e.ctrlKey || e.metaKey) && now) d.show(now); else chooser(el, s.name, candidates(type, d, now, take), { empty: 'There is nothing here yet that fits.' }); }, ondblclick: () => { const now = s.get()[0]; if (now) d.show(now); } }, mark, words, icon('target')); let shown: Any;
  zone(el, { over: l => { const ok = !!fitting(l, type, d); el.classList.toggle('target', ok); return ok; }, drop: l => { el.classList.remove('target'); const o = fitting(l, type, d); if (o) take(o); }, leave: () => el.classList.remove('target') }); const s2 = s.menu; s.menu = () => [{ text: 'Show it', off: !s.get()[0], do: () => d.show(s.get()[0]) }, { text: 'Clear', off: !s.get().some(x => x), do: () => take(null) }, ...s2?.() ?? []];
  return { el, update() { const v = s.get(), mixed = !one(v), o = v[0] as EngineObject | null, gone = !!o && o._dead, text = mixed ? '–' : !o ? `None (${labelOf(type)})` : gone ? `Missing (${labelOf(type)})` : nameOf(o); say(words, text); set(el, 'aria-label', `${s.name}: ${text}`); el.classList.toggle('none', !o || gone); if (o === shown && mark.firstChild) return; shown = o; const id = o?._asset ?? '', path = d.ed.project.record(id.split('#')[0])?.path; mark.replaceChildren(d.picture(id) ?? icon(path ? fileIcon(path) : o && !id ? 'object' : type === 'Mesh' ? 'mesh' : type === 'Material' ? 'material' : type === 'Texture2D' ? 'picture' : type === 'AudioClip' ? 'sound' : type === 'GameObject' || !id ? 'object' : 'asset')); } };
}

// --- lists and values with values inside -------------------------------------------------------------------------------

/** What is open stays open, also when the Inspector is built again. */
const unfolded = new Set<string>();
/** A name that can be opened. */
export function fold(key: string, name: string, open: boolean, head: (HTMLElement | null)[], make: () => { el: HTMLElement; update(): void }, tip = ''): Field & { title: HTMLElement } {
  let inside: { el: HTMLElement; update(): void } | null = null; const key2 = (open ? '!' : '') + key, isOpen = () => unfolded.has(key2) !== open, title = h('span', { class: 'what' }, name), b = h('button', { type: 'button', class: 'foldhead', 'aria-label': name, title: tip, onclick: () => { if (unfolded.has(key2)) unfolded.delete(key2); else unfolded.add(key2); show(); } }, h('span', { class: 'fold' }, icon('closed')), title), body = h('div', { class: 'inside' }), el = h('div', { class: 'folding' }, h('div', { class: 'headline' }, b, head), body);
  const show = () => { const on = isOpen(); set(b, 'aria-expanded', String(on)); body.hidden = !on; if (on && !inside) { inside = make(); body.append(inside.el); } if (on) inside!.update(); }; show(); return { el, title, update: show };
}
/** The fields of a component, of an asset, or of a value that has values inside. */
export function group(targets: () => Any[], fields: FieldInfo[], d: Desk, key: string, done: (name: string, more: string | undefined) => void, more: (f: FieldInfo) => Pick<Slot, 'menu' | 'own'> = () => ({})): Field {
  const el = h('div', { class: 'fields' }), all: Field[] = []; for (const f of fields) {
    if (f.hidden) continue; if (f.header) el.append(h('h4', {}, f.header)); const name = labelOf(f.name), slot: Slot = { name, type: f.type, info: { ...f, widget: f.widget }, get: () => targets().map(t => t?.[f.js]), set: (g, on) => { targets().forEach((t, i) => { t[f.js] = g(t[f.js], i); t._changed?.(); }); done(name, on ? `${key}.${f.js}` : undefined); }, ...more(f) }; Object.assign(slot, { key: `${key}.${f.js}` }); const x = field(slot, d); all.push(x); el.append(x.el);
  } return { el, update() { for (const f of all) f.update(); } };
}
const keyOf = (s: Slot) => (s as Slot & { key?: string }).key ?? s.name;
function objectField(s: Slot, t: Extract<FieldType, { k: 'object' }>, d: Desk): Field { return fold(keyOf(s), s.name, false, [], () => group(() => s.get().map(v => v ?? {}), t.fields, d, keyOf(s), (_, more) => s.set(v => v, !!more)), s.info.tooltip); }
/** What a value with values inside is called: by its first text, if it has one. */
const titleOf = (v: Any, t: FieldType, i: number) => { const f = t.k === 'object' ? t.fields.find(f => f.type.k === 'string') : null; return f && v?.[f.js] ? `${i}  ${v[f.js]}` : String(i); };

function listField(s: Slot, t: Extract<FieldType, { k: 'list' }>, d: Desk): Field {
  const key = keyOf(s), lists = () => s.get().map(itemsOf), change = (f: (a: Any[]) => Any[]) => s.set(l => build(t, f(itemsOf(l)), l)), count = h('span', { class: 'count' }), self = {}; let shape = -1;
  const add = iconButton('plus', `Add to ${s.name}`, () => { unfolded.add(key); change(a => [...a, a.length && t.of.k !== 'ref' ? copy(a[a.length - 1], t.of, x => x) : fresh(t.of)]); f.update(); });
  const make = () => {
    const el = h('div', { class: 'items', role: 'list', 'aria-label': s.name }); let all: Field[] = [];
    const update = () => {
      const n = Math.min(...lists().map(l => l.length)); if (n !== shape || el.childElementCount !== Math.max(1, n)) { shape = n; clear(el); all = []; for (let i = 0; i < n; i++) { const x = item(i); all.push(x); el.append(x.el); } if (!n) el.append(h('p', { class: 'empty' }, 'Empty')); } for (const x of all) x.update();
    };
    const item = (i: number): Field => {
      const at = () => lists().map(l => l[i]), slot: Slot = { name: `${s.name} ${i}`, short: String(i), type: t.of, info: { ...s.info, widget: undefined, header: undefined, tooltip: undefined, space: undefined }, get: at, set: (f, more) => s.set((l, n) => { const a = itemsOf(l); a[i] = f(a[i], n); return build(t, a, l); }, more), menu: () => [{ text: 'Copy this one', do: () => change(a => [...a.slice(0, i + 1), copy(a[i], t.of, x => x), ...a.slice(i + 1)]) }, { text: 'Remove', bad: true, do: remove }] }; Object.assign(slot, { key: `${key}[${i}]` });
      const remove = () => change(a => a.filter((_, n) => n !== i)), grip = h('span', { class: 'grip', title: 'Drag it to another place' }, icon('list')), gone = iconButton('close', `Remove ${s.name} ${i}`, remove), inner = t.of.k === 'object' ? fold(`${key}[${i}]`, titleOf(at()[0], t.of, i), false, [], () => group(at, (t.of as Extract<FieldType, { k: 'object' }>).fields, d, `${key}[${i}]`, (_, more) => s.set(l => l, !!more))) : field(slot, d), line = h('div', { class: `item ${t.of.k === 'object' ? 'big' : ''}`, role: 'listitem' }, grip, inner.el, gone);
      if (t.of.k === 'object') line.addEventListener('contextmenu', e => { if ((e.target as Element).closest('.inside')) return; e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, slot.menu!()); });
      draggable(grip, () => ({ kind: 'item', text: titleOf(at()[0], t.of, i), icon: 'list', list: [self, i] })); zone(line, { over: (l, e) => { const ok = l.kind === 'item' && l.list[0] === self, low = low2(e); line.classList.toggle('above', ok && !low); line.classList.toggle('below', ok && low); return ok; }, leave: () => line.classList.remove('above', 'below'), drop: (l, e) => { line.classList.remove('above', 'below'); const from = l.list[1] as number, to = i + (low2(e) ? 1 : 0); shape = -1; change(a => { const b = [...a], [x] = b.splice(from, 1); b.splice(to > from ? to - 1 : to, 0, x); return b; }); update(); } }); const low2 = (e: PointerEvent) => { const r = line.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
      return { el: line, update() { inner.update(); if ('title' in inner) { const x = titleOf(at()[0], t.of, i); say(inner.title as HTMLElement, x); set((inner.title as HTMLElement).parentElement!, 'aria-label', x); } } };
    };
    return { el, update };
  }, f = fold(key, s.name, itemsOf(s.get()[0]).length < 8 && t.of.k !== 'object', [count, add], make, s.info.tooltip);
  // Files and objects can be dropped onto the whole list.
  if (t.of.k === 'ref') { const { name } = t.of; zone(f.el, { over: l => { const ok = !!fitting(l, name, d); f.el.classList.toggle('target', ok); return ok; }, leave: () => f.el.classList.remove('target'), drop: l => { f.el.classList.remove('target'); const more = l.list.map(x => fitting({ ...l, list: [x] }, name, d)).filter(x => x); change(a => [...a, ...more]); } }); }
  f.el.addEventListener('contextmenu', e => { if ((e.target as Element).closest('.inside')) return; e.preventDefault(); fieldMenu(s, e); }); return { el: f.el, update() { say(count, String(Math.min(...lists().map(l => l.length)))); f.el.classList.toggle('own', !!s.own?.()); f.update(); } };
}

/** Which methods of an object's scripts a button can call: those that are public and need no more than one value. */
export function methodsOf(g: GameObject | null): { text: string; from: string }[] {
  const out: { text: string; from: string }[] = [], usual = /^(Awake|Start|Update|FixedUpdate|LateUpdate|Reset|On[A-Z].*)$/; for (const c of g?._components ?? []) {
    if (!isScript(c)) continue; const C = c.constructor as Any, text = state.engine.project.all().find(r => r.path === C.$info?.script)?.text ?? ''; for (let p = C.prototype; p && p !== Object.prototype && Object.prototype.hasOwnProperty.call(p.constructor, '$info'); p = Object.getPrototypeOf(p)) for (const n of Object.getOwnPropertyNames(p)) { const [name, ...args] = n.split('$'); if (!name || n.startsWith('_') || name === 'constructor' || usual.test(name) || args.length > 1 || typeof Object.getOwnPropertyDescriptor(p, n)?.value !== 'function' || !new RegExp(`\\bpublic\\b[^;{}=()]*\\b${name}\\s*\\(`).test(text) || out.some(o => o.text === name)) continue; out.push({ text: name, from: C.$info.name }); }
  } return out;
}
function eventField(s: Slot, d: Desk): Field {
  const calls = () => s.get().map(e => e?.calls ?? []) as { target: GameObject | null; method: string }[][], change = (f: (c: { target: GameObject | null; method: string }[]) => { target: GameObject | null; method: string }[], more?: boolean) => s.set(e => { e.calls = f(e.calls); return e; }, more), el = h('div', { class: 'event' }); let shape = '', all: Field[] = [];
  const list = h('div', { class: 'items', role: 'list', 'aria-label': s.name }); el.append(h('div', { class: 'headline' }, h('span', { class: 'label', title: s.info.tooltip ?? '' }, s.name), iconButton('plus', `Add to ${s.name}`, () => { change(c => [...c, { target: null, method: '' }]); update(); })), list);
  const update = () => {
    const now = calls()[0] ?? [], n = `${now.length}`; if (n !== shape) { shape = n; clear(list); all = now.map((_, i) => { const x = call(i); list.append(x.el); return x; }); if (!now.length) list.append(h('p', { class: 'empty' }, 'Nothing happens yet. Add an object, and choose what one of its scripts should do.')); } for (const x of all) x.update();
  };
  const call = (i: number): Field => {
    const at = () => calls().map(c => c[i]), put = (k: 'target' | 'method', v: Any) => change(c => c.map((x, n) => n === i ? { ...x, [k]: v, ...k === 'target' && !methodsOf(v).some(m => m.text === x.method) ? { method: '' } : {} } : x)), r = reference({ name: `${s.name} ${i} object`, type: { k: 'ref', name: 'GameObject' }, info: {}, get: () => at().map(c => c?.target ?? null), set: f => put('target', f(at()[0]?.target, 0)) }, 'GameObject', d);
    const m = choices(`${s.name} ${i} method`, () => at()[0]?.method || 'Choose what it does', () => { const all = methodsOf(at()[0]?.target ?? null); return all.length ? all.map(x => ({ text: x.text, on: x.text === at()[0]?.method, do: () => put('method', x.text) })) : [{ text: at()[0]?.target ? 'Its scripts have no public method for this' : 'Choose an object first', off: true }]; }); return { el: h('div', { class: 'item call', role: 'listitem' }, r.el, m.el, iconButton('close', `Remove ${s.name} ${i}`, () => change(c => c.filter((_, n) => n !== i)))), update() { r.update(); m.update(); } };
  }; return { el, update };
}
