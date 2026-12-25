// Statements, conditions, patterns and lambdas, and which code can be reached.
import type * as A from './ast';
import { type LambdaInfo, isSystem } from './calls';
import { type Found, type Val } from './convert';
import { Exprs, splits } from './exprs';
import { literal, mark, variable } from './out';
import { type Exit, type Flow, type Local, CLEAR, DEAD, Fn, merge, scan, withUnset, without } from './scope';
import {
  type Field, type Method, type Param, type Prop, type Type, type TypeParam,
  ERROR, NULL, VOID, isEnum, isNum, isRef, isStruct, isValue, needsBox, primOf, same, show, sub,
} from './types';

type E<K extends A.Expr['k']> = Extract<A.Expr, { k: K }>;
type S<K extends A.Stmt['k']> = Extract<A.Stmt, { k: K }>;
/** Something that is true or false, and what is known afterwards in each case. */
export interface Cond { js: string; t: Flow; f: Flow; c?: boolean }
/** Whether a pattern fits; `v` is the value as seen when it does. */
interface Match extends Cond { v: Val }
/** Everything needed to translate the inside of a method. */
export interface Body { kind: Fn['kind']; isStatic: boolean; ret: Type; params: Param[]; tps?: TypeParam[]; body: A.Block | A.Expr; at: A.At; what: string; parent?: Fn; before?(): string; after?: string }

const KEYWORDS = new Set(['int', 'float', 'double', 'string', 'bool', 'char', 'object', 'byte', 'sbyte', 'short', 'ushort', 'uint', 'long', 'ulong', 'decimal']);
const asExpr = (n: A.TypeNode): A.Expr | null => {
  if (n.k !== 'tname' || n.args.length) return null;
  if (!n.qual) return { k: 'name', name: n.name, at: n.at };
  const obj = asExpr(n.qual); return obj && { k: 'member', obj, name: n.name, cond: false, nameAt: { ...n.at, start: n.at.end - n.name.length }, at: n.at };
};

export abstract class Stmts extends Exprs {
  // --- conditions ---------------------------------------------------------------------

  protected condition(e: A.Expr): Cond {
    if (e.k === 'bin' && (e.op === '&&' || e.op === '||')) {
      const and = e.op === '&&', l = this.condition(e.l); this.flow = and ? l.t : l.f;
      const r = this.condition(e.r);
      return { js: `(${l.js}${e.op}${r.js})`, t: and ? r.t : merge(l.t, r.t), f: and ? merge(l.f, r.f) : r.f, c: l.c === undefined || r.c === undefined ? undefined : and ? l.c && r.c : l.c || r.c };
    }
    if (e.k === 'un' && e.op === '!' && splits(e.e)) { const c = this.condition(e.e); return { js: `!${c.js}`, t: c.f, f: c.t, c: c.c === undefined ? undefined : !c.c }; }
    if (e.k === 'is') {
      const v = this.operand(e.e), x = v.pure ? v : { ...v, js: this.temp(), pure: true, place: undefined }, m = this.match(e.p, x);
      return { ...m, c: undefined, js: v.pure ? m.js : `(${x.js}=${v.js},${m.js})` };
    }
    const v = this.value(e), here = this.flow;
    if (e.k === 'assign' && e.op === '=' && v.t.k !== 'error') {
      if (primOf(v.t) !== 'bool') { this.err('CS0029', `This puts a value into '${e.l.k === 'name' || e.l.k === 'member' ? e.l.name : 'a variable'}' instead of comparing. Write == to compare`, e.at); return { js: 'false', t: here, f: here }; }
      this.warn('CS0665', 'This puts a value into the variable instead of comparing. Write == to compare', e.at);
    }
    const b = this.to(v, this.C.bool, e.at);
    if (typeof b.c === 'boolean') return { js: b.js, t: b.c ? here : DEAD, f: b.c ? DEAD : here, c: b.c };
    return { js: b.js, t: here, f: here };
  }

  // --- patterns --------------------------------------------------------------------------

  private set(l: Local, v: Val) { return `${l.ref ? l.js + '.v' : l.js}=${this.keep(v)}`; }
  private typeOf(n: A.TypeNode): Type | null {
    if (n.k !== 'tname' || !n.qual && KEYWORDS.has(n.name)) return this.resolve(n);
    return this.declarer.lookup(n, this.ctx()) ? this.resolve(n) : null;
  }
  /** Compares with a value known while compiling, or gives null if the pattern is something else. */
  private fixed(p: A.Pattern): A.Expr | null { return p.k === 'pconst' ? p.e : p.k === 'ptype' && !p.name && !this.typeOf(p.type) ? asExpr(p.type) : null; }

  protected match(p: A.Pattern, v: Val): Match {
    const start = this.flow, { at } = p, always = (js = 'true'): Match => ({ js, t: start, f: DEAD, c: true, v }), never = (): Match => ({ js: 'false', t: start, f: start, v });
    const constant = this.fixed(p); if (constant) return this.matchConst(this.value(constant), v, never());
    switch (p.k) {
      case 'pdiscard': return always();
      case 'pvar': { if (p.name === '_') return always(); const l = this.declare(p.name, v.t, p.at, {}, true); return always(`(${this.set(l, v)},true)`); }
      case 'pnot': { const m = this.match(p.p, v); return { js: `!${m.js}`, t: m.f, f: m.t, c: m.c === undefined ? undefined : !m.c, v }; }
      case 'pbin': {
        const and = p.op === 'and', l = this.match(p.l, v); this.flow = and ? l.t : l.f; const r = this.match(p.r, and ? l.v : v);
        return { js: `(${l.js}${and ? '&&' : '||'}${r.js})`, t: and ? r.t : merge(l.t, r.t), f: and ? merge(l.f, r.f) : r.f, c: !and && r.c ? true : undefined, v: and ? r.v : v };
      }
      case 'prel': {
        const k = this.value(p.e); if (k.t.k === 'error' || v.t.k === 'error') return never();
        if (k.c === undefined) { this.err('CS9135', 'This has to be a value that is known before the game runs', k.at); return never(); }
        const x = isNum(v.t) || isEnum(v.t) || v.t.k === 'nullable' ? { ...never(), js: '', v } : this.matchType(k.t, undefined, v, at), n = v.t.k === 'nullable' ? this.val(v.t.elem, v.js, at, { pure: true }) : x.v;
        const c = this.binary(p.op, { ...n, c: undefined }, k, at), test = v.t.k === 'nullable' ? `(${v.js}!=null)` : x.js;
        return { js: test ? `(${test}&&${c.js})` : c.js, t: start, f: start, v: n };
      }
      case 'ptype': return this.matchType(this.typeOf(p.type) ?? this.resolve(p.type), p.name, v, at);
      case 'pprop': case 'ppos': return this.matchParts(p, v);
      default: return never();
    }
  }
  private matchConst(k: Val, v: Val, out: Match): Match {
    if (k.t.k === 'error' || v.t.k === 'error') return out;
    if (k.k !== 'val') { this.operandOf(k); return out; }
    if (k.t.k === 'null') { if (isRef(v.t) || v.t.k === 'nullable' || v.t.k === 'param') out.js = `(${v.js}==null)`; else this.to(k, v.t); return out; }
    if (k.c === undefined) { this.err('CS9135', 'This has to be a value that is known before the game runs', k.at); return out; }
    const inner = v.t.k === 'nullable' ? v.t.elem : v.t;
    if (primOf(inner) && primOf(inner) !== 'object' || isEnum(inner)) { out.js = `(${v.js}===${this.to(k, inner).js})`; return out; }
    if (this.fits(k, v.t)) out.js = needsBox(k.t) ? `${this.out.rt('eq')}(${v.js},${this.box(k)})` : `(${v.js}===${k.js})`; else this.mismatch(k, v.t, k.at);
    return out;
  }
  private matchType(t: Type, name: string | undefined, v: Val, at: A.At): Match {
    const start = this.flow, from = v.t, inner = from.k === 'nullable' ? from.elem : from; let test = 'true', got: Val;
    if (t.k === 'error' || from.k === 'error') { if (name && name !== '_') this.declare(name, t, at, {}, true); return { js: 'false', t: start, f: start, v: this.val(t, 'null', at) }; }
    const wrong = () => { this.err('CS8121', `${show(from)} can never be ${show(t)}`, at); if (name && name !== '_') this.declare(name, t, at, {}, true); return { js: 'false', t: start, f: start, v: this.val(t, 'null', at) }; };
    if (t.k === 'nullable') { this.err('CS8116', `Write ${show(t.elem)} here: null never fits a type anyway`, at); return wrong(); }
    if (from.k === 'null') return wrong();
    if (this.R.inherits(inner, t)) {
      if (isRef(from) || from.k === 'nullable' || from.k === 'param') test = `(${v.js}!=null)`;
      got = isValue(inner) && !isValue(t) || inner.k === 'param' && isRef(t) ? this.implicit(this.val(inner, v.js, at, { pure: true }), t)! : this.val(t, v.js, at, { pure: true });
    } else {
      this.probing++; const can = this.explicit(this.val(from, v.js, at), t) && !(isNum(from) || isEnum(from)); this.probing--; if (!can) return wrong();
      const x = from.k === 'param' ? this.box(v) : v.js, easy = t.k === 'named' && t.def.kind === 'class' && !primOf(t) && !t.def.via && !t.args.length;
      test = easy ? `(${x} instanceof ${this.cls(t)})` : `${this.tok(t)}.is(${x})`;
      got = isRef(t) && t.k !== 'param' ? this.val(t, x, at, { pure: from.k !== 'param' }) : this.val(t, `${this.tok(t)}.as(${x})`, at);
    }
    if (!name || name === '_') return { js: test, t: start, f: start, v: got };
    const l = this.declare(name, t, at, {}, true), js = this.set(l, got);
    return { js: test === 'true' ? `(${js},true)` : `(${test}&&(${js},true))`, t: start, f: withUnset(start, l), v: { ...this.local(l, at, true), place: undefined } };
  }
  private matchParts(p: Extract<A.Pattern, { k: 'pprop' | 'ppos' }>, v: Val): Match {
    const start = this.flow, tests: string[] = []; let x = v, f = start;
    const hold = (y: Val): Val => { if (y.pure) return y; const n = this.temp(); tests.push(`(${n}=${y.js},true)`); return { ...y, js: n, pure: true, place: undefined }; };
    if (p.type) { const m = this.matchType(this.resolve(p.type), undefined, v, p.at); if (m.js !== 'true') tests.push(m.js); x = m.v; }
    else if (isRef(v.t) || v.t.k === 'nullable' || v.t.k === 'param') { tests.push(`(${v.js}!=null)`); if (v.t.k === 'nullable') x = this.val(v.t.elem, v.js, p.at, { pure: true }); }
    x = hold(x);
    const check = (q: A.Pattern, m: Val) => { const r = this.match(q, hold(m)); if (r.js !== 'true') tests.push(r.js); this.flow = r.t; f = merge(f, r.f); };
    if (p.k === 'ppos') {
      const parts = x.t.k === 'error' ? null : this.parts(x, p.items.length, p.at); if (parts?.pre) tests.push(`(${parts.pre},true)`);
      p.items.forEach((q, i) => check(q, parts?.vals[i] ?? this.bad(q.at)));
    } else for (const q of p.props) {
      const found = x.t.k === 'error' ? undefined : this.find(x.t, q.name)[0]; let m: Val;
      if (found && found.m.k !== 'method') m = this.real(this.memberVal(x, found as Found<Field | Prop>, q.p.at, q.p.at)); else m = x.t.k === 'error' ? this.bad(q.p.at) : this.err('CS0117', `'${show(x.t)}' has no '${q.name}'`, q.p.at);
      check(q.p, m);
    }
    let t = this.flow;
    if (p.name && p.name !== '_') { const l = this.declare(p.name, x.t, p.at, {}, true); tests.push(`(${this.set(l, x)},true)`); f = withUnset(f, l); t = without(t, l); }
    return { js: tests.length ? `(${tests.join('&&')})` : 'true', t, f, v: x };
  }

  // --- choosing between values ---------------------------------------------------------------

  /** One of several values, all turned into the same type. */
  private choice(parts: Val[], at: A.At, build: (js: string[]) => string): Val {
    const bad = parts.find(p => p.k === 'val' && p.t.k === 'error'); if (bad) return this.bad(at);
    const nothing = parts.find(p => p.k === 'val' && p.t.k === 'void'); if (nothing) { const [c, m] = this.whyNot(nothing, this.C.object); return this.err(c, m, nothing.at); }
    const make = (t: Type): Val => { const xs = parts.map(p => this.to(p, t)); return this.val(t, build(xs.map(x => this.keep(x))), at, { fresh: true, sure: xs.every(x => x.sure) }); };
    const t = this.common(parts); if (t) return t.k === 'error' ? this.bad(at) : make(t);
    return { k: 'open', t: NULL, js: '', at, open: { fits: to => parts.every(p => this.fits(p, to)), to: make } };
  }

  protected control(e: E<'cond' | 'switchx' | 'throwx' | 'lambda' | 'is'>): Val {
    const { at } = e;
    switch (e.k) {
      case 'is': return this.logic(e);
      case 'cond': {
        const c = this.condition(e.c); this.flow = c.t; const a = this.value(e.a), after = this.flow; this.flow = c.f; const b = this.value(e.b); this.flow = merge(after, this.flow);
        const pick = c.c === undefined ? undefined : c.c ? a : b, r = this.choice([a, b], at, ([x, y]) => `(${c.js}?${x}:${y})`);
        if (pick?.c !== undefined && a.c !== undefined && b.c !== undefined && r.k === 'val' && r.t.k !== 'error') return { ...this.to(pick, r.t), at };
        return r;
      }
      case 'throwx': { const js = this.thrown(e.e); this.flow = DEAD; return { k: 'open', t: NULL, js: '', at, open: { fits: () => true, to: t => this.val(t, `${this.out.rt('thrower')}(${js})`, at, { fresh: true }) } }; }
      case 'switchx': return this.switchExpr(e);
      case 'lambda': return { k: 'open', t: NULL, js: '', at, e, open: { fits: t => this.fitsLambda(e, t), to: t => this.lambdaTo(e, t) } };
    }
  }
  private switchExpr(e: E<'switchx'>): Val {
    const v = this.operand(e.e), { at } = e, x = v.pure ? v : { ...v, js: this.temp(), pure: true, place: undefined }, tests: string[] = [], vals: Val[] = []; let next = this.flow, after: Flow = DEAD, done = false;
    for (const a of e.arms) {
      if (done) { this.err('CS8510', 'This is never reached: an earlier line already takes everything', a.at); break; }
      this.fn.scopes.push(new Map()); this.flow = next;
      const m = this.match(a.p, x); let js = m.js; next = m.f; this.flow = m.t;
      if (a.when) { const w = this.condition(a.when); js = js === 'true' ? w.js : `(${js}&&${w.js})`; this.flow = w.t; next = merge(m.f, w.f); } else done = m.c === true;
      vals.push(this.value(a.value)); tests.push(js); after = merge(after, this.flow); this.fn.scopes.pop();
    }
    this.flow = after;
    if (!vals.length) return this.err('CS0000', 'This switch has no values to choose from', at);
    if (v.t.k === 'error') return this.bad(at);
    return this.choice(vals, at, js => { let out = done ? '' : `${this.out.rt('noMatch')}(${this.textOf(x)})`; for (let i = js.length - 1; i >= 0; i--) out = done && i === js.length - 1 ? tests[i] === 'true' ? js[i] : `(${tests[i]},${js[i]})` : `(${tests[i]}?${js[i]}:${out})`; return v.pure ? out : `(${x.js}=${v.js},${out})`; });
  }
  private thrown(e: A.Expr): string {
    const v = this.operand(e); if (v.t.k === 'error') return 'null';
    if (v.t.k !== 'null' && !this.R.isException(v.t)) return this.err('CS0155', `Only exceptions can be thrown, like new Exception("…"), and this is ${show(v.t)}`, e.at).js;
    return v.js;
  }

  // --- lambdas ----------------------------------------------------------------------------------

  private lambdaTo(e: E<'lambda'>, to: Type): Val | null {
    const s = this.sig(to), { at } = e; if (!s) return null;
    if (s.params.length !== e.params.length) return this.err('CS1593', this.wrongInputs(e.params.length, s.params.length), at);
    for (const [i, p] of e.params.entries()) if (p.type) { const t = this.resolve(p.type); if (t.k !== 'error' && !same(t, s.params[i].type)) return this.err('CS1678', `'${p.name}' has to be ${show(s.params[i].type)} here, not ${show(t)}`, p.at); }
    return this.val(to, this.lambda(e, s.params, s.ret).js, at);
  }
  protected lambda(e: E<'lambda'>, params: Param[], ret: Type | null): LambdaInfo {
    const { fn: outer, flow, pending, line, hoisted } = this, fn = this.fn = new Fn(outer, 'lambda', outer.isStatic, ret, outer.scan), { body } = e, out: LambdaInfo = { js: '', vals: fn.vals, stmt: true, falls: false, ok: true };
    this.pending = []; this.hoisted = false; if (this.flow.dead) this.flow = CLEAR;
    const ps = this.params(params.map((p, i) => ({ ...p, name: e.params[i].name, at: e.params[i].at }))), head = `(${ps.names.join(',')})=>`, more = () => ps.pre || fn.temps.length || fn.loops || this.pending.length;
    this.line = body.at.line; const mk = body.at.line !== line ? mark(body.at.line) : '';
    if (body.k === 'block') {
      const js = this.list(body.stmts); out.falls = !this.flow.dead;
      if (out.falls && ret && ret.k !== 'void' && ret.k !== 'error') this.err('CS1643', `This lambda has to give back ${show(ret)}, but it can end without a return`, e.at);
      out.js = head + this.frame(ps.pre, js);
    } else if (ret?.k === 'void') { const js = this.effect(body); out.js = head + this.frame(ps.pre, `${this.vars()}${mk}${js};`); }
    else {
      const v = this.value(body); out.stmt = ['call', 'assign', 'inc', 'new', 'throwx'].includes(body.k);
      if (!ret) { if (v.t.k !== 'void' || v.k !== 'val') fn.vals.push(v); }
      else { const js = this.keep(this.to(v, ret)); out.js = head + (more() ? this.frame(ps.pre, `${this.vars()}${mk}return (${js});`) : `${mk}(${js})`); }
    }
    Object.assign(this, { fn: outer, flow, pending, line, hoisted }); return out;
  }

  /** Makes the parameters known, and gives their JavaScript names. */
  params(ps: Param[]): { names: string[]; pre: string } {
    const names: string[] = []; let pre = '';
    for (const p of ps) {
      let n = variable(p.name); if (names.includes(n)) { if (p.name !== '_') this.err('CS0100', `There are two parameters called '${p.name}'`, p.at!); n = '$p' + names.length; } // (_, _) => …
      const box = p.mode === 'ref' || p.mode === 'out';
      if (p.name !== '_' || ps.length === 1) { const l = this.declare(p.name, p.type, p.at ?? { line: 0, col: 0, start: 0, end: 0 }, { js: n, ref: box || this.fn.scan.refs.has(p.name), isOut: p.mode === 'out', fixed: p.mode === 'in' ? 'in' : undefined }); if (l.isOut) this.unset(l); if (l.ref && !box) pre += `${n}={v:${n}};`; }
      names.push(n);
    }
    return { names, pre };
  }
  /** A function's braces, with the helper variables it needs. */
  private frame(pre: string, js: string): string {
    const { temps, loops } = this.fn, lets = [...temps, ...loops ? ['$n=0'] : []];
    return `{${pre}${lets.length ? `let ${lets.join(',')};` : ''}${js}}`;
  }
  private vars(): string { const l = this.pending; this.pending = []; return l.length ? `let ${l.join(',')};` : ''; }

  /** The inside of a method, constructor, property or local function. */
  func(b: Body): { names: string; js: string; item: Type | null; plain: boolean } {
    const outer = { fn: this.fn, flow: this.flow, pending: this.pending, line: this.line, hoisted: this.hoisted, mtps: this.mtps }, s = b.parent ? b.parent.scan : scan(b.body), own = scan(b.body);
    const fn = this.fn = new Fn(b.parent ?? null, b.kind, b.isStatic, b.ret, s); if (!b.parent && s.localFns && !b.isStatic) fn.self = '$this';
    this.pending = []; this.hoisted = false; this.flow = CLEAR; this.line = b.body.at.line; if (b.tps?.length) this.mtps = [...this.mtps, ...b.tps];
    let kind: { item: Type; plain: boolean } | null = null;
    if (own.yields) {
      kind = this.itemsOf(b.ret); if (!kind) this.err('CS1624', `'yield' only works in methods that return IEnumerator or IEnumerable, and ${b.what} returns ${show(b.ret)}`, b.at);
      fn.item = kind?.item ?? ERROR; if (b.params.some(p => p.mode === 'ref' || p.mode === 'out')) this.err('CS1623', "Methods with 'yield' can't have ref or out parameters", b.at);
    }
    const ps = this.params(b.params), mk = mark(b.body.at.line); let js = fn.self === '$this' && !b.parent ? 'const $this=this;' : '', body = b.before?.() ?? '';
    if (b.body.k === 'block') {
      body += this.list(b.body.stmts);
      if (!this.flow.dead && !own.yields && b.ret.k !== 'void' && b.ret.k !== 'error') this.err('CS0161', `${b.what} has to give back ${show(b.ret)}, but it can end without a 'return'. Add one at the end`, b.at);
      if (!this.flow.dead) this.outs(b.at);
    } else if (b.ret.k === 'void') { const x = this.effect(b.body); body += this.vars() + mk + x + ';'; if (!this.flow.dead) this.outs(b.at); }
    else { const v = this.value(b.body), x = v.t.k === 'void' && v.k === 'val' ? this.err('CS0029', 'This method returns nothing (void), so there is no value to give back', v.at) : this.to(v, b.ret); body += `${this.vars()}${mk}return (${this.giveBack(x)});`; }
    js += this.frame(ps.pre, body + (b.after ?? '')).slice(1); Object.assign(this, outer);
    return { names: ps.names.join(','), js: '{' + js, item: kind?.item ?? null, plain: !!kind?.plain };
  }
  /** For IEnumerable<int>: int, and whether it can be walked more than once. */
  private itemsOf(t: Type): { item: Type; plain: boolean } | null {
    if (t.k !== 'named') return null; const { core } = this.R, d = t.def;
    return d === core.enumerable ? { item: t.args[0], plain: true } : d === core.enumerator ? { item: t.args[0], plain: false } : d === core.enumerablePlain ? { item: core.object, plain: true } : d === core.enumeratorPlain ? { item: core.object, plain: false } : null;
  }
  /** Out parameters need a value before the method ends. */
  private outs(at: A.At) { for (let f: Fn | null = this.fn; f; f = null) for (const l of f.scopes[0].values()) if (l.isOut && this.flow.un.has(l)) this.err('CS0177', `'${l.name}' is an out parameter, so it needs a value before the method ends`, at); }
  /** A struct in a variable that is about to disappear doesn't have to be copied. */
  private giveBack(v: Val): string { const l = v.place?.local; return l && l.fn === this.fn && !l.ref && !this.fn.scan.captured.has(l.name) && isStruct(v.t) ? v.js : this.keep(v); }

  // --- statements ----------------------------------------------------------------------------------

  list(stmts: A.Stmt[]): string {
    for (const s of stmts) if (s.k === 'localfn') this.announce(s.fn); // they can be used before the line they are on
    let js = '', told = false;
    for (let i = 0; i < stmts.length; i++) {
      const s = stmts[i];
      if (this.flow.dead && !told && s.k !== 'localfn' && s.k !== 'empty') { told = true; this.warn('CS0162', 'This code is never reached', s.at); }
      if (s.k === 'using' && s.decl && !s.body) return js + mark(s.at.line) + this.using(s, () => this.list(stmts.slice(i + 1)));
      js += this.stmt(s);
    }
    return js;
  }
  stmt(s: A.Stmt): string {
    const { line, pending, hoisted } = this; this.line = s.at.line; if (!hoisted) this.pending = [];
    let js = this.statement(s, hoisted);
    if (!hoisted) { js = this.vars() + js; this.pending = pending; }
    this.line = line; return mark(s.at.line) + js;
  }
  /** Runs `f` in a block of its own: variables made in it are gone afterwards. */
  private scoped(f: () => string): string {
    const { pending, hoisted } = this; this.pending = []; this.hoisted = false; this.fn.scopes.push(new Map());
    const js = f(), lets = this.vars(); this.fn.scopes.pop(); this.pending = pending; this.hoisted = hoisted;
    return lets ? `{${lets}${js}}` : js;
  }
  /** A statement that belongs to another one, always in braces. */
  private inner(s: A.Stmt, first = ''): string {
    const { pending, hoisted } = this; this.pending = []; this.hoisted = false; this.fn.scopes.push(new Map());
    if (s.k === 'local' || s.k === 'localfn') this.err('CS1023', 'A variable made here would be gone right away. Put it in { } with the code that uses it', s.at);
    const js = s.k === 'block' ? this.list(s.stmts) : this.stmt(s); this.fn.scopes.pop(); this.pending = pending; this.hoisted = hoisted;
    return `{${first}${js}}`;
  }
  private loop(body: () => string): { js: string; exit: Exit } {
    const exit: Exit = { loop: true, breaks: DEAD, continues: DEAD }; this.fn.loops = true; this.fn.exits.push(exit); const js = body(); this.fn.exits.pop(); return { js, exit };
  }
  private guard() { return `if(++$n>1023)$n=${this.out.rt('tick')}();`; }
  private empty(s: A.Stmt, what: string) { if (s.k === 'empty') this.warn('CS0642', `This ';' ends the '${what}' right here, so the code after it isn't part of it. Is it one too many?`, s.at); }

  private statement(s: A.Stmt, direct: boolean): string {
    const { at } = s;
    switch (s.k) {
      case 'empty': return '';
      case 'block': return this.inner(s);
      case 'expr': return this.effect(s.e) + ';';
      case 'local': return this.locals(s, direct);
      case 'localfn': return this.localFn(s.fn);
      case 'if': {
        const c = this.condition(s.c); this.flow = c.t; this.empty(s.then, 'if'); const a = this.inner(s.then), after = this.flow; this.flow = c.f;
        const b = s.else ? 'else' + this.inner(s.else) : ''; this.flow = merge(after, this.flow); return `if(${c.js})${a}${b}`;
      }
      case 'while': return this.scoped(() => { const c = this.condition(s.c); this.flow = c.t; this.empty(s.body, 'while'); const b = this.loop(() => this.inner(s.body, this.guard())); this.flow = merge(c.f, b.exit.breaks); return `while(${c.js})${b.js}`; });
      case 'do': return this.scoped(() => { const b = this.loop(() => this.inner(s.body, this.guard())); this.flow = merge(this.flow, b.exit.continues); const c = this.condition(s.c); this.flow = merge(c.f, b.exit.breaks); return `do${b.js}while(${c.js});`; });
      case 'for': return this.scoped(() => this.forLoop(s));
      case 'foreach': return this.scoped(() => this.each(s));
      case 'switch': return this.scoped(() => this.switch(s));
      case 'break': case 'continue': {
        const x = [...this.fn.exits].reverse().find(x => x.loop || s.k === 'break'); if (!x) { this.err('CS0139', `'${s.k}' only works inside a loop${s.k === 'break' ? ' or a switch' : ''}`, at); return ''; }
        if (s.k === 'break') x.breaks = merge(x.breaks, this.flow); else x.continues = merge(x.continues, this.flow);
        this.flow = DEAD; return s.k + ';';
      }
      case 'return': return this.giveReturn(s);
      case 'throw': {
        if (!s.e) { if (!this.fn.catching) this.err('CS0156', "'throw;' only works inside a catch. To throw something new, write throw new Exception(\"…\");", at); this.flow = DEAD; return 'throw $e;'; }
        const js = this.thrown(s.e); this.flow = DEAD; return `throw (${js});`;
      }
      case 'try': return this.tries(s);
      case 'using': return this.using(s, () => this.inner(s.body!));
      case 'yield': {
        const { fn } = this;
        if (!fn.item) { this.err('CS1621', "'yield' doesn't work inside a lambda", at); return ''; }
        if (fn.guarded) this.err('CS1626', "'yield' can't be inside a try that has a catch, or inside a catch", at);
        if (!s.e) { this.flow = DEAD; return 'return;'; }
        return `yield (${this.keep(this.to(this.value(s.e), fn.item))});`;
      }
    }
  }

  /** An expression used only for what it does. */
  private effect(e: A.Expr): string {
    if (e.k === 'assign') return this.assign(e, false).js;
    if (e.k === 'inc') return this.inc(e, false).js;
    const v = this.expr(e); if (v.k === 'val' && v.t.k === 'error' || v.k === 'type' && v.t.k === 'error') return 'null';
    if (e.k === 'throwx') return v.open!.to(this.C.object)!.js;
    if (v.k === 'val' && (e.k === 'call' || e.k === 'new')) return v.js;
    if (v.k === 'group') return this.err('CS0201', `'${v.group!.name}' is a method. To run it, add brackets: ${v.group!.name}()`, e.at).js;
    return this.err('CS0201', e.k === 'bin' && e.op === '==' ? 'This compares, but nothing is done with the answer. To give a variable a value, write a single =' : 'Nothing is done with this value. A line has to do something: give a variable a value, or call a method', e.at).js;
  }

  private locals(s: S<'local'>, direct: boolean): string {
    const type = s.type && this.resolve(s.type), out: string[] = [];
    for (const d of s.decls) {
      let t: Type = type ?? ERROR, init: Val | null = null;
      if (type) { if (d.init) { const v = this.value(d.init); if (t.k !== 'error') init = this.to(v, t); } }
      else if (!d.init) this.err('CS0818', `'var' takes the type from the starting value, so '${d.name}' needs one. Write one, or use the type instead of var`, d.at);
      else if (d.init.k === 'arrinit') this.err('CS0820', "'var' can't tell which type this is. Write new[] { … }", d.at);
      else {
        const v = this.value(d.init);
        if (v.k === 'val' && v.t.k !== 'null' && v.t.k !== 'void') { t = v.t; init = v.t.k === 'error' ? null : v; }
        else this.err('CS0815', v.k === 'val' && v.t.k === 'null' ? `null doesn't say which type '${d.name}' should have. Write the type instead of var` : v.k === 'val' ? "This method returns nothing (void), so there is no value for the variable" : `'var' can't tell which type '${d.name}' should have. Write the type instead of var`, d.at);
      }
      if (s.isConst) {
        if (!d.init) this.err('CS0145', `The constant '${d.name}' needs a value`, d.at);
        else if (init && init.t.k !== 'error' && init.c === undefined && init.t.k !== 'null' && !(init.js === 'null')) this.err('CS0133', `A const needs a value that is known before the game runs. Remove 'const' to allow this`, d.init.at);
        this.declare(d.name, t, d.at, { fixed: 'const', c: init?.c ?? (primOf(t) === 'string' ? null : 0) }, false); continue;
      }
      const l = this.declare(d.name, t, d.at, {}, direct), js = init ? this.keep(init) : isStruct(t) ? this.zero(t) : '';
      if (!d.init) this.unset(l);
      if (!direct) out.push(l.ref ? `${l.js}={v:${js || this.zero(t)}}` : js ? `${l.js}=${js}` : l.js); else if (js) out.push(`${l.ref ? l.js + '.v' : l.js}=${js}`);
    }
    return out.length ? (direct ? '' : 'let ') + out.join(',') + ';' : '';
  }

  private forLoop(s: S<'for'>): string {
    // In C# every round shares the loop's variables, which only shows when a lambda keeps them.
    let head = '', first = '';
    for (const i of s.init) { if (i.k === 'local') first += this.locals(i, false).slice(0, -1); else if (i.k === 'expr') first += (first ? ',' : '') + this.effect(i.e); }
    const shared = s.init.some(i => i.k === 'local' && i.decls.some(d => this.fn.scan.captured.has(d.name))); if (shared) { head = first + ';'; first = ''; }
    const c: Cond = s.c ? this.condition(s.c) : { js: '', t: this.flow, f: DEAD, c: true }; this.flow = c.t; this.empty(s.body, 'for');
    const b = this.loop(() => this.inner(s.body, this.guard())); this.flow = merge(this.flow, b.exit.continues); if (this.flow.dead) this.flow = CLEAR;
    const step = s.step.map(x => this.effect(x)).join(','); this.flow = merge(c.f, b.exit.breaks);
    const js = `for(${first};${c.js};${step})${b.js}`; return shared ? `{${head}${js}}` : js;
  }

  private each(s: S<'foreach'>): string {
    const e = this.operand(s.e), start = this.flow, raw = (t: Type, js: string) => this.val(t, js, s.e.at, { fresh: false, pure: true });
    let item: Type = ERROR, head = '', get = '';
    if (e.t.k !== 'error') {
      const t = e.t, seen = this.R.as(t, this.R.core.enumerable), own = (this.find(t, 'GetEnumerator') as Found<Method>[]).find(f => f.m.k === 'method' && !f.m.params.length);
      if (t.k === 'array') { item = t.elem; head = `for(let $a=${e.js}${t.rank > 1 ? '.a' : ''},$k=0;$k<$a.length;$k++)`; get = '$a[$k]'; }
      else if (primOf(t) === 'string') { item = this.C.char; head = `for(let $a=${e.js},$k=0;$k<$a.length;$k++)`; get = '$a.charCodeAt($k)'; }
      else if (isSystem(t, 'List')) { item = t.args[0]; head = `for(let $a=${e.js},$w=$a._v,$k=0;$k<${this.out.rt('len')}($a,$w);$k++)`; get = '$a._a[$k]'; }
      else if (seen) { item = seen.args[0]; head = `for(const $v of ${this.out.rt('iter')}(${e.js}))`; get = '$v'; }
      else if (own && this.find(own.m.ret, 'Current').length) { const c = this.find(sub(own.m.ret, own.map), 'Current')[0] as Found<Prop>; item = sub(c.m.type, c.map); head = `for(const $v of ${this.out.rt('iter')}(${e.js}))`; get = '$v'; }
      else if (this.R.as(t, this.R.core.enumerablePlain)) { item = this.C.object; head = `for(const $v of ${this.out.rt('iterBoxed')}(${e.js}))`; get = '$v'; }
      else this.err('CS1579', `foreach needs something with items in it, like a list or an array, and this is ${show(t)}`, s.e.at);
    }
    const type = s.type && this.resolve(s.type); let first = '';
    if (s.names.length > 1) {
      const p = item.k === 'error' ? null : this.parts(raw(item, '$v'), s.names.length, s.at), sets: string[] = [];
      s.names.forEach((n, i) => { const v = p?.vals[i]; if (n === '_') return; const l = this.declare(n, v?.t ?? ERROR, s.at, { fixed: 'foreach' }); if (v) sets.push(`${l.js}=${l.ref ? `{v:${this.keep(v)}}` : this.keep(v)}`); });
      first = `${get === '$v' ? '' : `const $v=${get};`}${p?.pre ? p.pre + ';' : ''}${sets.length ? `const ${sets.join(',')};` : ''}`;
    } else {
      const v = item.k === 'error' ? null : type && type.k !== 'error' ? this.explicit(raw(item, get), type) : raw(item, get); if (item.k !== 'error' && !v) this.err('CS0030', `The items are ${show(item)}, which can't be turned into ${show(type!)}`, s.type!.at);
      const l = this.declare(s.names[0], type ?? item, s.at, { fixed: 'foreach' }); if (v) first = `const ${l.js}=${l.ref ? `{v:${this.keep(v)}}` : this.keep(v)};`;
    }
    this.flow = start; const b = this.loop(() => this.inner(s.body, first + this.guard())); this.flow = merge(start, b.exit.breaks);
    return head + b.js;
  }

  private switch(s: S<'switch'>): string {
    const v = this.operand(s.e), inner = v.t.k === 'nullable' ? v.t.elem : v.t, easy = (isEnum(inner) || !!primOf(inner) && primOf(inner) !== 'object') && s.sections.every(x => x.labels.every(l => !l.p || !l.when && this.fixed(l.p)));
    const x = v.pure || easy ? v : { ...v, js: this.temp(), pure: true, place: undefined }, start = this.flow, exit: Exit = { loop: false, breaks: DEAD, continues: DEAD }, seen = new Set<unknown>(); let next = start, hasDefault = false, js = '';
    this.fn.exits.push(exit);
    for (const c of s.sections) {
      this.fn.scopes.push(new Map()); let enter: Flow = DEAD; js += mark(c.at.line);
      for (const l of c.labels) {
        this.flow = next;
        if (!l.p) { if (hasDefault) this.err('CS0152', "There are two 'default' cases", c.at); hasDefault = true; enter = merge(enter, start); js += 'default:'; continue; }
        const known = !l.when && this.fixed(l.p);
        if (known) {
          const k = this.value(known), m: Match = this.matchConst(k, x, { js: 'false', t: next, f: next, v: x }), value = v.t.k === 'error' || k.t.k === 'error' ? undefined : k.t.k === 'null' ? null : k.c;
          if (value !== undefined) { if (seen.has(value)) this.err('CS0152', `There is already a case for ${known.k === 'member' ? this.show(known) : literal(value)}`, l.p.at); seen.add(value); }
          js += easy ? `case ${k.t.k === 'null' ? 'null' : (this.implicit(k, inner) ?? k).js}:` : `case ${m.js}:`; enter = merge(enter, m.t); continue;
        }
        const m = this.match(l.p, x); let test = m.js; this.flow = m.t; next = m.f;
        if (l.when) { const w = this.condition(l.when); test = test === 'true' ? w.js : `(${test}&&${w.js})`; this.flow = w.t; next = merge(m.f, w.f); }
        js += `case ${test}:`; enter = merge(enter, this.flow);
      }
      this.flow = enter.dead ? start : enter; this.hoisted = true; js += this.list(c.body); this.hoisted = false; this.fn.scopes.pop();
      if (!this.flow.dead) this.err('CS0163', "This case has to end with 'break;' (or return, continue, throw), so that it doesn't run into the next one", c.at);
    }
    this.fn.exits.pop(); this.flow = merge(exit.breaks, hasDefault ? DEAD : next);
    return easy ? `switch(${v.js}){${js}}` : `${v.pure ? '' : `${x.js}=${v.js};`}switch(true){${js}}`;
  }
  private show(e: E<'member'>): string { return (e.obj.k === 'name' ? e.obj.name + '.' : e.obj.k === 'member' ? this.show(e.obj) + '.' : '') + e.name; }

  private giveReturn(s: S<'return'>): string {
    const { fn } = this, { at } = s, done = (js: string) => { this.outs(at); this.flow = DEAD; return js; };
    if (fn.item) { this.err('CS1622', "In a method with 'yield', write 'yield return …' to give an item, or 'yield break;' to stop", at); return done('return;'); }
    if (!s.e) {
      if (fn.ret && fn.ret.k !== 'void' && fn.ret.k !== 'error') this.err('CS0126', `This has to give back a value: return with ${show(fn.ret)} after it`, at);
      return done(fn.kind === 'ctor' ? 'return this;' : 'return;');
    }
    const v = this.value(s.e);
    if (!fn.ret) { fn.vals.push(v); return done(''); }
    if (fn.ret.k === 'void') { if (v.k !== 'val' || v.t.k !== 'error') this.err('CS0127', fn.kind === 'ctor' ? "A constructor can't return a value" : `This ${fn.kind === 'lambda' ? 'lambda' : 'method'} is 'void', so it can't return a value. Change 'void' to the type of the value, or remove the value`, at); return done('return;'); }
    return done(`return (${this.giveBack(this.to(v, fn.ret))});`);
  }

  private tries(s: S<'try'>): string {
    const start = this.flow, { fn } = this; if (s.catches.length) fn.guarded++;
    let js = 'try' + this.inner(s.body), end = this.flow; if (s.catches.length) {
      let chain = '', all = false; const before: Type[] = []; fn.catching++;
      for (const c of s.catches) {
        const t = c.type ? this.resolve(c.type) : this.C.exception, open = !c.when && same(t, this.C.exception); let test = same(t, this.C.exception) ? '' : `$e instanceof ${this.cls(t)}`; this.flow = start;
        if (t.k !== 'error' && !this.R.isException(t)) this.err('CS0155', `Only exceptions can be caught, and ${show(t)} isn't one`, c.type!.at);
        else if (before.some(b => this.R.inherits(t, b))) this.err('CS0160', `The catch above already catches every ${show(t)}. Put this one first`, c.type?.at ?? c.at);
        if (!c.when) before.push(t);
        this.fn.scopes.push(new Map()); let first = '';
        if (c.name) { const l = this.declare(c.name, t, c.at, {}, !!c.when), set = `${l.ref ? l.js + '.v' : l.js}=$e`; if (c.when) test = `${test ? test + '&&' : ''}(${set},true)`; else first = `let ${l.js}=${l.ref ? '{v:$e}' : '$e'};`; }
        if (c.when) { const w = this.condition(c.when); this.flow = w.t; test = `${test ? test + '&&' : ''}${w.js}`; }
        const body = this.inner(c.body, first); this.fn.scopes.pop(); end = merge(end, this.flow);
        chain += mark(c.at.line) + (test ? `${chain ? 'else ' : ''}if(${test})${body}` : chain ? 'else' + body : body); if (open) { all = true; }
      }
      fn.catching--; fn.guarded--; js += `catch($e){$e=${this.out.rt('ex')}($e);${chain}${all ? '' : 'else throw $e;'}}`;
    }
    if (s.fin) { this.flow = start; js += 'finally' + this.inner(s.fin); const f = this.flow; this.flow = f.dead || end.dead ? DEAD : { dead: false, un: new Set([...end.un].filter(l => f.un.has(l))) }; } else this.flow = end;
    return js;
  }

  private using(s: S<'using'>, rest: () => string): string {
    return this.scoped(() => {
      let head = ''; const names: string[] = [];
      const check = (t: Type, at: A.At) => { if (t.k !== 'error' && !this.R.inherits(t, this.C.disposable) && !this.find(t, 'Dispose').length) this.err('CS1674', `'using' cleans something up with Dispose() at the end, but ${show(t)} has no Dispose()`, at); };
      if (s.decl?.k === 'local') { head = this.locals(s.decl, false); for (const d of s.decl.decls) { const l = this.fn.find(d.name); if (l) { l.fixed = 'using'; names.push(l.js); check(l.t, d.at); } } }
      else if (s.e) { const v = this.operand(s.e), n = this.temp(); head = `${n}=${v.js};`; names.push(n); check(v.t, s.e.at); }
      const js = `${head}try{${rest()}}finally{${names.reverse().map(n => `if(${n}!=null)${n}.Dispose();`).join('')}}`; return s.decl ? `{${js}}` : js;
    });
  }

  // --- methods inside methods ---------------------------------------------------------------------------

  private announce(d: A.MethodDecl) {
    const tps: TypeParam[] = d.tparams.map(p => ({ name: p.name, constraints: [], isClass: false })), before = this.mtps; this.mtps = [...before, ...tps];
    d.tparams.forEach((p, i) => p.constraints.forEach(c => { const t = this.resolve(c); if (t.k !== 'error') { tps[i].constraints.push(t); if (t.k === 'named' && t.def.kind === 'class') tps[i].isClass = true; } }));
    const params: Param[] = d.params.map(p => ({ name: p.name, type: this.resolve(p.type), mode: p.mode === 'this' ? undefined : p.mode, def: p.def, at: p.at })), ret = this.resolve(d.ret, true); this.mtps = before;
    const m: Method = { k: 'method', name: d.name, js: variable(d.name), owner: this.def, isStatic: true, access: 'public', virtual: false, abstract: false, override: false, sealed: false, attrs: [], tps, params, ret, isExtension: false, erased: false, decl: d };
    this.declare(d.name, VOID, d.at, { method: m });
  }
  private localFn(d: A.MethodDecl): string {
    const l = this.fn.find(d.name), m = l?.method; if (!m || !l) return '';
    if (!d.body) { this.err('CS8112', `'${d.name}' needs a body: { … }`, d.at); return ''; }
    const flow = this.flow, f = this.func({ kind: 'local', isStatic: this.fn.isStatic, ret: m.ret, params: m.params, tps: m.tps, body: d.body, at: d.at, what: `'${d.name}'`, parent: this.fn }); this.flow = flow;
    const all = [...m.tps.map(p => '$$' + p.name), ...f.names ? [f.names] : []].join(',');
    return f.item ? `function* ${l.js}$y(${all})${f.js}function ${l.js}(${all}){return ${this.out.rt(f.plain ? 'seq' : 'enu')}(null,${l.js}$y,[${all}]);}` : `function ${l.js}(${all})${f.js}`;
  }
}
