// Turns a project's C# files into JavaScript, a list of mistakes, and what the Inspector shows.
import type * as A from './ast';
import SYSTEM from './api/system.cs';
import { type Completion, complete } from './complete';
import { ENGINE_NS, Declarer, type Report, TypeTable } from './declare';
import { Emitter } from './emit';
import { parse } from './parser';
import type { Script } from './runtime';
import { type Core, type Field, Relations, type Type, type TypeDef, isEnum, named, primOf } from './types';

export interface SourceFile { path: string; text: string }
/** What kind of value a field holds, for the Inspector. */
export type FieldType =
  | { k: 'int' | 'uint' | 'long' | 'ulong' | 'short' | 'ushort' | 'byte' | 'sbyte' | 'float' | 'double' | 'bool' | 'string' | 'char' }
  | { k: 'enum'; name: string; names: string[]; values: number[]; flags: boolean }
  /** An object of the scene or an asset. */
  | { k: 'ref'; name: string }
  /** A value made of numbers, such as Vector3 or Color. */
  | { k: 'value'; name: string }
  | { k: 'list'; of: FieldType; array: boolean }
  | { k: 'object'; name: string; id: string; fields: FieldInfo[]; /** Makes a new one. Scripts don't need it: their classes are found by id. */ make?(): object };
export interface FieldInfo { name: string; /** Its name in the JavaScript object. */ js: string; type: FieldType; doc?: string; range?: [number, number]; min?: number; header?: string; tooltip?: string; space?: number; textArea?: boolean; hidden?: boolean; /** For the engine's own fields: how the Inspector shows it. */ widget?: string }
export interface ScriptType { kind: 'component' | 'asset'; name: string; id: string; file: string; doc?: string; fields: FieldInfo[]; /** Components it can't do without. */ requires?: string[]; /** Name in the menu for new assets. */ menu?: string }
export interface Result { diagnostics: A.Diagnostic[]; scripts: Script[]; types: ScriptType[] }

const find = (t: TypeTable, ns: string, name: string): TypeDef => { const d = t.find(ns, name); if (!d) throw new Error(`the library has no ${ns}.${name}`); return d; };
const SHOWN = new Set(['int', 'uint', 'long', 'ulong', 'short', 'ushort', 'byte', 'sbyte', 'float', 'double', 'bool', 'string', 'char']);

export class Compiler {
  /** The library and the engine, which stay the same however often scripts are compiled. */
  readonly api = new TypeTable(null);
  /** `own`: how the Inspector sees fields of these engine classes, and of classes made from them. */
  constructor(apiFiles: SourceFile[] = [], private readonly own: Record<string, { fields: FieldInfo[]; widget: string }> = {}) {
    const files = new Map<object, string>(), stop: Report = (code, message, at, file) => { throw new Error(`${file.path}:${at.line}:${at.col} ${code} ${message}`); }, d = new Declarer(this.api, true, stop), t = this.api;
    for (const f of [{ path: 'system.cs', text: SYSTEM }, ...apiFiles]) { const p = parse(f.text, f.path); if (p.errors.length) { const e = p.errors[0]; throw new Error(`${f.path}:${e.line}:${e.col} ${e.message}`); } files.set(d.addUnit(p.unit), f.path); }
    d.link();
    const sys = (n: string) => named(find(t, 'System', n)), gen = (n: string) => find(t, 'System.Collections.Generic', n + '`1'), plain = (n: string) => find(t, 'System.Collections', n), prim = (n: string): Type => t.prim(n).self;
    const core: Core = {
      object: prim('object'), string: prim('string'), bool: prim('bool'), int: prim('int'), uint: prim('uint'), long: prim('long'), float: prim('float'), double: prim('double'), char: prim('char'),
      array: sys('Array'), enum: sys('Enum'), delegate: sys('Delegate'), valueType: sys('ValueType'), type: sys('Type'), exception: sys('Exception'), disposable: sys('IDisposable'),
      enumerable: gen('IEnumerable'), enumerator: gen('IEnumerator'), ilist: gen('IList'), ireadonlylist: gen('IReadOnlyList'), icollection: gen('ICollection'), ireadonlycollection: gen('IReadOnlyCollection'), enumerablePlain: plain('IEnumerable'), enumeratorPlain: plain('IEnumerator'),
    };
    t.relations = new Relations(core);
  }

  /** `only`: check just this file's methods, for autocomplete. */
  private check(files: SourceFile[], diagnostics: A.Diagnostic[], only?: string) {
    const units = files.map(f => { const p = parse(f.text, f.path); diagnostics.push(...p.errors); return p.unit; }), table = new TypeTable(this.api); if (diagnostics.length && only === undefined) return null;
    const seen = new Set<string>(), report: Report = (code, message, at, file, severity = 'error') => { const key = `${file.path}:${at.line}:${at.col}:${severity}`; if (seen.has(key)) return; seen.add(key); diagnostics.push({ file: file.path, line: at.line, col: at.col, length: Math.max(1, at.end - at.start), code, message, severity }); };
    const declarer = new Declarer(table, false, report); units.forEach(u => declarer.addUnit(u)); declarer.link();
    return { units, table, declarer, emitter: new Emitter(table, declarer, report) };
  }

  compile(files: SourceFile[]): Result {
    const diagnostics: A.Diagnostic[] = [], c = this.check(files, diagnostics), order = new Map(files.map((f, i) => [f.path, i])), sorted = () => diagnostics.sort((a, b) => order.get(a.file)! - order.get(b.file)! || a.line - b.line || a.col - b.col);
    if (!c) return { diagnostics: sorted(), scripts: [], types: [] };
    const units = c.units.map(u => ({ path: u.file, ...c.emitter.unit(u) }));
    if (diagnostics.some(d => d.severity === 'error')) return { diagnostics: sorted(), scripts: [], types: [] };
    // Static values start after the ones they may need.
    let next = 0; const rank = new Map<TypeDef, number>(), visit = (d: TypeDef) => { if (rank.has(d) || d.ext) return; rank.set(d, -1); if (d.base?.k === 'named') visit(d.base.def); c.emitter.mentions.get(d)?.forEach(visit); rank.set(d, next++); }; c.table.all.forEach(visit);
    const scripts = units.map(u => { const mine = c.table.all.filter(d => d.file.path === u.path && (d.kind === 'class' || d.kind === 'struct')); return { path: u.path, js: u.out.finish(u.path, u.body, mine.length ? `$rt.o({${mine.map(d => `${JSON.stringify(d.id)}:${rank.get(d)}`).join(',')}});` : '') }; });
    const types = c.table.all.map(d => this.describe(d, c.emitter)).filter((t): t is ScriptType => t !== null);
    return { diagnostics: sorted(), scripts, types };
  }

  complete(files: SourceFile[], path: string, offset: number): Completion[] { return complete(files, path, offset, (list, only) => this.check(list, [], only)); }

  // --- for the Inspector --------------------------------------------------------------

  private describe(d: TypeDef, e: Emitter): ScriptType | null {
    if (d.kind !== 'class' || d.abstract || d.tps.length || d.isStatic) return null;
    const above = [...e.R.ancestors(d.self)].flatMap(t => t.k === 'named' && t.def.ext && t.def.ns === ENGINE_NS ? [t.def.name] : []), kind = above.includes('Component') ? 'component' : above.includes('ScriptableObject') ? 'asset' : null; if (!kind) return null;
    const requires = d.attrs.filter(a => a.name === 'RequireComponent').flatMap(a => a.args.flatMap(x => x.e.k === 'typeof' && x.e.type.k === 'tname' ? [x.e.type.name] : [])), menu = d.attrs.find(a => a.name === 'CreateAssetMenu')?.args.find(x => x.name === 'menuName')?.e;
    return { kind, name: d.name, id: d.id, file: d.file.path, doc: d.doc, fields: this.fields(d, e, []), ...requires.length ? { requires } : {}, ...menu?.k === 'lit' ? { menu: String(menu.value) } : {} };
  }
  private fields(d: TypeDef, e: Emitter, around: TypeDef[]): FieldInfo[] {
    const out: FieldInfo[] = d.base?.k === 'named' && !d.base.def.ext ? this.fields(d.base.def, e, around) : [];
    for (const list of d.members.values()) for (const f of list) {
      const has = (n: string) => f.attrs.find(a => a.name === n);
      if (f.k !== 'field' || f.isStatic || f.isConst || f.readonly || f.isEvent || has('NonSerialized') || f.access !== 'public' && !has('SerializeField')) continue;
      const type = this.fieldType(f.type, e, [...around, d]); if (!type) continue;
      const arg = (n: string, i = 0) => { const a = has(n)?.args[i]; return a && e.within(d, true, () => e.trial(() => e.expr(a.e)).r.c); }, num = (x: unknown) => typeof x === 'number' ? x : undefined, info: FieldInfo = { name: f.name, js: f.js, type };
      const own = this.ownOf(f.type, e); if (own) info.widget = this.own[own].widget; if (f.doc) info.doc = f.doc; const lo = num(arg('Range')), hi = num(arg('Range', 1)), min = num(arg('Min')), header = arg('Header'), tip = arg('Tooltip');
      if (lo !== undefined && hi !== undefined) info.range = [lo, hi]; if (min !== undefined) info.min = min; if (typeof header === 'string') info.header = header; if (typeof tip === 'string') info.tooltip = tip;
      if (has('Space')) info.space = num(arg('Space')) ?? 8; if (has('TextArea') || has('Multiline')) info.textArea = true; if (has('HideInInspector')) info.hidden = true;
      out.push(info);
    }
    return out;
  }
  private ownOf(t: Type, e: Emitter): string | undefined { for (const a of e.R.ancestors(t)) if (a.k === 'named' && a.def.ext && this.own[a.def.name]) return a.def.name; return undefined; }
  private fieldType(t: Type, e: Emitter, around: TypeDef[]): FieldType | null {
    if (t.k === 'array') { const of = t.rank === 1 ? this.fieldType(t.elem, e, around) : null; return of && of.k !== 'list' ? { k: 'list', of, array: true } : null; }
    if (t.k !== 'named') return null; const p = primOf(t), d = t.def;
    if (p) return SHOWN.has(p) ? { k: p } as FieldType : null;
    if (isEnum(t)) { const ms = [...d.members.values()].flat() as Field[]; return { k: 'enum', name: d.name, names: ms.map(m => m.name), values: ms.map(m => Number(e.constant(m))), flags: d.attrs.some(a => a.name === 'Flags') }; }
    const own = this.ownOf(t, e); if (own) return { k: 'object', name: d.name, id: d.ext ? own : d.id, fields: this.own[own].fields };
    if (d.ext && d.name === 'List') { const of = this.fieldType(t.args[0], e, around); return of && of.k !== 'list' ? { k: 'list', of, array: false } : null; }
    if ([...e.R.ancestors(t)].some(a => a.k === 'named' && a.def.ext && a.def.ns === ENGINE_NS && a.def.name === 'Object')) return { k: 'ref', name: d.name };
    if (d.ext) return d.kind === 'struct' && d.ns === ENGINE_NS ? { k: 'value', name: d.name } : d.ns === ENGINE_NS && d.attrs.some(a => a.name === 'Serializable') ? { k: 'value', name: d.name } : null;
    if (t.args.length || d.abstract || around.includes(d) || d.kind !== 'class' && d.kind !== 'struct' || !d.attrs.some(a => a.name === 'Serializable')) return null;
    return { k: 'object', name: d.name, id: d.id, fields: this.fields(d, e, around) };
  }
}
