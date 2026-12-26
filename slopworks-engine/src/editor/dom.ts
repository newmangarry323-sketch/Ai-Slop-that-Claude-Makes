// Small helpers for the page: building it, menus, windows in front of everything, messages, and dragging things from one place to another.
import { icon, type Icon } from './icons';

export type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown>;
export function put(e: Element, ...children: Child[]) { for (const c of children) if (Array.isArray(c)) put(e, ...c); else if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c)); }
/** `h('button', { class: 'plain', onclick: f }, 'Text')`: names that begin with `on` are events. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); put(e, children);
  for (const [k, v] of Object.entries(props)) if (v === undefined || v === null || v === false) continue; else if (typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener); else if (k === 'value' || k === 'checked') (e as unknown as Props)[k] = v; else e.setAttribute(k, v === true ? '' : String(v)); return e;
}
/** Sets an attribute only if it is another one, because the browser works each time. */
export function set(e: Element, k: string, v: string | number | boolean | null | undefined) { const t = v === null || v === undefined || v === false ? null : v === true ? '' : String(v); if (e.getAttribute(k) === t) return; if (t === null) e.removeAttribute(k); else e.setAttribute(k, t); }
export const say = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
export function clear(e: Element) { while (e.firstChild) e.lastChild!.remove(); return e; }
/** A button with only an icon. `tip` is what it says when the mouse rests on it, and what it is called. */
export const iconButton = (name: Icon, tip: string, f: (e: MouseEvent) => void, more: Props = {}) => h('button', { type: 'button', class: 'tool', title: tip, 'aria-label': tip, onclick: f, ...more }, icon(name));
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
/** `Ctrl+Z` the way this computer writes it. */
export const keys = (s: string) => MAC ? s.replace('Ctrl+', '⌘').replace('Shift+', '⇧').replace('Alt+', '⌥') : s;
export const ctrl = (e: KeyboardEvent | MouseEvent) => MAC ? e.metaKey : e.ctrlKey;
/** Someone is writing, so letters aren't shortcuts. */
export const writing = (e: Event) => { const t = e.target as Element | null; return !!t?.closest?.('input:not([type=checkbox]):not([type=range]), textarea, select, [contenteditable]'); };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const appear = (e: Element, from: Keyframe) => { if (!calm()) e.animate([{ opacity: 0, ...from }, { opacity: 1, transform: 'none' }], { duration: 120, easing: 'cubic-bezier(.2,.8,.2,1)' }); };

// --- menus ---------------------------------------------------------------------------------------

export interface Item { text: string; /** Its shortcut. */ key?: string; icon?: Icon; do?: () => void; sub?: Items; /** Can't be chosen now. */ off?: boolean; /** Has a check mark. */ on?: boolean; /** Destroys something. */ bad?: boolean }
export type Items = (Item | '-' | null | false | undefined)[];
type Place = { x: number; y: number } | Element;
let closeMenu: (() => void) | null = null;
export const menuOpen = () => !!closeMenu;
export function closeMenus() { closeMenu?.(); }

/** Puts something at a place, but always on the page. */
function fit(e: HTMLElement, at: Place, side = false) {
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y }, w = e.offsetWidth, t = e.offsetHeight, W = innerWidth - 4, H = innerHeight - 4;
  let x = side ? r.right - 3 : r.left, y = side ? r.top - 5 : r.bottom + (at instanceof Element ? 2 : 0); if (x + w > W) x = side ? r.left - w + 3 : Math.max(4, at instanceof Element ? r.right - w : W - w); if (y + t > H) y = side ? H - t : r.top - t > 4 ? r.top - t - 2 : H - t; e.style.left = `${Math.max(4, x)}px`; e.style.top = `${Math.max(4, y)}px`;
}
/** Everything outside of it closes it. */
function outside(e: () => HTMLElement[], stop: () => void, by?: Place) { const end = new AbortController(), o = { signal: end.signal, capture: true }; addEventListener('pointerdown', x => { if (!e().some(m => m.contains(x.target as Node)) && !(by instanceof Element && by.contains(x.target as Node))) stop(); }, o); addEventListener('blur', () => { if (!document.hasFocus()) stop(); }, o); addEventListener('resize', stop, o); return end; }

/** Opens a menu. Arrow keys, Enter, Escape and first letters work in it. */
export function menu(at: Place, items: Items, o: { label?: string; done?: () => void; /** The arrow keys left and right go to the next menu. */ beside?: (by: number) => void } = {}) {
  closeMenus(); const before = document.activeElement as HTMLElement | null, levels: { el: HTMLElement; from: HTMLElement | null }[] = []; let timer = 0;
  const cut = (n: number) => { for (const l of levels.splice(n)) { l.el.remove(); if (l.from) { l.from.setAttribute('aria-expanded', 'false'); } } }, close = (back = true) => { if (closeMenu !== close) return; closeMenu = null; clearTimeout(timer); end.abort(); const inside = levels.some(l => l.el.contains(document.activeElement)); cut(0); if (back && inside) before?.focus({ preventScroll: true }); o.done?.(); };
  const show = (place: Place, list: Items, from: HTMLElement | null, focus: boolean) => {
    const el = h('div', { class: 'menu', role: 'menu', tabindex: -1, 'aria-label': o.label }), depth = levels.length; levels.push({ el, from }); from?.setAttribute('aria-expanded', 'true'); let line = false;
    for (const i of list) {
      if (!i) continue; if (i === '-') { line = !!el.childElementCount; continue; } if (line) { el.append(h('hr')); line = false; }
      const b = h('button', { type: 'button', role: i.on === undefined ? 'menuitem' : 'menuitemcheckbox', class: i.bad ? 'bad' : '', tabindex: -1, 'aria-checked': i.on, 'aria-disabled': i.off, 'aria-haspopup': i.sub && 'menu', 'aria-expanded': i.sub && 'false', 'aria-label': i.text }, h('span', { class: 'mark' }, i.on ? icon('check') : i.icon && icon(i.icon)), h('span', { class: 'what' }, i.text), i.key && h('kbd', {}, keys(i.key)), i.sub && icon('closed'));
      const go = (f: boolean) => { if (levels[depth + 1]?.from === b) return; cut(depth + 1); if (i.sub && !i.off) show(b, i.sub, b, f); }; let was = '';
      b.addEventListener('click', () => { if (i.off) return; if (i.sub) { go(true); return; } close(); i.do?.(); }); b.addEventListener('pointermove', e => { const now = `${e.clientX},${e.clientY}`; if (now === was) return; was = now; if (document.activeElement !== b) b.focus({ preventScroll: true }); clearTimeout(timer); timer = window.setTimeout(() => go(false), i.sub ? 90 : 220); });
      b.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && i.sub) { e.stopPropagation(); e.preventDefault(); cut(depth + 1); go(true); } }); el.append(b);
    }
    el.addEventListener('keydown', e => {
      const all = [...el.querySelectorAll<HTMLElement>(':scope > button')], n = all.indexOf(document.activeElement as HTMLElement), to = (i: number) => all[(i + all.length) % all.length]?.focus();
      if (e.key === 'ArrowDown') to(n + 1); else if (e.key === 'ArrowUp') to(n < 0 ? -1 : n - 1); else if (e.key === 'Home') to(0); else if (e.key === 'End') to(-1); else if (e.key === 'Escape' || e.key === 'Tab') close(); else if (e.key === 'ArrowLeft' && depth) { const f = levels[depth].from; cut(depth); f?.focus(); } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && o.beside) o.beside(e.key === 'ArrowLeft' ? -1 : 1);
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && e.key !== ' ') { const c = e.key.toLowerCase(), next = [...all.slice(n + 1), ...all.slice(0, n + 1)].find(b => b.textContent!.trim().toLowerCase().startsWith(c)); next?.focus(); } else return; e.stopPropagation(); e.preventDefault();
    });
    el.addEventListener('contextmenu', e => e.preventDefault()); document.body.append(el); fit(el, place, depth > 0); appear(el, { transform: 'translateY(-3px)' }); if (focus) (depth ? el.querySelector('button') : el)?.focus({ preventScroll: true });
  };
  const end = outside(() => levels.map(l => l.el), () => close(false), at); closeMenu = close; show(at, items, null, true);
}

/** A list to search in, for components, assets and objects. */
export interface Choice { text: string; /** Shown behind it, and found as well. */ more?: string; group?: string; icon?: Icon; picture?: () => Node | null; on?: boolean; do(): void }
export function chooser(at: Place, title: string, all: Choice[], o: { empty?: string; /** Something else to do with what was typed. */ other?: (text: string) => Choice | null; done?: () => void } = {}) {
  closeMenus(); const before = document.activeElement as HTMLElement | null, list = h('div', { class: 'choices', role: 'listbox', 'aria-label': title, id: 'choices' }), input = h('input', { type: 'text', placeholder: 'Search', 'aria-label': `Search: ${title}`, role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'choices', autocomplete: 'off', spellcheck: 'false' }), el = h('div', { class: 'menu chooser', role: 'dialog', 'aria-label': title }, h('div', { class: 'head' }, icon('search'), input), list); let shown: Choice[] = [], at0 = 0;
  const close = (back = true) => { if (closeMenu !== close) return; closeMenu = null; end.abort(); el.remove(); if (back) before?.focus({ preventScroll: true }); o.done?.(); }, take = (c: Choice | undefined) => { if (!c) return; close(); c.do(); };
  const mark = (i: number) => { at0 = Math.max(0, Math.min(shown.length - 1, i)); const rows = list.querySelectorAll('[role=option]'); rows.forEach((r, n) => { set(r, 'aria-selected', String(n === at0)); }); rows[at0]?.scrollIntoView({ block: 'nearest' }); if (rows[at0]) input.setAttribute('aria-activedescendant', rows[at0].id); };
  const draw = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(x => x), rank = (c: Choice) => { const t = c.text.toLowerCase(), m = `${t} ${c.more ?? ''} ${c.group ?? ''}`.toLowerCase(), tight = t.replaceAll(' ', ''); if (!words.every(w => m.includes(w) || tight.includes(w))) return -1; return !words.length ? 0 : t === words.join(' ') || tight === words.join('') ? 4 : t.startsWith(words[0]) || tight.startsWith(words[0]) ? 3 : t.includes(words[0]) ? 2 : 1; };
    shown = words.length ? all.map(c => [c, rank(c)] as const).filter(([, r]) => r >= 0).sort((a, b) => b[1] - a[1]).map(([c]) => c) : all; const extra = o.other?.(input.value.trim()); if (extra) shown = [...shown, extra]; clear(list); let group = '';
    shown.slice(0, 300).forEach((c, i) => { if (!words.length && c.group && c.group !== group) list.append(h('div', { class: 'group', role: 'presentation' }, group = c.group)); list.append(h('div', { role: 'option', id: `choice${i}`, 'aria-label': c.text, onpointermove: () => { if (at0 !== i) mark(i); }, onclick: () => take(c) }, c.picture?.() ?? icon(c.icon ?? 'part'), h('span', { class: 'what' }, c.text), c.more && h('span', { class: 'more' }, c.more), c.on && icon('check'))); });
    if (!shown.length) list.append(h('p', { class: 'empty' }, o.empty && !words.length ? o.empty : 'Nothing has this name.')); const on = words.length ? -1 : shown.findIndex(c => c.on); mark(Math.max(0, on));
  };
  input.addEventListener('input', draw); input.addEventListener('keydown', e => { if (e.key === 'ArrowDown') mark(at0 + 1); else if (e.key === 'ArrowUp') mark(at0 - 1); else if (e.key === 'Enter') take(shown[at0]); else if (e.key === 'Escape' || e.key === 'Tab') close(); else return; e.preventDefault(); e.stopPropagation(); });
  const end = outside(() => [el], () => close(false), at); closeMenu = close; document.body.append(el); draw(); fit(el, at); appear(el, { transform: 'translateY(-3px)' }); input.focus({ preventScroll: true });
}
/** Something of its own that opens at a place and closes like a menu. */
export function popup(at: Place, label: string, content: Node, done?: () => void) {
  closeMenus(); const before = document.activeElement as HTMLElement | null, el = h('div', { class: 'menu popup', role: 'dialog', 'aria-label': label, tabindex: -1 }, content), close = (back = true) => { if (closeMenu !== close) return; closeMenu = null; end.abort(); el.remove(); if (back) before?.focus({ preventScroll: true }); done?.(); };
  el.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); close(); } }); const end = outside(() => [el], () => close(false), at); closeMenu = close; document.body.append(el); fit(el, at); appear(el, { transform: 'translateY(-3px)' }); el.focus({ preventScroll: true }); return close;
}

// --- windows in front of everything -------------------------------------------------------------------

export interface Choose { text: string; main?: boolean; bad?: boolean; /** Gives back false to stay open. */ do?: () => boolean | void | Promise<boolean | void> }
export function dialog(title: string, body: Child, buttons: Choose[], o: { wide?: boolean; done?: () => void } = {}) {
  closeMenus(); const before = document.activeElement as HTMLElement | null, close = () => { if (!el.isConnected) return; el.close(); el.remove(); before?.focus?.({ preventScroll: true }); o.done?.(); };
  const make = (b: Choose) => { const e = h('button', { type: b.main ? 'submit' : 'button', class: b.main ? 'main' : b.bad ? 'bad' : '' }, b.text), go = async () => { if (e.getAttribute('aria-busy')) return; e.setAttribute('aria-busy', 'true'); try { if (await b.do?.() !== false) close(); } finally { e.removeAttribute('aria-busy'); } }; if (b.main) run = go; else e.addEventListener('click', () => void go()); return e; }; let run: (() => Promise<void>) | null = null;
  const el = h('dialog', { class: o.wide ? 'wide' : '', 'aria-label': title, oncancel: (e: Event) => { e.preventDefault(); close(); }, onkeydown: (e: KeyboardEvent) => e.stopPropagation() }, h('form', { method: 'dialog', onsubmit: (e: Event) => { e.preventDefault(); void run?.(); } }, h('header', {}, h('h2', {}, title), iconButton('close', 'Close', close)), h('div', { class: 'body' }, body), h('footer', {}, buttons.map(make))));
  document.body.append(el); el.showModal(); appear(el, { transform: 'translateY(6px)' }); const first = el.querySelector<HTMLInputElement>('.body input:not([type=radio]):not([type=checkbox]), .body textarea, .body select') ?? el.querySelector<HTMLElement>('button.main'); first?.focus(); if (first instanceof HTMLInputElement) first.select(); return { el, close };
}
/** Asks for a name. */
export function ask(title: string, value: string, ok: string, f: (name: string) => void, text?: string) {
  const input = h('input', { type: 'text', value, 'aria-label': 'Name', autocomplete: 'off', spellcheck: 'false' }); dialog(title, [text && h('p', {}, text), h('label', { class: 'row' }, h('span', {}, 'Name'), input)], [{ text: 'Cancel' }, { text: ok, main: true, do: () => { const name = input.value.trim(); if (!name) { input.focus(); return false; } f(name); return true; } }]);
}

// --- messages -------------------------------------------------------------------------------------------

const messages = h('div', { class: 'toasts', role: 'log', 'aria-label': 'Messages', 'aria-live': 'polite' });
/** What was said about something isn't true any more. */
export function settled(about: string) { for (const t of [...messages.children]) if ((t as HTMLElement).dataset.about === about) t.remove(); }
/** Says something in the corner. `bad`: it stays until it is closed, or until what it is `about` is settled. */
export function toast(text: string, o: { bad?: boolean; about?: string; button?: string; do?: () => void } = {}) {
  if (!messages.isConnected) document.body.append(messages); for (const t of [...messages.children]) if ((t as HTMLElement).dataset.text === text) t.remove(); while (messages.childElementCount > 2) messages.firstElementChild!.remove(); let timer = 0;
  const gone = () => { clearTimeout(timer); t.remove(); }, wait = () => { clearTimeout(timer); if (!o.bad) timer = window.setTimeout(gone, o.button ? 8000 : 4500); }, t = h('div', { class: `toast ${o.bad ? 'bad' : ''}`, 'data-text': text, 'data-about': o.about, onpointerenter: () => clearTimeout(timer), onpointerleave: wait, onfocusin: () => clearTimeout(timer), onfocusout: wait }, o.bad && icon('error'), h('span', {}, text), o.button && h('button', { type: 'button', onclick: () => { gone(); o.do?.(); } }, o.button), iconButton('close', 'Close', gone)); messages.append(t); appear(t, { transform: 'translateY(8px)' }); wait();
}

// --- dragging things from one place to another ---------------------------------------------------------------

/** What is being dragged. The rest is up to whoever starts it. */
export interface Load { kind: string; text: string; icon: Icon; list: unknown[] }
/** A place to drop things. `over` says whether this can be dropped here, and shows where. */
export interface Zone { over(l: Load, e: PointerEvent): boolean; drop(l: Load, e: PointerEvent): void; leave?(): void }
const zones = new WeakMap<Element, Zone>(); let dragged: Load | null = null;
export const dragging = () => dragged;
export function zone(e: Element, z: Zone) { zones.set(e, z); }
/** Starts to drag as soon as the mouse moves a little with its button down. */
export function draggable(e: HTMLElement, load: (e: PointerEvent) => Load | null) {
  e.addEventListener('pointerdown', down => {
    if (down.button || dragged) return; const end = new AbortController(), o = { signal: end.signal, capture: true }; let l: Load | null = null, ghost: HTMLElement | null = null, over: Zone | null = null, last = down, roll = 0;
    const stop = () => { end.abort(); clearInterval(roll); over?.leave?.(); ghost?.remove(); dragged = null; document.body.classList.remove('dragging'); }, look = (x: PointerEvent) => { let z: Zone | null = null; for (let t = document.elementFromPoint(x.clientX, x.clientY); t && !z; t = t.parentElement) { const c = zones.get(t); if (c?.over(l!, x)) z = c; } if (over && over !== z) over.leave?.(); over = z; ghost!.classList.toggle('no', !z); };
    addEventListener('pointermove', x => {
      last = x; if (!l) { if (Math.hypot(x.clientX - down.clientX, x.clientY - down.clientY) < 5) return; l = load(down); if (!l) { stop(); return; } dragged = l; ghost = h('div', { class: 'ghost' }, icon(l.icon), l.text); document.body.append(ghost); document.body.classList.add('dragging'); getSelection()?.removeAllRanges(); roll = window.setInterval(() => scroll(last), 30); }
      x.preventDefault(); ghost!.style.transform = `translate(${x.clientX + 12}px,${x.clientY + 10}px)`; look(x);
    }, o);
    addEventListener('pointerup', x => { const z = over, was = l; if (was) { look(x); addEventListener('click', stopClick, true); setTimeout(() => removeEventListener('click', stopClick, true)); } const to = was ? over ?? z : null; stop(); if (was && to) to.drop(was, x); }, o);
    addEventListener('pointercancel', stop, o); addEventListener('keydown', k => { if (k.key === 'Escape' && l) { k.stopPropagation(); k.preventDefault(); stop(); } }, o);
  });
}
/** Letting go isn't a click on what the drag began with. */
const stopClick = (e: Event) => e.stopPropagation();
/** Lists move on by themselves when something is held at their edge. */
function scroll(e: PointerEvent) { const s = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.scroll'); if (!s) return; const r = s.getBoundingClientRect(), d = e.clientY < r.top + 24 ? -10 : e.clientY > r.bottom - 24 ? 10 : 0; if (d) s.scrollTop += d; }

/** Follows the mouse until its button is let go. */
export function hold(down: PointerEvent, move: (e: PointerEvent) => void, up?: (e: PointerEvent | null) => void, cursor = '') {
  const end = new AbortController(), o = { signal: end.signal, capture: true }, stop = (e: PointerEvent | null) => { end.abort(); document.documentElement.style.cursor = ''; up?.(e); }; document.documentElement.style.cursor = cursor;
  addEventListener('pointermove', e => { if (e.pointerId === down.pointerId) move(e); }, o); addEventListener('pointerup', e => { if (e.pointerId === down.pointerId) stop(e); }, o); addEventListener('pointercancel', () => stop(null), o);
}
/** The line between two windows, which makes one larger and the other smaller. */
export function splitter(label: string, tall: boolean, get: () => number, to: (size: number) => void, turn = 1) {
  const e = h('div', { class: `split ${tall ? 'tall' : 'flat'}`, role: 'separator', tabindex: 0, 'aria-label': label, 'aria-orientation': tall ? 'vertical' : 'horizontal', 'aria-valuenow': Math.round(get()) }), go = (n: number) => { to(n); set(e, 'aria-valuenow', Math.round(get())); };
  e.addEventListener('pointerdown', d => { if (d.button) return; d.preventDefault(); const was = get(), at = tall ? d.clientX : d.clientY; hold(d, m => go(was + ((tall ? m.clientX : m.clientY) - at) * turn), undefined, tall ? 'col-resize' : 'row-resize'); });
  e.addEventListener('keydown', k => { const d = { ArrowLeft: -16, ArrowUp: -16, ArrowRight: 16, ArrowDown: 16 }[k.key]; if (d) { k.preventDefault(); go(get() + d * turn); } }); return e;
}
