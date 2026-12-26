// The editor with a project open: the bar at the top, all windows and how they work together, and the keyboard.
import { type EngineObject, type GameObject, Component, engineComponents, fileName, isText, placedIn, plainName, type Project, type Store } from '../engine';
import type { App } from './app';
import { CodeView } from './code';
import { Console } from './console';
import { type Desk, prefabItems, thingItems } from './desk';
import { aboutDialog, buildDialog, settingsDialog, shortcutsDialog } from './dialogs';
import { ctrl, dialog, h, iconButton, type Items, keys, menu, say, set, settled, splitter, toast, writing } from './dom';
import { Editor } from './editor';
import { Files } from './files';
import { Hierarchy } from './hierarchy';
import { icon, type Icon } from './icons';
import { Inspector } from './inspector';
import { startOf } from './pack';
import { Pictures } from './pictures';
import { Reference } from './reference';
import { FILES } from './start';
import { type Saved, Saver } from './store';
import { Viewport, type ViewSettings } from './viewport';
import type { Tool } from './handles';
import { labelOf } from './words';

interface Tab { id: string; button: HTMLButtonElement; box: HTMLElement; el: HTMLElement | null; code?: CodeView }
interface Sizes { left: number; right: number; low: number; split: number }
const LOOK = 'slopworks:editor', TOOLS: [Tool, Icon, string, string][] = [['view', 'hand', 'Look around', 'Q'], ['move', 'move', 'Move', 'W'], ['turn', 'turn', 'Turn', 'E'], ['size', 'size', 'Change the size', 'R']];
const between = (n: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(Math.max(lo, hi), n)));

export class Workspace implements Desk {
  readonly ed: Editor; readonly saver: Saver; readonly el: HTMLElement; readonly pictures: Pictures; readonly viewport: Viewport; readonly hierarchy: Hierarchy; readonly inspector: Inspector; readonly files: Files; readonly console: Console;
  private readonly tabs: Tab[] = []; private tab = 'scene'; private before = 'scene'; private readonly row = h('div', { role: 'tablist', 'aria-label': 'Windows' }); private readonly middle = h('div', { class: 'middle' }); private reference: Reference | null = null;
  private readonly play: HTMLButtonElement; private readonly pause: HTMLButtonElement; private readonly one: HTMLButtonElement; private readonly status = h('span', { class: 'saving', role: 'status', 'aria-label': 'Saving' }); private readonly name = h('button', { type: 'button', class: 'name', title: 'Project settings', onclick: () => this.settings() }); private readonly stats = h('span', { class: 'stats' }); private readonly tools: HTMLElement; private marks: (() => void)[] = [];
  private readonly end = new AbortController(); private readonly sizes: Sizes = { left: 230, right: 322, low: 230, split: 0.56 }; private readonly panes: HTMLElement; private large = false; private timer = 0; private unlock: (() => void) | null = null; private shot = 0; private fresh = false;

  constructor(readonly app: App, found: { info: Saved; project: Project }) {
    const { project, info } = found; this.saver = new Saver(app.shelf, app.notes, project, info); const ed = this.ed = new Editor(project, { prefs: this.prefs(info.id), settings: () => this.saver.touch() }); void startOf('block-world').then(k => { ed.kit = k; }, () => { });
    this.pictures = new Pictures(ed); this.viewport = new Viewport(this, this.pictures, () => { this.remember(); for (const m of this.marks) m(); }); this.hierarchy = new Hierarchy(this); this.inspector = new Inspector(this); this.files = new Files(this); this.console = new Console(this, () => this.keep());
    this.play = iconButton('play', 'Play', () => this.toggle(), { class: 'tool play' }); this.pause = iconButton('pause', 'Pause', () => ed.pause()); this.one = iconButton('step', 'One picture further', () => ed.step()); this.tools = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Tools' });
    const { sizes } = this, wide = () => this.panes.clientWidth, tall = () => this.panes.clientHeight, sized = <K extends keyof Sizes>(k: K, get: (n: number) => number) => (n: number) => { sizes[k] = get(n); this.fit(); this.keep(); };
    this.panes = h('div', { class: 'panes' }, h('div', { class: 'main' }, h('div', { class: 'upper' }, this.hierarchy.el, splitter('Width of the Hierarchy', true, () => sizes.left, sized('left', n => between(n, 130, wide() * 0.4))), h('section', { class: 'window centre', 'aria-label': 'Work' }, h('header', {}, this.row, this.tools, this.stats, iconButton('large', 'Only this window', () => this.enlarge(), { class: 'tool larger' })), this.middle)),
      splitter('Height of the lower windows', false, () => sizes.low, sized('low', n => between(n, 90, tall() * 0.7)), -1), h('div', { class: 'lower' }, this.files.el, splitter('Width of the Project window', true, () => sizes.split * this.lower(), n => { sizes.split = Math.max(0.2, Math.min(0.8, n / this.lower())); this.fit(); this.keep(); }), this.console.el)), splitter('Width of the Inspector', true, () => sizes.right, sized('right', n => between(n, 220, wide() * 0.5)), -1), this.inspector.el);
    this.el = h('div', { class: 'workspace' }, this.bar(), h('div', { class: 'stripe' }, h('span', {}, 'The game is running. What you change now is undone when you stop it.')), this.panes); this.addTab('scene', 'Scene', null); this.addTab('game', 'Game', null); this.middle.append(this.viewport.el); this.toolbar(); this.look(); this.fit(); this.listen();
  }
  private lower() { return this.panes?.querySelector('.lower')?.clientWidth || 900; }
  /** What games in the editor save doesn't get mixed up with that of finished ones. */
  private prefs(id: string): Store | null { try { const s = localStorage, at = (k: string) => `slopworks:play:${id}:${k}`; return { getItem: k => s.getItem(at(k)), setItem: (k, v) => s.setItem(at(k), v), removeItem: k => s.removeItem(at(k)) }; } catch { return null; } }

  /** Everything is on the page: opens what was open the last time. */
  begin() {
    const { app, ed } = this, view = (this.saver.info.view ?? {}) as Record<string, unknown>; app.root.append(this.el); this.hierarchy.restore(view.open); this.viewport.restore(view.viewport); const doc = typeof view.doc === 'string' && ed.project.record(view.doc) ? view.doc : null; if (!(doc && ed.open(doc)) && !ed.project.scenes().some(s => ed.open(s.id))) ed.newScene('Main');
    if (!view.viewport) { const cam = ed.engine.scene.roots.length; this.fresh = cam > 0; } if (typeof view.folder === 'string') this.files.go(view.folder); else this.files.update(); if (Array.isArray(view.tabs)) for (const id of view.tabs) if (typeof id === 'string' && ed.project.record(id)) this.codeTab(id); this.front(typeof view.tab === 'string' && this.tabs.some(t => t.id === view.tab) && view.tab !== 'game' ? view.tab : 'scene');
    this.inspector.update(); this.console.update(); this.paint(); this.viewport.stage.run(dt => this.tick(dt)); this.saver.changed = () => this.saving(); this.saving(); document.title = `${ed.project.name} – Slopworks Engine`; void this.lock(); if (this.fresh) { this.viewport.look(); this.fresh = false; }
  }
  /** Goes on for every new picture. */
  private tick(dt: number) {
    const { ed, viewport } = this; viewport.tick(dt); const now = performance.now(); if (viewport.busy || this.pulled) this.inspector.update(); this.pulled = viewport.busy; this.frames++; if (now - this.second > 400) { if (this.tab === 'game') { const { stats } = viewport.stage.painter, fps = Math.round(this.frames * 1000 / (now - this.second)), k = (n: number) => n > 999999 ? `${(n / 1e6).toFixed(1)} million` : n > 9999 ? `${Math.round(n / 1000)} thousand` : String(n); say(this.stats, ed.playing && !ed.paused ? `${fps} fps, ${k(stats.triangles)} triangles, ${stats.calls} draw calls` : ''); } this.second = now; this.frames = 0; }
    if (ed.playing && now - this.live > 200) { this.live = now; this.inspector.update(); this.hierarchy.update(); } if (!ed.playing && this.touched && now - this.shot > 20000 && !viewport.busy) { this.touched = false; this.photo(); }
  }
  private pulled = false; private frames = 0; private second = 0; private live = 0; private touched = false;
  /** A small picture for the list of projects. */
  private photo() { this.shot = performance.now(); const p = this.viewport.snapshot(320, 180); if (p) { this.saver.info.picture = p; this.saver.touch(); } }

  // --- leaving ------------------------------------------------------------------------------------------------

  /** Saves everything before another project is opened. False: stay here. */
  async leave(): Promise<boolean> { this.ed.stop(); this.ed.commit('Change'); if (this.saver.state !== 'saved' || !this.saver.info.picture) this.photo(); this.note(); await this.saver.flush(); return this.saver.state !== 'failed' || this.app.unsaved(this); }
  /** The page is going away. True: everything is saved, or noted for the next time. */
  away(): boolean { this.note(); return this.saver.leave(); }
  close() { this.end.abort(); clearTimeout(this.timer); this.saver.end(); this.ed.stop(); this.viewport.stage.remove(); this.unlock?.(); this.el.remove(); }
  /** Two windows with the same project would overwrite each other's changes. */
  private async lock() { try { await navigator.locks.request(`slopworks:${this.saver.info.id}`, { ifAvailable: true }, l => { if (l) return new Promise<void>(ok => { this.unlock = ok; }); dialog('This project is already open', 'It is open in another tab or window. If you change it in both, the changes of one of them get lost.', [{ text: 'Open it anyway' }, { text: 'Back to the projects', main: true, do: () => this.app.close() }]); return undefined; }); } catch { /* not possible for pages that were opened as a file in some browsers */ } }

  // --- remembering how it looks -------------------------------------------------------------------------------------

  private remember() { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.note(), 300); }
  private note() { const { ed } = this; if (!ed.playing) this.saver.note({ doc: ed.doc, tabs: this.tabs.filter(t => t.code).map(t => t.id), tab: this.tab, viewport: this.viewport.save(), open: this.hierarchy.save(), folder: this.files.folder } as never); }
  /** For all projects: how large the windows are. */
  private keep() { try { localStorage.setItem(LOOK, JSON.stringify({ sizes: this.sizes, console: this.console.settings })); } catch { /* then it's like new the next time */ } }
  private look() { try { const o = JSON.parse(localStorage.getItem(LOOK) ?? '{}') as { sizes?: Partial<Sizes>; console?: unknown }; for (const k of Object.keys(this.sizes) as (keyof Sizes)[]) if (typeof o.sizes?.[k] === 'number' && Number.isFinite(o.sizes[k])) this.sizes[k] = o.sizes[k]; this.console.restore(o.console); } catch { /* damaged, so not used */ } }
  private fit() { const { sizes: s, panes: p } = this; p.style.setProperty('--left', `${s.left}px`); p.style.setProperty('--right', `${s.right}px`); p.style.setProperty('--low', `${s.low}px`); p.style.setProperty('--split', `${(s.split * 100).toFixed(2)}%`); this.viewport.dirty(); }
  private enlarge() { this.large = !this.large; this.el.classList.toggle('large', this.large); set(this.panes.querySelector('.larger')!, 'aria-pressed', String(this.large)); this.viewport.dirty(); }

  // --- tabs ---------------------------------------------------------------------------------------------------------------

  private addTab(id: string, name: string, el: HTMLElement | null, code?: CodeView): Tab {
    const button = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', tabindex: -1, onclick: () => this.front(id) }, h('span', {}, name)), box = h('div', { class: 'tab', role: 'presentation', onauxclick: (e: MouseEvent) => { if (e.button === 1 && el) this.closeTab(id); } }, button, el && iconButton('close', `Close ${name}`, () => this.closeTab(id), { class: 'tool close', tabindex: -1 })), t: Tab = { id, button, box, el, code };
    button.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = this.tabs[(this.tabs.indexOf(t) + d + this.tabs.length) % this.tabs.length]; this.front(n.id); n.button.focus(); e.preventDefault(); } else if (e.key === 'Delete' && el) { this.closeTab(id); e.stopPropagation(); } }); this.tabs.push(t); this.row.append(box); if (el) { el.hidden = true; this.middle.append(el); } return t;
  }
  /** Brings a tab to the front. */
  front(id: string) {
    const t = this.tabs.find(t => t.id === id) ?? this.tabs[0]; if (this.tab !== t.id) { const was = this.tabs.find(x => x.id === this.tab); was?.code?.compile(); if (this.tab !== 'game') this.before = this.tab; } this.tab = t.id; for (const x of this.tabs) { const on = x === t; set(x.button, 'aria-selected', String(on)); x.button.tabIndex = on ? 0 : -1; x.box.classList.toggle('on', on); if (x.el) x.el.hidden = !on; } t.box.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.viewport.show(t.id === 'scene' ? 'scene' : t.id === 'game' ? 'game' : 'hidden'); this.tools.hidden = t.id !== 'scene'; this.stats.hidden = t.id !== 'game'; t.code?.shown(); this.remember();
  }
  private closeTab(id: string) { const i = this.tabs.findIndex(t => t.id === id), t = this.tabs[i]; if (!t?.el) return; t.code?.close(); t.el.remove(); t.box.remove(); this.tabs.splice(i, 1); if (this.tab === id) this.front((this.tabs[i] ?? this.tabs[i - 1]).id); if (this.before === id) this.before = 'scene'; this.remember(); }
  private codeTab(id: string): Tab { const have = this.tabs.find(t => t.id === id); if (have) return have; const r = this.ed.project.record(id)!, v = new CodeView(this, r); return this.addTab(id, fileName(r.path), v.el, v); }
  /** Files were renamed or deleted. */
  private readonly moved = () => { for (const t of [...this.tabs]) if (t.code) { const r = this.ed.project.record(t.id); if (!r) this.closeTab(t.id); else { const name = fileName(r.path), s = t.button.querySelector('span')!; if (s.textContent !== name) { say(s, name); set(t.box.querySelector('.close')!, 'aria-label', `Close ${name}`); t.code.rename(name); } } } };

  // --- what the windows ask for (see desk.ts) ---------------------------------------------------------------------------------------

  picture(id: string) { return this.pictures.get(id); }
  show(o: EngineObject) { const g = o instanceof Component ? o._go : o; this.ed.pick([g as GameObject]); }
  showFile(id: string) { this.files.show(id.split('#')[0]); }
  openFile(id: string, line = 0, column = 1) {
    const r = this.ed.project.record(id); if (!r) return; if (/\.(scene|prefab)$/.test(r.path)) { if (this.ed.playing) this.ed.stop(); if (this.ed.doc === id || this.ed.open(id)) this.front('scene'); return; }
    if (!isText(r.path) || FILES.some(f => f.end !== '.cs' && f.end !== '.txt' && r.path.endsWith(f.end)) || r.path.endsWith('.asset') || r.path.endsWith('.obj')) { this.ed.pickFiles([id]); return; } const t = this.codeTab(id); this.front(id); if (line) t.code!.go(line, column); else t.code!.focus();
  }
  frame() { this.front('scene'); this.viewport.look(); }
  renameObject(g: GameObject) { if (!this.ed.picked.includes(g) || this.ed.picked.length > 1) this.ed.pick([g]); this.hierarchy.rename(g); }
  renameFile(id: string) { this.files.rename(id); }
  newFile(kind: string, folder: string | null = null, done?: (id: string) => void) { this.files.create(kind, folder, done); }
  explain(word: string) { const t = this.tabs.find(t => t.id === 'reference'); if (!t) { this.reference = new Reference(); this.addTab('reference', 'Reference', this.reference.el); } this.front('reference'); const r = this.reference!; if (word && !r.look(word)) toast(`The reference has nothing about “${word}”.`); r.focus(); }

  // --- the bar at the top ---------------------------------------------------------------------------------------------------------------

  private bar(): HTMLElement {
    const all: [string, () => Items][] = [['File', () => this.fileMenu()], ['Edit', () => this.editMenu()], ['Object', () => this.objectMenu()], ['Component', () => this.componentMenu()], ['Help', () => this.helpMenu()]], heads = all.map(([name, items], i) => h('button', { type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', tabindex: i ? -1 : 0, onpointerdown: (e: PointerEvent) => { if (!e.button) { e.preventDefault(); e.stopPropagation(); go(i); } }, onpointerenter: () => { if (at >= 0 && at !== i) go(i); }, onkeydown: (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { heads[(i + d + heads.length) % heads.length].focus(); e.preventDefault(); } else if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(i); } } }, name)); let at = -1;
    const go = (i: number) => { if (at === i) { at = -1; document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return; } const [name, items] = all[i]; heads[i].focus({ preventScroll: true }); menu(heads[i], items(), { label: name, done: () => { heads[i].classList.remove('on'); if (at === i) at = -1; }, beside: by => go((i + by + all.length) % all.length) }); at = i; heads[i].classList.add('on'); };
    return h('header', { class: 'top' }, h('div', { class: 'left' }, iconButton('object', 'All projects', () => this.app.close(), { class: 'tool logo' }), h('div', { role: 'menubar', 'aria-label': 'Menus' }, heads)), h('div', { class: 'player', role: 'toolbar', 'aria-label': 'Playing' }, this.play, this.pause, this.one), h('div', { class: 'right' }, this.name, this.status, h('button', { type: 'button', class: 'build', title: `Make the finished game (${keys('Ctrl+B')})`, onclick: () => buildDialog(this.ed) }, 'Build')));
  }
  private fileMenu(): Items { return [{ text: 'All projects', do: () => this.app.close() }, '-', { text: 'New scene…', do: () => this.newFile('Scene') }, { text: 'Import files…', do: () => this.files.choose() }, '-', { text: 'Save now', key: 'Ctrl+S', do: () => void this.save() }, { text: 'Save a copy as a file…', do: () => void this.app.export(this.saver.info.id) }, '-', { text: 'Project settings…', do: () => this.settings() }, { text: 'Build…', key: 'Ctrl+B', do: () => buildDialog(this.ed) }]; }
  private editMenu(): Items { const { ed } = this, { next, again } = ed.history, any = ed.picked.length > 0, file = ed.pickedFiles.length > 0; return [{ text: next ? `Undo ${low(next.name)}` : 'Undo', key: 'Ctrl+Z', off: !next || ed.playing, do: () => ed.undo() }, { text: again ? `Redo ${low(again.name)}` : 'Redo', key: 'Ctrl+Y', off: !again || ed.playing, do: () => ed.redo() }, '-', { text: 'Cut', key: 'Ctrl+X', off: !any, do: () => ed.cut() }, { text: 'Copy', key: 'Ctrl+C', off: !any, do: () => ed.copy() }, { text: 'Paste', key: 'Ctrl+V', do: () => ed.paste() }, '-', { text: 'Rename', key: 'F2', off: !any && !file, do: () => this.rename() }, { text: 'Duplicate', key: 'Ctrl+D', off: !any && !file, do: () => this.duplicate() }, { text: 'Delete', key: 'Del', bad: true, off: !any && !file, do: () => this.delete() }, '-', { text: 'Select everything', key: 'Ctrl+A', do: () => ed.pick([...ed.engine.scene.roots]) }]; }
  private objectMenu(): Items { const { ed } = this, one = ed.picked.length === 1 ? ed.picked[0] : null, top = one && placedIn(one); return [...thingItems(this), '-', { text: 'Empty inside of it', off: !one, do: () => { ed.create('Empty', one); } }, ...top ? prefabItems(this, one, ed.project.record(top._prefab)?.path ?? '') : [{ text: 'Make prefab', icon: 'prefab', off: !ed.picked.length, do: () => { const made = ed.makePrefab(ed.picked); if (made) this.showFile(made[0].id); } }], { text: 'Look at it', key: 'F', off: !ed.picked.length, do: () => this.frame() }]; }
  private componentMenu(): Items {
    const { ed } = this, off = !ed.picked.length, groups = new Map<string, Items>(), put = (group: string, text: string, f: () => void) => { const g = groups.get(group) ?? []; g.push({ text, off, do: f }); groups.set(group, g); }; for (const t of engineComponents().filter(t => t.menu).sort((a, b) => a.menu! < b.menu! ? -1 : 1)) { put(t.menu!.split('/')[0], labelOf(t.name), () => ed.addComponent(ed.picked, t.name)); }
    for (const t of ed.engine.scriptTypes()) if (t.cls.prototype instanceof Component) put('Your scripts', labelOf(t.name), () => ed.addComponent(ed.picked, t.id, t.script)); return [...[...groups].map(([text, sub]) => ({ text, sub })), ...off ? ['-' as const, { text: 'Select an object first', off: true }] : []];
  }
  private helpMenu(): Items { return [{ text: 'Scripting reference', key: 'F1', do: () => this.explain('') }, { text: 'Keyboard shortcuts', do: shortcutsDialog }, '-', { text: 'About Slopworks Engine', do: aboutDialog }]; }
  private settings() { settingsDialog(this.ed, () => { this.saver.touch(); this.paint(); document.title = `${this.ed.project.name} – Slopworks Engine`; }); }

  /** The buttons next to the tabs, for the Scene window. */
  private toolbar() {
    const { viewport: v } = this, toggle = (look: Icon, tip: string, on: () => boolean, f: () => void) => { const b = iconButton(look, tip, () => { f(); this.paint(); }); this.marks.push(() => set(b, 'aria-pressed', String(on()))); return b; }, flip = (k: Exclude<keyof ViewSettings, 'tool'>, look: Icon, tip: string) => toggle(look, tip, () => v.settings[k], () => v.set(k, !v.settings[k]));
    const cam = iconButton('camera', 'Camera of this window', () => { const c = v.camera, go = (text: string, side: Parameters<typeof c.lookFrom>[0]) => ({ text, do: () => { c.lookFrom(side); v.dirty(); this.remember(); } }); menu(cam, [{ text: 'With perspective', on: !c.flat, do: () => { c.flat = !c.flat; v.dirty(); this.remember(); } }, '-', go('From above', 'y'), go('From the front', '-z'), go('From behind', 'z'), go('From the right', 'x'), go('From the left', '-x'), '-', { text: 'Go to what is selected', key: 'F', do: () => v.look() }], { label: 'Camera of this window' }); });
    this.tools.append(...TOOLS.map(([t, look, tip, key]) => toggle(look, `${tip} (${key})`, () => v.settings.tool === t, () => v.set('tool', t))), h('i', { class: 'gap' }), flip('local', 'local', 'Handles along the object’s own directions'), flip('snap', 'snap', 'In whole steps'), flip('grid', 'grid', 'Lines on the floor'), flip('screen', 'screen', 'Show texts and buttons of the game'), cam);
  }
  private paint() {
    const { ed } = this; for (const m of this.marks) m(); say(this.name, ed.project.name); const { playing, paused } = ed; this.el.classList.toggle('playing', playing); this.el.classList.toggle('paused', paused); const text = playing ? 'Stop' : 'Play'; if (this.play.getAttribute('aria-label') !== text) { set(this.play, 'aria-label', text); this.play.replaceChildren(icon(playing ? 'stop' : 'play')); } set(this.play, 'title', `${text} (${keys('Ctrl+P')})`); set(this.pause, 'aria-pressed', String(paused)); this.pause.disabled = this.one.disabled = !playing;
  }
  private saving() { const { state, error } = this.saver; say(this.status, { saved: 'Saved', waiting: 'Saving…', saving: 'Saving…', failed: 'Not saved' }[state]); this.status.className = `saving ${state}`; set(this.status, 'title', state === 'failed' ? error : ''); if (state === 'failed' && !this.told) toast(`The project couldn’t be saved. ${error}`, { bad: true, about: 'saving', button: 'Save as a file', do: () => void this.app.export(this.saver.info.id) }); this.told = state === 'failed' || this.told && state !== 'saved'; if (state === 'saved') settled('saving'); if (state === 'saved' && !this.app.lasting) say(this.status, 'Not kept'); }
  private told = false;
  private async save() { this.ed.compile(); if (!this.ed.playing) this.ed.commit('Change'); await this.saver.flush(); }

  // --- playing ------------------------------------------------------------------------------------------------------------------------------

  toggle() { const { ed } = this; if (ed.playing) { ed.stop(); return; } if (ed.play()) { this.front('game'); this.viewport.focus(); } }

  // --- the keyboard, and what the core tells --------------------------------------------------------------------------------------------------------

  private listen() {
    const { ed } = this, { signal } = this.end; ed.on('play', () => { if (!ed.playing && this.tab === 'game') this.front(this.before); this.paint(); }); ed.on('change', () => { this.touched = true; this.paint(); this.remember(); }); ed.on('files', this.moved); ed.on('doc', () => { this.remember(); });
    ed.on('scripts', () => { if (!ed.broken) settled('scripts'); }); ed.on('say', s => toast(s.text, { bad: s.bad, about: ed.broken ? 'scripts' : undefined, ...s.undo ? { button: 'Undo', do: () => { ed.undo(); } } : {} })); ed.on('locked', g => { const path = ed.project.record(g._prefab)?.path ?? '', name = plainName(path); dialog(`“${g._name}” is a placed prefab`, [h('p', {}, `What is inside of it, and which components its parts have, comes from the prefab ${name}. That can be changed in the prefab, for all that were placed.`), h('p', {}, 'Or unpack this one. Then it is made of ordinary objects, and later changes to the prefab don’t reach it.')], [{ text: 'Cancel' }, { text: 'Unpack it', do: () => ed.unpackPrefab([g]) }, { text: 'Open the prefab', main: true, do: () => { ed.open(g._prefab); this.front('scene'); } }]); });
    addEventListener('keydown', e => this.key(e), { signal, capture: true });
  }
  private inFiles() { return this.files.focused || !this.ed.picked.length && this.ed.pickedFiles.length > 0 && !this.hierarchy.el.contains(document.activeElement); }
  private rename() { const { ed } = this; if (this.inFiles() && ed.pickedFiles.length === 1) this.files.rename(ed.pickedFiles[0]); else if (ed.picked.length === 1) this.renameObject(ed.picked[0]); }
  private duplicate() { const { ed } = this; if (this.inFiles()) ed.duplicateFiles(ed.pickedFiles); else ed.duplicate(); }
  private delete() { if (this.inFiles()) this.files.delete(); else this.ed.delete(); }
  private key(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]')) return; const { ed } = this, k = e.key.toLowerCase(), c = ctrl(e), done = () => { e.preventDefault(); e.stopPropagation(); };
    if (c && e.code === 'KeyP') { done(); if (e.repeat) return; if (e.altKey) ed.step(); else if (e.shiftKey) ed.pause(); else this.toggle(); return; } if (c && !e.altKey && !e.shiftKey && k === 's') { done(); void this.save(); return; } if (c && !e.altKey && !e.shiftKey && k === 'b') { done(); buildDialog(ed); return; }
    const game = this.viewport.stage.root.contains(document.activeElement); if (game || writing(e) || e.defaultPrevented || document.querySelector('.menu')) return;
    if (c && !e.altKey) {
      const text = String(getSelection() ?? ''); if (k === 'z' && !e.shiftKey) ed.undo(); else if (k === 'y' || k === 'z') ed.redo(); else if (k === 'd') this.duplicate(); else if (k === 'c' && !text) ed.copy(); else if (k === 'x' && !text) ed.cut(); else if (k === 'v') ed.paste(); else if (k === 'n' && e.shiftKey) ed.create('Empty'); else if (k === 'a') { if (this.files.focused) this.files.all(); else ed.pick([...ed.engine.scene.roots]); } else if (k === 'f') this.hierarchy.find(); else return; done(); return;
    }
    if (e.altKey) return; const list = document.activeElement?.closest('[role=tree], [role=listbox]'); if (e.key === 'Delete' || e.key === 'Backspace' && /mac/i.test(navigator.platform)) this.delete(); else if (e.key === 'F2') this.rename(); else if (e.key === 'F1') this.explain(''); else if (list || this.tab !== 'scene' || this.viewport.el.contains(document.activeElement)) return; else if (k === 'f') this.viewport.look(); else { const t = TOOLS.find(t => t[3].toLowerCase() === k); if (!t) return; this.viewport.set('tool', t[0]); this.paint(); } done();
  }
}
const low = (s: string) => s[0].toLowerCase() + s.slice(1);
