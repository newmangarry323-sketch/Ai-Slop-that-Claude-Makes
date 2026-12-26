// Scenes and prefabs as files: writing objects down, and building them again.
import { Behaviour, Component, MissingScript } from './component';
import type { Engine } from './engine';
import { GameObject } from './gameobject';
import { EngineObject, state } from './object';
import { assetKind, plainName } from './project';
import { infoOf } from './registry';
import type { Scene } from './scene';
import { SceneSettings, SETTINGS } from './settings';
import type { Transform } from './transform';
import { type Json, type Links, read, vec, write } from './values';

export interface PartData { id: string; type: string; /** The C# file, for scripts. */ script?: string; enabled?: false; data: Record<string, Json> }
export interface ObjectData {
  id: string; name?: string; active?: boolean; tag?: string; layer?: number; static?: boolean;
  /** A placed prefab: everything that isn't written here comes from that file. */
  prefab?: string;
  position?: number[]; rotation?: number[]; scale?: number[];
  /** Values of a placed prefab's components that differ from the prefab: by component number, then by name. */
  changes?: Record<string, Record<string, Json>>;
  components?: PartData[]; children?: ObjectData[];
}
export interface SceneData { settings: Record<string, Json>; objects: ObjectData[] }

type Thing = GameObject | Component;
const plain = (json: unknown) => JSON.stringify(json) as string | undefined;

/** The number of each thing in a file, or '' when it isn't part of it. The parts of a placed prefab are numbered inside it: `12/3`. */
type Numbers = (o: Thing) => string;
const goOf = (o: Thing) => o instanceof Component ? o._go : o;
const inFile = (scene: Scene | null, has: (g: GameObject) => boolean): Numbers => { const n: Numbers = o => { if (!o._instance) return has(goOf(o)) ? o._id ||= String(++scene!.lastId) : ''; const up = n(o._instance); return up && `${up}/${o._id}`; }; return n; };
/** The numbers that the prefab's own file has for the parts of a placed one. `top`: that of the object itself. */
const inPrefab = (g: GameObject, top: string, outside: string): Numbers => { const n: Numbers = o => { if (o === g) return top; if (o._instance === g) return o._id; const up = o._instance && n(o._instance); return up ? `${up}/${o._id}` : outside; }; return n; };

/** What can be different from the prefab on each of the objects in a placed one. */
const OWN = ['name', 'active', 'tag', 'layer', 'static', 'position', 'rotation', 'scale'] as const;
type Own = Pick<ObjectData, typeof OWN[number]>;
const USUAL: Own = { active: true, tag: 'Untagged', layer: 0, static: false, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
const ownOf = (g: GameObject): Required<Own> => ({ name: g._name, active: g._self, tag: g.tag, layer: g.layer, static: g.isStatic, position: vec(g._t._p), rotation: vec(g._t._angles), scale: vec(g._t._s) });

/** What a prefab says about each of its parts, by number. Prefabs inside it are included. */
interface Expected { own?: Own; data?: Record<string, Json>; enabled?: boolean }
const worked = new WeakMap<ObjectData, { from: [string, ObjectData | null][]; parts: Map<string, Expected> }>();
function expected(engine: Engine, id: string, inside: string[] = []): { from: [string, ObjectData | null][]; parts: Map<string, Expected> } {
  const base = prefabData(engine, id), have = base && worked.get(base); if (have && have.from.every(([n, d]) => prefabData(engine, n) === d)) return have;
  const out: { from: [string, ObjectData | null][]; parts: Map<string, Expected> } = { from: [[id, base]], parts: new Map() }, { parts } = out; if (!base || inside.includes(id)) return out;
  const visit = (d: ObjectData) => {
    if (d.prefab) {
      const sub = expected(engine, d.prefab, [...inside, id]), top = prefabData(engine, d.prefab), name = (n: string) => n === top?.id ? d.id : `${d.id}/${n}`; out.from.push(...sub.from);
      for (const [n, x] of sub.parts) parts.set(name(n), { ...x, ...x.data ? { data: renumber(x.data, name) } : {} });
      for (const [n, c] of Object.entries(d.changes ?? {})) { const x = parts.get(`${d.id}/${n}`); if (!x) continue; if (x.data) { const { $enabled, ...data } = c; parts.set(`${d.id}/${n}`, { data: { ...x.data, ...data }, enabled: typeof $enabled === 'boolean' ? $enabled : x.enabled }); } else x.own = { ...x.own, ...fromChanges(c) }; }
      const x = parts.get(d.id); if (x) x.own = { ...x.own, ...pickOwn(d) }; return;
    }
    parts.set(d.id, { own: { ...USUAL, ...pickOwn(d) } }); for (const p of d.components ?? []) parts.set(p.id, { data: p.data, enabled: p.enabled !== false }); for (const k of d.children ?? []) visit(k);
  };
  visit(base); worked.set(base, out); return out;
}
const pickOwn = (d: ObjectData): Own => Object.fromEntries(OWN.filter(k => d[k] !== undefined).map(k => [k, d[k]]));
const fromChanges = (c: Record<string, Json>): Own => Object.fromEntries(OWN.filter(k => c['$' + k] !== undefined).map(k => [k, c['$' + k]]));
/** The same values, with other numbers for the things they point at. */
function renumber(j: Record<string, Json>, to: (id: string) => string): Record<string, Json> {
  const go = (x: Json): Json => Array.isArray(x) ? x.map(go) : x && typeof x === 'object' ? typeof x.$object === 'string' ? { $object: to(x.$object) } : typeof x.$part === 'string' ? { $part: to(x.$part) } : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, go(v)])) : x;
  return go(j) as Record<string, Json>;
}

/** Writes objects down. */
class Writer implements Links {
  constructor(private readonly engine: Engine, private readonly number: Numbers) { }

  write(o: EngineObject): Json {
    if (o._asset) return { $asset: o._asset };
    if (o instanceof Component) { if (o === (o._go._t as Component)) return this.write(o._go); if (o._go._asset) return { $asset: o._go._asset }; const id = this.number(o); return id ? { $part: id } : null; }
    if (o instanceof GameObject) { const id = this.number(o); return id ? { $object: id } : null; }
    return null; // made by a script, so there is nothing to refer to
  }
  read(): never { throw new Error('a writer does not read'); }

  object(g: GameObject): ObjectData {
    const id = this.number(g), { position, rotation } = ownOf(g);
    if (g._lost) return { ...g._lost as ObjectData, id, position, rotation };
    return g._prefab ? this.placed(g, { id, prefab: g._prefab, position, rotation }) : this.whole(g);
  }
  /** With everything that is on it. */
  whole(g: GameObject): ObjectData {
    const t = g._t, own = ownOf(g), out: ObjectData = { id: this.number(g), name: own.name };
    for (const k of OWN) if (k === 'position' || k === 'rotation' || k !== 'name' && plain(own[k]) !== plain(USUAL[k])) (out as unknown as Record<string, unknown>)[k] = own[k];
    const parts = g._components.filter(c => c !== (t as Component) && (infoOf(c) || c instanceof MissingScript)).map(c => this.part(c)); if (parts.length) out.components = parts;
    if (t._kids.length) out.children = t._kids.map(k => this.object(k._go));
    return out;
  }
  private part(c: Component): PartData {
    if (c instanceof MissingScript) return { ...c._saved as PartData, id: this.number(c) };
    const info = infoOf(c)!; return { id: this.number(c), type: info.id, ...info.script ? { script: info.script } : {}, ...c instanceof Behaviour && !c._enabled ? { enabled: false as const } : {}, data: this.values(c) };
  }
  values(c: Component): Record<string, Json> { const v = c as unknown as Record<string, unknown>; return Object.fromEntries(infoOf(c)!.fields.map(f => [f.name, write(v[f.js], f.type, this)])); }

  /** Only what is different from the prefab. */
  private placed(g: GameObject, out: ObjectData): ObjectData {
    const base = prefabData(this.engine, g._prefab); if (!base) return out;
    const { parts } = expected(this.engine, g._prefab), as = inPrefab(g, base.id, ' outside'), top = parts.get(base.id)?.own ?? {}, own = ownOf(g);
    for (const k of OWN) if (k !== 'position' && k !== 'rotation' && plain(own[k]) !== plain(top[k])) (out as unknown as Record<string, unknown>)[k] = own[k];
    for (const x of g._tree()) {
      if (x !== g) this.note(out, as(x), changesFrom(parts.get(as(x)), x, this.engine, as));
      for (const c of x._components) { const mine = changesFrom(parts.get(as(c)), c, this.engine, as), names = Object.keys(mine).filter(k => k !== '$enabled'); if (names.length) { const all = this.values(c); for (const k of names) mine[k] = all[k]; } this.note(out, as(c), mine); }
    }
    return out;
  }
  private note(out: ObjectData, id: string, mine: Record<string, Json>) { if (Object.keys(mine).length) (out.changes ??= {})[id] = mine; }
}
/** What is different on one part of a placed prefab. References are written as in the prefab, so that they can be compared. */
function changesFrom(was: Expected | undefined, o: Thing, engine: Engine, as: Numbers): Record<string, Json> {
  const out: Record<string, Json> = {}; if (!was) return out;
  if (o instanceof GameObject) { const own = ownOf(o); for (const k of OWN) if (was.own && plain(own[k]) !== plain(was.own[k])) out['$' + k] = own[k]; return out; }
  if (!was.data || o instanceof MissingScript || !infoOf(o)) return out; const now = new Writer(engine, as).values(o);
  for (const k of Object.keys(now)) if (k in was.data && plain(now[k]) !== plain(was.data[k])) out[k] = now[k]; if (o instanceof Behaviour && o._enabled !== was.enabled) out.$enabled = o._enabled; return out;
}

/** Builds objects from a file. Values are filled in at the end, when everything they may point at exists. */
export class Reader implements Links {
  private readonly found = new Map<string, Thing>();
  private readonly later: (() => void)[] = [];
  /** The highest number in the file. */
  highest = 0;
  /** `top`: inside a prefab, the object that everything belongs to. */
  constructor(private readonly engine: Engine, private readonly inside: string[] = [], private top: GameObject | null = null) { }

  write(): never { throw new Error('a reader does not write'); }
  read(j: Json, type: string): EngineObject | null {
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const o = typeof j.$asset === 'string' ? this.engine.project.get(j.$asset) : this.found.get(String(j.$object ?? j.$part)) ?? null;
    return o && this.engine.fit(o, type);
  }

  object(d: ObjectData, parent: Transform | null, isTop = false): GameObject {
    if (d.prefab) return this.placed(d, parent);
    const g = GameObject._loose(d.name ?? 'Object'); this.note(d.id, g); if (isTop) this.top = g; this.basics(g, d, parent);
    for (const p of d.components ?? []) this.part(g, p);
    for (const k of d.children ?? []) this.object(k, g._t);
    return g;
  }
  private note(id: string, o: Thing) { o._id = id; o._instance = this.top; this.found.set(id, o); this.highest = Math.max(this.highest, Number(id) || 0); }
  private basics(g: GameObject, d: ObjectData, parent: Transform | null) {
    if (d.name !== undefined) g._name = d.name; if (d.active !== undefined) g._self = d.active; if (d.tag !== undefined) g.tag = d.tag; if (d.layer !== undefined) g.layer = d.layer; if (d.static !== undefined) g.isStatic = d.static;
    g._t._set(d.position, d.rotation, d.scale); if (parent && !g._t._parent) { g._t._parent = parent; parent._kids.push(g._t); }
  }
  private part(g: GameObject, p: PartData) {
    const info = this.engine.componentInfo(p.type, p.script);
    if (!info) { const m = g._attachNew(MissingScript) as MissingScript; m._saved = p; m._name = p.type; this.note(p.id, m); return; }
    const c = g._attachNew(info.cls as unknown as new () => Component); this.note(p.id, c); if (p.enabled === false && c instanceof Behaviour) c._enabled = false;
    this.later.push(() => this.fill(c, p.data));
  }
  private fill(c: Component, data: Record<string, Json>) {
    const v = c as unknown as Record<string, unknown>;
    for (const f of infoOf(c)!.fields) if (f.name in data) try { v[f.js] = read(data[f.name], f.type, this, v[f.js]); } catch (e) { this.engine.fail(e, c); }
    if (typeof data.$enabled === 'boolean' && c instanceof Behaviour) c._enabled = data.$enabled;
    c._changed();
  }

  /** A prefab, with this place's own values on top. */
  private placed(d: ObjectData, parent: Transform | null): GameObject {
    const id = d.prefab!, base = this.inside.includes(id) ? null : prefabData(this.engine, id);
    if (!base) {
      const g = GameObject._loose(d.name ?? 'Missing prefab'); g._lost = d; this.note(d.id, g); this.basics(g, { ...d, name: undefined }, parent);
      this.engine.warn(this.inside.includes(id) ? `The prefab '${this.engine.project.record(id)?.path}' contains itself, so the inner one was left out.` : `The prefab of '${g._name}' is missing. Its place in the scene is kept.`, g); return g;
    }
    const r = new Reader(this.engine, [...this.inside, id]), g = r.object(base, parent, true);
    this.basics(g, d, null); g._prefab = id; this.note(d.id, g);
    for (const [n, o] of r.found) if (o !== g) this.found.set(`${d.id}/${n}`, o);
    this.later.push(() => { r.finish(); this.changes(d, n => r.found.get(n)); });
    return g;
  }
  private changes(d: ObjectData, part: (n: string) => Thing | undefined) { for (const [n, data] of Object.entries(d.changes ?? {})) { const o = part(n); if (o instanceof GameObject) this.basics(o, { id: '', ...fromChanges(data) }, null); else if (o && !(o instanceof MissingScript)) this.fill(o, data); } }
  finish() { for (const f of this.later.splice(0)) f(); }

  // For patchScene: objects that are there already.
  /** From now on, others can point at this object and everything on and in it. */
  adopt(g: GameObject, all = true) { for (const x of all ? g._tree() : [g]) { this.found.set(pathOf(x), x); this.highest = Math.max(this.highest, Number(x._id) || 0); for (const c of x._components) if (c !== (x._t as Component)) { this.found.set(pathOf(c), c); this.highest = Math.max(this.highest, Number(c._id) || 0); } } }
  /** Gives an object its own values again, but not those of its children. */
  renew(g: GameObject, d: ObjectData, was: ObjectData) {
    this.basics(g, { ...USUAL, ...d }, null);
    (d.components ?? []).forEach((p, i) => { const c = g._components.find(c => c._id === p.id)!; if (plain(p) !== plain(was.components![i])) this.later.push(() => { this.reset(c, p.data); if (c instanceof Behaviour) c.enabled = p.enabled !== false; }); });
  }
  /** Values that aren't given are what they are on a new component. */
  reset(c: Component, data: Record<string, Json>) { if (c instanceof MissingScript) return; this.fill(c, infoOf(c)!.fields.every(f => f.name in data) ? data : { ...new Writer(this.engine, () => '').values(GameObject._loose('')._attachNew(c.constructor as new () => Component)), ...data }); }
  /** Lets the values that point at something point at it again, because it isn't the same object any more. */
  relink(g: GameObject, d: ObjectData, gone: (j: string) => boolean) {
    if (d.prefab) { if (gone(plain(d.changes) ?? '')) this.later.push(() => this.changes(d, n => this.found.get(`${d.id}/${n}`))); return; }
    for (const p of d.components ?? []) if (gone(plain(p.data) ?? '')) { const c = g._components.find(c => c._id === p.id); if (c && !(c instanceof MissingScript)) this.later.push(() => this.fill(c, p.data)); }
    (d.children ?? []).forEach((k, i) => this.relink(g._t._kids[i]._go, k, gone));
  }
}

/** What is in a prefab file. */
export function prefabData(engine: Engine, id: string): ObjectData | null {
  const r = engine.project.record(id); if (r?.text === undefined) return null;
  let have = parsed.get(r); if (have?.text !== r.text) { let data: ObjectData | null = null; try { data = JSON.parse(r.text) as ObjectData; } catch { engine.warn(`'${r.path}' is damaged and can't be read.`); } parsed.set(r, have = { text: r.text, data }); }
  if (have!.data) have!.data.name = plainName(r.path); // a prefab is called what its file is called
  return have!.data;
}
const parsed = new WeakMap<object, { text: string; data: ObjectData | null }>();

// --- scenes and prefabs ---------------------------------------------------------------------------

export function serializeScene(scene: Scene): SceneData {
  const w = new Writer(scene.engine, inFile(scene, g => g._scene === scene)), base = new SceneSettings() as unknown as Record<string, unknown>, now = scene.settings as unknown as Record<string, unknown>, settings: Record<string, Json> = {};
  for (const f of SETTINGS) { const v = write(now[f.js], f.type, w); if (plain(v) !== plain(write(base[f.js], f.type, w))) settings[f.name] = v; }
  return { settings, objects: scene.roots.map(g => w.object(g)) };
}
export function readSettings(scene: Scene, data: Record<string, Json>, links: Links) {
  const s = scene.settings as unknown as Record<string, unknown>, base = new SceneSettings() as unknown as Record<string, unknown>;
  for (const f of SETTINGS) s[f.js] = read(data[f.name], f.type, links, base[f.js]);
}
/** One object with everything below it, as a prefab. Things outside it can't be referred to. */
export function toPrefab(g: GameObject): ObjectData {
  const mine = new Set(g._tree()), w = new Writer(state.engine, inFile(g._scene, x => mine.has(x))), out = w.object(g);
  out.position = [0, 0, 0]; return out;
}

/** The object as its prefab would be written if it were like this one. `top`: its number there. */
export const writeWhole = (g: GameObject, top: string): ObjectData => new Writer(state.engine, inPrefab(g, top, '')).whole(g);
/** What is different from the prefab, on one object or component of a placed one: values by name, and `$position` and so on. */
export function changesOf(o: Thing, top: GameObject | null = null): Record<string, Json> {
  if (!top) for (let g = o instanceof GameObject && o._prefab ? o : o._instance; g; g = g._instance) top = g; const base = top && prefabData(state.engine, top._prefab); if (!base) return {};
  const as = inPrefab(top!, base.id, ' outside'); return changesFrom(expected(state.engine, top!._prefab).parts.get(as(o)), o, state.engine, as);
}

/** Objects of a scene, written down one by one. */
export const writeObjects = (scene: Scene, all: GameObject[]): ObjectData[] => { const w = new Writer(scene.engine, inFile(scene, g => g._scene === scene)); return all.map(g => w.object(g)); };
/** Puts what was written down into a scene, with new numbers. `home`: it comes from this scene, so whatever it points at outside of itself is meant. */
export function pasteObjects(scene: Scene, written: ObjectData[], home: boolean): GameObject[] {
  const ids = new Map<string, string>(), r = new Reader(scene.engine), give = (id: string) => ids.set(id, String(++scene.lastId)), number = (d: ObjectData) => { give(d.id); if (!d.prefab) { d.components?.forEach(p => give(p.id)); d.children?.forEach(number); } };
  const to = (id: string) => { const [a, ...rest] = id.split('/'), n = ids.get(a) ?? (home ? a : ''); return n && [n, ...rest].join('/'); }, each = <T>(o: Record<string, T>, f: (x: T) => T) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, f(x)]));
  const again = (d: ObjectData): ObjectData => ({ ...d, id: to(d.id), components: d.components?.map(p => ({ ...p, id: to(p.id), data: renumber(p.data, to) })), changes: d.changes && each(d.changes, c => renumber(c, to)), children: d.prefab ? undefined : d.children?.map(again) });
  if (home) for (const g of scene.roots) r.adopt(g); written.forEach(number); const tops = written.map(d => r.object(again(d), null)); r.finish(); for (const g of tops) scene._root(g); scene.engine.life.update(...tops); return tops;
}
/** Gives a component the values that a new one has. */
export function resetComponent(c: Component) { const r = new Reader(state.engine); r.reset(c, {}); r.finish(); }

/** Where a thing is in its file: its number, after those of the prefabs it is in. `12/3` is number 3 in the prefab that is placed as number 12. */
export const pathOf = (o: Thing): string => { if (o instanceof Component && o === (o._go._t as Component)) return pathOf(o._go); const up = o._instance; return up ? `${pathOf(up)}/${o._id}` : o._id; };
export function findPath(scene: Scene, path: string): Thing | null {
  for (const g of scene.objects()) { if (pathOf(g) === path) return g; if (path.startsWith(g._instance ? pathOf(g._instance) : '')) for (const c of g._components) if (pathOf(c) === path) return c; }
  return null;
}

/** Makes an open scene what `to` says, for undo and redo. Whatever is the same already stays as it is: the same objects, and a block world that doesn't have to be made again.
 *  `changed`: assets with new contents, and scripts, by their path. Everything that uses them gets them. */
export function patchScene(scene: Scene, to: SceneData, changed: ReadonlySet<string> = new Set()) {
  const { engine } = scene, { life } = engine, now = serializeScene(scene), r = new Reader(engine), touched: GameObject[] = [], kept: [GameObject, ObjectData][] = []; let rebuilt = false;
  const uses = (j: string) => { if (changed.size) for (const id of changed) if (j.includes(`"$asset":${JSON.stringify(id)}`) || j.includes(`"$asset":${JSON.stringify(id + '#').slice(0, -1)}`)) return true; return false; };
  const stale = (d: ObjectData): boolean => changed.has(d.prefab!) || expected(engine, d.prefab!).from.some(([n]) => changed.has(n)), parts = (d: ObjectData) => plain((d.components ?? []).map(p => [p.id, p.type, p.script]));
  const level = (have: GameObject[], was: ObjectData[], want: ObjectData[], parent: Transform | null) => {
    const old = new Map(was.map((d, i) => [d.id, { d, g: have[i] }])), ids = new Set(want.map(d => d.id)); for (const [id, o] of old) if (!ids.has(id)) { life.destroy(o.g); rebuilt = true; }
    const all = want.map(d => {
      const o = old.get(d.id), same = !!o && plain(o.d) === plain(d);
      if (o && (d.prefab ? same && !stale(d) : o.d.prefab === undefined && parts(o.d) === parts(d) && !o.d.components?.some(p => p.script && changed.has(p.script)))) { if (!same && !d.prefab) { r.renew(o.g, d, o.d); touched.push(o.g); } r.adopt(o.g, !!d.prefab); if (!d.prefab) level(o.g._t._kids.map(k => k._go), o.d.children ?? [], d.children ?? [], o.g._t); if (!parent) kept.push([o.g, d]); return o.g; }
      if (o) life.destroy(o.g); rebuilt = true; const g = r.object(d, parent); if (parent) g._enter(scene); else scene._root(g); touched.push(g); return g;
    });
    if (parent) parent._kids.splice(0, Infinity, ...all.map(g => g._t)); else scene.roots.splice(0, Infinity, ...all);
  };
  level(scene.roots.slice(), now.objects, to.objects, null);
  for (const [g, d] of kept) if (!g._dead) r.relink(g, d, j => rebuilt && /"\$(object|part)"/.test(j) || uses(j));
  r.finish(); readSettings(scene, to.settings, r); scene.lastId = Math.max(scene.lastId, r.highest); for (const g of touched) life.update(g);
}

assetKind({
  type: 'GameObject', ends: ['.prefab'],
  load(r, p, known) {
    const data = prefabData(state.engine, r.id); if (!data || state.engine.project !== p) return;
    const reader = new Reader(state.engine, [r.id]), g = reader.object(data, null); known(g); reader.finish();
  },
});
