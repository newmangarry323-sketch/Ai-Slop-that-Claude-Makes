// Expressions: names, members, indexing, calls, creating objects, assigning.
import type * as A from './ast';
import { ENGINE_NS, nsInside, nsName } from './declare';
import { ELSEWHERE, instead } from './instead';
import { didYouMean } from './near';
import { type ArgV, isSystem } from './calls';
import { type Found, type Place, type Val, isVariable } from './convert';
import { Ops } from './ops';
import { literal, mark, text, variable } from './out';
import { type Flow, type Local, CLEAR, Fn, NO_SCAN, merge, withUnset, without } from './scope';
import {
  type Const, type Field, type FileCtx, type Method, type Named, type Param, type Prop, type Type, type TypeDef, type TypeParam,
  ERROR, NULL, VOID, argMap, isDelegate, isEnum, isInt, isNum, isRef, isStruct, isValue, named, needsBox, primOf, same, show, sub,
} from './types';

/** Stands where the text cursor is while looking for autocomplete suggestions. */
export const CURSOR = '__cursor__';
export type Cursor = { k: 'scope'; def: TypeDef; isStatic: boolean; locals: Local[] } | { k: 'member'; of: Val };
type X<K extends A.Expr['k']> = Extract<A.Expr, { k: K }>;
const EASY = new Set(['ToString', 'Equals', 'GetHashCode', 'CompareTo', 'GetType']);

/** Conditions that say more than true or false: which variables have a value then. */
export const splits = (e: A.Expr): boolean => e.k === 'is' || e.k === 'un' && e.op === '!' && splits(e.e) || e.k === 'bin' && (e.op === '&&' || e.op === '||');

export abstract class Exprs extends Ops {
  /** Variables declared inside the current statement's expressions. */
  pending: string[] = [];
  /** Directly in a `case`: variables belong to the whole switch. */
  hoisted = false;
  /** C# line of the current statement. */
  line = 0;
  onCursor: ((c: Cursor) => void) | null = null;
  /** Links of a `a?.b?.c` chain that are known not to be null at this point. */
  private readonly opened = new Map<A.Expr, Val>();
  private eventOk = false;
  protected abstract condition(e: A.Expr): { js: string; t: Flow; f: Flow; c?: boolean };
  protected abstract control(e: X<'cond' | 'switchx' | 'throwx' | 'lambda' | 'is'>): Val;

  protected savePending() { const list = this.pending, n = list.length; return () => { this.pending = list; list.length = n; }; }
  /** A line break in the output, if this is on another line than the statement. */
  protected at(line: number) { return line && line !== this.line ? mark(line) : ''; }

  expr(e: A.Expr): Val {
    const v = this.chain(e) ?? this.plain(e);
    v.e ??= e;
    if (e.at.line !== this.line && v.k === 'val' && v.js && !v.pure && (e.k === 'call' || e.k === 'new' || e.k === 'index' || e.k === 'member' || e.k === 'cast' || e.k === 'bin' || e.k === 'newarr')) v.js = this.at(e.at.line) + v.js;
    return v;
  }
  private plain(e: A.Expr): Val {
    const { at } = e;
    switch (e.k) {
      case 'lit': return this.literal(e);
      case 'interp': return this.interpolate(e);
      case 'name': return this.name(e);
      case 'type': return { k: 'type', t: this.resolve(e.type), js: '', at };
      case 'member': return this.member(e, false);
      case 'index': return this.index(e);
      case 'call': return this.invoke(e);
      case 'new': return this.create(e, e.type ? this.resolve(e.type) : null);
      case 'newarr': return this.newArray(e);
      case 'arrinit': return { k: 'open', t: NULL, js: '', at, open: { fits: t => t.k === 'array', to: t => t.k === 'array' ? this.arrayFrom(e, t) : this.err('CS0622', `Values in { } can only fill an array here. For ${show(t)}, write new ${show(t)} { … }`, at) } };
      case 'un': return this.un(e);
      case 'inc': return this.inc(e, true);
      case 'bin': return this.bin(e);
      case 'assign': return this.assign(e, true);
      case 'cast': return this.cast(e);
      case 'as': return this.asType(e);
      case 'typeof': { const t = this.resolve(e.type); return t.k === 'error' ? this.bad(at) : this.val(this.C.type, this.tok(t), at, { pure: true }); }
      case 'nameof': return this.nameof(e);
      case 'default': { if (e.type) { const t = this.resolve(e.type); return t.k === 'error' ? this.bad(at) : this.zeroVal(t, at); } return { k: 'open', t: NULL, js: '', at, open: { fits: () => true, to: t => this.zeroVal(t, at) } }; }
      case 'this': return this.self(at);
      case 'base': { const v = this.self(at), b = this.R.baseOf(this.def.self); return v.t.k === 'error' || !b ? v : this.val(b, 'super', at, { isBase: true, pure: true }); }
      case 'tuple': return this.tuple(e);
      case 'declx': return this.err('CS8185', 'New variables can only be made here on the left of an =', at);
      case 'fromend': case 'range': return this.err('CS0000', `'${e.k === 'range' ? '..' : '^'}' only works inside [ ], on arrays, lists and text`, at);
      default: return this.control(e);
    }
  }
  /** An expression that has to give a value. */
  value(e: A.Expr): Val { return this.real(this.expr(e)); }
  real(v: Val): Val {
    if (v.k === 'type' || v.k === 'ns') { if (v.t.k === 'error' && v.k === 'type') return this.bad(v.at); const [c, m] = this.whyNot(v, this.C.object); return this.err(c, m, v.at); }
    if (v.place?.noRead) return this.err(v.place.noRead[0], v.place.noRead[1], v.place.noRead[2] ?? v.at);
    return v;
  }
  /** A value that is already known to have a type of its own. */
  operand(e: A.Expr): Val {
    const v = this.value(e);
    if (v.k === 'group') { const [c, m] = this.whyNot(v, this.C.object); return this.err(c, m, v.at); }
    if (v.k === 'open') return this.err('CS8716', e.k === 'lambda' ? 'A lambda (=>) has no type of its own here. Store it in a variable like Action or Func<…> first' : e.k === 'cond' || e.k === 'switchx' ? 'The results have different types, so C# can\'t tell which type is meant. Convert them to the same type' : 'C# can\'t tell which type is meant here. Write the type out', v.at);
    if (v.t.k === 'void') return this.err('CS0023', 'This method returns nothing (void), so there is no value to use', v.at);
    return v;
  }
  private zeroVal(t: Type, at: A.At): Val {
    if (isNum(t) || isEnum(t)) return this.constVal(t, 0, at);
    if (primOf(t) === 'bool') return this.constVal(t, false, at);
    return this.val(t, this.zero(t), at, { fresh: true, pure: isRef(t) || t.k === 'nullable' });
  }
  private self(at: A.At): Val {
    if (this.fn.isStatic) return this.err('CS0026', "'this' is the current object, and a static method has none", at);
    if (this.fn.kind === 'init') return this.err('CS0027', "A starting value can't use 'this', because the object isn't ready yet. Set it in Awake(), Start() or a constructor", at);
    const js = this.fn.self, place: Place | undefined = this.def.kind === 'struct' ? { what: 'this', name: 'this', pre: [], obj: js, args: [], pure: true, read: o => o, write: (o, _, v) => `${this.out.rt('set')}(${o},${v})`, mute: true } : undefined;
    return this.val(this.def.self, js, at, { pure: true, place, sure: true });
  }
  private literal(e: X<'lit'>): Val {
    if (e.type === 'null') return this.val(NULL, 'null', e.at, { pure: true });
    return this.constVal(this.num(e.type), e.value as Const, e.at);
  }
  private interpolate(e: X<'interp'>): Val {
    const parts: string[] = []; let known: string | null = '';
    for (const p of e.parts) {
      if (typeof p === 'string') { parts.push(text(p)); if (known !== null) known += p; continue; }
      const v = this.operand(p.e); if (v.t.k === 'error') { known = null; continue; }
      let js = p.format !== undefined ? `${this.out.rt('formatAs')}(${this.tok(v.t.k === 'null' ? this.C.object : v.t)},${v.js},${text(p.format)})` : this.textOf(v);
      if (p.align) { const n = this.to(this.operand(p.align), this.C.int); js = `${this.out.rt('align')}(${p.format === undefined ? `""+${js}` : js},${n.js})`; }
      if (typeof v.c === 'string' && !p.align && known !== null) known += v.c; else known = null;
      parts.push(js);
    }
    if (known !== null) return this.constVal(this.C.string, known, e.at);
    return this.val(this.C.string, `(${parts[0]?.[0] === '"' ? '' : '""+'}${parts.join('+')})`, e.at, { sure: true });
  }

  // --- names --------------------------------------------------------------------------------

  /** Everything a plain name could mean, nearest first. */
  name(e: X<'name'>, calling = false): Val {
    const { name, at } = e;
    if (name.includes(CURSOR)) { this.onCursor?.({ k: 'scope', def: this.def, isStatic: this.fn.isStatic, locals: [...this.fn.visible()] }); return this.bad(at); }
    const targs = e.targs?.map(t => this.resolve(t)); if (targs?.some(t => t.k === 'error')) return this.bad(at);
    const local = this.fn.find(name); if (local) return this.local(local, at, false, targs);
    const tp = [...this.mtps].reverse().find(p => p.name === name) ?? this.def.tps.find(p => p.name === name); if (tp && !targs) return { k: 'type', t: { k: 'param', p: tp }, js: '', at };
    for (let d: TypeDef | null = this.def; d; d = d.outer) {
      const found = this.find(d.self, name); if (!found.length) continue;
      if (found[0].m.k === 'method') return this.groupVal({ name, ms: found as Found<Method>[], obj: null, from: d, targs, at }, at);
      return this.memberVal(null, found[0] as Found<Field | Prop>, at, at, d);
    }
    const node: A.TypeNode = { k: 'tname', name, args: e.targs ?? [], at }, type = this.declarer.lookup(node, this.ctx());
    if (type) { if (type.k === 'param') return { k: 'type', t: type, js: '', at }; const t = this.resolve(node); return { k: 'type', t, js: '', at }; }
    const ns = nsName(name); if (this.table.hasNs(ns)) return { k: 'ns', t: VOID, js: '', at, ns };
    for (const s of this.file.statics) { const cut = s.lastIndexOf('.'), d = this.table.find(nsName(s.slice(0, Math.max(0, cut))), s.slice(cut + 1)), found = d ? this.find(d.self, name) : []; if (d && found.length && found[0].m.isStatic) return found[0].m.k === 'method' ? this.groupVal({ name, ms: found as Found<Method>[], obj: { k: 'type', t: d.self, js: '', at }, targs, at }, at) : this.memberVal({ k: 'type', t: d.self, js: '', at }, found[0] as Found<Field | Prop>, at, at); }
    return this.unknownName(name, at, calling);
  }
  private unknownName(name: string, at: A.At, calling: boolean): Val {
    const elsewhere = [...this.table.everything()].filter(d => !d.outer && d.name === name && d.ns)[0];
    if (elsewhere) return this.err('CS0103', `'${name}' is in ${elsewhere.ns}. Add 'using ${elsewhere.ns};' at the top of the file`, at);
    if (ELSEWHERE.has(name)) return { k: 'ns', t: VOID, js: '', at, ns: name };
    const known = instead(name, n => this.table.find(ENGINE_NS, n) !== undefined); if (known) return this.err('CS0103', known, at);
    const near = new Set<string>(); for (const l of this.fn.visible()) near.add(l.name);
    for (let d: TypeDef | null = this.def; d; d = d.outer) for (const n of this.memberNames(d.self)) near.add(n);
    for (const d of this.table.everything()) if (!d.outer && (!d.ns || d.ns === ENGINE_NS || this.file.usings.includes(d.ns))) near.add(d.name);
    return this.err('CS0103', `There is ${calling ? 'no method' : 'nothing'} called '${name}' here.${didYouMean(name, near)}`, at);
  }
  local(l: Local, at: A.At, writing = false, targs?: Type[]): Val {
    if (l.method) return this.groupVal({ name: l.name, ms: [{ m: l.method, map: null, owner: this.def.self, depth: 0 }], obj: null, local: l, targs, at }, at);
    if (!writing && this.flow.un.has(l) && !this.flow.dead) { this.err('CS0165', l.isOut ? `'${l.name}' is an out parameter: give it a value before using it` : `'${l.name}' doesn't have a value yet. Give it one first`, at); this.flow = without(this.flow, l); }
    if (l.c !== undefined) return { ...this.constVal(l.t, l.c, at), place: this.fixedPlace(l.name, ['CS0131', `'${l.name}' is const, so it can't be changed`]) };
    const js = l.ref ? l.js + '.v' : l.js, no: Place['no'] = l.fixed === 'foreach' ? ['CS1656', `'${l.name}' is the foreach variable, so it can't be given another value. Copy it to a new variable, or use a for loop`] : l.fixed === 'using' ? ['CS1656', `'${l.name}' belongs to a 'using', so it can't be given another value`] : l.fixed === 'in' ? ['CS8331', `'${l.name}' is an 'in' parameter, so it can't be changed`] : undefined;
    return this.val(l.t, js, at, { pure: true, place: { what: 'local', name: l.name, no, local: l, pre: [], obj: js, args: [], pure: true, read: o => o, write: (o, _, v) => `${o}=${v}`, ref: () => l.js } });
  }
  private fixedPlace(name: string, no: Place['no']): Place { return { what: 'field', name, no, pre: [], obj: '', args: [], pure: true, read: () => '', write: () => '' }; }

  /** Declares a variable. `moved` ones are declared before the statement they appear in. */
  declare(name: string, t: Type, at: A.At, more: Partial<Local> = {}, moved = false): Local {
    const scope = this.fn.scopes[this.fn.scopes.length - (this.hoisted ? 2 : 1)], outer = this.fn.find(name);
    if (name === '_' && moved) return { name, js: '$_', t, at, fn: this.fn, ref: false };
    if (scope.has(name)) this.err('CS0128', `There is already a variable called '${name}' here`, at);
    else if (outer) this.err('CS0136', `There is already a variable called '${name}' around this one. Pick another name`, at);
    let js = variable(name);
    if (moved) { const n = this.fn.moved.get(js) ?? 0; this.fn.moved.set(js, n + 1); if (n) js += '$' + (n + 1); }
    const l: Local = { name, js, t, at, fn: this.fn, ref: this.fn.scan.refs.has(name), ...more };
    scope.set(name, l); if (moved) this.pending.push(l.ref ? `${js}={v:null}` : js);
    return l;
  }

  // --- members --------------------------------------------------------------------------------

  private where(e: A.Expr): string {
    switch (e.k) { case 'name': return e.name; case 'this': return 'this'; case 'base': return 'base'; case 'member': return `${this.where(e.obj)}.${e.name}`; case 'call': return `${this.where(e.fn)}()`; case 'index': return `${this.where(e.obj)}[…]`; default: return 'this value'; }
  }
  memberVal(obj: Val | null, f: Found<Field | Prop>, at: A.At, nameAt: A.At, from?: TypeDef): Val {
    const m = f.m, t = sub(m.type, f.map); let o: string, pure = true;
    if (!this.canSee(m)) return this.err('CS0122', `'${m.name}' is ${m.access} in ${m.owner.name}. Write 'public' in front of it there to use it from here`, nameAt);
    if (m.isStatic) {
      if (obj?.k === 'val' && !obj.isBase) return this.err('CS0176', `'${m.name}' is static: it belongs to the class, not to one object. Write ${m.owner.name}.${m.name}`, obj.at);
      if (m.k === 'field' && m.isConst) return { ...this.constVal(t, this.constant(m), at), nameAt, place: this.fixedPlace(m.name, ['CS0131', isEnum(t) && m.owner.kind === 'enum' ? `'${m.name}' is a fixed value of ${m.owner.name}, not a variable` : `'${m.name}' is const, so it can't be changed. Remove 'const' if it should be able to change`]) };
      o = m.inline ? '' : this.cls(f.owner);
    } else if (!obj) { if (!this.checkThis(m, from, nameAt)) return this.bad(at); o = this.fn.self; }
    else if (obj.k === 'type') return this.err('CS0120', `'${m.name}' belongs to one ${m.owner.name} object, but this is the class ${m.owner.name} itself. Use a variable that holds ${/^[AEIOU]/.test(m.owner.name) ? 'an' : 'a'} ${m.owner.name}`, obj.at);
    else { o = obj.isBase ? 'super' : obj.js; pure = !!obj.pure; }
    const place: Place = { what: m.k, name: m.name, pre: [], obj: o, args: [], pure, read: o => `${o}.${m.js}`, write: (o, _, v) => `${o}.${m.js}=${v}` }, inCtor = this.fn.kind === 'ctor' && m.owner === this.def && m.isStatic === this.fn.isStatic && (!obj || obj.e?.k === 'this' || obj.k === 'type');
    if (m.k === 'field') {
      place.ref = o => `${this.out.rt('ref')}(${o},${text(m.js)})`;
      if (m.isEvent && !this.eventOk && !this.isInside(m.owner)) return this.err('CS0070', `'${m.name}' is an event: outside of ${m.owner.name} it can only be used with += and -=`, nameAt);
      if (m.readonly && !inCtor) place.no = ['CS0191', `'${m.name}' is readonly, so it can only be set in the constructor or where it is declared. Remove 'readonly' if it should be able to change`];
    } else {
      if (m.inline) place.read = o => this.fill(m.inline!, o, []);
      else if (m.owner.via && !m.isStatic && obj && !obj.isBase) { const via = this.via(m.owner.via); place.read = o => `${via}.${m.js}(${o})`; }
      const seen = (a: typeof m.get) => a !== undefined && this.canSee({ access: a, owner: m.owner });
      if (!m.get) place.noRead = ['CS0154', `'${m.name}' can only be set, not read`, nameAt]; else if (!seen(m.get)) place.noRead = ['CS0271', `'${m.name}' can only be read inside ${m.owner.name}`, nameAt];
      if (!m.set) { if (m.auto && inCtor) { if (m.virtual) place.write = (o, _, v) => `${o}.$b_${m.js}=${v}`; } else place.no = ['CS0200', `'${m.name}' can only be read. Add 'set;' to it in ${m.owner.name} if it should be able to change`, nameAt]; }
      else if (!seen(m.set)) place.no = ['CS0272', `'${m.name}' can only be changed inside ${m.owner.name}`, nameAt];
      pure &&= m.auto && !m.virtual;
    }
    if (obj && !m.isStatic && isStruct(obj.t)) {
      if (!isVariable(obj)) { const w = obj.e ? this.where(obj.e) : 'this value'; place.no = ['CS1612', `'${w}' gives a copy, so changing '${m.name}' in it would do nothing. Put it in a variable, change that, and then set ${w} to it`, obj.nameAt ?? obj.at]; }
      else if (obj.place?.no && obj.place.what !== 'this') place.no = [obj.place.what === 'local' ? 'CS1654' : 'CS1648', obj.place.no[1], obj.at];
    }
    const mk = nameAt.line !== at.line ? this.at(nameAt.line) : '', js = place.read(m.inline || m.k === 'prop' && m.owner.via ? o : o + mk, []);
    return this.val(t, js, at, { pure: pure && !mk, place, nameAt, fresh: m.k === 'prop' && m.owner.ext && isStruct(m.type) });
  }
  private isInside(owner: TypeDef) { for (let d: TypeDef | null = this.def; d; d = d.outer) if (d === owner) return true; return false; }

  /** What is left of a dot. When a name is both a variable and its type (`Color Color`), `next` decides. */
  private left(e: A.Expr, next: string): Val {
    const v = this.opened.get(e) ?? this.expr(e);
    if (e.k === 'name' && !e.targs && v.k === 'val' && v.t.k === 'named' && v.t.def.name === e.name) { const t = v.t; if (t.def.nested.has(next) || this.find(t, next)[0]?.m.isStatic) return { k: 'type', t, js: '', at: e.at, e }; }
    return v;
  }
  member(e: X<'member'>, calling: boolean): Val {
    const { name, at, nameAt } = e, opened = this.opened.get(e), o = opened ?? this.left(e.obj, name);
    if (name.includes(CURSOR)) { this.onCursor?.({ k: 'member', of: o }); return this.bad(at); }
    const targs = e.targs?.map(t => this.resolve(t)); if (targs?.some(t => t.k === 'error')) return this.bad(at);
    if (o.k === 'ns') {
      const d = this.table.find(o.ns!, name + (e.targs ? '`' + e.targs.length : ''));
      if (d) return { k: 'type', t: named(d, targs ?? []), js: '', at };
      const ns = nsInside(o.ns!, name); if (this.table.hasNs(ns) || ELSEWHERE.has(ns.replace(/^Slopworks\./, 'UnityEngine.'))) return { k: 'ns', t: VOID, js: '', at, ns };
      return this.err('CS0234', instead(name) || `There is no '${name}' in ${o.ns}.${didYouMean(name, this.table.names(o.ns!))}`, nameAt);
    }
    if (o.k === 'type') {
      const t = o.t; if (t.k === 'error') return this.bad(at);
      if (t.k === 'named') for (let b: Type | null = t; b?.k === 'named'; b = this.R.baseOf(b)) { const d = b.def.nested.get(name + (e.targs ? '`' + e.targs.length : '')); if (d) return { k: 'type', t: named(d, [...b.args, ...targs ?? []]), js: '', at }; }
      const found = this.find(t, name);
      if (found[0]?.m.k === 'method') return this.groupVal({ name, ms: found as Found<Method>[], obj: o, targs, at: nameAt }, at);
      if (found.length) return this.memberVal(o, found[0] as Found<Field | Prop>, at, nameAt);
      return this.err('CS0117', this.elsewhere(t, name) || `'${show(t)}' has no '${name}'.${didYouMean(name, this.memberNames(t))}`, nameAt);
    }
    if (o.k === 'group' || o.k === 'open') return this.operandOf(o);
    this.real(o); const t = o.t;
    if (t.k === 'error') return this.bad(at);
    if (t.k === 'void') return this.err('CS0023', 'This method returns nothing (void), so there is nothing to use a dot on', nameAt);
    if (t.k === 'null') return this.err('CS0023', "null has no members", nameAt);
    if (t.k === 'nullable') { const v = this.nullableMember(o, t.elem, name, at, nameAt, calling); if (v) return v; }
    if (t.k === 'tuple') { const i = /^Item[1-7]$/.test(name) ? Number(name[4]) - 1 : t.names.indexOf(name); if (i >= 0 && i < t.items.length) return this.val(t.items[i], `${o.js}.Item${i + 1}`, at, { pure: o.pure, nameAt, place: { what: 'field', name, pre: [], obj: o.js, args: [], pure: !!o.pure, no: isVariable(o) ? undefined : ['CS1612', `This tuple is a copy, so changing '${name}' in it would do nothing. Put it in a variable first`, o.at], read: x => `${x}.Item${i + 1}`, write: (x, _, v) => `${x}.Item${i + 1}=${v}`, ref: x => `${this.out.rt('ref')}(${x},"Item${i + 1}")` } }); }
    if (isDelegate(t) && name === 'Invoke') return calling ? this.groupVal({ name, ms: [], obj: o, at: nameAt }, at) : o;
    const seen = t.k === 'tuple' || t.k === 'nullable' ? this.C.object : t, found = this.find(seen, name), first = found[0]?.m, usable = first && (first.k === 'method' || !calling || isDelegate(sub(first.type, found[0].map)));
    if (usable && first.k === 'method') return this.groupVal({ name, ms: found as Found<Method>[], obj: o, targs, at: nameAt }, at);
    if (usable) return this.memberVal(o, found[0] as Found<Field | Prop>, at, nameAt);
    if (this.extensions(name).length) return this.groupVal({ name, ms: [], obj: o, targs, at: nameAt }, at);
    if (first) return this.memberVal(o, found[0] as Found<Field | Prop>, at, nameAt);
    if (t.k === 'nullable') return this.err('CS1061', `${show(t)} can be null, so it has no '${name}' of its own. Use .Value.${name} once you know it isn't null, or ?.${name}`, nameAt);
    const far = this.table.extensionsNamed(name)[0], near = didYouMean(name, this.memberNames(t));
    return this.err('CS1061', far && !near ? `'${name}' is in ${far.owner.ns}. Add 'using ${far.owner.ns};' at the top of the file` : this.elsewhere(t, name) || `'${show(t)}' has no '${name}'.${near}`, nameAt);
  }
  /** What to use for a member that Unity has. */
  private elsewhere(t: Type, name: string): string { for (const b of this.everyBase(t)) if (b.k === 'named' && b.def.ext) { const s = instead(`${b.def.name}.${name}`); if (s) return s; } return ''; }
  protected operandOf(v: Val): Val { const [c, m] = v.k === 'open' ? ['CS8716', "C# can't tell which type is meant here. Write the type out"] : this.whyNot(v, this.C.object); return this.err(c, m, v.at); }
  private nullableMember(o: Val, t: Type, name: string, at: A.At, nameAt: A.At, calling: boolean): Val | null {
    if (name === 'HasValue') return this.val(this.C.bool, `(${o.js}!=null)`, at);
    if (name === 'Value') return this.val(t, `${this.out.rt('nv')}(${o.js})`, at, { nameAt });
    if (name === 'GetValueOrDefault' && calling) {
      const m: Method = { k: 'method', name, js: '', owner: this.def, isStatic: false, access: 'public', virtual: false, abstract: false, override: false, sealed: false, attrs: [], tps: [], ret: t, params: [], isExtension: false, erased: false, inline: `($0??${this.zero(t)})` };
      return this.groupVal({ name, ms: [{ m, map: null, owner: this.def.self, depth: 0 }, { m: { ...m, params: [{ name: 'other', type: t }], inline: '($0??$1)' }, map: null, owner: this.def.self, depth: 0 }], obj: o, at: nameAt }, at);
    }
    return null;
  }
  private nameof(e: X<'nameof'>): Val {
    const x = e.e, name = x.k === 'name' || x.k === 'member' ? x.name : x.k === 'type' && x.type.k === 'tname' ? x.type.name : null;
    if (name === null) return this.err('CS8081', 'nameof needs a name in the brackets', e.at);
    const un = this.flow; this.flow = CLEAR; const v = this.trial(() => this.expr(x)); if (!v.ok) this.expr(x); this.flow = un;
    return this.constVal(this.C.string, name, e.at);
  }

  // --- a?.b ---------------------------------------------------------------------------------------

  /** `a?.b.c`: everything after the `?` only happens when `a` isn't null. */
  private chain(e: A.Expr): Val | null {
    if (e.k !== 'member' && e.k !== 'index' && e.k !== 'call') return null;
    let link: X<'member' | 'index'> | null = null;
    for (let x: A.Expr = e; ;) {
      if (x.k === 'call') { x = x.fn; continue; }
      if (x.k !== 'member' && x.k !== 'index') break;
      if (this.opened.has(x)) break;
      if (x.cond) link = x;
      x = x.obj;
    }
    if (!link) return null;
    const o = this.operand(link.obj); if (o.t.k === 'error') return this.bad(e.at);
    if (!isRef(o.t) && o.t.k !== 'nullable' && o.t.k !== 'param') return this.err('CS0023', `${show(o.t)} is never null, so use . instead of ?.`, link.k === 'member' ? link.nameAt : link.at);
    const name = o.pure ? o.js : this.temp(), before = this.flow;
    this.opened.set(link, { ...o, js: name, pure: true, t: o.t.k === 'nullable' ? o.t.elem : o.t, sure: true });
    const r = this.expr(e); this.opened.delete(link); this.flow = merge(before, this.flow);
    if (r.k === 'group') return this.operandOf(r);
    this.real(r); if (r.t.k === 'error') return r;
    return { ...this.val(isValue(r.t) && r.t.k !== 'nullable' ? { k: 'nullable', elem: r.t } : r.t, `(${o.pure ? o.js : `(${name}=${o.js})`}==null?null:${r.js})`, e.at), fresh: r.fresh };
  }

  // --- [ ] ------------------------------------------------------------------------------------------

  private index(e: X<'index'>): Val {
    const { at } = e, o = this.opened.get(e) ?? this.operand(e.obj), t = o.t, special = e.args[0]?.e;
    if (t.k === 'error') { e.args.forEach(a => { if (a.e.k !== 'fromend' && a.e.k !== 'range') this.value(a.e); }); return this.bad(at); }
    if (e.args.length === 1 && (special.k === 'fromend' || special.k === 'range')) return this.fromEnd(e, o, special);
    if (t.k === 'array') {
      const is = e.args.map(a => { const v = this.operand(a.e); return v.t.k === 'error' ? v : this.typeFits(v.t, this.C.int) || v.c !== undefined ? this.to(v, this.C.int) : isInt(v.t) ? v : this.to(v, this.C.int); });
      if (is.length !== t.rank) return this.err('CS0022', `This array needs ${t.rank} index${t.rank > 1 ? 'es' : ''} in [ ], not ${is.length}`, at);
      if (t.rank > 3) return this.err('CS0000', 'Arrays with more than 3 dimensions are not supported', at);
      const pre: string[] = [], hold = (v: Val) => { if (v.pure) return v.js; const n = this.temp(); pre.push(`${n}=${v.js}`); return n; };
      const simple = is.every(v => v.pure), a = simple ? hold(o) : hold({ ...o, pure: false }), ix = is.map(hold);
      const slot = t.rank === 1 ? `$i(${ix[0]},${a}.length)` : `${a}.i${t.rank}(${ix.join(',')})`, items = (x: string) => t.rank === 1 ? x : x + '.a';
      const place: Place = { what: 'elem', name: 'item', pre, obj: a, args: [slot], pure: true, read: (x, [i]) => `${items(x)}[${i}]`, write: (x, [i], v) => `${items(x)}[${i}]=${v}`, ref: (x, [i]) => `${this.out.rt('ref')}(${items(x)},${i})` };
      return this.placed(t.elem, place, at);
    }
    const ms: Found<Method>[] = []; let any = false;
    for (const b of this.everyBase(t.k === 'nullable' ? this.C.object : t)) if (b.k === 'named') for (const p of b.def.members.get('this') ?? []) if (p.k === 'prop') { any = true; ms.push({ m: { ...p, k: 'method', tps: [], ret: p.type, isExtension: false, erased: false, decl: undefined, name: 'this' }, map: argMap(b), owner: b, depth: ms.length ? ms[0].depth : 1 }); }
    if (!any) { e.args.forEach(a => this.value(a.e)); return this.err('CS0021', `${show(t)} has no items, so [ ] can't be used on it`, at); }
    const args = this.args(e.args); if (args.some(a => a.v.t.k === 'error' && a.v.k === 'val')) return this.bad(at);
    const c = this.pick(ms, args);
    if (!c) { const f = ms[0]; if (ms.length === 1 && args.length === f.m.params.length) { args.forEach((a, i) => this.to(a.v, sub(f.m.params[i].type, f.map))); return this.bad(at); } return this.err('CS1501', `This takes ${ms.map(m => `[${m.m.params.map(p => show(sub(p.type, m.map))).join(', ')}]`).join(' or ')}, not ${args.length} value${args.length > 1 ? 's' : ''}`, at); }
    const m = c.f.m, p = c.f.owner.k === 'named' ? c.f.owner.def.members.get('this')!.find(x => x.k === 'prop' && x.js === m.js && x.params === m.params) as Prop : null!, via = m.owner.via ? this.via(m.owner.via) : null;
    if (!this.canSee(p)) return this.err('CS0122', `[ ] is ${p.access} in ${m.owner.name}`, at);
    const pre: string[] = [], js = args.map((a, i) => { const v = this.to(a.v, c.types[i]), k = this.keep(v); if (v.pure && k === v.js) return k; if (args.length === 1 && o.pure) return k; const n = this.temp(); pre.push(`${n}=${k}`); return n; });
    const obj = pre.length && !o.pure ? (() => { const n = this.temp(); pre.unshift(`${n}=${o.js}`); return n; })() : o.isBase ? 'super' : o.js, name = o.e ? `${this.where(o.e)}[…]` : '[ ]';
    const place: Place = { what: 'index', name, pre, obj, args: js, pure: !!o.pure || pre.length > 0, mute: true, read: (x, a) => via ? `${via}.get_${m.js}(${[x, ...a].join(',')})` : `${x}.get_${m.js}(${a.join(',')})`, write: (x, a, v) => via ? `${via}.set_${m.js}(${[x, ...a, v].join(',')})` : `${x}.set_${m.js}(${[...a, v].join(',')})` };
    if (!p.set) place.no = ['CS0200', primOf(t) === 'string' ? "Text can't be changed in place. Build a new text, for example with Replace(…) or Substring(…)" : `The items of ${show(t)} can only be read`];
    if (!p.get) place.noRead = ['CS0154', `The items of ${show(t)} can only be set`];
    return this.placed(sub(p.type, c.f.map), place, at);
  }
  private placed(t: Type, p: Place, at: A.At): Val { const js = p.read(p.obj, p.args); return this.val(t, p.pre.length ? `(${p.pre.join(',')},${js})` : js, at, { place: p }); }
  /** `list[^1]` and `text[2..5]` */
  private fromEnd(e: X<'index'>, o: Val, x: X<'fromend' | 'range'>): Val {
    const t = o.t, size = t.k === 'array' && t.rank === 1 || primOf(t) === 'string' ? '.length' : isSystem(t, 'List') ? '._a.length' : null;
    if (!size) return this.err('CS0021', `'${x.k === 'range' ? '..' : '^'}' works on arrays, lists and text, not on ${show(t)}`, x.at);
    const a = this.temp(), spot = (p: A.Expr | undefined, dflt: string) => !p ? dflt : p.k === 'fromend' ? `(${a}${size}-${this.to(this.operand(p.e), this.C.int).js}|0)` : this.to(this.operand(p), this.C.int).js;
    if (x.k === 'fromend') {
      const i = spot(x, ''), n = this.temp(), pre = [`${a}=${o.js}`, `${n}=${i}`], elem = t.k === 'array' ? t.elem : primOf(t) === 'string' ? this.C.char : (t as Named).args[0];
      if (t.k === 'array') return this.placed(elem, { what: 'elem', name: 'item', pre, obj: a, args: [`$i(${n},${a}.length)`], pure: true, read: (q, [k]) => `${q}[${k}]`, write: (q, [k], v) => `${q}[${k}]=${v}`, ref: (q, [k]) => `${this.out.rt('ref')}(${q},${k})` }, e.at);
      const via = primOf(t) === 'string' ? this.via('str') : null;
      return this.placed(elem, { what: 'index', name: 'item', pre, obj: a, args: [n], pure: true, mute: true, no: via ? ['CS0200', "Text can't be changed in place"] : undefined, read: (q, [k]) => via ? `${via}.get_At(${q},${k})` : `${q}.get_Item(${k})`, write: (q, [k], v) => `${q}.set_Item(${k},${v})` }, e.at);
    }
    const from = spot(x.a, '0'), to = spot(x.b, a + size);
    if (isSystem(t, 'List')) return this.err('CS0000', 'Use .GetRange(start, count) to take a part of a list', x.at);
    return this.val(t, `(${a}=${o.js},${this.out.rt('part')}(${a},${from},${to}${t.k === 'array' ? ',' + this.tok(t.elem) : ''}))`, e.at, { sure: true });
  }

  // --- calls -----------------------------------------------------------------------------------------

  args(list: A.Arg[]): ArgV[] {
    return list.map(a => {
      const at = a.e.at, more = { name: a.name, mode: a.mode, a, at };
      if (a.decl) return { ...more, v: this.val(a.decl.type ? this.resolve(a.decl.type) : ERROR, '', at) };
      if (a.mode === 'out' || a.mode === 'ref') {
        if (a.e.k === 'name' && a.e.name === '_' && a.mode === 'out' && !this.fn.find('_')) return { ...more, v: this.val(ERROR, '{v:null}', at) };
        if (a.e.k === 'name') { const l = this.fn.find(a.e.name); if (l && !l.method) return { ...more, v: this.local(l, at, a.mode === 'out') }; }
        return { ...more, v: this.expr(a.e) };
      }
      return { ...more, v: this.value(a.e) };
    });
  }
  protected declareOut(a: ArgV, t: Type): Local { const d = a.a!.decl!, l = this.declare(d.name, d.type ? this.resolve(d.type) : t, a.at, {}, true); if (d.name === '_') return { ...l, js: '{v:null}' }; return l; }

  private invoke(e: X<'call'>): Val {
    const { fn, at } = e, f = this.opened.get(e) ?? (fn.k === 'name' ? this.name(fn, true) : fn.k === 'member' ? this.member(fn, true) : this.expr(fn));
    if (f.k === 'val' && f.t.k === 'error' || f.k === 'type' && f.t.k === 'error') { e.args.forEach(a => { if (a.decl) this.declare(a.decl.name, a.decl.type ? this.resolve(a.decl.type) : ERROR, a.e.at, {}, true); else if (a.e.k !== 'lambda') this.expr(a.e); }); return this.bad(at); }
    const args = this.args(e.args);
    if (f.k === 'group') {
      let g = f.group!; const o = g.obj;
      if (o?.k === 'val' && o.t.k === 'named' && isDelegate(o.t) && g.name === 'Invoke') return this.callDelegate(o, args, at, g.at);
      if (o?.k === 'val' && isStruct(o.t) && !o.fresh && o.place && (!isVariable(o) || o.place.no?.[0] === 'CS0191') && !g.ms[0]?.m.owner.ext && !EASY.has(g.name)) g = { ...g, obj: { ...o, js: `${o.js}.$clone()`, fresh: true } }; // changing a copy
      const r = this.call(g, args, at); return { ...r, nameAt: g.at };
    }
    if (f.k === 'val' && isDelegate(f.t)) return this.callDelegate(this.real(f), args, at, f.at);
    if (f.k === 'type') return this.err('CS1955', `'${show(f.t)}' is a type. To make a new one, write 'new ${show(f.t)}(…)'`, f.at);
    return this.err('CS1955', `${fn.k === 'name' || fn.k === 'member' ? `'${fn.name}'` : 'This'} is not a method, so it can't be called with ( )`, f.at);
  }
  private callDelegate(f: Val, args: ArgV[], at: A.At, nameAt: A.At): Val {
    const s = this.sig(f.t)!, m: Method = { k: 'method', name: f.e && (f.e.k === 'name' || f.e.k === 'member') ? f.e.name : 'Invoke', js: '', owner: this.def, isStatic: true, access: 'public', virtual: false, abstract: false, override: false, sealed: false, attrs: [], tps: [], ret: s.ret, params: s.params, isExtension: false, erased: false };
    const r = this.call({ name: m.name, ms: [{ m, map: null, owner: this.def.self, depth: 0 }], obj: null, at: nameAt, local: { name: m.name, js: f.js.includes('=>') ? `(${f.js})` : f.js, t: f.t, at, fn: this.fn, ref: false } }, args, at);
    return r;
  }
  override write(f: Found<Method>, map: Map<TypeParam, Type> | null, obj: Val | null, args: string[], at?: A.At): string {
    const js = super.write(f, map, obj, args), mk = at ? this.at(at.line) : ''; if (!mk) return js;
    const self = !f.m.isStatic && !f.m.inline && !(f.m.owner.via && !obj?.isBase) ? !obj ? this.fn.self : obj.isBase ? 'super' : obj.js : null;
    return self !== null && js.startsWith(self + '.') ? self + mk + js.slice(self.length) : mk + js;
  }

  // --- new ----------------------------------------------------------------------------------------------

  /** Calls the constructor that takes these arguments. `on` is 'super' or 'this' when a constructor calls another one. */
  construct(t: Named, args: ArgV[], at: A.At, on = ''): Val {
    const d = t.def, map = argMap(t), name = show(t), ctors: Found<Method>[] = d.ctors.filter(c => !c.isStatic).map(m => ({ m, map, owner: t, depth: 0 })), cls = () => this.cls(t), toks = d.ext ? t.args.map(a => this.tok(a)) : [];
    if (!on && (d.kind === 'interface' || d.abstract)) return this.err('CS0144', `${name} is ${d.kind === 'interface' ? 'an interface' : 'abstract'}, so it can't be created itself. Create a class that ${d.kind === 'interface' ? 'implements' : 'inherits from'} it`, at);
    if (d.isStatic) return this.err('CS0712', `${name} is a static class: there are no objects of it. Use ${name}.Something directly`, at);
    if (!on && (!d.ext || d.ns === ENGINE_NS)) for (let b: Type | null = t; b?.k === 'named'; b = this.R.baseOf(b)) if (b.def.ext && b.def.ns === ENGINE_NS && (b.def.name === 'MonoBehaviour' || b.def.name === 'ScriptableObject')) return this.err('CS0000', b.def.name === 'MonoBehaviour' ? `${name} is a component, so it can't be made with new. Use gameObject.AddComponent<${name}>()` : `${name} is an asset, so it can't be made with new. Use ScriptableObject.CreateInstance<${name}>()`, at);
    if (!args.length && (d.kind === 'struct' ? !ctors.some(c => !c.m.params.length) : !ctors.length)) {
      if (on) return this.val(t, this.chainCtor(t) ? `${on}.$ctor()` : '', at);
      if (d.kind === 'class' && !d.ext) { const need = this.baseNeeds(t); if (need) return this.err('CS7036', need, at); }
      return this.val(t, d.kind === 'struct' ? this.blank(t) : this.chainCtor(t) ? `new ${cls()}().$ctor()` : `new ${cls()}(${toks.join(',')})`, at, { fresh: true });
    }
    const seen = ctors.filter(c => this.canSee(c.m)); if (ctors.length && !seen.length) return this.err('CS0122', `The constructor of ${name} is ${ctors[0].m.access}. Write 'public' in front of it to use it from here`, at);
    if (args.some(a => a.v.t.k === 'error' && a.v.k === 'val' && !a.a?.decl)) return this.bad(at);
    const c = this.pick(seen, args);
    if (!c) {
      const sigs = seen.map(f => `${d.name}(${f.m.params.map(p => `${show(sub(p.type, map))} ${p.name}`).join(', ')})`), fit = seen.filter(f => args.length <= f.m.params.length && f.m.params.every((p, i) => i < args.length || p.def || p.mode === 'params'));
      if (fit.length === 1 && !args.some(a => a.name)) for (const [i, a] of args.entries()) { const p = fit[0].m.params[i], want = sub(p.type, map); if (!this.fits(a.v, want)) { if (a.v.k === 'open') { this.to(a.v, want); return this.bad(at); } return this.err('CS1503', `The value for '${p.name}' of ${sigs[seen.indexOf(fit[0])]} doesn't fit. ${this.whyNot(a.v, want)[1]}`, a.at); } }
      return this.err(seen.length === 1 && args.length < seen[0].m.params.length ? 'CS7036' : fit.length ? 'CS1503' : 'CS1729', `${name} can't be made from ${args.length ? fit.length ? 'these values' : `${args.length} value${args.length > 1 ? 's' : ''}` : 'nothing'}. ${sigs.length ? `Use ${sigs.join(' or ')}` : `Use new ${name}()`}`, at);
    }
    const m = c.f.m, r = this.finishCall({ ...c }, { name: d.name, ms: seen, obj: null, at, local: { name: '', js: '\x03', t, at, fn: this.fn, ref: false } }, args, at), inner = r.js.slice(2, -1);
    // `: this(…)` has to run this class's constructor, even when a class that inherits from it has one with the same parameters.
    const make = on === 'this' && d.kind === 'class' ? `${cls()}.prototype.${m.js}.call(${['this', inner].filter(x => x).join(',')})` : on ? !d.ext ? `${on}.${m.js}(${inner})` : d.twoStep ? `${on}.$ctor(${inner})` : '' : !d.ext ? `new ${cls()}().${m.js}(${inner})` : d.twoStep ? `new ${cls()}().$ctor(${inner})` : d.via && m.js ? `${this.via(d.via)}.${m.js}(${inner})` : m.js.startsWith('$') ? `${cls()}.${m.js}(${[...toks, inner].filter(x => x).join(',')})` : `new ${cls()}(${[...toks, inner].filter(x => x).join(',')})`;
    return this.val(t, make, at, { fresh: true });
  }
  /** Is there a constructor without parameters to call in this class or one it inherits from? */
  chainCtor(t: Type): boolean { for (let b: Type | null = t; b?.k === 'named'; b = this.R.baseOf(b)) { if (b.def.ext) return b.def.twoStep; if (b.def.ctors.some(c => !c.isStatic)) return true; } return false; }
  /** For a class without constructors: does the class it inherits from need arguments? */
  baseNeeds(t: Type): string | null {
    const b = this.R.baseOf(t); if (b?.k !== 'named' || b.def.ext) return null;
    const cs = b.def.ctors.filter(c => !c.isStatic); if (!cs.length) return this.baseNeeds(b);
    if (cs.some(c => c.params.every(p => p.def || p.mode === 'params'))) return null;
    const p = cs[0].params[0]; return `'${show(b)}' needs a value for '${p.name}' when it is created. Give ${show(t)} a constructor that passes one on: public ${show(t)}(…) : base(…) { }`;
  }
  private create(e: X<'new'>, t: Type | null): Val {
    const { at } = e;
    if (!t) { const args = this.args(e.args); return { k: 'open', t: NULL, js: '', at, open: { fits: x => x.k === 'named' && (x.def.kind === 'class' || x.def.kind === 'struct') && !primOf(x), to: x => this.createAs(e, x.k === 'nullable' ? x.elem : x, args) } }; }
    if (t.k === 'error') { e.args.forEach(a => { if (a.e.k !== 'lambda') this.expr(a.e); }); return this.bad(at); }
    return this.createAs(e, t, null);
  }
  private createAs(e: X<'new'>, t: Type, given: ArgV[] | null): Val {
    const { at } = e; let v: Val;
    if (t.k === 'param') v = this.val(t, `${this.tok(t)}.make()`, at, { fresh: true });
    else if (t.k === 'named' && isDelegate(t)) { const a = given ?? this.args(e.args); return a.length === 1 ? this.to(a[0].v, t) : this.err('CS0149', `new ${show(t)}(…) needs one method in the brackets`, at); }
    else if (t.k === 'named' && (!primOf(t) || primOf(t) === 'string')) v = this.construct(t, given ?? this.args(e.args), at);
    else if (primOf(t) === 'object') v = this.val(t, `new ${this.out.rt('Obj')}()`, at, { fresh: true });
    else if (t.k === 'named' || t.k === 'nullable') v = this.zeroVal(t, at);
    else return this.err('CS1526', `'new' can't make ${show(t)} here`, at);
    if (!e.init?.length || v.t.k === 'error') { if (e.init && v.t.k === 'error') e.init.forEach(i => i.value.k !== 'arrinit' && i.value.k !== 'lambda' && this.expr(i.value)); return v; }
    if (e.collection && isSystem(t, 'List') && !e.args.length && e.init.every(i => i.value.k !== 'arrinit')) { const T = t.args[0]; return this.val(t, `${this.cls(t)}.of(${this.tok(T)},[${e.init.map(i => this.keep(this.to(this.value(i.value), T))).join(',')}])`, at, { fresh: true }); }
    const n = this.temp(), o = this.val(v.t, n, at, { pure: true, place: { what: 'local', name: 'it', pre: [], obj: n, args: [], pure: true, read: x => x, write: x => x } });
    return this.val(v.t, `(${[`${n}=${v.js}`, ...this.fillIn(e.init, o), n].join(',')})`, at, { fresh: true });
  }
  /** What stands in { } after `new Thing()`. */
  private fillIn(items: A.InitItem[], o: Val): string[] {
    const out: string[] = [];
    for (const i of items) {
      if (i.name !== undefined || i.index) {
        const target = i.name !== undefined ? this.withObject(o, i.name, i.at) : this.indexOf(o, i.index!, i.at);
        if (i.value.k === 'arrinit') { if (target.t.k !== 'error') { if (target.t.k === 'array') out.push(this.put(target, this.arrayFrom(i.value, target.t), i.at)); else { const n = this.temp(), inner = this.val(target.t, n, i.at, { pure: true, place: target.place }); out.push(`${n}=${target.js}`, ...this.fillIn(i.value.items.map(x => x.k === 'assign' && x.l.k === 'name' ? { name: x.l.name, value: x.r, at: x.at } : { value: x, at: x.at }), inner)); } } }
        else { const v = this.value(i.value); if (target.t.k !== 'error') out.push(this.put(target, v, i.at)); }
        continue;
      }
      const parts = i.value.k === 'arrinit' ? i.value.items : [i.value], found = this.find(o.t, 'Add').filter(f => f.m.k === 'method') as Found<Method>[], args = parts.map(p => ({ v: this.value(p), at: p.at }));
      if (!found.length && !this.extensions('Add').length) { this.err('CS1922', `${show(o.t)} can't be filled with values in { }, because it has no Add method`, i.at); return out; }
      out.push(this.call({ name: 'Add', ms: found, obj: o, at: i.at }, args, i.at).js);
    }
    return out;
  }
  private withObject(o: Val, name: string, at: A.At): Val {
    const f = this.find(o.t, name)[0]; if (!f || f.m.k === 'method') return this.err('CS0117', `'${show(o.t)}' has no '${name}'.${didYouMean(name, this.memberNames(o.t))}`, at);
    const nameAt = { ...at, end: at.start + name.length }; return this.memberVal(o, f as Found<Field | Prop>, nameAt, nameAt);
  }
  private indexOf(o: Val, index: A.Expr[], at: A.At): Val { const x: X<'index'> = { k: 'index', obj: { k: 'null' as never, at } as unknown as A.Expr, args: index.map(e => ({ e })), cond: false, at }; this.opened.set(x, o); const v = this.expr(x); this.opened.delete(x); return v; }
  /** Stores a value somewhere, as a statement. */
  private put(target: Val, v: Val, at: A.At): string { const p = target.place!; if (p.no) return this.err(p.no[0], p.no[1], at).js; const js = p.write(p.obj, p.args, this.keep(this.to(v, target.t))); return p.pre.length ? `(${p.pre.join(',')},${js})` : js; }

  private newArray(e: X<'newarr'>): Val {
    const { at } = e;
    if (!e.elem) {
      const items = (e.init as X<'arrinit'>).items.map(x => this.value(x)), t = this.common(items);
      if (!t) return items.some(v => v.t.k === 'error' && v.k === 'val') ? this.bad(at) : this.err('CS0826', "C# can't tell what type this array has. Write it out, like new string[] { … }", at);
      if (t.k === 'error') return this.bad(at);
      return this.val({ k: 'array', elem: t, rank: 1 }, `${this.tok(t)}.from([${items.map(v => this.keep(this.to(v, t))).join(',')}])`, at);
    }
    const elem = this.resolve(e.elem), t: Type = { k: 'array', elem, rank: e.rank };
    const sizes = e.sizes.map(s => { const v = this.to(this.value(s), this.C.int); if (typeof v.c === 'number' && v.c < 0) this.err('CS0248', "An array can't have fewer than 0 items", s.at); return v; });
    if (elem.k === 'error') { if (e.init) (e.init as X<'arrinit'>).items.forEach(x => x.k !== 'arrinit' && this.expr(x)); return this.bad(at); }
    if (e.init) { const v = this.arrayFrom(e.init as X<'arrinit'>, t); if (e.rank === 1 && typeof sizes[0]?.c === 'number' && sizes[0].c !== (e.init as X<'arrinit'>).items.length) this.err('CS0847', `The array has room for ${sizes[0].c}, but there are ${(e.init as X<'arrinit'>).items.length} values`, e.init.at); return { ...v, at }; }
    return this.val(t, e.rank === 1 ? `${this.tok(elem)}.arr(${sizes[0].js})` : `${this.out.rt('md')}(${[this.tok(elem), ...sizes.map(s => s.js)].join(',')})`, at);
  }
  arrayFrom(e: X<'arrinit'>, t: Extract<Type, { k: 'array' }>): Val {
    const items: string[] = [], dims: number[] = [];
    const walk = (x: A.Expr, depth: number) => {
      if (depth === t.rank) { if (x.k === 'arrinit') { this.err('CS0623', 'There is one { } too many here. For an array of arrays, write new[] { … } for each part', x.at); return; } items.push(this.keep(this.to(this.value(x), t.elem))); return; }
      if (x.k !== 'arrinit') { this.err('CS0846', 'A { } with values was expected here', x.at); return; }
      if (dims[depth] === undefined) dims[depth] = x.items.length; else if (dims[depth] !== x.items.length) this.err('CS0847', `Every { } has to hold the same number of values (${dims[depth]})`, x.at);
      x.items.forEach(i => walk(i, depth + 1));
    };
    walk(e, 0);
    return this.val(t, t.rank === 1 ? `${this.tok(t.elem)}.from([${items.join(',')}])` : `${this.out.rt('mdOf')}(${this.tok(t.elem)},[${Array.from({ length: t.rank }, (_, i) => dims[i] ?? 0).join(',')}],[${items.join(',')}])`, e.at);
  }
  private tuple(e: X<'tuple'>): Val {
    const vs = e.items.map(i => this.value(i.e)), names = e.items.map(i => i.name ?? (i.e.k === 'name' || i.e.k === 'member' ? i.e.name : undefined));
    if (vs.some(v => v.t.k === 'error' && v.k === 'val')) return this.bad(e.at);
    if (vs.length > 7) return this.err('CS0000', 'Tuples with more than 7 parts are not supported', e.at);
    const make = (parts: Val[], t: Type) => this.val(t, `new ${this.out.rt('Tup')}(${[parts.length, ...parts.map(p => this.keep(p))].join(',')})`, e.at, { fresh: true });
    const v = vs.find(v => v.t.k === 'void' && v.k === 'val'); if (v) return this.err('CS8210', 'This method returns nothing (void), so it can\'t be part of a tuple', v.at);
    if (vs.every(v => v.k === 'val' && v.t.k !== 'null')) return make(vs, { k: 'tuple', items: vs.map(v => v.t), names });
    return { k: 'open', t: NULL, js: '', at: e.at, open: { fits: t => t.k === 'tuple' && t.items.length === vs.length && vs.every((v, i) => this.fits(v, t.items[i])), to: t => t.k === 'tuple' && t.items.length === vs.length ? make(vs.map((v, i) => this.to(v, t.items[i])), t) : null } };
  }

  // --- changing type ----------------------------------------------------------------------------------------

  private cast(e: X<'cast'>): Val {
    const t = this.resolve(e.type), v = this.value(e.e); if (t.k === 'error' || v.t.k === 'error' && v.k === 'val') return this.bad(e.at);
    if (v.k === 'open' || v.k === 'group') return { ...this.to(v, t), at: e.at };
    if (v.t.k === 'void') { const [c, m] = this.whyNot(v, t); return this.err(c, m, v.at); }
    const x = this.explicit(v, t); if (!x) return this.err('CS0030', `${show(v.t)} can't be turned into ${show(t)}${primOf(v.t) === 'string' && isNum(t) ? `. To read a number from text, use ${show(t)}.Parse(…)` : primOf(t) === 'string' ? '. Use .ToString()' : ''}`, e.at);
    return { ...x, at: e.at, place: undefined };
  }
  private asType(e: X<'as'>): Val {
    const t = this.resolve(e.type), v = this.operand(e.e); if (t.k === 'error' || v.t.k === 'error') return this.bad(e.at);
    if (!isRef(t) && t.k !== 'nullable' && t.k !== 'param') return this.err('CS0077', `'as' gives null when it doesn't fit, and ${show(t)} can't be null. Use a cast: (${show(t)})…`, e.at);
    if (this.R.inherits(v.t, t) && !isValue(v.t) && v.t.k !== 'param') return this.val(t, v.js, e.at, { pure: v.pure });
    if (!this.explicit({ ...v, c: undefined }, t)) return this.err('CS0039', `${show(v.t)} can never be a ${show(t)}`, e.at);
    return this.val(t, `${this.tok(t)}.as(${needsBox(v.t) || v.t.k === 'param' ? this.box(v) : v.js})`, e.at);
  }
  private un(e: X<'un'>): Val {
    if (e.op === '!' && splits(e.e)) return this.logic(e);
    if (e.op === '-' && e.e.k === 'lit') { if (e.e.type === 'uint' && e.e.value === 2147483648) return this.constVal(this.C.int, -2147483648, e.at); if (e.e.type === 'ulong' && e.e.value === 9223372036854775808) return this.constVal(this.C.long, -9223372036854775808, e.at); }
    return this.unary(e.op, this.operand(e.e), e.at);
  }
  protected logic(e: A.Expr): Val {
    const c = this.condition(e); this.flow = merge(c.t, c.f);
    return c.c !== undefined ? this.constVal(this.C.bool, c.c, e.at) : this.val(this.C.bool, c.js, e.at);
  }
  private bin(e: X<'bin'>): Val {
    if (e.op === '&&' || e.op === '||') return this.logic(e);
    if (e.op === '??') return this.orElse(this.operand(e.l), e.r, e.at);
    const l = this.value(e.l), r = this.value(e.r); return this.binary(e.op, l, r, e.at);
  }
  private orElse(l: Val, right: A.Expr, at: A.At): Val {
    if (l.t.k === 'error') { this.expr(right); return this.bad(at); }
    if (!isRef(l.t) && l.t.k !== 'nullable' && l.t.k !== 'param') { this.expr(right); return this.err('CS0019', `${show(l.t)} is never null, so ?? isn't needed here`, at); }
    const before = this.flow, r = this.value(right); this.flow = merge(before, this.flow); if (r.k === 'val' && r.t.k === 'error') return this.bad(at);
    const elem = l.t.k === 'nullable' ? l.t.elem : null;
    const t = elem && this.fits(r, elem) ? elem : l.t.k !== 'null' && this.fits(r, l.t) ? l.t : r.k === 'val' && this.typeFits(elem ?? l.t, r.t) ? r.t : null;
    if (!t) return this.err('CS0019', `The value after ?? has to be ${show(elem ?? l.t)} as well, but it is ${r.k === 'val' ? show(r.t) : 'something else'}`, r.at);
    const x = this.to(r, t), left = elem && !same(l.t, t) ? this.to({ ...l, t: elem }, t) : this.to(l, t);
    return this.val(t, `(${left.js}??${x.js})`, at, { sure: primOf(t) === 'string' && x.sure });
  }

  // --- changing variables ---------------------------------------------------------------------------------------

  /** The left side of an assignment. */
  private target(e: A.Expr): Val {
    if (e.k === 'name') { const l = this.fn.find(e.name); if (l && !l.method) return this.local(l, e.at, true); }
    // Filling in a struct part by part counts as giving it a value.
    if (e.k === 'member' && e.obj.k === 'name') { const l = this.fn.find(e.obj.name); if (l && this.flow.un.has(l) && isStruct(l.t)) this.flow = without(this.flow, l); }
    const v = this.expr(e);
    if (v.k === 'val' && v.t.k === 'error') return v;
    if (v.k !== 'val' || !v.place) return v.k === 'type' || v.k === 'group' ? this.operandOf(v) : this.err('CS0131', e.k === 'call' ? "The result of a method can't be given another value. Store it in a variable first" : 'The left side of = has to be a variable, a field or a property', e.at);
    return v;
  }
  private steady(p: Place): { pre: string[]; obj: string; args: string[] } {
    let { obj, args } = p; const pre = [...p.pre];
    if (!p.pure) { const t = this.temp(); pre.push(`${t}=${obj}`); obj = t; }
    if (p.what === 'elem' || p.what === 'index') args = args.map(a => { if (/^[\w$]+$|^"[^"\\]*"$/.test(a)) return a; const t = this.temp(); pre.push(`${t}=${a}`); return t; });
    return { pre, obj, args };
  }
  private denied(v: Val): Val | null { const p = v.place!; return p.no ? this.err(p.no[0], p.no[1], p.no[2] ?? v.at) : null; }
  private finish(p: Place, pre: string[], js: string, back: string | null): string { const all = [...pre, js]; if (back !== null) all.push(back); return all.length > 1 ? `(${all.join(',')})` : back === null && !p.mute && !js.startsWith('(') ? `(${js})` : js; }

  assign(e: X<'assign'>, used: boolean): Val {
    const { op, at } = e;
    if (e.l.k === 'declx' || e.l.k === 'tuple') return this.takeApart(e, e.l);
    if (e.l.k === 'name' && e.l.name === '_' && !this.fn.find('_') && op === '=') { const v = this.operand(e.r); return { ...v, at }; }
    this.eventOk = op === '+=' || op === '-='; const l = this.target(e.l); this.eventOk = false;
    if (l.t.k === 'error') { if (e.r.k !== 'lambda' && e.r.k !== 'arrinit') this.expr(e.r); return this.bad(at); }
    const p = l.place!, stop = () => { if (e.r.k !== 'lambda' && e.r.k !== 'arrinit') this.expr(e.r); return { ...this.bad(at) }; };
    if (op === '=') {
      const no = this.denied(l); if (no) return stop();
      const v = this.to(this.value(e.r), l.t), js = this.keep(v); if (p.local) this.flow = without(this.flow, p.local);
      if (!used || !p.mute) { const w = p.write(p.obj, p.args, js); return this.val(l.t, this.finish(p, p.pre, w, null), at, { sure: v.sure }); }
      const t = this.temp(), s = this.steady(p); return this.val(l.t, `(${[...s.pre, `${t}=${js}`, p.write(s.obj, s.args, t), t].join(',')})`, at);
    }
    if (p.local && this.flow.un.has(p.local)) { this.local(p.local, l.at); }
    if (p.noRead) return this.err(p.noRead[0], p.noRead[1], p.noRead[2] ?? l.at);
    const no = this.denied(l); if (no) return stop();
    const s = this.steady(p), now = this.val(l.t, p.read(s.obj, s.args), l.at, { pure: p.what === 'local' });
    if (op === '??=') {
      const before = this.flow; if (!isRef(l.t) && l.t.k !== 'nullable' && l.t.k !== 'param') return this.err('CS0019', `${show(l.t)} is never null, so ??= does nothing here`, at);
      const v = this.keep(this.to(this.value(e.r), l.t)); this.flow = merge(before, this.flow);
      const t = p.mute ? this.temp() : ''; return this.val(l.t, this.finish(p, s.pre, `(${now.js}??${p.mute ? `(${t}=${v},${p.write(s.obj, s.args, t)},${t})` : `(${p.write(s.obj, s.args, v)})`})`, null), at);
    }
    const r = this.value(e.r); if (r.k === 'val' && r.t.k === 'error') return this.bad(at);
    const bare = op.slice(0, -1), v = this.binary(bare, now, r, at); if (v.t.k === 'error') return this.bad(at);
    const w = this.back(v, l.t, r, bare, at); if (!w) return this.bad(at);
    if (!used || !p.mute) return this.val(l.t, this.finish(p, s.pre, p.write(s.obj, s.args, w.js), null), at, { sure: w.sure });
    const t = this.temp(); return this.val(l.t, `(${[...s.pre, `${t}=${w.js}`, p.write(s.obj, s.args, t), t].join(',')})`, at);
  }
  /** The result of `x op y`, as the type of `x`: `byte b += 10` stays a byte. */
  private back(v: Val, t: Type, r: Val, op: string, at: A.At): Val | null {
    const easy = this.implicit({ ...v, c: undefined }, t); if (easy) return easy;
    if (isNum(v.t) && (isNum(t) || isEnum(t)) && (op === '<<' || op === '>>' || this.fits(r, t) || r.c !== undefined && isInt(r.t) && isInt(t))) return this.explicit({ ...v, c: undefined }, t);
    if (v.t.k === 'nullable' && t.k === 'nullable') { const x = this.explicit(v, t); if (x) return x; }
    this.mismatch(isNum(v.t) && isNum(t) ? r : v, t, isNum(v.t) && isNum(t) ? r.at : at); return null;
  }

  inc(e: X<'inc'>, used: boolean): Val {
    const { at } = e, l = this.target(e.e); if (l.t.k === 'error') return this.bad(at);
    const p = l.place!; if (p.local && this.flow.un.has(p.local)) this.local(p.local, l.at);
    if (p.noRead) return this.err(p.noRead[0], p.noRead[1], p.noRead[2] ?? l.at); if (this.denied(l)) return this.bad(at);
    const s = this.steady(p), inner = l.t.k === 'nullable' ? l.t.elem : l.t, op = e.op[0], one = (x: Val): Val => {
      const user = this.userOperator(e.op, [x], at); if (user) return user;
      if (!isNum(inner) && !isEnum(inner)) return this.err('CS0023', `'${e.op}' only works on numbers, not on ${show(l.t)}`, at);
      const v = this.binary(op, x, this.constVal(isEnum(inner) ? this.C.int : inner, 1, at), at); return v.t.k === 'error' ? v : this.explicit({ ...v, c: undefined }, l.t) ?? v;
    };
    const now = this.val(l.t, p.read(s.obj, s.args), l.at, { pure: p.what === 'local' });
    if (!used || e.prefix && !p.mute) { const v = one(now); return v.t.k === 'error' ? v : this.val(l.t, this.finish(p, s.pre, p.write(s.obj, s.args, v.js), null), at); }
    const t = this.temp();
    if (e.prefix) { const v = one(now); return v.t.k === 'error' ? v : this.val(l.t, `(${[...s.pre, `${t}=${v.js}`, p.write(s.obj, s.args, t), t].join(',')})`, at); }
    const v = one(this.val(l.t, t, l.at, { pure: true })); return v.t.k === 'error' ? v : this.val(l.t, `(${[...s.pre, `${t}=${this.keep(now)}`, p.write(s.obj, s.args, v.js), t].join(',')})`, at);
  }

  // --- several values at once ----------------------------------------------------------------------------------------

  /** The parts of a tuple, a dictionary entry, or anything with a Deconstruct method. `pre` has to run first. */
  parts(v: Val, n: number, at: A.At): { pre: string; vals: Val[] } | null {
    const t = v.t, wrong = (has: number) => { this.err('CS8132', `This has ${has} parts, but there are ${n} variables`, at); return null; };
    if (t.k === 'tuple') return t.items.length === n ? { pre: '', vals: t.items.map((x, i) => this.val(x, `${v.js}.Item${i + 1}`, at, { pure: true })) } : wrong(t.items.length);
    if (isSystem(t, 'KeyValuePair')) return n === 2 ? { pre: '', vals: [this.val(t.args[0], `${v.js}.Key`, at), this.val(t.args[1], `${v.js}.Value`, at)] } : wrong(2);
    const f = (this.find(t, 'Deconstruct') as Found<Method>[]).find(f => f.m.k === 'method' && f.m.params.length === n && f.m.params.every(p => p.mode === 'out'));
    if (!f) { if (t.k !== 'error') this.err('CS8129', `${show(t)} can't be split into ${n} variables. Give it a method: public void Deconstruct(out …)`, at); return null; }
    const names = f.m.params.map(() => this.temp());
    return { pre: this.write(f, f.map, v, names.map(x => `${x}={v:null}`)), vals: f.m.params.map((p, i) => this.val(sub(p.type, f.map), names[i] + '.v', at, { pure: true })) };
  }
  private takeApart(e: X<'assign'>, l: X<'declx' | 'tuple'>): Val {
    const { at } = e, n = l.k === 'declx' ? l.names.length : l.items.length, js: string[] = [];
    if (e.op !== '=') return this.err('CS0019', `'${e.op}' doesn't work on several variables at once`, at);
    const skip = (i: number) => l.k === 'declx' ? l.names[i] === '_' : l.items[i].e.k === 'name' && (l.items[i].e as X<'name'>).name === '_' && !this.fn.find('_');
    const targets = l.k === 'tuple' ? l.items.map((x, i) => skip(i) ? null : this.target(x.e)) : null; if (targets?.some(t => t?.t.k === 'error')) { this.expr(e.r); return this.bad(at); }
    let vals: Val[];
    if (e.r.k === 'tuple' && e.r.items.length === n) vals = e.r.items.map((x, i) => { let v = this.value(x.e); const t = targets?.[i]; v = t ? this.to(v, t.t) : v.k === 'val' ? v : this.operandOf(v); const name = this.temp(); js.push(`${name}=${this.keep(v)}`); return this.val(v.t, name, x.e.at, { pure: true, fresh: true }); });
    else {
      const r = this.operand(e.r); if (r.t.k === 'error') { if (l.k === 'declx') l.names.forEach(x => x !== '_' && this.declare(x, ERROR, l.at, {}, true)); return this.bad(at); }
      const name = this.temp(), p = this.parts(this.val(r.t, name, r.at, { pure: true }), n, l.at); if (!p) { if (l.k === 'declx') l.names.forEach(x => x !== '_' && this.declare(x, ERROR, l.at, {}, true)); return this.bad(at); }
      js.push(`${name}=${r.js}`); if (p.pre) js.push(p.pre); vals = p.vals;
    }
    vals.forEach((v, i) => {
      if (skip(i) || v.t.k === 'error') return;
      if (targets) { const t = targets[i]!; if (this.denied(t)) return; js.push(this.put(t, v, t.at)); if (t.place!.local) this.flow = without(this.flow, t.place!.local); return; }
      if (v.t.k === 'null') { this.err('CS0815', "null doesn't say which type the variable should have", v.at); return; }
      const d = this.declare((l as X<'declx'>).names[i], (l as X<'declx'>).type ? this.resolve((l as X<'declx'>).type!) : v.t, l.at, {}, true); js.push(`${d.ref ? d.js + '.v' : d.js}=${this.keep(this.to(v, d.t))}`);
    });
    return this.val(VOID, `(${js.join(',') || '0'})`, at);
  }

  // --- constants and defaults ---------------------------------------------------------------------------------------------

  /** Runs `f` as if inside another class. */
  within<R>(def: TypeDef, isStatic: boolean, f: () => R): R {
    const { file, def: d, fn, flow, mtps, pending, line, lets, own } = this; Object.assign(this, { file: def.file as FileCtx, def, fn: new Fn(null, 'init', isStatic, null, NO_SCAN), flow: CLEAR, mtps: [], pending: [] });
    try { return f(); } finally { Object.assign(this, { file, def: d, fn, flow, mtps, pending, line, lets, own }); }
  }
  constant(f: Field): Const {
    if (f.value !== undefined) return f.value;
    if (f.evaluating || !f.init) return 0;
    f.evaluating = true;
    const v = this.trial(() => this.within(f.owner, true, () => { const x = this.value(f.init!), t = f.owner.kind === 'enum' ? this.C.int : f.type; return x.k === 'val' ? this.implicit(x, t) ?? this.explicit(x, t) : x.open?.to(t) ?? null; })).r;
    f.evaluating = false; f.value = v?.c ?? (v && primOf(f.type) === 'string' ? null : 0);
    return f.value;
  }
  protected defaultValue(p: Param, t: Type, owner: Method): string {
    if (p.mode === 'params') return `${this.tok((t as Extract<Type, { k: 'array' }>).elem)}.arr(0)`;
    const v = this.trial(() => this.within(owner.owner, true, () => this.expr(p.def!))).r;
    if (v.k === 'open') return v.open!.to(t)?.js ?? 'null';
    return v.c !== undefined ? literal((this.implicit(v, t) ?? v).c ?? v.c) : (this.implicit(v, t) ?? v).js;
  }
  protected unset(l: Local) { this.flow = withUnset(this.flow, l); }
}
