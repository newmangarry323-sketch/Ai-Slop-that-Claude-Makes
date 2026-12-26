// Turns the values of components into plain data for files, and back; and copies them.
import type { FieldInfo, FieldType } from '../csharp/compiler';
import { collections } from '../csharp/lib/collections';
import { ext, iter, T, type Type } from '../csharp/runtime';
import { Bounds, Color, Quaternion, Rect, Vector2, Vector2Int, Vector3, Vector3Int } from '../math/index';
import { alive, type EngineObject, state } from './object';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
/** How the file refers to other objects. */
export interface Links { write(o: EngineObject): Json; read(j: Json, type: string): EngineObject | null }

interface ValueKind { cls: Any; write(v: Any): Json; read(j: Json): Any; copy(v: Any): Any; zero(): Any }
const kinds = new Map<string, ValueKind>();
export const valueKind = (name: string) => kinds.get(name);
/** Adds a kind of value that fields can hold. */
export function value(name: string, k: ValueKind) { kinds.set(name, k); }
const numbers = (name: string, cls: Any, keys: string[], zero: () => Any = () => new cls()) => value(name, {
  cls, write: v => keys.map(k => short(v[k])), read: j => Array.isArray(j) && j.length === keys.length ? new cls(...j.map(Number)) : undefined, copy: v => v.$clone(), zero,
});
numbers('Vector2', Vector2, ['x', 'y']); numbers('Vector3', Vector3, ['x', 'y', 'z']); numbers('Vector2Int', Vector2Int, ['x', 'y']); numbers('Vector3Int', Vector3Int, ['x', 'y', 'z']);
numbers('Quaternion', Quaternion, ['x', 'y', 'z', 'w'], () => Quaternion.identity); numbers('Color', Color, ['r', 'g', 'b', 'a'], () => new Color(1, 1, 1, 1)); numbers('Rect', Rect, ['x', 'y', 'width', 'height']);
value('Bounds', { cls: Bounds, write: v => [...vec(v.center), ...vec(v.size)], read: j => Array.isArray(j) && j.length === 6 ? new Bounds(new Vector3(+j[0]!, +j[1]!, +j[2]!), new Vector3(+j[3]!, +j[4]!, +j[5]!)) : undefined, copy: v => v.$clone(), zero: () => new Bounds() });

/** A number as short as a C# float allows: 0.1 and not 0.10000000149011612. */
export const short = (x: number): number | string => Number.isFinite(x) ? Number(x.toPrecision(7)) : String(x);
export const vec = (v: Vector3) => [short(v.x), short(v.y), short(v.z)] as number[];

/** JSON for files that people may read: whatever fits into one line gets one line. */
export function jsonText(j: unknown, wide = 120): string {
  const put = (v: unknown, pad: string, room: number): string => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
    const list = Array.isArray(v), all = list ? Array.from(v, x => ['', x] as const) : Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [JSON.stringify(k) + ': ', x] as const), [a, b] = list ? '[]' : '{}'; if (!all.length) return a + b;
    const parts = all.map(([k, x]) => k + put(x, pad + '  ', wide - pad.length - 2 - k.length)), line = list ? `[${parts.join(', ')}]` : `{ ${parts.join(', ')} }`;
    return line.length <= room && !line.includes('\n') ? line : `${a}\n${parts.map(p => pad + '  ' + p).join(',\n')}\n${pad}${b}`;
  };
  return put(j, '', wide) + '\n';
}

export function write(v: Any, t: FieldType, links: Links): Json {
  switch (t.k) {
    case 'float': return short(v);
    case 'double': return Number.isFinite(v) ? v : String(v);
    case 'enum': { const i = t.flags ? -1 : t.values.indexOf(v); return i < 0 ? v : t.names[i]; }
    case 'ref': return alive(v) ? links.write(v) : null;
    case 'value': return v ? kinds.get(t.name)?.write(v) ?? null : null;
    case 'list': return v ? Array.from(iter(v), x => write(x, t.of, links)) : null;
    case 'object': return v ? Object.fromEntries(t.fields.map(f => [f.name, write(v[f.js], f.type, links)])) : null;
    default: return v ?? null;
  }
}

/** `old` is what the field holds now. It stays if the file has nothing that fits. */
export function read(j: Json | undefined, t: FieldType, links: Links, old: Any): Any {
  if (j === undefined) return old;
  switch (t.k) {
    case 'bool': return typeof j === 'boolean' ? j : old;
    case 'string': return typeof j === 'string' || j === null ? j : old;
    case 'enum': { const i = typeof j === 'string' ? t.names.indexOf(j) : -1; return i >= 0 ? t.values[i] : typeof j === 'number' ? j : old; }
    case 'ref': return j === null ? null : links.read(j, t.name);
    case 'value': return kinds.get(t.name)?.read(j) ?? old;
    case 'list': return Array.isArray(j) ? build(t, j.map(x => read(x, t.of, links, fresh(t.of))), old) : old ?? build(t, [], old);
    case 'object': {
      if (j === null || typeof j !== 'object' || Array.isArray(j)) return old;
      const o = old ?? fresh(t); for (const f of t.fields) o[f.js] = read(j[f.name], f.type, links, o[f.js]); return o;
    }
    default: {
      const n = typeof j === 'number' ? j : typeof j === 'string' && /^(-?Infinity|NaN)$/.test(j) ? Number(j) : null;
      return n === null ? old : t.k === 'float' ? Math.fround(n) : t.k === 'double' ? n : t.k === 'uint' ? n >>> 0 : t.k === 'long' || t.k === 'ulong' ? Math.trunc(n) : n | 0;
    }
  }
}

/** `map` says which object to use instead of one that is being copied too. */
export function copy(v: Any, t: FieldType, map: (o: EngineObject) => EngineObject): Any {
  if (v === null || v === undefined) return v;
  switch (t.k) {
    case 'ref': return alive(v) ? map(v) : null;
    case 'value': return kinds.get(t.name)!.copy(v);
    case 'list': return build(t, Array.from(iter(v), x => copy(x, t.of, map)), v);
    case 'object': { const o = fresh(t); for (const f of t.fields) o[f.js] = copy(v[f.js], f.type, map); return o; }
    default: return v;
  }
}

/** A new value of this kind, as for a new item in a list. */
export function fresh(t: FieldType): Any {
  switch (t.k) {
    case 'bool': return false;
    case 'string': return '';
    case 'enum': return t.values[0] ?? 0;
    case 'ref': return null;
    case 'value': return kinds.get(t.name)?.zero() ?? null;
    case 'list': return build(t, [], null);
    case 'object': { if (t.make) return t.make(); const C = state.engine.kind(t.id) as unknown as (new () => Any) | null; const o = C ? new C() : {}; o.$ctor?.(); fill(o, t.fields); return o; }
    default: return 0;
  }
}

/** Texts, lists and own objects that a script left empty start empty instead of null, as if they came from the Inspector. */
export function fill(o: Any, fields: FieldInfo[]) {
  for (const { js, type } of fields) {
    if (type.k !== 'list' && type.k !== 'object' && type.k !== 'string') continue;
    if (o[js] === null || o[js] === undefined) o[js] = fresh(type); else if (type.k === 'object') fill(o[js], type.fields); else if (type.k === 'list' && type.of.k === 'object') for (const x of iter(o[js])) if (x) fill(x, type.of.fields);
  }
}

/** What is in an array or a List. */
export const itemsOf = (list: Any): Any[] => list ? Array.from(iter(list)) : [];
/** An array or List holding these items. */
export function build(t: Extract<FieldType, { k: 'list' }>, items: Any[], old: Any): Any {
  const type = typeFor(t.of); if (old instanceof collections.List) return collections.List.of(old.T, items);
  if (!t.array && !Array.isArray(old)) return collections.List.of(type, items);
  return t.array ? type.from(items) : items;
}
function typeFor(t: FieldType): Type {
  switch (t.k) {
    case 'enum': return T.int;
    case 'value': { const k = kinds.get(t.name); return k ? ext('Slopworks.' + t.name, k.cls.prototype.$clone ? 'struct' : 'class', k.cls, []) : T.object; }
    case 'ref': case 'object': { const C = state.engine.kind(t.k === 'ref' ? t.name : t.id) as unknown as { $t?: Type } | null; return C ? C.$t ?? ext('Slopworks.' + t.name, 'class', C, []) : T.object; }
    case 'list': return T.object;
    default: return (T as Record<string, Type>)[t.k];
  }
}
