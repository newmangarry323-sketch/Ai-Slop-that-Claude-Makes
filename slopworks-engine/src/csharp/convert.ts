// Values while a method is being translated, and turning one type into another.
import type * as A from './ast';
import { code, type Ctx, type Declarer, type Report, type TypeTable } from './declare';
import { type FileOut, literal, text } from './out';
import { type Flow, type Fn, type Local, CLEAR } from './scope';
import {
  type Const, type Core, type FileCtx, type Member, type Method, type Named, type Param, type Relations, type Type, type TypeDef, type TypeParam,
  ERROR, NUM, argMap, isEnum, isInt, isInterface, isNum, isRef, isStruct, isValue, mayBeStruct, mentionsParam, needsBox, primOf, same, show, sub, widens,
} from './types';

export interface Found<M extends Member = Member> { m: M; map: Map<TypeParam, Type> | null; owner: Type; /** How far up the inheritance chain. */ depth: number }
/** Methods with one name, of which the arguments will pick one. */
export interface Group {
  name: string; ms: Found<Method>[]; targs?: Type[]; local?: Local; at: A.At;
  /** What the method is called on: a value, a type, or null for a name on its own. */
  obj: Val | null;
  /** For a name on its own: the class it was found in. */
  from?: TypeDef;
}
/** Somewhere a value can be put. */
export interface Place {
  what: 'local' | 'field' | 'elem' | 'prop' | 'index' | 'this';
  name: string;
  /** Why it can't be changed: error code, explanation, and where. */
  no?: [string, string, A.At?];
  /** Why it can't be read. */
  noRead?: [string, string, A.At?];
  local?: Local;
  /** Has to run once, before `obj` and `args` are used. */
  pre: string[];
  obj: string; args: string[];
  /** `obj` can be written twice without doing anything twice. */
  pure: boolean;
  read(obj: string, args: string[]): string;
  write(obj: string, args: string[], v: string): string;
  /** The place itself, for ref and out. */
  ref?(obj: string, args: string[]): string;
  /** Set through a method, so writing doesn't give the value back. */
  mute?: boolean;
}
/** A value whose type depends on where it goes: a lambda, `default`, `new()`… */
export interface Open { fits(to: Type): boolean; to(to: Type): Val | null }
export interface Val {
  k: 'val' | 'type' | 'ns' | 'group' | 'open';
  t: Type; js: string; at: A.At;
  /** Known while compiling. */
  c?: Const;
  /** A struct nobody else holds, so it needn't be copied. */
  fresh?: boolean;
  /** Can be written twice. */
  pure?: boolean;
  /** Text that is never null. */
  sure?: boolean;
  place?: Place; group?: Group; open?: Open; e?: A.Expr; ns?: string; nameAt?: A.At; isBase?: boolean;
}
export const isVariable = (v: Val) => v.place !== undefined && v.place.what !== 'prop' && v.place.what !== 'index';
export const keyOf = (t: Type): string => t.k === 'named' ? t.def.id + (t.args.length ? `<${t.args.map(keyOf).join()}>` : '') : t.k === 'array' ? `${keyOf(t.elem)}[${t.rank}]` : t.k === 'nullable' ? keyOf(t.elem) + '?' : t.k === 'param' ? '!' + t.p.name : t.k === 'tuple' ? `(${t.items.map(keyOf).join()})` : t.k;
const usesScripts = (t: Type): boolean => t.k === 'named' ? !t.def.ext || t.args.some(usesScripts) : t.k === 'array' || t.k === 'nullable' ? usesScripts(t.elem) : t.k === 'tuple' && t.items.some(usesScripts);
const FROM_INT = new Set(['sbyte', 'byte', 'short', 'ushort', 'uint', 'ulong']);

export abstract class Convert {
  file!: FileCtx; def!: TypeDef; fn!: Fn; out!: FileOut;
  flow: Flow = CLEAR;
  /** Type parameters of the method being translated. */
  mtps: TypeParam[] = [];
  /** Above zero while trying something out: nothing is reported. */
  quiet = 0; failed = false;
  /** Above zero while only asking whether something fits: no JavaScript is needed. */
  probing = 0;
  /** Above zero while a lambda is only tried out: names it would need are not kept. */
  dry = 0;
  /** Above zero where all scripts' types aren't there yet: no shortcuts to them. */
  early = 0;
  /** Types and classes remembered per kind of a generic class. */
  lets = new Map<string, string>();
  own = '';
  /** Types this code uses, to find the order for starting static values. */
  uses = new Set<TypeDef>();
  readonly R: Relations; readonly C: Core;
  constructor(readonly table: TypeTable, readonly declarer: Declarer, private readonly report: Report) { this.R = table.relations; this.C = this.R.core; }

  err(codeName: string, message: string, at: A.At): Val { if (this.quiet) this.failed = true; else this.report(codeName, message, at, this.file); return this.bad(at); }
  warn(codeName: string, message: string, at: A.At) { if (!this.quiet) this.report(codeName, message, at, this.file, 'warning'); }
  bad(at: A.At): Val { return { k: 'val', t: ERROR, js: 'null', at }; }
  val(t: Type, js: string, at: A.At, more?: Partial<Val>): Val { return { k: 'val', t, js, at, ...more }; }
  ctx(): Ctx { return { file: this.file, ns: this.def.ns, def: this.def, tps: this.mtps }; }
  resolve(node: A.TypeNode, voidOk = false): Type { return this.declarer.resolve(node, this.ctx(), voidOk); }
  temp(): string { let f = this.fn, n = 0; for (let g: Fn | null = f; g; g = g.parent) n += g.temps.length; const t = '$t' + n; f.temps.push(t); return t; }
  /** Runs `f` without keeping anything it reports or declares. */
  trial<R>(f: () => R): { ok: boolean; r: R } {
    const { flow, failed, fn } = this, temps = fn.temps.length, scopes = fn.scopes.length, names = new Set(fn.scopes[scopes - 1].keys()), undo = this.savePending();
    this.quiet++; this.failed = false;
    try { const r = f(); return { ok: !this.failed, r }; }
    finally {
      this.quiet--; this.failed = failed; this.flow = flow; this.fn = fn; fn.temps.length = temps; fn.scopes.length = scopes; undo();
      for (const n of [...fn.scopes[scopes - 1].keys()]) if (!names.has(n)) fn.scopes[scopes - 1].delete(n);
    }
  }
  protected abstract savePending(): () => void;
  protected abstract methodValue(v: Val, to: Type): Val | null;
  protected abstract fitsGroup(g: Group, to: Type): boolean;
  protected abstract callOperator(op: Found<Method>, args: Val[], at: A.At): Val;

  // --- types and classes in the output -----------------------------------------

  private hoist(t: Type, key: string, base: string, js: () => string): string {
    if (this.probing || this.dry) return '';
    if (this.early && usesScripts(t)) return js();
    if (!mentionsParam(t)) return usesScripts(t) ? this.out.later(key, base, js) : this.out.now(key, base, js);
    if (mentionsParam(t, this.mtps)) return js();
    let n = this.lets.get(key); if (!n) this.lets.set(key, n = this.out.unique(base));
    return `(${n}??=${js()})`;
  }
  /** The type itself as a value in the output. */
  tok(t: Type): string {
    if (t.k === 'param') return '$$' + t.p.name;
    const p = primOf(t);
    if (p) return this.probing || this.dry ? '' : this.out.now('t:' + p, '$t_' + p, () => '$rt.T.' + p);
    return this.hoist(t, 't:' + keyOf(t), '$t_' + code(t), () => this.tokenOf(t));
  }
  private tokenOf(t: Type): string {
    switch (t.k) {
      case 'array': return `$rt.arrayOf(${this.tok(t.elem)}${t.rank > 1 ? ',' + t.rank : ''})`;
      case 'nullable': return `$rt.nullableOf(${this.tok(t.elem)})`;
      case 'tuple': return `$rt.tupleOf(${t.items.map(i => this.tok(i)).join(',')})`;
      case 'named': {
        const d = t.def, args = t.args.map(a => this.tok(a));
        if (!d.ext) return `$rt.u(${[text(d.id), ...args].join(',')})`;
        const members = d.kind === 'enum' ? `,[${[...d.members.values()].map(([m]) => m.k === 'field' ? `[${text(m.name)},${this.constant(m)}]` : '').join(',')}],${d.attrs.some(a => a.name === 'Flags')}` : '';
        return `$rt.ext(${text(d.id)},"${d.kind}",${d.kind === 'class' || d.kind === 'struct' ? this.cls(t) : 'null'},[${args.join(',')}]${members})`;
      }
      default: return '$rt.T.object';
    }
  }
  abstract constant(f: Member): Const;
  /** The JavaScript class behind a type. */
  cls(t: Type): string {
    if (t.k !== 'named' || this.probing || this.dry) return '';
    const d = t.def;
    if (d.ext) return this.out.now('x:' + d.id, '$' + d.name, () => `${/^System(\.|$)/.test(d.ns) ? '$rt.sys' : '$x'}.${d.name}`);
    this.uses.add(d);
    if (d === this.def && t.args.length && same(t, d.self)) return this.own;
    return this.hoist(t, 'c:' + keyOf(t), '$' + code(t), () => `$rt.cls(${[text(d.id), ...t.args.map(a => this.tok(a))].join(',')})`);
  }
  via(name: string): string { return this.out.now('v:' + name, '$' + name, () => '$rt.via.' + name); }

  /** What a variable of this type holds at first. */
  zero(t: Type): string {
    if (t.k === 'param') return t.p.isClass ? 'null' : this.tok(t) + '.def()';
    if (t.k === 'tuple') return `new ${this.out.rt('Tup')}(${[t.items.length, ...t.items.map(i => this.zero(i))].join(',')})`;
    if (isNum(t) || isEnum(t)) return '0';
    return primOf(t) === 'bool' ? 'false' : t.k === 'named' && isStruct(t) ? this.blank(t) : 'null';
  }
  /** `new T()` for a struct. */
  blank(t: Named): string { return `new ${this.cls(t)}(${t.def.ext ? t.args.map(a => this.tok(a)).join(',') : ''})`; }
  /** The value, safe to keep: a struct that is still held elsewhere gets copied. */
  keep(v: Val): string {
    if (v.fresh || !mayBeStruct(v.t)) return v.js;
    return v.t.k === 'param' || v.t.k === 'nullable' ? `${this.out.rt('cp')}(${v.js})` : `${v.js}.$clone()`;
  }
  /** The value as an object. */
  box(v: Val): string {
    const t = v.t.k === 'nullable' ? v.t.elem : v.t;
    return needsBox(t) ? `${this.tok(t)}.box(${this.keep({ ...v })})` : this.keep(v);
  }
  /** Runs `f` with a name for the value, so that it's worked out only once. */
  once(v: Val, f: (v: Val) => string): string {
    if (v.pure) return f(v);
    const t = this.temp(); return `(${t}=${v.js},${f({ ...v, js: t, pure: true, place: undefined })})`;
  }

  // --- conversions ---------------------------------------------------------------

  /** `v` as a `to` where C# does that by itself, or null. */
  implicit(v: Val, to: Type, userToo = true): Val | null {
    const from = v.t, as = (js: string, more?: Partial<Val>): Val => ({ k: 'val', t: to, js, at: v.at, fresh: v.fresh, pure: v.pure, ...more });
    if (from.k === 'error' || to.k === 'error') return as(v.js);
    if (v.k === 'open') return v.open!.to(to);
    if (v.k === 'group') return this.methodValue(v, to);
    if (v.k !== 'val' || from.k === 'void' || to.k === 'void') return null;
    if (same(from, to)) return from.k === 'tuple' ? { ...v, t: to } : v;
    if (from.k === 'null') return isRef(to) || to.k === 'nullable' ? as('null', { fresh: true, pure: true }) : null;
    const p = primOf(from), q = primOf(to);
    if (p && q && p in NUM && q in NUM) {
      if (widens(p, q)) return this.widen(v, p, q, to);
      if (typeof v.c === 'number' && (p === 'int' && FROM_INT.has(q) || p === 'long' && q === 'ulong') && v.c >= NUM[q].min && v.c <= NUM[q].max) return as(v.js, { c: v.c });
    }
    if (isEnum(to) && v.c === 0 && isInt(from) && p !== 'char') return as('0', { c: 0 });
    if (to.k === 'nullable') {
      if (from.k !== 'nullable') { const x = this.implicit(v, to.elem, userToo); return x && { ...x, t: to, c: undefined, place: undefined }; }
      const probe = this.implicit(this.val(from.elem, '$', v.at), to.elem, userToo); if (!probe) return null;
      return probe.js === '$' ? as(v.js) : as(this.once(v, x => `(${x.js}==null?null:${this.implicit(this.val(from.elem, x.js, v.at), to.elem, userToo)!.js})`), { pure: false });
    }
    if (to.k === 'tuple') {
      if (from.k !== 'tuple' || from.items.length !== to.items.length) return null;
      const parts = from.items.map((t, i) => this.implicit(this.val(t, '$', v.at), to.items[i], userToo)); if (parts.some(x => !x)) return null;
      return parts.every(x => x!.js === '$') ? as(v.js) : as(this.once(v, x => `new ${this.out.rt('Tup')}(${[to.items.length, ...from.items.map((t, i) => this.keep(this.implicit(this.val(t, `${x.js}.Item${i + 1}`, v.at), to.items[i], userToo)!))].join(',')})`), { fresh: true, pure: false });
    }
    if (from.k === 'nullable') { if (!isRef(to) || !this.R.inherits(from.elem, to)) return null; return as(this.box(v), { fresh: true, pure: false }); }
    if (this.R.inherits(from, to)) return isValue(from) || from.k === 'param' && !from.p.isClass ? as(this.box(v), { fresh: true, pure: v.pure && !needsBox(from) }) : as(v.js, { sure: v.sure });
    return userToo ? this.byOperator(v, to, false) : null;
  }
  private widen(v: Val, p: string, q: string, to: Type): Val {
    const small = p === 'char' || p === 'byte' || p === 'sbyte' || p === 'short' || p === 'ushort';
    const c = typeof v.c === 'number' ? q === 'float' ? Math.fround(v.c) : v.c : undefined;
    if (c !== undefined) return this.val(to, literal(c), v.at, { c, pure: true });
    return this.val(to, q === 'float' && !small ? `$f(${v.js})` : v.js, v.at, { pure: v.pure });
  }

  /** `(to)v`, or null if even a cast can't do it. */
  explicit(v: Val, to: Type): Val | null {
    const easy = this.implicit(v, to); if (easy) return easy;
    const from = v.t; if (v.k !== 'val' || from.k === 'void') return null;
    const p = isEnum(from) ? 'int' : primOf(from), q = isEnum(to) ? 'int' : primOf(to);
    if (p && q && p in NUM && q in NUM) return this.narrow(v, p, q, to);
    if (from.k === 'nullable' && to.k !== 'nullable') { const x = this.explicit(this.val(from.elem, `${this.out.rt('nv')}(${v.js})`, v.at), to); if (x) return x; }
    if (to.k === 'nullable') {
      if (from.k !== 'nullable') { const x = this.explicit(v, to.elem); return x && !isRef(from) ? { ...x, t: to, c: undefined } : isRef(from) ? this.val(to, `${this.tok(to)}.cast(${v.js})`, v.at) : null; }
      if (!this.explicit(this.val(from.elem, '$', v.at), to.elem)) return null;
      return this.val(to, this.once(v, x => `(${x.js}==null?null:${this.explicit(this.val(from.elem, x.js, v.at), to.elem)!.js})`), v.at);
    }
    const user = this.byOperator(v, to, true); if (user) return user;
    const loose = isInterface(from) || isInterface(to);
    if ((isRef(from) || from.k === 'param') && (this.R.inherits(to, from) || loose && (isRef(to) || from.k === 'param'))) return this.val(to, `${this.tok(to)}.cast(${from.k === 'param' ? this.box(v) : v.js})`, v.at);
    return null;
  }
  private narrow(v: Val, p: string, q: string, to: Type): Val {
    const real = p === 'float' || p === 'double';
    if (typeof v.c === 'number') { const c = wrap(v.c, q); return this.val(to, literal(c), v.at, { c, pure: true }); }
    let js = v.js;
    if (q === 'float') js = `$f(${js})`;
    else if (q === 'long' || q === 'ulong') js = real ? `${this.out.rt(q === 'long' ? 'f2l' : 'f2ul')}(${js})` : q === 'ulong' && NUM[p].min < 0 ? `${this.out.rt('u64')}(${js})` : js;
    else if (q !== 'double' && p !== q) {
      if (real) js = q === 'uint' ? `${this.out.rt('f2l')}(${js})` : `${this.out.rt('f2i')}(${js})`;
      if (!(real && q === 'int') && !(NUM[p].min >= NUM[q].min && NUM[p].max <= NUM[q].max && !real)) js = NUM[q].wrap(js);
    }
    return this.val(to, js, v.at, { pure: v.pure });
  }

  /** Conversions the types themselves define. */
  private byOperator(v: Val, to: Type, explicit: boolean): Val | null {
    let best: { op: Found<Method>; score: number } | null = null;
    for (const t of [v.t, to]) for (let b: Type | null = t; b?.k === 'named'; b = this.R.baseOf(b)) {
      if (!b.def.ops.length) continue;
      const map = argMap(b);
      for (const m of b.def.ops) {
        if (m.name !== 'implicit' && !(explicit && m.name === 'explicit')) continue;
        const a = sub(m.params[0].type, map), r = sub(m.ret, map), probe = this.val(v.t, '$', v.at, { c: v.c }), result = this.val(r, '$', v.at);
        this.probing++;
        const fits = (this.implicit(probe, a, false) || explicit && this.explicitNumber(probe, a)) && (this.implicit(result, to, false) || explicit && this.explicitNumber(result, to));
        this.probing--;
        const score = (same(v.t, a) ? 0 : 1) + (same(r, to) ? 0 : 1);
        if (fits && (!best || score < best.score)) best = { op: { m, map, owner: b, depth: 0 }, score };
      }
    }
    if (!best) return null;
    if (this.probing) return this.val(to, '', v.at);
    const a = sub(best.op.m.params[0].type, best.op.map), r = this.callOperator(best.op, [this.implicit(v, a, false) ?? this.explicit(v, a)!], v.at);
    return this.implicit(r, to, false) ?? this.explicit(r, to);
  }
  private explicitNumber(v: Val, to: Type): Val | null { return isNum(v.t) && isNum(to) ? this.narrow(v, primOf(v.t)!, primOf(to)!, to) : null; }

  /** Would `v` be accepted where a `to` is needed? */
  fits(v: Val, to: Type): boolean {
    if (v.t.k === 'error' || to.k === 'error') return true;
    this.probing++;
    try { return v.k === 'open' ? v.open!.fits(to) : v.k === 'group' ? this.fitsGroup(v.group!, to) : this.implicit(v, to) !== null; } finally { this.probing--; }
  }
  typeFits(from: Type, to: Type): boolean { return this.fits({ k: 'val', t: from, js: '$', at: NOWHERE }, to); }

  /** `v` as a `to`, reporting it when that's not possible. */
  to(v: Val, to: Type, at: A.At = v.at): Val { return this.implicit(v, to) ?? this.mismatch(v, to, at); }

  /** Explains why a value doesn't fit. */
  mismatch(v: Val, to: Type, at: A.At): Val {
    const [c, message] = this.whyNot(v, to); return this.err(c, message, at);
  }
  whyNot(v: Val, to: Type): [string, string] {
    const from = v.t, a = show(from), b = show(to), p = primOf(from), q = primOf(to);
    if (v.k === 'type') return ['CS0119', `'${show(v.t)}' is a type, not a value. ${from.k === 'named' && from.def.kind !== 'enum' && !from.def.isStatic ? `To make one, write 'new ${show(from)}(…)'` : `Use something in it, like ${show(from)}.${from.k === 'named' ? [...from.def.members.keys()][0] ?? 'Name' : 'Name'}`}`];
    if (v.k === 'ns') return ['CS0118', `'${v.ns}' is a namespace, not a value`];
    if (v.k === 'group') return ['CS0428', `'${v.group!.name}' is a method. To run it, add brackets: ${v.group!.name}()`];
    if (v.k === 'open') return ['CS1660', v.e?.k === 'lambda' ? `A lambda (=>) can't be stored in ${b}. It needs a delegate type, like Action or Func<…>` : `This can't be turned into ${b}`];
    if (from.k === 'void') return ['CS0029', 'This method returns nothing (void), so there is no value to use'];
    if (from.k === 'null') return ['CS0037', `null doesn't fit here: ${b} always has a value.${to.k === 'param' ? ` Write default instead` : ` Write '${b}?' to allow null`}`];
    if (q === 'string') return ['CS0029', `Text (string) is needed here, but this is ${a}. Add .ToString() to turn it into text`];
    if (p === 'string' && isNum(to)) return ['CS0029', `This is text (string), but ${b} is needed. ${b}.Parse(…) reads a number from text`];
    if (q === 'bool') return ['CS0029', `true or false (bool) is needed here, but this is ${a}${isNum(from) ? '. Compare it with something, like != 0' : ''}`];
    if (p && q && p in NUM && q in NUM) {
      if (p === 'double' && q === 'float' && typeof v.c === 'number') return ['CS0664', `Write ${v.c}f. A number with a decimal point is a double, unless it ends with f`];
      if (typeof v.c === 'number' && NUM[q].int && NUM[p].int) return [p === 'int' ? 'CS0031' : 'CS0266', `${v.c} doesn't fit in ${b}, which goes from ${NUM[q].min} to ${NUM[q].max}`];
      return ['CS0266', `${a} doesn't turn into ${b} by itself, because part of the number can get lost. Write (${b}) in front of it to allow that`];
    }
    if (from.k === 'nullable' && this.typeFits(from.elem, to)) return ['CS0266', `This is ${a}, so it can be null. Use .Value, or ?? to say what to use instead of null`];
    this.probing++; const cast = this.explicit(v, to); this.probing--;
    if (cast) return ['CS0266', isEnum(to) || isEnum(from) ? `${a} has to be converted to ${b}: write (${b}) in front of it` : `A ${a} isn't always a ${b}. If you know this one is, write (${b}) in front of it`];
    return ['CS0029', `${b} is needed here, but this is ${a}`];
  }
  /** The type all of these can be turned into, or null. */
  common(vs: Val[]): Type | null {
    const types: Type[] = [];
    for (const v of vs) if (v.k === 'val' && v.t.k !== 'null' && v.t.k !== 'error' && v.t.k !== 'void' && !types.some(t => same(t, v.t))) types.push(v.t);
    if (!types.length) return vs.some(v => v.t.k === 'error') ? ERROR : null;
    for (const t of types) if (vs.every(v => this.fits(v, t))) return t;
    return null;
  }
  mapOf(f: Found, targs: Type[] | null): Map<TypeParam, Type> | null {
    if (!targs?.length || f.m.k !== 'method') return f.map;
    const m = new Map(f.map ?? []); f.m.tps.forEach((p, i) => m.set(p, targs[i])); return m;
  }
}
export const NOWHERE: A.At = { line: 0, col: 0, start: 0, end: 0 };
export const modeOf = (p: Param) => p.mode === 'ref' || p.mode === 'out' ? p.mode : undefined;

/** A number squeezed into a type, as a cast does. */
export function wrap(x: number, prim: string): number {
  if (prim === 'float') return Math.fround(x);
  if (prim === 'double') return x;
  if (x !== x) return prim === 'long' ? NUM.long.min : prim === 'int' ? NUM.int.min : 0;
  const n = BigInt(Math.trunc(Math.max(-1e30, Math.min(1e30, x)))), bits: Record<string, number> = { sbyte: 8, byte: 8, short: 16, ushort: 16, char: 16, int: 32, uint: 32, long: 64, ulong: 64 };
  return Number(NUM[prim].min < 0 ? BigInt.asIntN(bits[prim], n) : BigInt.asUintN(bits[prim], n));
}
