// Autocomplete: works out what is known at the text cursor.
import type { SourceFile } from './compiler';
import type { TypeTable } from './declare';
import { ENGINE_NS } from './declare';
import type { Emitter } from './emit';
import { CURSOR, type Cursor } from './exprs';
import type * as A from './ast';
import { type Member, type TypeDef, argMap, show, showMethod, sub } from './types';

export interface Completion { name: string; kind: 'method' | 'field' | 'property' | 'event' | 'constant' | 'variable' | 'keyword' | 'class' | 'struct' | 'interface' | 'enum' | 'delegate' | 'type'; detail: string; doc?: string }
const KEYWORDS = 'abstract as base bool break byte case catch char class const continue default do double else enum event false finally float for foreach if in int interface is long namespace new null object out override params private protected public readonly ref return sealed short static string struct switch this throw true try typeof uint using var virtual void while yield'.split(' ');
const WORD = /[\w@]/;

type Checked = { units: A.CompilationUnit[]; table: TypeTable; emitter: Emitter } | null;
export function complete(files: SourceFile[], path: string, offset: number, api: TypeTable, check: (files: SourceFile[], only: string) => Checked): Completion[] {
  const source = files.find(f => f.path === path)?.text ?? ''; let from = offset, to = offset;
  while (from > 0 && WORD.test(source[from - 1])) from--;
  while (to < source.length && WORD.test(source[to])) to++;
  if (/^\d/.test(source.slice(from, to))) return [];
  // Half-written code can mean several things, so try some ways it could go on.
  for (const tail of ['', '()', ';', ' x;', ' x(){}']) {
    const text = source.slice(0, from) + CURSOR + tail + source.slice(to), c = check(files.map(f => f.path === path ? { path, text } : f), path); if (!c) continue;
    let found: Completion[] | null = null; const e = c.emitter; e.onCursor = x => { found ??= [...list(x, e, c.table)]; };
    const unit = c.units.find(u => u.file === path); try { if (unit) e.unit(unit); } catch { /* the rest of the file may be anything */ }
    if (found) return (found as Completion[]).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0);
  }
  void api; return [];
}

function* list(at: Cursor, e: Emitter, table: TypeTable): Generator<Completion> {
  const seen = new Set<string>(), once = function* (c: Completion) { if (!seen.has(c.name) && !c.name.includes(CURSOR)) { seen.add(c.name); yield c; } };
  const members = function* (t: Parameters<typeof show>[0], isStatic: boolean | null) {
    for (const b of e.everyBase(t)) if (b.k === 'named' && !(isStatic && b.def.ns === 'System' && b !== t)) { const map = argMap(b); for (const ms of b.def.members.values()) for (const m of ms) if ((isStatic === null || m.isStatic === isStatic) && !m.name.includes('.') && m.name !== 'this' && e.canSee(m)) yield* once(describe(m, map)); if (isStatic !== false) for (const n of b.def.nested.values()) yield* once(typeItem(n)); }
  };
  if (at.k === 'member') {
    const v = at.of;
    if (v.k === 'ns') { for (const d of table.everything()) if (!d.outer && d.ns === v.ns) yield* once(typeItem(d)); return; }
    if (v.k === 'type') { yield* members(v.t, true); return; }
    if (v.t.k === 'tuple') v.t.names.forEach((n, i) => { if (n) seen.delete(n); void i; });
    if (v.t.k === 'tuple') for (const [i, t] of v.t.items.entries()) yield* once({ name: v.t.names[i] ?? `Item${i + 1}`, kind: 'field', detail: show(t) });
    if (v.t.k === 'nullable') { yield* once({ name: 'HasValue', kind: 'property', detail: 'bool HasValue' }); yield* once({ name: 'Value', kind: 'property', detail: `${show(v.t.elem)} Value` }); }
    else yield* members(v.t, false);
    for (const [name, sample] of extensions(table)) for (const f of e.extensions(name)) if (sample && e.typeFits(v.t, sub(f.m.params[0].type, new Map(f.m.tps.map(p => [p, { k: 'error' as const }]))))) { yield* once({ name, kind: 'method', detail: `${show(f.m.ret)} ${showMethod({ ...f.m, params: f.m.params.slice(1) })}`, doc: f.m.doc }); break; }
    return;
  }
  for (const l of at.locals) yield* once({ name: l.name, kind: l.method ? 'method' : 'variable', detail: l.method ? `${show(l.method.ret)} ${showMethod(l.method)}` : `${show(l.t)} ${l.name}` });
  for (let d: TypeDef | null = at.def; d; d = d.outer) { yield* members(d.self, at.isStatic || d !== at.def ? true : null); }
  for (const p of at.def.tps) yield* once({ name: p.name, kind: 'type', detail: p.name });
  const { usings } = at.def.file; for (const d of table.everything()) if (!d.outer && (!d.ns || d.ns === ENGINE_NS && usings.includes(ENGINE_NS) || usings.includes(d.ns) || at.def.ns.startsWith(d.ns)) && !d.prim) yield* once(typeItem(d));
  for (const k of KEYWORDS) yield* once({ name: k, kind: 'keyword', detail: k });
}
function* extensions(t: TypeTable): Generator<[string, boolean]> { for (let x: TypeTable | null = t; x; x = x.parent) for (const n of x.extensions.keys()) yield [n, true]; }
const typeItem = (d: TypeDef): Completion => ({ name: d.name, kind: d.kind, detail: `${d.kind} ${show(d.self)}`, doc: d.doc });
function describe(m: Member, map: ReturnType<typeof argMap>): Completion {
  if (m.k === 'method') return { name: m.name, kind: 'method', detail: `${show(sub(m.ret, map))} ${showMethod({ ...m, params: m.params.map(p => ({ ...p, type: sub(p.type, map) })) })}`, doc: m.doc };
  const t = show(sub(m.type, map)); return { name: m.name, kind: m.k === 'prop' ? 'property' : m.isConst ? 'constant' : m.isEvent ? 'event' : 'field', detail: `${t} ${m.name}`, doc: m.doc };
}
