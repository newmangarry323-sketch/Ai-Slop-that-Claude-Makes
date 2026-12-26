// The Project window: folders on the left, and what is in them on the right.
import { type AssetRecord, fileName, GameObject, isText, kindOf, plainName } from '../engine';
import { type Desk, fileItems } from './desk';
import { ask, clear, ctrl, draggable, h, type Items, type Load, menu, set, toast, zone } from './dom';
import { fileIcon, icon } from './icons';
import { FILES } from './start';
import { type Row, Tree } from './tree';

const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/'))), last = (path: string) => path.slice(path.lastIndexOf('/') + 1);
type Entry = { id: string; name: string; file: AssetRecord | null };

export class Files {
  readonly el: HTMLElement; readonly tree: Tree<string>; private readonly grid = h('div', { class: 'grid scroll', role: 'listbox', tabindex: 0, 'aria-label': 'Files', 'aria-multiselectable': 'true' }); private readonly crumbs = h('nav', { class: 'crumbs', 'aria-label': 'Folder' }); private readonly search = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search files', spellcheck: 'false', oninput: () => this.update() });
  private readonly picker = h('input', { type: 'file', multiple: true, hidden: true, 'aria-label': 'Files to import', onchange: () => { void this.import([...this.picker.files ?? []]).then(() => { this.picker.value = ''; }); } });
  /** The folder that is shown. '' is the top. */
  folder = ''; private readonly open = new Set<string>(['']); private entries: Entry[] = []; private cells = new Map<string, HTMLElement>(); private from = ''; private marked = ''; private shape = '';
  /** Folders that are selected in the grid, because files are selected in the editor. */
  private chosen: string[] = [];

  constructor(private readonly d: Desk) {
    const { ed } = d; this.tree = new Tree<string>({
      label: 'Folders', rows: () => this.rows(), draw: (r, el) => el.append(icon('folder'), h('span', { class: 'name' }, r.name)), picked: f => f === this.folder, pick: list => { const f = list.at(-1); if (f !== undefined) this.go(f); }, toggle: (f, on) => { if (on) this.open.add(f); else this.open.delete(f); this.tree.update(); }, enter: f => { if (this.open.has(f)) this.open.delete(f); else this.open.add(f); this.tree.update(); }, rename: (f, name) => this.renameFolder(f, name),
      menu: (f, at) => { if (f !== null) this.go(f); menu(at, this.folderItems(f ?? '')); }, load: f => f ? { kind: 'folder', text: last(f), icon: 'folder', list: [f] } : null, over: (l, f) => this.fits(l, f ?? ''), drop: (l, f) => this.drop(l, f ?? ''),
    });
    const add = h('button', { type: 'button', class: 'small', onclick: () => menu(add, [...fileItems(d, kind => this.search.value || this.foreign(kind) ? null : this.folder), '-', { text: 'Folder', icon: 'folder', do: () => this.newFolder(this.folder) }, '-', { text: 'Import files…', do: () => this.picker.click() }], { label: 'New' }) }, icon('plus'), 'New');
    this.el = h('section', { class: 'window files', 'aria-label': 'Project' }, h('header', {}, h('h2', {}, 'Project'), this.crumbs, h('label', { class: 'search' }, icon('search'), this.search), add, this.picker), h('div', { class: 'two' }, this.tree.el, this.grid));
    this.search.addEventListener('keydown', e => { if (e.key === 'Escape' && this.search.value) { e.stopPropagation(); this.search.value = ''; this.update(); } }); ed.on('files', () => this.later()); ed.on('change', () => this.later()); ed.on('pick', () => { if (ed.picked.length || ed.pickedFiles.length) this.chosen = []; this.mark(); });
    this.grid.addEventListener('keydown', e => this.key(e)); this.grid.addEventListener('pointerdown', e => { if (e.target === this.grid && !e.button) { this.chosen = []; if (ed.pickedFiles.length) ed.pickFiles([]); else this.mark(); } }); this.grid.addEventListener('contextmenu', e => { e.preventDefault(); const c = (e.target as Element).closest<HTMLElement>('[role=option]'), x = c && this.entries.find(x => x.id === c.dataset.id); if (x && !this.isPicked(x)) this.pick([x], x); menu({ x: e.clientX, y: e.clientY }, x ? x.file ? this.items() : this.folderItems(x.id) : this.folderItems(this.folder)); });
    zone(this.grid, { over: l => { const ok = !this.search.value && this.fits(l, this.folder); this.grid.classList.toggle('target', ok); return ok; }, leave: () => this.grid.classList.remove('target'), drop: l => { this.grid.classList.remove('target'); this.drop(l, l.kind === 'objects' && this.foreign('Prefab') ? '' : this.folder); } });
  }

  // --- what is shown ---------------------------------------------------------------------------------------

  private waiting = false; private later() { if (this.waiting) return; this.waiting = true; queueMicrotask(() => { this.waiting = false; this.update(); }); }
  private rows(): Row<string>[] {
    const all = this.d.ed.folders(), kids = (f: string) => all.filter(x => folderOf(x) === f), out: Row<string>[] = [], look = (f: string, level: number) => { const k = kids(f), open = k.length ? this.open.has(f) : null; out.push({ item: f, name: f ? last(f) : this.d.ed.project.name, level, open }); if (open) for (const x of k) look(x, level + 1); }; look('', 0); return out;
  }
  private list(): Entry[] {
    const { ed } = this.d, word = this.search.value.trim().toLowerCase(), all = ed.project.all(), of = (r: AssetRecord): Entry => ({ id: r.id, name: plainName(r.path), file: r }), by = (a: Entry, b: Entry) => a.name.localeCompare(b.name, undefined, { numeric: true });
    if (word) return all.filter(r => word.split(/\s+/).every(w => r.path.toLowerCase().includes(w))).map(of).sort(by); return [...ed.folders().filter(f => folderOf(f) === this.folder).map(f => ({ id: f, name: last(f), file: null })), ...all.filter(r => folderOf(r.path) === this.folder).map(of).sort(by)];
  }
  update() {
    const { ed } = this.d; if (this.folder && !ed.folders().includes(this.folder)) { while (this.folder && !ed.folders().includes(this.folder)) this.folder = folderOf(this.folder); } this.tree.update(); const word = this.search.value.trim();
    const parts = this.folder.split('/').filter(x => x); this.crumbs.replaceChildren(...word ? [h('span', {}, 'Everything that is called')] : ['', ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))].map(f => h('button', { type: 'button', onclick: () => this.go(f), 'aria-current': f === this.folder ? 'true' : undefined }, f ? last(f) : ed.project.name)));
    this.entries = this.list(); const shape = `${word ? '?' : this.folder}|${this.entries.map(e => `${e.id}:${e.file?.path ?? ''}`)}`; if (shape !== this.shape) { this.shape = shape; clear(this.grid); this.cells.clear(); for (const e of this.entries) { const c = this.cell(e); this.cells.set(e.id, c); this.grid.append(c); } if (!this.entries.length) this.grid.append(h('p', { class: 'empty' }, word ? 'No file has this name.' : 'This folder is empty. Drop files from your computer here, or make new ones with “New”.')); } this.mark();
  }
  private cell(e: Entry): HTMLElement {
    const path = e.file?.path ?? '', c = h('div', { class: 'cell', role: 'option', 'aria-label': e.name, 'data-id': e.id, title: e.file ? path : e.name }, h('div', { class: 'look' }, e.file ? this.d.picture(e.id) ?? icon(fileIcon(path)) : icon('folder')), h('div', { class: 'name' }, ...e.name.split(/(?<=[a-z0-9])(?=[A-Z])/).flatMap((w, i) => i ? [h('wbr'), w] : [w])), e.file && h('div', { class: 'kind' }, icon(fileIcon(path))));
    let late = false; c.addEventListener('pointerdown', x => { if (x.button) return; late = false; if (x.shiftKey && this.from) { const a = this.entries.findIndex(y => y.id === this.from), b = this.entries.indexOf(e); if (a >= 0) { this.pick(this.entries.slice(Math.min(a, b), Math.max(a, b) + 1), e, true); return; } } const now = this.entries.filter(y => this.isPicked(y)); if (ctrl(x)) this.pick(now.includes(e) ? now.filter(y => y !== e) : [...now, e], e); else late = true; });
    c.addEventListener('click', () => { if (late) this.pick([e], e); }); c.addEventListener('dblclick', () => this.enter(e)); draggable(c, () => { if (!e.file) return { kind: 'folder', text: e.name, icon: 'folder', list: [e.id] }; const ids = this.d.ed.pickedFiles.includes(e.id) ? this.d.ed.pickedFiles : [e.id]; return { kind: 'files', text: ids.length > 1 ? `${ids.length} files` : e.name, icon: fileIcon(path), list: ids }; });
    if (!e.file) zone(c, { over: l => { const ok = this.fits(l, e.id); c.classList.toggle('target', ok); return ok; }, leave: () => c.classList.remove('target'), drop: l => { c.classList.remove('target'); this.drop(l, e.id); } }); return c;
  }
  private isPicked(e: Entry) { return e.file ? this.d.ed.pickedFiles.includes(e.id) : this.chosen.includes(e.id); }
  private mark() { for (const e of this.entries) { const c = this.cells.get(e.id); if (c) { set(c, 'aria-selected', String(this.isPicked(e))); c.classList.toggle('cursor', e.id === this.marked); set(c, 'id', e.id === this.marked ? 'filecursor' : null); } } set(this.grid, 'aria-activedescendant', this.cells.has(this.marked) ? 'filecursor' : null); }
  private pick(list: Entry[], main: Entry, keep = false) { this.marked = main.id; if (!keep) this.from = main.id; this.chosen = list.filter(e => !e.file).map(e => e.id); const folders = this.chosen; this.d.ed.pickFiles(list.filter(e => e.file).map(e => e.id)); this.chosen = folders; this.mark(); this.cells.get(main.id)?.scrollIntoView({ block: 'nearest' }); }
  /** Shows a folder. */
  go(folder: string) { this.search.value = ''; this.folder = folder; for (let f = folder; f; f = folderOf(f)) this.open.add(folderOf(f)); this.grid.scrollTop = 0; this.update(); this.tree.reveal(folder); }
  /** Shows where a file is. */
  show(id: string, pick = false) { const r = this.d.ed.project.record(id); if (!r) return; this.go(folderOf(r.path)); this.marked = this.from = id; if (pick) this.d.ed.pickFiles([id]); const c = this.cells.get(id); c?.scrollIntoView({ block: 'nearest' }); this.mark(); c?.classList.add('flash'); setTimeout(() => c?.classList.remove('flash'), 900); }
  private enter(e: Entry) { if (e.file) this.d.openFile(e.id); else this.go(e.id); }
  private key(e: KeyboardEvent) {
    if ((e.target as Element).closest('input')) return; const i = this.entries.findIndex(x => x.id === this.marked), wide = Math.max(1, Math.floor((this.grid.clientWidth - 12) / (this.cells.values().next().value?.offsetWidth || 84))), go = (n: number) => { const x = this.entries[Math.max(0, Math.min(this.entries.length - 1, n))]; if (!x) return; if (e.shiftKey && this.from) { const a = this.entries.findIndex(y => y.id === this.from), b = this.entries.indexOf(x); this.pick(this.entries.slice(Math.min(a, b), Math.max(a, b) + 1), x, true); } else this.pick([x], x); };
    if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1); else if (e.key === 'ArrowDown') go(i < 0 ? 0 : i + wide); else if (e.key === 'ArrowUp') go(i < 0 ? 0 : i - wide); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(this.entries.length - 1); else if (e.key === 'Enter' && i >= 0) this.enter(this.entries[i]); else if (e.key === 'Backspace' && this.folder) this.go(folderOf(this.folder));
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) { const c = e.key.toLowerCase(), x = [...this.entries.slice(i + 1), ...this.entries.slice(0, i + 1)].find(x => x.name.toLowerCase().startsWith(c)); if (x) this.pick([x], x); } else return; e.preventDefault(); e.stopPropagation();
  }
  /** Whether the keyboard is in this window. */
  get focused() { return this.el.contains(document.activeElement); }

  // --- what can be done with them -------------------------------------------------------------------------------

  items(): Items {
    const { ed } = this.d, ids = ed.pickedFiles, one = ids.length === 1 ? ids[0] : null, path = one ? ed.project.record(one)?.path ?? '' : '', o = one ? ed.project.get(one) : null;
    return [{ text: 'Open', off: !one, do: () => this.d.openFile(one!) }, o instanceof GameObject || path.endsWith('.obj') ? { text: 'Put into the scene', do: () => { ed.place(one!); } } : null, '-', { text: 'Rename', key: 'F2', off: !one, do: () => this.rename(one!) }, { text: 'Duplicate', key: 'Ctrl+D', off: !ids.length, do: () => { const made = ed.duplicateFiles(ids); if (made.length) this.show(made[0].id); } }, { text: 'Save to the computer', off: !one, do: () => this.export(one!) }, { text: 'Delete', key: 'Del', bad: true, off: !ids.length, do: () => ed.deleteFiles(ids) }];
  }
  private folderItems(f: string): Items { return [{ text: 'New', icon: 'plus', sub: [...fileItems(this.d, () => f), '-', { text: 'Folder', do: () => this.newFolder(f) }] }, { text: 'Import files…', do: () => { this.go(f); this.picker.click(); } }, '-', { text: 'Rename', off: !f, do: () => { this.go(f); this.tree.edit(f); } }, { text: 'Delete', bad: true, off: !f, do: () => this.d.ed.deleteFolder(f) }]; }
  delete() { if (this.chosen.length) for (const f of this.chosen) this.d.ed.deleteFolder(f); else this.d.ed.deleteFiles(this.d.ed.pickedFiles); }
  rename(id: string) {
    this.show(id, true); const c = this.cells.get(id), name = c?.querySelector('.name'), r = this.d.ed.project.record(id); if (!name || !r) return; let done = false; const input = h('input', { type: 'text', class: 'name', value: plainName(r.path), 'aria-label': 'Name', spellcheck: 'false', autocomplete: 'off' }), end = (keep: boolean) => { if (done) return; done = true; const v = input.value, had = document.activeElement === input; input.replaceWith(name); if (had) this.grid.focus({ preventScroll: true }); if (keep) this.d.ed.renameFile(id, v); this.show(id); };
    name.replaceWith(input); input.focus({ preventScroll: true }); input.select(); input.addEventListener('blur', () => end(true)); for (const t of ['pointerdown', 'dblclick', 'click']) input.addEventListener(t, e => e.stopPropagation()); input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); });
  }
  private renameFolder(f: string, name: string) { this.d.ed.renameFolder(f, name); const to = folderOf(f) ? `${folderOf(f)}/${name.trim()}` : name.trim(); if (this.d.ed.folders().includes(to)) this.go(to); }
  private newFolder(inside: string) { ask('New folder', 'New folder', 'Create', name => { this.d.ed.newFolder(inside, name); const f = inside ? `${inside}/${name}` : name; if (this.d.ed.folders().includes(f)) { this.open.add(inside); this.go(inside); } }); }
  /** Whether the folder that is open is the usual place for something else. A script doesn't belong into “Materials” only because that was open. */
  private foreign(kind: string): boolean { const usual = (k: string) => FILES.find(f => f.name === k)?.folder ?? { Scene: 'Scenes', Prefab: 'Prefabs' }[k] ?? 'Data'; return this.folder !== usual(kind) && ['Prefabs', 'Scenes', 'Data', ...FILES.map(f => f.folder)].includes(this.folder || '/'); }
  /** Asks for a name first, because a script's class gets the same one. */
  create(kind: string, folder: string | null, done?: (id: string) => void) {
    const k = FILES.find(f => f.name === kind), { ed } = this.d, at = folder ?? k?.folder ?? (kind === 'Scene' ? 'Scenes' : 'Data'), low = kind.toLowerCase(); ask(`New ${low}`, kind === 'Script' ? 'NewScript' : `New ${low}`, 'Create', name => { if (/[/\\]/.test(name)) { toast('A name can’t have a / or \\ in it.', { bad: true }); return; } const r = kind === 'Scene' ? ed.newScene(name) : ed.newFile(kind, folder || k?.folder === '' ? at : at || k?.folder || 'Data', name); if (!r) return; this.show(r.id); if (kind !== 'Scene') ed.pickFiles([r.id]); if (kind === 'Script' || kind === 'Text file') this.d.openFile(r.id); done?.(r.id); });
  }
  export(id: string) { const r = this.d.ed.project.record(id); if (r) save(fileName(r.path), r.bytes ?? r.text ?? ''); }

  /** Lets the person choose files from their computer. */
  choose() { this.picker.click(); }
  /** Selects everything in the folder. */
  all() { if (this.entries.length) this.pick(this.entries, this.entries[0]); }

  // --- from outside, and from one folder to another ------------------------------------------------------------------

  async import(files: File[]) { if (!files.length) return; const all = await Promise.all(files.map(async f => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))), made = this.d.ed.importFiles(all, this.folder); if (made.length) this.show(made[0].id); if (made.length) this.d.ed.pickFiles(made.map(r => r.id)); }
  /** Whether a file from the computer can be used at all. */
  static knows(name: string) { return isText(name) || !!kindOf(name); }
  private fits(l: Load, folder: string): boolean { const { project } = this.d.ed; if (l.kind === 'files') return (l.list as string[]).some(id => folderOf(project.record(id)?.path ?? '') !== folder); if (l.kind === 'folder') { const f = l.list[0] as string; return folderOf(f) !== folder && !`${folder}/`.startsWith(f + '/'); } return l.kind === 'objects' && !this.d.ed.playing && (l.list as unknown[]).every(g => g instanceof GameObject); }
  private drop(l: Load, folder: string) { const { ed } = this.d; if (l.kind === 'files') ed.moveFiles(l.list as string[], folder); else if (l.kind === 'folder') { const f = l.list[0] as string, to = folder ? `${folder}/${last(f)}` : last(f), inside = `${this.folder}/`.startsWith(f + '/'); ed.moveFolder(f, folder); if (!ed.folders().includes(to)) return; this.open.add(folder); if (inside) this.go(to + this.folder.slice(f.length)); else this.update(); } else { const made = ed.makePrefab(l.list as GameObject[], folder || undefined); if (made) this.show(made[0].id); } }
}
/** Lets the person keep something as a file on their computer. */
export function save(name: string, content: string | Uint8Array, type = 'application/octet-stream') { const url = URL.createObjectURL(new Blob([typeof content === 'string' ? content : content.slice()], { type })), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
