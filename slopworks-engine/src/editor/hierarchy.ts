// The Hierarchy: all objects of the scene, and what is inside of what.
import { type GameObject, infoOf, pathOf, placedIn } from '../engine';
import { type Desk, objectItems, thingItems } from './desk';
import { h, iconButton, type Load, menu, set } from './dom';
import { icon } from './icons';
import { iconOf } from './pick';
import { type Row, type Spot, Tree } from './tree';
import { labelOf } from './words';

export class Hierarchy {
  readonly el: HTMLElement; readonly tree: Tree<GameObject>;
  private readonly search = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search objects', spellcheck: 'false', oninput: () => this.update() }); private readonly crumb = h('div', { class: 'crumb', hidden: true });
  /** Objects that are open. By their place in the file, so that they still are after playing; those that scripts made have none. */
  private readonly open = new Set<string>(); private readonly loose = new WeakSet<GameObject>(); private last: GameObject | null = null;

  constructor(private readonly d: Desk) {
    const { ed } = d; this.tree = new Tree<GameObject>({
      label: 'Hierarchy', rows: () => this.rows(), draw: (r, el) => this.draw(r, el), picked: g => ed.picked.includes(g), pick: list => ed.pick(list), toggle: (g, on, all) => { for (const x of all ? g._tree() : [g]) this.set(x, on); this.update(); }, enter: g => d.renameObject(g), rename: (g, name) => ed.rename(g, name),
      menu: (g, at) => menu(at, g ? objectItems(d) : [...thingItems(d), '-', { text: 'Paste', key: 'Ctrl+V', do: () => ed.paste() }]), load: g => { const list = ed.picked.includes(g) ? ed.picked : [g]; return { kind: 'objects', text: list.length > 1 ? `${list.length} objects` : g._name, icon: placedIn(g) === g ? 'prefab' : iconOf(g) ?? 'object', list }; },
      over: (l, g, spot) => this.fits(l, g, spot), drop: (l, g, spot) => this.drop(l, g, spot),
    });
    const add = iconButton('plus', 'New object', () => menu(add, thingItems(d, () => ed.inPrefab ? ed.picked[0] ?? null : null), { label: 'New object' })); this.el = h('section', { class: 'window hierarchy', 'aria-label': 'Hierarchy' }, h('header', {}, h('h2', {}, 'Hierarchy'), h('label', { class: 'search' }, icon('search'), this.search), add), this.crumb, this.tree.el);
    this.search.addEventListener('keydown', e => { if (e.key === 'Escape' && this.search.value) { e.stopPropagation(); this.search.value = ''; this.update(); } }); ed.on('change', () => this.update()); ed.on('doc', () => { this.search.value = ''; this.tree.el.scrollTop = 0; }); ed.on('pick', () => this.picked());
  }

  private isOpen(g: GameObject) { return this.loose.has(g) || this.open.has(pathOf(g) || '-'); }
  private set(g: GameObject, on: boolean) { const p = pathOf(g); if (p) { if (on) this.open.add(p); else this.open.delete(p); } if (on && !p) this.loose.add(g); else this.loose.delete(g); }
  /** What is open, to remember it. */
  save() { return [...this.open]; }
  restore(list: unknown) { if (Array.isArray(list)) for (const p of list) if (typeof p === 'string') this.open.add(p); }

  private rows(): Row<GameObject>[] {
    const out: Row<GameObject>[] = [], { scene } = this.d.ed.engine, word = this.search.value.trim().toLowerCase(); if (word) { for (const g of scene.objects()) if (g._name.toLowerCase().includes(word) || g._components.some(c => labelOf(infoOf(c)?.name ?? '').toLowerCase().includes(word))) out.push({ item: g, name: g._name, level: 0, open: null }); return out; }
    const look = (g: GameObject, level: number) => { const kids = g._t._kids, open = kids.length ? this.isOpen(g) : null; out.push({ item: g, name: g._name, level, open }); if (open) for (const k of kids) look(k._go, level + 1); }; for (const g of scene.roots) look(g, 0); return out;
  }
  private draw(r: Row<GameObject>, el: HTMLElement) { const g = r.item, top = placedIn(g); el.append(icon(top === g ? 'prefab' : iconOf(g) ?? 'object'), h('span', { class: 'name' }, g._name)); if (!g.activeInHierarchy) el.classList.add('off'); if (top) el.classList.add('placed'); if (g._lost) el.classList.add('lost'); }
  update() {
    const { ed } = this.d; this.crumb.hidden = !ed.inPrefab; if (ed.inPrefab && this.crumb.dataset.of !== ed.engine.scene.name) { this.crumb.dataset.of = ed.engine.scene.name; this.crumb.replaceChildren(h('button', { type: 'button', onclick: () => ed.back() }, icon('back'), 'Back to the scene'), h('span', {}, `Prefab ${ed.engine.scene.name}`)); } this.tree.update(); set(this.tree.el, 'data-playing', ed.playing);
  }
  /** Makes sure that what was selected can be seen. */
  private picked() { const g = this.d.ed.picked.at(-1) ?? null; if (g && g !== this.last && !this.search.value) for (let t = g._t._parent; t; t = t._parent) this.set(t._go, true); this.tree.update(); if (g && g !== this.last) this.tree.reveal(g); this.last = g; }
  /** Puts the cursor into the search field. */
  find() { this.search.focus(); this.search.select(); }
  rename(g: GameObject) { this.search.value = ''; this.last = null; this.picked(); this.tree.edit(g); }

  // --- dropping: objects, and files from the Project window --------------------------------------------

  private parent(g: GameObject | null, spot: Spot) { return spot === 'inside' ? g : g?._t._parent?._go ?? null; }
  private fits(l: Load, g: GameObject | null, spot: Spot): boolean {
    const { ed } = this.d; if (this.search.value && spot !== 'inside') return false; if (l.kind === 'objects') { const up = this.parent(g, spot); return !(l.list as GameObject[]).some(x => up?._t.IsChildOf(x._t)); }
    return l.kind === 'files' && (l.list as string[]).some(id => { const p = ed.project.record(id)?.path ?? ''; return /\.(prefab|glb|obj)$/.test(p) || !!g && spot === 'inside' && /\.(cs|mat|sound|wav|mp3|ogg|m4a|flac)$/.test(p); });
  }
  private drop(l: Load, g: GameObject | null, spot: Spot) {
    const { ed } = this.d, up = this.parent(g, spot), at = g && spot !== 'inside' ? (g._t._parent ? g._t._parent._kids.indexOf(g._t) : ed.engine.scene.roots.indexOf(g)) + (spot === 'after' ? 1 : 0) : Infinity; if (l.kind === 'objects') { ed.move(l.list as GameObject[], up, at); if (up) this.set(up, true); this.update(); return; }
    for (const id of l.list as string[]) { const p = ed.project.record(id)?.path ?? ''; if (/\.(prefab|glb|obj)$/.test(p)) { const made = ed.place(id, null, up); if (made && at !== Infinity) ed.move([made], up, at); } else if (g) ed.giveFile(id, g); }
  }
}
