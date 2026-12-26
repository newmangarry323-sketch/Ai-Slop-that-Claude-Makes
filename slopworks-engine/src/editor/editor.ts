// The editor without its windows: the project, the scene that is open, what is selected, and everything a person can do with them. Each of these is a step that can be taken back.
import type { Diagnostic } from '../csharp/index';
import { compileProject, connect, type Program } from '../csharp/host';
import {
  type AssetRecord, assetText, type BlockSet, Component, copyObject, copyValues, Engine, type EngineObject, findPath, fromBase64, GameObject, infoOf, isText, type Json, jsonText, kindOf, Light, type LogEntry, makePrefab, type Material, type ObjectData, pasteObjects, pathOf, placedIn, plainName, prefabWith, PRIMITIVES,
  type Project, type ProjectFile, patchScene, resetComponent, type SceneData, serializeScene, type Store, type Texture2D, type Transform, unpack, VoxelWorld, writeObjects,
} from '../engine';
import { Quaternion, Vector3 } from '../math/index';
import { type FileChange, History } from './history';
import { className, FILES, sceneText } from './start';
import { labelOf } from './words';

/** Something to tell the person. `undo`: offer to take the last step back. */
export interface Say { text: string; bad?: boolean; undo?: boolean }
interface Events {
  /** Anything about the scene or the files. */
  change: () => void; pick: () => void; files: () => void; doc: () => void; play: () => void; scripts: () => void; log: (l: LogEntry | null) => void; say: (s: Say) => void;
  /** The parts of a placed prefab were about to be changed, which only works in the prefab itself. */
  locked: (g: GameObject) => void;
}
/** Something in the Object menu. */
export interface Thing { name: string; group: string; make(ed: Editor): GameObject }
const light = (type: number, more: object = {}) => { const g = new GameObject('Light'); Object.assign(g.AddComponent(Light)!, { type, ...more }); return g; }, having = (...parts: string[]) => (ed: Editor) => { const g = new GameObject('Object'); for (const p of parts) g.AddComponent(ed.engine.kind(p)! as never); return g; };
const THINGS: Thing[] = [
  { name: 'Empty', group: '', make: having() }, ...['Cube', 'Sphere', 'Capsule', 'Cylinder', 'Plane', 'Quad'].map(name => ({ name, group: 'Shapes', make: () => GameObject.CreatePrimitive(PRIMITIVES.indexOf(name)) })),
  { name: 'Directional light', group: 'Lights', make: () => { const g = light(1, { shadows: 2 }); g.transform.localEulerAngles = new Vector3(50, -30, 0); return g; } }, { name: 'Point light', group: 'Lights', make: () => light(2) }, { name: 'Spot light', group: 'Lights', make: () => { const g = light(0); g.transform.localEulerAngles = new Vector3(90, 0, 0); return g; } },
  { name: 'Camera', group: 'Other', make: having('Camera') }, { name: 'Sound', group: 'Other', make: having('AudioSource') }, { name: 'Particles', group: 'Other', make: having('ParticleSystem') }, { name: 'Block world', group: 'Other', make: ed => ed.blockWorld() },
  { name: 'Text', group: 'On the screen', make: having('Text') }, { name: 'Image', group: 'On the screen', make: having('Image') }, { name: 'Button', group: 'On the screen', make: having('Button') },
];
const SETTINGS = ' settings', isPrefab = (path: string) => path.endsWith('.prefab'), folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/'))), join = (folder: string, name: string) => folder ? `${folder}/${name}` : name, ending = (path: string) => path.slice(folderOf(path).length + 1 + plainName(path).length).replace(/^[^.]/, '');
const same = (a: AssetRecord | null, b: AssetRecord | null) => a === b || !!a && !!b && a.path === b.path && a.text === b.text && a.bytes === b.bytes && JSON.stringify(a.meta) === JSON.stringify(b.meta), quoted = (name: string) => `“${name}”`;

/** These files, and all that use them, directly or through others. */
export function usersOf(project: Project, ids: Iterable<string>): Set<string> {
  const out = new Set(ids), files = project.all().filter(r => r.text && /\.(prefab|mat|asset|blocks|physmat)$/.test(r.path)); let look = [...out];
  while (look.length) { const marks = look.map(id => JSON.stringify(id).slice(0, -1)); look = []; for (const r of files) if (!out.has(r.id) && marks.some(m => r.text!.includes(m + '"') || r.text!.includes(m + '#'))) { out.add(r.id); look.push(r.id); } } return out;
}

export class Editor {
  readonly engine: Engine; readonly history = new History();
  /** The scene or prefab that is open, by its id. */
  doc = '';
  /** What is selected: objects in the scene, or files. */
  picked: GameObject[] = []; pickedFiles: string[] = [];
  paused = false;
  /** Mistakes and warnings in the scripts. `broken`: with mistakes, so the scripts from before are still used. */
  problems: Diagnostic[] = []; broken = false;
  log: LogEntry[] = []; /** Whether the messages of the last game go away when the next one starts. */ clearOnPlay = true;
  /** Where new things appear. The Scene window says what is in front of its camera. */
  spot = () => Vector3.zero;
  /** Blocks, pictures and a script to begin a block world with. */
  kit: ProjectFile | null = null;

  /** What the file of the open scene says, written the way the editor does it. */
  private text = '';
  private settings: string;
  private program: Program = { scripts: [], types: [] };
  private dirty = true; private fresh = false; private leaving = false;
  /** While a step is being done: how the files that it changed were before. */
  private making: Map<string, AssetRecord | null> | null = null;
  /** Every file as it was last. */
  private readonly known = new Map<string, AssetRecord>();
  /** What was open before this prefab. */
  private trail: string[] = [];
  /** Files that changed while the game was playing, and what was selected when it started. */
  private readonly later = new Set<string>(); private start: string[] = [];
  private clip: { doc: string; data: ObjectData[]; from: { up: Transform | null; p: Vector3; q: Quaternion; s: Vector3 }[] } | null = null;
  private readonly listeners: { [K in keyof Events]?: Events[K][] } = {};

  constructor(readonly project: Project, private readonly o: { prefs?: Store | null; /** Told when the settings changed, which isn't a file. */ settings?: () => void } = {}) {
    for (const r of project.all()) this.known.set(r.id, { ...r }); this.settings = jsonText(project.settings); const tell = project.changed;
    project.changed = (r, what) => {
      tell(r, what); if (this.making && !this.making.has(r.id)) this.making.set(r.id, this.known.get(r.id) ?? null); if (what === 'removed') this.known.delete(r.id); else this.known.set(r.id, { ...r });
      if (r.path.endsWith('.cs')) this.dirty = true; this.emit('files');
    };
    this.engine = new Engine(project, { editing: true, store: o.prefs ?? null }); this.engine.on('scene', () => this.emit('change')); this.engine.on('quit', () => { this.leaving = true; }); this.engine.on('break', () => { this.paused = true; this.emit('play'); });
    this.engine.on('log', l => { this.log.push(l); if (this.log.length > 5000) this.log.splice(0, 1000); this.emit('log', l); }); this.compile();
  }
  /** Listens for something, until the function that it gives back is called. */
  on<K extends keyof Events>(what: K, f: Events[K]): () => void { const all = (this.listeners[what] ??= [] as never) as Events[K][]; all.push(f); return () => { const i = all.indexOf(f); if (i >= 0) all.splice(i, 1); }; }
  private emit<K extends keyof Events>(what: K, ...a: Parameters<Events[K]>) { for (const f of [...this.listeners[what] ?? []]) (f as (...a: unknown[]) => void)(...a); }
  say(text: string, bad = false, undo = false) { this.emit('say', { text, bad, undo }); }
  clearLog() { this.log = []; this.emit('log', null); }

  // --- what is open --------------------------------------------------------------------------

  get playing() { return this.engine.playing; }
  /** A prefab is open, not a scene. */
  get inPrefab() { return !this.playing && isPrefab(this.project.record(this.doc)?.path ?? ''); }
  private dataOf(id: string): SceneData | null {
    const r = this.project.record(id); if (!r) return null;
    try { const j = JSON.parse(r.text ?? '') as SceneData & ObjectData, d = isPrefab(r.path) ? { settings: {}, objects: [j as ObjectData] } : { settings: j.settings ?? {}, objects: j.objects }; return Array.isArray(d.objects) && d.objects.every(o => typeof o?.id === 'string') ? d : null; } catch { return null; }
  }
  /** Opens a scene or a prefab. `trail`: what `back` goes back to. */
  open(id: string, trail?: string[]): boolean {
    const r = this.project.record(id), data = this.dataOf(id); if (!r) return false; if (!data) { this.say(`${quoted(r.path)} is damaged, so it can’t be opened. Nothing in it was changed.`, true); return false; }
    this.stop(); this.commit('Change'); this.trail = trail ?? (isPrefab(r.path) && this.doc !== id ? [...this.trail, this.doc].filter(x => x && x !== id) : []); this.doc = id; this.engine.open(data, plainName(r.path), id); this.text = this.docText(); this.picked = []; this.emit('doc'); this.emit('change');
    if (this.inPrefab) { this.picked = [...this.engine.scene.roots]; this.pickedFiles = []; this.emit('pick'); } return true;
  }
  /** Out of a prefab, to where it was opened from. */
  back() { const trail = this.trail.filter(id => this.project.record(id)), id = trail.pop() ?? this.project.scenes()[0]?.id; if (id) this.open(id, trail); }
  private docText() { const d = serializeScene(this.engine.scene); return jsonText(this.inPrefab ? d.objects[0] : d); }
  /** Puts the scene that is open into its file, if something in it changed. */
  private write() { if (this.playing || !this.doc) return; const t = this.docText(); if (t === this.text) return; this.text = t; this.project.write(this.doc, t, !this.inPrefab); }

  // --- steps ------------------------------------------------------------------------------------

  /** Does something as one step. Whatever changes in files, in the scene or in the settings can be taken back. Steps with the same `key` in a row are one. */
  change<T>(name: string, f: () => T, key?: string): T {
    if (this.making) return f(); // it is part of a larger step
    const before = this.making = new Map<string, AssetRecord | null>(), doc = this.doc, was = this.paths(), files: FileChange[] = []; let out: T; try { this.write(); out = f(); this.write(); } finally { this.making = null; }
    const now = jsonText(this.project.settings); if (now !== this.settings) { before.set(SETTINGS, { id: SETTINGS, path: '', text: this.settings }); this.settings = now; this.o.settings?.(); }
    for (const [id, b] of before) { const after = this.now(id); if (!same(b, after)) files.push({ id, before: b, after }); }
    if (files.length) this.history.push({ name, key, doc: [doc, this.doc], files, picked: [was, this.paths()] }); this.emit('change'); return out;
  }
  /** Something in the scene was changed: makes that a step. */
  commit(name: string, key?: string) { this.change(name, () => { }, key); }
  private now(id: string): AssetRecord | null { return id === SETTINGS ? { id, path: '', text: this.settings } : this.known.get(id) ?? null; }
  undo() { return this.go(true); }
  redo() { return this.go(false); }
  private go(back: boolean): boolean {
    if (this.playing) { this.say('Stop the game first. Then you can undo and redo.'); return false; } this.commit('Change'); const s = back ? this.history.undo() : this.history.redo(); if (!s) return false; const doc = s.doc[back ? 0 : 1], ids: string[] = [];
    for (const f of s.files) {
      const now = this.now(f.id), to = back ? f.before : f.after, from = back ? f.after : f.before; let r = to; // only what this step changed, because code may have been typed since
      if (to && from && now) r = { id: f.id, path: to.path !== from.path ? to.path : now.path, ...(to.text !== from.text ? { text: to.text } : now.text !== undefined ? { text: now.text } : {}), ...(to.bytes !== from.bytes ? { bytes: to.bytes } : now.bytes ? { bytes: now.bytes } : {}), ...to.meta ? { meta: to.meta } : {} };
      if (back) f.after = now; else f.before = now; if (f.id === SETTINGS) { this.settings = r!.text!; this.project.settings = JSON.parse(r!.text!); this.o.settings?.(); } else if (r) this.project.put(r); else this.project.remove(f.id); if (f.id !== doc) ids.push(f.id);
    }
    if (doc !== this.doc) { this.doc = ''; this.project.renew(usersOf(this.project, ids)); this.open(doc, isPrefab(this.project.record(doc)?.path ?? '') ? undefined : []); } else this.reload(ids);
    this.compile(); this.pickPaths(s.picked[back ? 0 : 1]); const files = s.files.map(f => f.id).filter(id => id !== doc && this.project.record(id)); if (!this.picked.length && files.length) this.pickedFiles = files; this.emit('pick'); this.emit('change'); return true;
  }
  /** These files have new contents, so whatever uses them is loaded again. The open scene becomes what its file says, or `to`. */
  private reload(ids: Iterable<string>, to?: SceneData) {
    const all = usersOf(this.project, ids); if (this.playing) { for (const id of all) this.later.add(id); return; }
    const run = (data: SceneData | null) => { const was = this.paths(); this.project.renew(all); if (data) patchScene(this.engine.scene, data, all); if (!to) this.text = this.docText(); this.pickPaths(was); }; run(to ?? this.dataOf(this.doc));
    if ([...all].some(id => kindOf(this.project.record(id)?.path ?? '')?.prepare)) void this.project.prepare().then(() => { if (this.playing) for (const id of all) this.later.add(id); else { run(this.dataOf(this.doc)); this.emit('change'); } }); // pictures need a moment
  }

  // --- selecting ----------------------------------------------------------------------------------

  pick(objects: GameObject[]) { this.picked = objects; this.pickedFiles = []; this.history.seal(); this.emit('pick'); }
  pickFiles(ids: string[]) { this.picked = []; this.pickedFiles = ids; this.history.seal(); this.emit('pick'); }
  private paths() { return this.picked.filter(g => !g._dead).map(pathOf).filter(p => p); }
  private pickPaths(paths: string[]) { this.picked = paths.map(p => findPath(this.engine.scene, p)).filter((g): g is GameObject => g instanceof GameObject); if (this.picked.length) this.pickedFiles = []; }
  /** The selected objects in the order of the scene, without those that are inside others of them. */
  private tops(list = this.picked): GameObject[] { const all = new Set(list), out: GameObject[] = [], look = (g: GameObject) => { if (all.has(g)) out.push(g); else for (const k of g._t._kids) look(k._go); }; for (const g of this.engine.scene.roots) look(g); return out; }

  // --- objects ----------------------------------------------------------------------------------------

  things(): readonly Thing[] { return THINGS; }
  /** The parts of a placed prefab can't be changed here. Says so, and is true, if this is one. */
  private refuse(g: GameObject | null): boolean { const top = g && !this.playing ? placedIn(g) : null; if (top) this.emit('locked', top); return !!top; }
  private readonly home = (parent: GameObject | null) => parent ?? (this.inPrefab ? this.engine.scene.roots[0] : null);
  /** Adds a number if something next to it has the same name. */
  private unique(name: string, parent: Transform | null, self: GameObject): string { const taken = new Set((parent ? parent._kids.map(k => k._go) : this.engine.scene.roots).filter(g => g !== self).map(g => g._name)); if (!taken.has(name)) return name; const base = name.replace(/ \(\d+\)$/, ''); for (let n = 1; ; n++) if (!taken.has(`${base} (${n})`)) return `${base} (${n})`; }

  create(name: string, parent: GameObject | null = null): GameObject | null {
    const thing = THINGS.find(t => t.name === name), up = this.home(parent); if (!thing || this.refuse(up)) return null;
    return this.change(`Create ${name}`, () => { const g = thing.make(this); if (up) g._t._place(up._t); else if (thing.group !== 'On the screen') g.transform.localPosition = this.spot(); g._name = this.unique(name, g._t._parent, g); this.pick([g]); return g; });
  }
  /** With blocks and a script from the kit, unless the project has its own. */
  blockWorld(): GameObject {
    const have = () => this.project.all().find(r => r.path.endsWith('.blocks')), all = this.kit?.assets ?? [], set = all.find(a => a.path.endsWith('.blocks'));
    if (!have() && set) { for (const a of all) if (a === set || set.text!.includes(JSON.stringify(a.id)) || /:\s*VoxelGenerator\b/.test(a.text ?? '')) if (!this.project.record(a.id)) this.project.add(a.path, a.text ?? fromBase64(a.base64 ?? ''), a.id, a.meta); this.compile(); this.reload([set.id]); }
    const g = new GameObject('Block world'), w = g.AddComponent(VoxelWorld)!, r = have(), maker = this.engine.scriptTypes().find(t => t.cls.prototype instanceof (this.engine.kind('VoxelGenerator') as never)); if (r) w.blocks = this.project.get(r.id) as BlockSet; if (maker) g.AddComponent(maker.cls as never); return g;
  }
  rename(g: GameObject, name: string) { if (name.trim() && name !== g._name) { g._name = name.trim(); this.commit('Rename'); } }

  copy() { const tops = this.tops(); if (tops.length) this.clip = { doc: this.doc, data: writeObjects(this.engine.scene, tops), from: tops.map(g => ({ up: g._t._parent, p: g.transform.position, q: g.transform.rotation, s: g.transform.lossyScale })) }; }
  cut() { const tops = this.tops(); if (!tops.length || !this.playing && tops.some(g => g._instance && this.refuse(g))) return; this.copy(); this.remove(tops, 'Cut'); }
  paste() {
    const c = this.clip; if (!c) return; const last = this.tops().pop(), by = last && (this.playing ? last : placedIn(last) ?? last), up = by && !(this.inPrefab && !by._t._parent) ? by._t._parent : this.home(null)?._t ?? null; if (up && this.refuse(up._go)) return;
    this.change('Paste', () => {
      const made = pasteObjects(this.engine.scene, c.data, c.doc === this.doc), at = by && by._t._parent === up ? by._t.GetSiblingIndex() + 1 : Infinity;
      made.forEach((g, i) => { const { up: old, p, q, s } = c.from[i], t = g._t; if (old !== up) { t.position = p; t.rotation = q; t.localScale = s; if (up) t.SetParent(up); } t._place(up, at + i); g._name = this.unique(g._name, up, g); }); this.pick(made);
    });
  }
  duplicate() {
    const tops = this.tops(); if (this.inPrefab && tops.some(g => !g._t._parent)) { this.say('This is the main object of the prefab, and there can only be one.'); return; } if (!tops.length || tops.some(g => g._t._parent && this.refuse(g._t._parent._go))) return;
    this.change(tops.length > 1 ? `Duplicate ${tops.length} objects` : `Duplicate ${tops[0]._name}`, () => { this.pick(tops.map(g => { const [n] = pasteObjects(this.engine.scene, writeObjects(this.engine.scene, [g]), true); n._t._place(g._t._parent, g._t.GetSiblingIndex() + 1); n._name = this.unique(n._name, n._t._parent, n); return n; })); });
  }
  delete() { this.remove(this.tops(), ''); }
  private remove(tops: GameObject[], name: string) {
    if (!tops.length || !this.playing && tops.some(g => g._instance && this.refuse(g))) return; if (this.inPrefab && tops.some(g => !g._t._parent)) { this.say('A prefab needs its main object. To delete the whole prefab, delete its file.'); return; }
    this.change(name || (tops.length > 1 ? `Delete ${tops.length} objects` : `Delete ${tops[0]._name}`), () => { for (const g of tops) this.engine.life.destroy(g); this.pick([]); });
  }
  /** Hangs objects somewhere else in the tree. They stay where they are in the world. `index`: in front of what is there now. */
  move(objects: GameObject[], parent: GameObject | null, index = Infinity) {
    const tops = this.tops(objects), up = this.home(parent)?._t ?? null; if (!tops.length || tops.some(g => up?.IsChildOf(g._t)) || this.inPrefab && tops.some(g => !g._t._parent) || !this.playing && tops.some(g => g._instance && this.refuse(g)) || up && this.refuse(up._go)) return;
    this.change('Move in the tree', () => {
      const kids = () => up ? up._kids.map(k => k._go) : this.engine.scene.roots, next = kids().slice(index === Infinity ? kids().length : index).find(g => !tops.includes(g)); for (const g of tops) { g._t.SetParent(up); g._t._place(up); } // to the end, in order
      if (next) for (const g of tops) g._t.SetSiblingIndex(kids().filter(x => x !== g).indexOf(next));
    });
  }

  addComponent(to: GameObject[], type: string, script?: string) {
    const info = this.engine.componentInfo(type, script); if (!info || !this.playing && to.some(g => this.refuse(g))) return; const has = info.single ? to.filter(g => g._components.some(c => infoOf(c)?.id === info.id)) : [], rest = to.filter(g => !has.includes(g)), title = labelOf(info.name);
    if (has.length) this.say(`${quoted(has[0]._name)} already has a ${title}, and there can only be one.`); if (rest.length) this.change(`Add ${title}`, () => { for (const g of rest) g.AddComponent(info.cls as never); });
  }
  /** A file was dropped on an object: a script is put on it, a material or a picture on its surface, and so on. `part`: of its materials. */
  giveFile(id: string, g: GameObject, part = 0): boolean {
    const r = this.project.record(id), path = r?.path ?? '', name = plainName(path), has = (type: string) => { const C = this.engine.kind(type); return g._components.find(c => C && c instanceof C) as (Component & Record<string, unknown>) | undefined; }; if (!r) return false;
    if (path.endsWith('.cs')) { const own = this.engine.scriptTypes().filter(t => t.script === path && t.cls.prototype instanceof Component), t = own.find(t => t.name === className(name)) ?? own[0]; if (!t) { this.say(this.broken ? 'There is a mistake in a script. Scripts can only be used once it is corrected.' : `${quoted(name)} has no MonoBehaviour in it, so it can’t be put on an object.`, true); return false; } this.addComponent([g], t.id, t.script); return true; }
    const put = (what: string, type: string, js: string, value: () => unknown, add = false) => { let c = has(type); if (!c && !add) { this.say(`${quoted(g._name)} has no ${labelOf(type)}, so there is nothing to put ${quoted(name)} on.`); return false; } if (!c && !this.playing && this.refuse(g)) return false; this.change(`${what} ${name}`, () => { c ??= g.AddComponent(this.engine.componentInfo(type)!.cls as never) as never as typeof c; if (js === 'sharedMaterials') { const all = [...c![js] as unknown[]]; all[part] = value(); c![js] = all; } else c![js] = value(); c!._changed(); }); return true; }, asset = () => this.project.get(id);
    if (path.endsWith('.mat')) return put('Material', 'MeshRenderer', 'sharedMaterials', asset); if (/\.(png|jpe?g|webp)$/i.test(path)) return put('Picture', 'MeshRenderer', 'sharedMaterials', () => this.project.get(this.materialOf(id).id));
    if (kindOf(path)?.type === 'AudioClip') return put('Sound', 'AudioSource', 'clip', asset, true); if (path.endsWith('.blocks')) return put('Block set', 'VoxelWorld', 'blocks', asset); if (path.endsWith('.physmat')) return put('Physics material', 'Collider', 'sharedMaterial', asset); return false;
  }
  /** The material that shows this picture. Makes one if there is none. */
  private materialOf(picture: string): AssetRecord { const mark = JSON.stringify(picture), have = this.project.all().find(r => r.path.endsWith('.mat') && r.text!.includes(mark)); if (have) return have; const r = this.project.add(`Materials/${plainName(this.project.record(picture)!.path)}.mat`, '{}\n'), m = this.project.get(r.id) as Material; m.mainTexture = this.project.get(picture) as Texture2D; this.project.write(r.id, assetText(m), true); return r; }
  removeComponents(list: Component[]) {
    for (const c of list) { if (!this.playing && c._instance && this.refuse(c._go)) return; const needs = c._go._components.find(x => !list.includes(x) && infoOf(x)?.requires?.some(n => infoOf(c)?.name === n)); if (needs) { this.say(`${labelOf(infoOf(needs)!.name)} needs the ${labelOf(infoOf(c)!.name)}. Remove that one first.`); return; } }
    if (list.length) this.change(`Remove ${labelOf(infoOf(list[0])?.name ?? list[0]._name)}`, () => { for (const c of list) this.engine.life.destroy(c); });
  }
  shiftComponent(c: Component, by: number) { const all = c._go._components, i = all.indexOf(c), to = i + by; if (to < 1 || to >= all.length || !this.playing && c._instance && this.refuse(c._go)) return; this.change('Reorder components', () => { all.splice(i, 1); all.splice(to, 0, c); }); }
  /** One value of components or of an asset is what it is on a new one. */
  resetField(list: (Component | EngineObject)[], js: string) {
    const f = infoOf(list[0])?.fields.find(f => f.js === js); if (!f) return; for (const o of list) { const C = o.constructor as new () => Component, fresh = o instanceof Component ? GameObject._loose('')._attachNew(C) : new C(); (o as unknown as Record<string, unknown>)[js] = (fresh as unknown as Record<string, unknown>)[js]; (o as Component)._changed?.(); }
    if (list[0] instanceof Component) this.commit(`Reset ${labelOf(f.name)}`); else this.editAsset(list[0], `Reset ${labelOf(f.name)}`);
  }
  /** The values of one component for others of the same kind. */
  copyComponent(from: Component, to: Component[]) { this.change(`Paste ${labelOf(infoOf(from)?.name ?? '')}`, () => { for (const c of to) { copyValues(from, c); c._changed(); } }); }
  resetComponents(list: Component[]) { this.change(`Reset ${labelOf(infoOf(list[0])?.name ?? '')}`, () => { for (const c of list) resetComponent(c); }); }

  // --- prefabs -------------------------------------------------------------------------------------------

  /** Makes prefab files out of objects. The objects stay, as the first ones that are placed. */
  makePrefab(objects: GameObject[], folder = 'Prefabs'): AssetRecord[] | null {
    const tops = this.tops(objects); if (!tops.length || tops.some(g => g._instance && this.refuse(g))) return null; if (this.playing) { this.say('Stop the game first. What is there now will be gone then.'); return null; } if (this.inPrefab && tops.some(g => !g._t._parent)) { this.say('This is a prefab already.'); return null; }
    return this.change(tops.length > 1 ? `Make ${tops.length} prefabs` : `Make prefab ${tops[0]._name}`, () => tops.map(g => makePrefab(g, join(folder, `${g._name.replace(/[/\\:*?"<>|]/g, ' ').trim() || 'Prefab'}.prefab`))));
  }
  /** Puts a prefab or a model into the scene. */
  place(id: string, at: Vector3 | null = null, parent: GameObject | null = null): GameObject | null {
    const r = this.project.record(id), up = this.home(parent); if (!r || this.refuse(up)) return null; if (this.inPrefab && usersOf(this.project, [this.doc]).has(id)) { this.say(`${quoted(plainName(r.path))} can’t be put into itself.`); return null; }
    return this.change(`Place ${plainName(r.path)}`, () => {
      let g: GameObject; if (isPrefab(r.path)) { g = this.engine.place(id, this.engine.scene, up); g._name = this.unique(g._name, g._t._parent, g); } else { const model = this.project.get(id); if (!(model instanceof GameObject)) return null; g = copyObject(model).top; g._name = this.unique(plainName(r.path), up?._t ?? null, g); this.engine.scene._root(g); this.engine.life.update(g); if (up) g._t._place(up._t); }
      if (at) g.transform.position = at; else if (!up) g.transform.localPosition = this.spot(); this.pick([g]); return g;
    });
  }
  /** The scene as it is saved, with something done to these placed prefabs. */
  private without(tops: GameObject[], f: (d: ObjectData) => void): SceneData { const data = this.dataOf(this.doc)!, ids = new Set(tops.map(g => g._id)), look = (d: ObjectData) => { if (d.prefab && ids.has(d.id)) f(d); d.children?.forEach(look); }; data.objects.forEach(look); return data; }
  /** Everything that is different on a placed prefab goes into the prefab, so that all others get it too. */
  applyPrefab(g: GameObject) { const top = placedIn(g), id = top?._prefab ?? '', d = top && prefabWith(top); if (!d || this.playing) return; this.change(`Apply to ${plainName(this.project.record(id)!.path)}`, () => { const to = this.without([top], o => plainOf(o)); this.project.write(id, jsonText(d)); this.reload([id], to); }); }
  /** Takes back everything that is different from the prefab, but not the place. */
  revertPrefab(objects: GameObject[]) { const tops = [...new Set(objects.map(placedIn))].filter(g => !!g); if (tops.length && !this.playing) this.change('Go back to the prefab', () => this.reload([], this.without(tops, o => plainOf(o)))); }
  /** One value on these parts of placed prefabs is what the prefab says again. The names of an object's own values begin with $: `$tag`. */
  revertField(list: (GameObject | Component)[], name: string) {
    const parts = list.map(o => ({ o, top: placedIn(o instanceof GameObject ? o : o._go) })).filter(p => !!p.top); if (!parts.length || this.playing) return;
    this.change('Back to the prefab’s value', () => this.reload([], this.without(parts.map(p => p.top!), d => {
      for (const { o, top } of parts) if (top!._id === d.id) { if (o === top) { delete (d as unknown as Record<string, unknown>)[name.slice(1)]; continue; } const all = d.changes ?? {}, id = pathOf(o).slice(d.id.length + 1); delete all[id]?.[name]; if (all[id] && !Object.keys(all[id]).length) delete all[id]; if (!Object.keys(all).length) delete d.changes; }
    })));
  }
  /** Makes placed prefabs ordinary objects. */
  unpackPrefab(objects: GameObject[]) { const tops = [...new Set(objects.map(placedIn))].filter(g => !!g); if (tops.length && !this.playing) this.change('Unpack prefab', () => { for (const g of tops) unpack(g); }); }

  // --- files ------------------------------------------------------------------------------------------------

  /** New contents for a file that is being typed into. That's no step: text fields have their own undo. */
  type(id: string, text: string) { this.project.write(id, text); }
  newFile(kind: string, folder: string, name: string): AssetRecord | null {
    const k = FILES.find(f => f.name === kind), own = this.engine.scriptTypes().find(t => t.menu === kind || t.name === kind); if (!k && !own) return null; const path = join(folder, name.trim() + (k?.end ?? '.asset'));
    return this.change(`Create ${name}`, () => { const r = this.project.add(path, k ? k.text(name) : jsonText({ type: own!.id, script: own!.script, data: {} })); this.pickFiles([r.id]); return r; });
  }
  /** A new script that is put on these objects right away. */
  newScript(name: string, to: GameObject[]): AssetRecord | null {
    if (this.playing) { this.say('Stop the game first. Then you can make a new script.'); return null; } if (to.some(g => this.refuse(g))) return null;
    return this.change(`Create ${name}`, () => { const r = this.newFile('Script', 'Scripts', name)!; this.pick(to); if (this.compile()) this.addComponent(this.picked, className(name), r.path); else this.say(`${quoted(name)} is in the project now. It can be put on an object once the mistakes in the other scripts are corrected.`); return r; });
  }
  newScene(name: string) { return this.change(`Create scene ${name}`, () => { const r = this.project.add(`Scenes/${name}.scene`, sceneText()); this.project.settings.scenes.push(r.id); this.open(r.id); return r; }); }
  /** The object that a file stands for was changed in the Inspector. */
  editAsset(o: EngineObject, name: string, key?: string) { if (o._asset && this.project.record(o._asset)) this.change(name, () => this.project.write(o._asset, assetText(o), true), key); }
  /** How a picture or another file from outside is used. */
  editMeta(id: string, meta: Record<string, Json>, name: string) { const r = this.project.record(id); if (r) this.change(name, () => { this.project.put({ ...r, meta }); this.reload([id]); }); }
  importFiles(files: { name: string; bytes: Uint8Array }[], folder: string): AssetRecord[] {
    const fits = files.filter(f => isText(f.name) || kindOf(f.name)), bad = files.filter(f => !fits.includes(f)); if (bad.length) this.say(`${bad.map(f => quoted(f.name)).join(', ')} can’t be used here. Pictures have to be .png, .jpg or .webp, models .glb or .obj, sounds .wav, .mp3, .ogg, .m4a or .flac, and fonts .ttf, .otf or .woff2.`, true); if (!fits.length) return [];
    return this.change(fits.length > 1 ? `Import ${fits.length} files` : `Import ${fits[0].name}`, () => { const all = fits.map(f => this.project.add(join(folder, f.name), isText(f.name) ? new TextDecoder().decode(f.bytes) : f.bytes)); this.reload(all.map(r => r.id)); this.pickFiles(all.map(r => r.id)); return all; });
  }
  duplicateFiles(ids: string[]): AssetRecord[] {
    const from = ids.map(id => this.project.record(id)).filter(r => !!r); if (!from.length) return [];
    return this.change(from.length > 1 ? `Duplicate ${from.length} files` : `Duplicate ${plainName(from[0].path)}`, () => { const made = from.map(r => {
      if (!r.path.endsWith('.cs')) { const n = this.project.add(r.path, r.bytes ?? r.text ?? '', undefined, r.meta); if (r.path.endsWith('.scene')) this.project.settings.scenes.push(n.id); return n; }
      const old = plainName(r.path); let n = 1; while (this.project.at(join(folderOf(r.path), `${old}${n}.cs`))) n++; return this.project.add(join(folderOf(r.path), `${old}${n}.cs`), r.text!.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${className(old)}(?![\\p{L}\\p{N}_])`, 'gu'), className(old) + n)); // a class can't be there twice
    }); this.pickFiles(made.map(r => r.id)); return made; });
  }
  deleteFiles(ids: string[]) {
    const gone = ids.map(id => this.project.record(id)).filter(r => !!r), scenes = this.project.scenes().filter(r => !ids.includes(r.id)); if (!gone.length) return; if (!scenes.length) { this.say('This is the last scene of the project. Make another one before you delete it.'); return; } this.stop();
    this.change(gone.length > 1 ? `Delete ${gone.length} files` : `Delete ${plainName(gone[0].path)}`, () => {
      this.keepFolders(); if (ids.includes(this.doc)) { const next = this.trail.filter(id => !ids.includes(id)); this.open(next.pop() ?? scenes[0].id, next); } for (const r of gone) this.project.remove(r.id); this.project.settings.scenes = this.project.settings.scenes.filter(id => !ids.includes(id)); this.reload(ids); this.pickFiles([]);
    }); this.say(gone.length > 1 ? `Deleted ${gone.length} files.` : `Deleted ${quoted(plainName(gone[0].path))}.`, false, true);
  }

  /** All folders, also those that only have other folders in them. */
  folders(): string[] { const out = new Set<string>(); for (const p of [...this.project.all().map(r => folderOf(r.path)), ...this.project.settings.folders ?? []]) for (let f = p; f; f = folderOf(f)) out.add(f); return [...out].sort((a, b) => a.localeCompare(b)); }
  /** Folders don't go away when their last file does. */
  private keepFolders() { this.project.settings.folders = this.folders(); }
  private badName(name: string): boolean { if (/[/\\]/.test(name)) { this.say('A name can’t have a / or \\ in it.', true); return true; } return !name.trim(); }
  private taken(path: string): boolean { if (!this.project.at(path) && !this.folders().includes(path)) return false; this.say(`There already is ${quoted(path)}.`, true); return true; }
  renameFile(id: string, name: string) { const r = this.project.record(id); if (!r || this.badName(name)) return; const path = join(folderOf(r.path), name.trim() + ending(r.path)); if (path !== r.path && !this.taken(path)) this.change('Rename', () => { this.project.move(id, path); if (isPrefab(path)) this.reload([id]); if (id === this.doc) this.engine.scene.name = plainName(path); }); }
  moveFiles(ids: string[], folder: string) { const go = ids.map(id => this.project.record(id)).filter(r => !!r && folderOf(r.path) !== folder) as AssetRecord[]; if (go.length) this.change(`Move to ${folder || 'the top'}`, () => { this.keepFolders(); for (const r of go) this.project.move(r.id, join(folder, r.path.slice(r.path.lastIndexOf('/') + 1))); }); }
  newFolder(inside: string, name: string) { const path = join(inside, name.trim()); if (!this.badName(name) && !this.taken(path)) this.change(`Create folder ${name}`, () => { this.keepFolders(); this.project.settings.folders!.push(path); }); }
  private replant(from: string, to: string) { const at = (p: string) => p === from ? to : p.startsWith(from + '/') ? to + p.slice(from.length) : p; this.keepFolders(); this.project.settings.folders = this.project.settings.folders!.map(at); for (const r of this.project.all()) if (at(r.path) !== r.path) this.project.move(r.id, at(r.path)); }
  renameFolder(path: string, name: string) { const to = join(folderOf(path), name.trim()); if (to !== path && !this.badName(name) && !this.taken(to)) this.change('Rename folder', () => this.replant(path, to)); }
  moveFolder(path: string, into: string) { const to = join(into, path.slice(path.lastIndexOf('/') + 1)); if (to !== path && !`${into}/`.startsWith(path + '/') && !this.taken(to)) this.change('Move folder', () => this.replant(path, to)); }
  deleteFolder(path: string) { this.change(`Delete folder ${path}`, () => { this.deleteFiles(this.project.all().filter(r => r.path.startsWith(path + '/')).map(r => r.id)); if (this.project.all().some(r => r.path.startsWith(path + '/'))) return; this.keepFolders(); this.project.settings.folders = this.project.settings.folders!.filter(f => f !== path && !f.startsWith(path + '/')); }); }

  // --- scripts -------------------------------------------------------------------------------------------------

  /** Reads all scripts, if one of them changed. With a mistake in one, those from before stay in use. */
  compile(): boolean {
    if (!this.dirty) return !this.broken; this.dirty = false; const r = compileProject(this.project); this.problems = r.diagnostics; this.broken = r.diagnostics.some(d => d.severity === 'error');
    if (!this.broken) { this.program = { scripts: r.scripts, types: r.types }; if (this.playing) this.fresh = true; else this.connect(); } this.emit('scripts'); return !this.broken;
  }
  get unread() { return this.dirty; }
  /** The compiled scripts, for a finished game. */
  get built(): Program { return this.program; }
  /** New classes: whatever has a script on it is made again, with the same values. */
  private connect() { this.fresh = false; connect(this.engine, this.program); this.reload(this.project.scripts().map(r => r.path)); }

  // --- playing ---------------------------------------------------------------------------------------------------

  play(): boolean {
    if (this.playing) return true; this.commit('Change'); if (!this.compile()) { const n = this.problems.filter(d => d.severity === 'error').length; this.say(n > 1 ? `There are ${n} mistakes in the scripts. The game can start when they are gone.` : 'There is a mistake in a script. The game can start when it is gone.', true); return false; }
    if (this.inPrefab) { this.trail = this.trail.filter(id => !isPrefab(this.project.record(id)?.path ?? '.prefab')); this.back(); } const was = this.start = this.paths(); connect(this.engine, this.program); this.paused = this.leaving = false; if (this.clearOnPlay) this.clearLog(); this.engine.play(); this.pickPaths(was); this.emit('play'); this.emit('change'); return true; // connected again, so that static fields start anew
  }
  stop() {
    if (!this.playing) return; const had = this.picked.length, was = this.engine.scene._asset === this.doc ? this.paths() : []; this.paused = this.leaving = false; this.engine.stop(); if (this.fresh) this.connect(); if (this.later.size) { const ids = [...this.later]; this.later.clear(); this.reload(ids); } this.pickPaths(was); if (had && !this.picked.length) this.pickPaths(this.start); this.emit('play'); this.emit('change');
  }
  pause() { if (this.playing) { this.paused = !this.paused; this.emit('play'); } }
  /** One picture further, and pause. */
  step() { if (!this.playing) return; this.paused = true; this.run(0.02); this.emit('play'); }
  frame(dt: number) { if (this.playing && !this.paused) this.run(dt); }
  private run(dt: number) { this.engine.frame(dt); if (this.leaving) this.stop(); }
}
/** A placed prefab without anything of its own but its name and its place. */
function plainOf(d: ObjectData) { for (const k of ['changes', 'active', 'tag', 'layer', 'static', 'scale'] as const) delete d[k]; }
