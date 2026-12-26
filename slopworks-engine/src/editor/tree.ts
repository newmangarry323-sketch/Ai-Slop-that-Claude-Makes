// A list of rows that can be inside of each other: objects in the scene, and folders. Only the rows that can be seen are on the page, so ten thousand are no problem.
import { draggable, h, type Load, set, writing, zone } from './dom';
import { icon } from './icons';

export interface Row<T> { item: T; name: string; level: number; /** Whether what is inside is shown. Null: there is nothing inside. */ open: boolean | null }
/** Where something would be dropped. */
export type Spot = 'before' | 'inside' | 'after';
export interface TreeOptions<T> {
  label: string;
  rows(): Row<T>[];
  /** Puts the icon and the name into a row, and gives it its colours. */
  draw(r: Row<T>, el: HTMLElement): void;
  picked(item: T): boolean;
  /** `main`: the one that was clicked last. */
  pick(items: T[], main: T | null): void;
  /** `all`: with everything inside. */
  toggle(item: T, open: boolean, all: boolean): void;
  /** Double click, or Enter. */
  enter?(item: T): void;
  menu?(item: T | null, at: { x: number; y: number }): void;
  load?(item: T): Load | null;
  over?(l: Load, item: T | null, spot: Spot): boolean;
  drop?(l: Load, item: T | null, spot: Spot): void;
  rename?(item: T, name: string): void;
}
export const ROW = 22;
let count = 0;

export class Tree<T> {
  readonly el: HTMLElement; private readonly body = h('div', { class: 'rows' }); private readonly line = h('div', { class: 'dropline', hidden: true }); private readonly id = `tree${++count}`;
  private rows: Row<T>[] = []; private readonly pool: HTMLElement[] = []; private first = -1; private last: T | null = null; private from: T | null = null; private editing: HTMLInputElement | null = null; private word = ''; private typed = 0; private late: (() => void) | null = null;

  constructor(private readonly o: TreeOptions<T>) {
    this.el = h('div', { class: 'tree scroll', role: 'tree', tabindex: 0, 'aria-label': o.label, 'aria-multiselectable': 'true' }, this.body, this.line); this.el.addEventListener('scroll', () => this.paint(false), { passive: true }); new ResizeObserver(() => this.paint(false)).observe(this.el);
    this.el.addEventListener('pointerdown', e => this.down(e)); this.el.addEventListener('click', e => { if (this.at(e)) { this.late?.(); this.late = null; } }); this.el.addEventListener('dblclick', e => { const r = this.at(e); if (r && !(e.target as Element).closest('.fold')) o.enter?.(r.item); }); this.el.addEventListener('keydown', e => this.key(e));
    this.el.addEventListener('contextmenu', e => { e.preventDefault(); const r = this.at(e); if (r && !o.picked(r.item)) this.choose([r.item], r.item); o.menu?.(r?.item ?? null, { x: e.clientX, y: e.clientY }); });
    if (o.load) draggable(this.el, e => { if (this.editing || (e.target as Element).closest('.fold')) return null; const r = this.at(e); return r ? o.load!(r.item) : null; });
    if (o.over) zone(this.el, { over: (l, e) => { const [r, spot] = this.spot(e), ok = o.over!(l, r?.item ?? null, spot); this.show(ok ? r : null, spot, ok); return ok; }, drop: (l, e) => { const [r, spot] = this.spot(e); this.show(null, spot, false); o.drop!(l, r?.item ?? null, spot); }, leave: () => this.show(null, 'inside', false) });
  }

  /** Shows everything as it is now. */
  update() { this.rows = this.o.rows(); this.body.style.height = `${this.rows.length * ROW}px`; this.paint(true); }
  private paint(all: boolean) {
    const n = Math.min(this.rows.length, Math.ceil((this.el.clientHeight || 400) / ROW) + 8), first = Math.max(0, Math.min(this.rows.length - n, Math.floor(this.el.scrollTop / ROW) - 3)); if (!all && first === this.first && n === this.pool.filter(e => !e.hidden).length) return; this.first = first;
    while (this.pool.length < n) { const e = h('div', { class: 'row', role: 'treeitem' }); this.pool.push(e); this.body.append(e); } let active = '';
    this.pool.forEach((e, i) => {
      e.hidden = i >= n; if (e.hidden) return; const r = this.rows[first + i], picked = this.o.picked(r.item); e.style.transform = `translateY(${(first + i) * ROW}px)`; e.style.setProperty('--level', String(r.level)); set(e, 'id', `${this.id}-${first + i}`); set(e, 'aria-level', r.level + 1); set(e, 'aria-selected', String(picked)); set(e, 'aria-expanded', r.open === null ? null : String(r.open)); set(e, 'aria-label', r.name); if (r.item === this.last) active = e.id;
      if (this.editing && this.editing.parentElement === e) return; e.className = 'row'; e.replaceChildren(h('span', { class: `fold ${r.open === null ? 'none' : r.open ? 'open' : ''}` }, icon('closed'))); this.o.draw(r, e);
    }); set(this.el, 'aria-activedescendant', active || null);
  }
  private index(item: T | null) { return this.rows.findIndex(r => r.item === item); }
  private at(e: MouseEvent): Row<T> | null { const y = e.clientY - this.body.getBoundingClientRect().top, i = Math.floor(y / ROW); return this.rows[i] ?? null; }
  /** Makes sure that a row can be seen. */
  reveal(item: T) { const i = this.index(item); if (i < 0) return; const y = i * ROW, { scrollTop: s, clientHeight: t } = this.el; if (y < s) this.el.scrollTop = y; else if (y + ROW > s + t) this.el.scrollTop = y + ROW - t; this.last = this.from = item; }

  // --- choosing ----------------------------------------------------------------------------------

  private choose(items: T[], main: T | null) { this.last = main; if (main) this.from = main; this.o.pick(items, main); }
  private down(e: PointerEvent) {
    this.late = null; if (e.button || this.editing?.contains(e.target as Node)) return; const r = this.at(e); if (!r) { if (e.target === this.el || e.target === this.body) this.choose([], null); return; }
    if ((e.target as Element).closest('.fold') && r.open !== null) { this.o.toggle(r.item, !r.open, e.altKey); return; } const now = this.rows.filter(x => this.o.picked(x.item)).map(x => x.item);
    if (e.shiftKey && this.from !== null) { const a = this.index(this.from), b = this.index(r.item); if (a >= 0) { this.last = r.item; this.o.pick(this.rows.slice(Math.min(a, b), Math.max(a, b) + 1).map(x => x.item), r.item); return; } }
    if (e.ctrlKey || e.metaKey) this.choose(now.includes(r.item) ? now.filter(x => x !== r.item) : [...now, r.item], r.item); else if (now.includes(r.item) && now.length > 1) this.late = () => this.choose([r.item], r.item); else this.choose([r.item], r.item); // several can be dragged together, so only letting go chooses one of them
  }
  private key(e: KeyboardEvent) {
    if (writing(e)) return; const i = this.index(this.last), r = this.rows[i], page = Math.max(1, Math.floor(this.el.clientHeight / ROW) - 1), go = (n: number) => { const x = this.rows[Math.max(0, Math.min(this.rows.length - 1, n))]; if (!x) return; if (e.shiftKey && this.from !== null) { const a = this.index(this.from), b = this.index(x.item); this.last = x.item; this.o.pick(this.rows.slice(Math.min(a, b), Math.max(a, b) + 1).map(y => y.item), x.item); const f = this.from; this.reveal(x.item); this.from = f; } else { this.choose([x.item], x.item); this.reveal(x.item); } };
    if (e.ctrlKey || e.metaKey || e.altKey && !e.key.startsWith('Arrow')) return;
    if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i < 0 ? 0 : i - 1); else if (e.key === 'PageDown') go(i + page); else if (e.key === 'PageUp') go(i - page); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(this.rows.length - 1);
    else if (e.key === 'ArrowRight') { if (r?.open === false) this.o.toggle(r.item, true, e.altKey); else if (r?.open) go(i + 1); } else if (e.key === 'ArrowLeft') { if (r?.open) this.o.toggle(r.item, false, e.altKey); else if (r) { let n = i; while (n > 0 && this.rows[n].level >= r.level) n--; go(n); } }
    else if (e.key === 'Enter') { if (r) this.o.enter?.(r.item); } else if (e.key === 'ContextMenu' || e.key === 'F10' && e.shiftKey) { const b = this.el.getBoundingClientRect(); this.o.menu?.(r?.item ?? null, { x: b.left + 40, y: b.top + (i + 1) * ROW - this.el.scrollTop }); }
    else return; e.preventDefault(); e.stopPropagation();
  }
  /** Jumps to a name that begins with what is typed. */
  find(letter: string) { const now = performance.now(); this.word = now - this.typed > 700 ? letter : this.word + letter; this.typed = now; const i = this.index(this.last), all = [...this.rows.slice(i + (this.word.length > 1 ? 0 : 1)), ...this.rows.slice(0, i + 1)], r = all.find(x => x.name.toLowerCase().startsWith(this.word.toLowerCase())); if (r) { this.choose([r.item], r.item); this.reveal(r.item); } }

  // --- names --------------------------------------------------------------------------------------------

  /** Puts a field where the name is. `f`: told instead of `rename`, with null if it was given up. */
  edit(item: T, f = (name: string | null) => { if (name !== null) this.o.rename?.(item, name); }) {
    this.reveal(item); this.paint(true); const r = this.rows[this.index(item)], el = this.pool.find((e, i) => !e.hidden && this.rows[this.first + i]?.item === item), name = el?.querySelector('.name'); if (!r || !name) return; let done = false;
    const input = this.editing = h('input', { type: 'text', class: 'name', value: r.name, 'aria-label': 'Name', autocomplete: 'off', spellcheck: 'false' }), end = (keep: boolean) => { if (done) return; done = true; const had = document.activeElement === input, v = input.value.trim(); this.editing = null; input.remove(); this.paint(true); if (had) this.el.focus({ preventScroll: true }); f(keep && v ? v : null); };
    name.replaceWith(input); input.focus({ preventScroll: true }); input.select(); input.addEventListener('blur', () => end(true)); input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); else return; e.preventDefault(); });
  }

  // --- dropping ---------------------------------------------------------------------------------------------

  private spot(e: MouseEvent): [Row<T> | null, Spot] { const r = this.at(e); if (!r) return [null, 'after']; const y = (e.clientY - this.body.getBoundingClientRect().top) % ROW; return [r, y < 6 ? 'before' : y > ROW - 6 ? 'after' : 'inside']; }
  private show(r: Row<T> | null, spot: Spot, whole: boolean) {
    this.pool.forEach((e, i) => e.classList.toggle('target', !!r && spot === 'inside' && this.rows[this.first + i] === r)); this.el.classList.toggle('target', whole && !r); const on = !!r && spot !== 'inside'; this.line.hidden = !on;
    if (on) { const i = this.index(r.item) + (spot === 'after' ? 1 : 0); this.line.style.transform = `translateY(${i * ROW - 1}px)`; this.line.style.left = `${r.level * 14 + 18}px`; }
  }
}
