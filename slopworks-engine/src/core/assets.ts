// Data that lives in the project instead of on an object: ScriptableObject and its files, and Resources.
import { type Kind, arrayFor, type Cls, classOf, EngineObject, isA, state } from './object';
import { assetKind, plainName } from './project';
import { copyValues } from './copy';
import { infoOf } from './registry';
import { fill, type Json, type Links, read, write } from './values';

export class ScriptableObject extends EngineObject {
  static CreateInstance<T>(kind: Kind<T>): T { const C = classOf(kind) as unknown as new () => T & { $ctor?(): unknown; Awake?(): void; OnEnable?(): void }, o = new C(), info = infoOf(C as unknown as Cls); o.$ctor?.(); if (info?.script) fill(o, info.fields); try { o.Awake?.(); o.OnEnable?.(); } catch (e) { state.engine.fail(e, o as never); } return o; }
  override _copy() { const c = ScriptableObject.CreateInstance(this.constructor as Kind<ScriptableObject>); copyValues(this, c); return c; }
}

/** Assets can point at other assets, but not at things in a scene. */
const links: Links = {
  write: o => o._asset ? { $asset: o._asset } : null,
  read: (j, type) => { const id = j && typeof j === 'object' && !Array.isArray(j) ? j.$asset : null, o = typeof id === 'string' ? state.engine.project.get(id) : null; return o && state.engine.fit(o, type); },
};
/** The text of an `.asset` file. */
export function assetText(o: EngineObject): string {
  const info = infoOf(o)!, v = o as unknown as Record<string, unknown>;
  return JSON.stringify({ type: info.id, ...info.script ? { script: info.script } : {}, data: Object.fromEntries(info.fields.map(f => [f.name, write(v[f.js], f.type, links)])) }, null, 1);
}
export function readFields(o: EngineObject, data: Record<string, Json>) { const v = o as unknown as Record<string, unknown>; for (const f of infoOf(o)?.fields ?? []) if (f.name in data) v[f.js] = read(data[f.name], f.type, links, v[f.js]); }

assetKind({
  type: 'ScriptableObject', ends: ['.asset'],
  load(r, _, known) {
    let j: { type: string; script?: string; data: Record<string, Json> }; try { j = JSON.parse(r.text ?? ''); } catch { state.engine.warn(`'${r.path}' is damaged and can't be read.`); return; }
    const info = state.engine.assetInfo(j.type, j.script); if (!info) { state.engine.warn(`'${r.path}' needs a script called ${j.type}, which isn't there or has mistakes.`); return; }
    const o = new (info.cls as unknown as new () => ScriptableObject & { $ctor?(): unknown; Awake?(): void; OnEnable?(): void })(); o.$ctor?.(); fill(o, info.fields); known(o); readFields(o, j.data ?? {});
    if (state.engine.playing) try { o.Awake?.(); o.OnEnable?.(); } catch (e) { state.engine.fail(e, o); }
  },
});

/** Text files, for scripts to read. */
export class TextAsset extends EngineObject { text = ''; get bytes() { return new TextEncoder().encode(this.text); } override ToString() { return this.text; } }
assetKind({ type: 'TextAsset', ends: ['.txt', '.json', '.csv', '.md'], lasting: true, load(r, _, known) { const t = new TextAsset(); t.text = r.text ?? ''; known(t); } });

/** Loading by path: `Resources.Load<GameObject>("Coin")`. */
export class Resources {
  static Load<T>(kind: Kind<T>, path: string): T | null { return state.engine.project.find(path, o => state.engine.isKind(o, kind)) as T | null; }
  static LoadAll<T>(kind: Kind<T>, folder: string): T[] {
    const p = state.engine.project, dir = folder.toLowerCase().replace(/\/+$/, ''), inside = (path: string) => { const s = '/' + path.toLowerCase(); return dir ? s.startsWith(`/${dir}/`) || s.includes(`/resources/${dir}/`) : s.includes('/resources/'); };
    return arrayFor(kind, p.all().filter(r => inside(r.path)).map(r => p.get(r.id)).filter(o => o && isA(o, kind)) as T[]);
  }
}
export const nameOf = plainName;
