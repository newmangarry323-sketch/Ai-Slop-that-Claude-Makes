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
const plain = (json: Json | undefined) => JSON.stringify(json);

/** Writes objects down. `number` gives each its number in this file, or '' when it isn't part of it. */
class Writer implements Links {
  constructor(private readonly engine: Engine, private readonly number: (o: Thing) => string) { }

  /** The parts of a placed prefab are numbered inside it: `12/3`. */
  private full(o: Thing): string { if (!o._instance) return this.number(o); const up = this.full(o._instance); return up && up + '/' + o._id; }
  write(o: EngineObject): Json {
    if (o._asset) return { $asset: o._asset };
    if (o instanceof Component) { if (o === (o._go._t as Component)) return this.write(o._go); if (o._go._asset) return { $asset: o._go._asset }; const id = this.full(o); return id ? { $part: id } : null; }
    if (o instanceof GameObject) { const id = this.full(o); return id ? { $object: id } : null; }
    return null; // made by a script, so there is nothing to refer to
  }
  read(): never { throw new Error('a writer does not read'); }

  object(g: GameObject): ObjectData {
    const id = this.number(g), t = g._t, position = vec(t._p), rotation = vec(t._angles);
    if (g._lost) return { ...g._lost as ObjectData, id, position, rotation };
    if (g._prefab) return this.placed(g, { id, prefab: g._prefab, position, rotation });
    const out: ObjectData = { id, name: g._name };
    if (!g._self) out.active = false; if (g.tag !== 'Untagged') out.tag = g.tag; if (g.layer) out.layer = g.layer; if (g.isStatic) out.static = true;
    out.position = position; out.rotation = rotation; const s = vec(t._s); if (s.some(x => x !== 1)) out.scale = s;
    const parts = g._components.filter(c => c !== (t as Component) && (infoOf(c) || c instanceof MissingScript)).map(c => this.part(c)); if (parts.length) out.components = parts;
    if (t._kids.length) out.children = t._kids.map(k => this.object(k._go));
    return out;
  }
  private part(c: Component): PartData {
    if (c instanceof MissingScript) return c._saved as PartData;
    const info = infoOf(c)!; return { id: this.number(c), type: info.id, ...info.script ? { script: info.script } : {}, ...c instanceof Behaviour && !c._enabled ? { enabled: false as const } : {}, data: this.values(c) };
  }
  private values(c: Component): Record<string, Json> { const v = c as unknown as Record<string, unknown>; return Object.fromEntries(infoOf(c)!.fields.map(f => [f.name, write(v[f.js], f.type, this)])); }

  /** Only what is different from the prefab. */
  private placed(g: GameObject, out: ObjectData): ObjectData {
    const base = prefabData(this.engine, g._prefab); if (!base) return out;
    if (g._name !== base.name) out.name = g._name; if (g._self !== (base.active ?? true)) out.active = g._self; if (g.tag !== (base.tag ?? 'Untagged')) out.tag = g.tag;
    if (g.layer !== (base.layer ?? 0)) out.layer = g.layer; if (g.isStatic !== (base.static ?? false)) out.static = g.isStatic;
    const s = vec(g._t._s); if (plain(s) !== plain(base.scale ?? [1, 1, 1])) out.scale = s;
    // References inside the prefab have to be compared the way the prefab writes them.
    const inside = new Writer(this.engine, o => o === g ? base.id : ''), numberIn = (o: Thing): string => o === g ? base.id : o._instance === g ? o._id : o._instance ? (up => up && up + '/' + o._id)(numberIn(o._instance)) : ' outside';
    inside.full = numberIn;
    for (const c of g._components) {
      const was = base.components?.find(p => p.id === c._id), now = was && infoOf(c) && !(c instanceof MissingScript) ? inside.values(c) : null; if (!was || !now) continue;
      const mine: Record<string, Json> = {}; let all: Record<string, Json> | null = null;
      for (const k of Object.keys(now)) if (k in was.data ? plain(now[k]) !== plain(was.data[k]) : false) mine[k] = (all ??= this.values(c))[k];
      if (c instanceof Behaviour && c._enabled === (was.enabled === false)) mine.$enabled = c._enabled;
      if (Object.keys(mine).length) (out.changes ??= {})[c._id] = mine;
    }
    return out;
  }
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
    this.later.push(() => { r.finish(); for (const [n, data] of Object.entries(d.changes ?? {})) { const c = r.found.get(n); if (c instanceof Component && !(c instanceof MissingScript)) this.fill(c, data); } });
    return g;
  }
  finish() { for (const f of this.later.splice(0)) f(); }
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

const numberIn = (scene: Scene | null, inside: (o: Thing) => boolean) => (o: Thing): string => inside(o) ? o._id ||= String(++scene!.lastId) : '';
const goOf = (o: Thing) => o instanceof Component ? o._go : o;

export function serializeScene(scene: Scene): SceneData {
  const w = new Writer(scene.engine, numberIn(scene, o => goOf(o)._scene === scene)), base = new SceneSettings() as unknown as Record<string, unknown>, now = scene.settings as unknown as Record<string, unknown>, settings: Record<string, Json> = {};
  for (const f of SETTINGS) { const v = write(now[f.js], f.type, w); if (plain(v) !== plain(write(base[f.js], f.type, w))) settings[f.name] = v; }
  return { settings, objects: scene.roots.map(g => w.object(g)) };
}
export function readSettings(scene: Scene, data: Record<string, Json>) {
  const s = scene.settings as unknown as Record<string, unknown>, base = new SceneSettings() as unknown as Record<string, unknown>, links: Links = { write: () => null, read: () => null };
  for (const f of SETTINGS) s[f.js] = read(data[f.name], f.type, links, base[f.js]);
}
/** One object with everything below it, as a prefab. Things outside it can't be referred to. */
export function toPrefab(g: GameObject): ObjectData {
  const mine = new Set(g._tree()), w = new Writer(state.engine, numberIn(g._scene, o => mine.has(goOf(o)))), out = w.object(g);
  out.position = [0, 0, 0]; return out;
}

assetKind({
  type: 'GameObject', ends: ['.prefab'],
  load(r, p, known) {
    const data = prefabData(state.engine, r.id); if (!data || state.engine.project !== p) return;
    const reader = new Reader(state.engine, [r.id]), g = reader.object(data, null); known(g); reader.finish();
  },
});
