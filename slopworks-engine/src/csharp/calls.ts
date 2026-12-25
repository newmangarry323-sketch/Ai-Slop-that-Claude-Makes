// Finding members, choosing between methods with the same name, and calling them.
import type * as A from './ast';
import { Convert, type Found, type Group, type Val, keyOf, modeOf } from './convert';
import { distance } from './declare';
import { type Local, without } from './scope';
import { ENGINE_NS } from './declare';
import {
  type Access, type Member, type Method, type Named, type Param, type Type, type TypeDef, type TypeParam,
  ERROR, VOID, argMap, isInt, isInterface, isRef, isStruct, isValue, mentionsParam, needsBox, primOf, same, show, showMethod, sub,
} from './types';

export interface ArgV { name?: string; mode?: 'ref' | 'out' | 'in'; v: Val; a?: A.Arg; at: A.At }
export interface Sig { params: Param[]; ret: Type }
/** A method that accepts the arguments. */
interface Cand { f: Found<Method>; /** Which arguments go to each parameter. */ slots: (number | number[] | null)[]; expanded: boolean; map: Map<TypeParam, Type> | null; types: Type[] }
interface Miss { why: 'few' | 'many' | 'name' | 'arg' | 'infer' | 'mode' | 'bound'; i: number; f: Found<Method>; map: Map<TypeParam, Type> | null; type?: Type; expanded: boolean }
const isMiss = (c: Cand | Miss): c is Miss => 'why' in c;
export interface LambdaInfo { js: string; vals: Val[]; /** Its code can be run just for what it does. */ stmt: boolean; /** The end can be reached without a return. */ falls: boolean; ok: boolean }

export abstract class Calls extends Convert {
  private readonly cache = new Map<string, Found[]>();

  abstract expr(e: A.Expr): Val;
  /** Translates a lambda. With `ret` null, finds out what it returns. */
  protected abstract lambda(e: Extract<A.Expr, { k: 'lambda' }>, params: Param[], ret: Type | null): LambdaInfo;
  protected abstract declareOut(a: ArgV, t: Type): Local;
  protected abstract defaultValue(p: Param, t: Type, owner: Method): string;

  // --- looking things up ----------------------------------------------------------

  /** Everything called `name` in `t` and what it inherits from, nearest first. */
  find(t: Type, name: string): Found[] {
    const key = t.k === 'param' ? '' : keyOf(t) + '.' + name;
    if (key) { const known = this.cache.get(key); if (known) return known; }
    const out: Found[] = [], seen = new Map<string, Found>(); let depth = 0;
    for (const a of this.everyBase(t)) {
      depth++;
      if (a.k !== 'named') continue;
      const ms = a.def.members.get(name); if (!ms) continue;
      const map = argMap(a);
      for (const m of ms) {
        if (m.k !== 'method') { if (!out.length) out.push({ m, map, owner: a, depth }); continue; }
        if (out.length && out[0].m.k !== 'method') continue;
        const sig = m.params.map(p => (modeOf(p) ? '&' : '') + keyOf(sub(p.type, map))).join() + '`' + m.tps.length, near = seen.get(sig);
        if (near) { if ((near.m as Method).override) near.depth = depth; continue; }
        const f = { m, map, owner: a, depth }; seen.set(sig, f); out.push(f);
      }
    }
    if (key) this.cache.set(key, out);
    return out;
  }
  *everyBase(t: Type): Generator<Type> { yield* this.R.ancestors(t); if (isInterface(t)) yield this.C.object; }
  canSee(m: { access: Access; owner: TypeDef }): boolean {
    if (m.access === 'public' || m.access === 'internal' || m.owner.ext) return true;
    for (let d: TypeDef | null = this.def; d; d = d.outer) {
      if (d === m.owner) return true;
      if (m.access === 'protected') for (let b: Type | null = d.self; b?.k === 'named'; b = this.R.baseOf(b)) if (b.def === m.owner) return true;
    }
    for (let o = m.owner.outer; o; o = o.outer) if (o === this.def) return false;
    return false;
  }
  extensions(name: string): Found<Method>[] {
    const near = (d: TypeDef) => !d.ns || this.file.usings.includes(d.ns) || this.def.ns === d.ns || this.def.ns.startsWith(d.ns + '.') || d.ns === ENGINE_NS && this.def.ns.startsWith(ENGINE_NS);
    return this.table.extensionsNamed(name).filter(m => near(m.owner)).map(m => ({ m, map: null, owner: m.owner.self, depth: 0 }));
  }
  sig(t: Type): Sig | null {
    if (t.k !== 'named' || !t.def.delegate) return null;
    const map = argMap(t), d = t.def.delegate;
    return map ? { params: d.params.map(p => ({ ...p, type: sub(p.type, map) })), ret: sub(d.ret, map) } : d;
  }

  // --- choosing a method -------------------------------------------------------------

  private candidate(f: Found<Method>, args: ArgV[], targs: Type[] | undefined, expanded: boolean): Cand | Miss {
    const ps = f.m.params, last = ps.length - 1, slots: (number | number[] | null)[] = ps.map(() => null), at: number[] = []; let pos = 0, map = f.map;
    const miss = (why: Miss['why'], i: number, type?: Type): Miss => ({ why, i, f, map, type, expanded });
    for (let i = 0; i < args.length; i++) {
      const name = args[i].name; let j: number;
      if (name) { j = ps.findIndex(p => p.name === name); if (j < 0 || slots[j] !== null) return miss('name', i); slots[j] = i; }
      else if (expanded && pos >= last) { j = last; const l = slots[j]; if (Array.isArray(l)) l.push(i); else slots[j] = [i]; }
      else if (pos > last) return miss('many', i);
      else { j = pos++; slots[j] = i; }
      at.push(j);
    }
    if (expanded && slots[last] === null) slots[last] = [];
    for (let j = 0; j <= last; j++) if (slots[j] === null && !ps[j].def) return miss('few', j);
    const raw = at.map(j => { const t = ps[j].type; return expanded && j === last && t.k === 'array' ? t.elem : t; });
    for (let i = 0; i < args.length; i++) { const p = ps[at[i]], m = modeOf(p), given = args[i].mode === 'in' ? undefined : args[i].mode; if (m !== given) return miss('mode', i); }
    if (f.m.tps.length) {
      const found = targs ?? this.infer(f, args, raw); if (!found) return miss('infer', 0);
      map = this.mapOf(f, found);
      for (let k = 0; k < f.m.tps.length; k++) for (const c of f.m.tps[k].constraints) if (found[k].k !== 'error' && !this.R.inherits(found[k], sub(c, map))) return { ...miss('bound', k, sub(c, map)) };
    }
    const types = raw.map(t => sub(t, map));
    for (let i = 0; i < args.length; i++) {
      const v = args[i].v;
      if (args[i].mode === 'ref' || args[i].mode === 'out' ? v.t.k !== 'error' && !same(v.t, types[i]) : !this.fits(v, types[i])) return miss('arg', i, types[i]);
    }
    return { f, slots, expanded, map, types };
  }
  private tryAll(ms: Found<Method>[], args: ArgV[], targs?: Type[]): { hits: Cand[]; misses: Miss[] } {
    const hits: Cand[] = [], misses: Miss[] = [];
    for (const f of ms) {
      const c = this.candidate(f, args, targs, false); if (!isMiss(c)) { hits.push(c); continue; }
      if (f.m.params[f.m.params.length - 1]?.mode === 'params') { const x = this.candidate(f, args, targs, true); if (isMiss(x)) misses.push(c.why === 'arg' || c.why === 'mode' ? c : x); else hits.push(x); } else misses.push(c);
    }
    return { hits, misses };
  }
  private best(hits: Cand[], args: ArgV[]): Cand {
    const near = Math.min(...hits.map(h => h.f.depth)), list = isInterface(hits[0].f.owner) ? hits : hits.filter(h => h.f.depth === near);
    return list.reduce((a, b) => this.better(b, a, args) < 0 ? b : a);
  }
  pick(ms: Found<Method>[], args: ArgV[], targs?: Type[]): Cand | null { const { hits } = this.tryAll(ms, args, targs); return hits.length ? this.best(hits, args) : null; }

  /** Below zero when `a` fits the arguments more closely than `b`. */
  private better(a: Cand, b: Cand, args: ArgV[]): number {
    let up = false, down = false;
    for (let i = 0; i < args.length; i++) { const r = this.closer(args[i].v, a.types[i], b.types[i]); if (r < 0) up = true; else if (r > 0) down = true; }
    if (up !== down) return up ? -1 : 1;
    if (up) return 0;
    const m = a.f.m, n = b.f.m, left = (c: Cand) => c.slots.filter(s => s === null).length, vague = (x: Method) => x.params.filter(p => mentionsParam(p.type)).length;
    return Math.sign(m.tps.length) - Math.sign(n.tps.length) || Number(a.expanded) - Number(b.expanded) || left(a) - left(b) || (a.expanded ? n.params.length - m.params.length : 0) || vague(m) - vague(n);
  }
  private closer(v: Val, p: Type, q: Type): number {
    if (same(p, q)) return 0;
    if (v.k === 'val') { if (same(v.t, p)) return -1; if (same(v.t, q)) return 1; }
    const f = this.sig(p), g = this.sig(q);
    if (f && g && v.k !== 'val') {
      if (f.params.length !== g.params.length) return 0;
      if (f.ret.k === 'void' || g.ret.k === 'void') return f.ret.k === g.ret.k ? 0 : f.ret.k === 'void' ? 1 : -1;
      if (v.e?.k === 'lambda') { const r = this.returnsOf(v.e, f.params), t = r && this.common(r.vals); if (t) { if (same(t, f.ret)) return same(t, g.ret) ? 0 : -1; if (same(t, g.ret)) return 1; } }
      return this.closerType(f.ret, g.ret);
    }
    return this.closerType(p, q);
  }
  private closerType(p: Type, q: Type): number {
    const there = this.typeFits(p, q), back = this.typeFits(q, p);
    if (there !== back) return there ? -1 : 1;
    if (isInt(p) && isInt(q)) return Number(primOf(p)![0] === 'u' || primOf(p) === 'byte') - Number(primOf(q)![0] === 'u' || primOf(q) === 'byte');
    return 0;
  }

  // --- working out type arguments --------------------------------------------------------

  private infer(f: Found<Method>, args: ArgV[], raw: Type[]): Type[] | null {
    const tps = f.m.tps, bounds = new Map<TypeParam, Val[]>(), fixed = new Map<TypeParam, Type>(f.map ?? []), open: number[] = [];
    const fix = () => { let any = false; for (const p of tps) { const b = bounds.get(p); if (fixed.has(p) || !b) continue; const t = this.common(b) ?? b[0].t; fixed.set(p, t); any = true; } return any; };
    args.forEach((a, i) => {
      if (a.v.k === 'val') { if (a.v.t.k !== 'null') this.unify(raw[i], a.v.t, tps, bounds); }
      else if (a.v.k === 'group' || a.v.e?.k === 'lambda') open.push(i);
    });
    fix();
    while (open.length) {
      const i = open.findIndex(j => { const s = this.sig(raw[j]); return !s || s.params.every(p => !mentionsParam(sub(p.type, fixed), tps)); }); if (i < 0) break;
      const j = open.splice(i, 1)[0], s = this.sig(raw[j]), v = args[j].v; if (!s || s.ret.k === 'void' || !mentionsParam(sub(s.ret, fixed), tps)) continue;
      const ps = s.params.map(p => ({ ...p, type: sub(p.type, fixed) }));
      if (v.e?.k === 'lambda') {
        if (v.e.params.length !== ps.length) return null;
        const r = this.returnsOf(v.e, ps); if (!r) continue;
        const vals = r.vals.filter(x => x.k === 'val' && x.t.k !== 'null'), t = vals.length ? this.common(vals) : null;
        if (t) this.unify(s.ret, t, tps, bounds); else if (!r.ok) this.unify(s.ret, ERROR, tps, bounds);
      } else { const c = this.pick(v.group!.ms, ps.map(p => ({ mode: modeOf(p), v: this.val(p.type, '$', v.at), at: v.at })), v.group!.targs); if (c && c.f.m.ret.k !== 'void') this.unify(s.ret, sub(c.f.m.ret, c.map), tps, bounds); }
      fix();
    }
    // Lambdas whose parameter types are written out: (int a) => …
    if (tps.some(p => !fixed.has(p))) { for (const [i, a] of args.entries()) if (a.v.e?.k === 'lambda') { const s = this.sig(raw[i]); a.v.e.params.forEach((p, k) => { if (p.type && s?.params[k]) this.unify(s.params[k].type, this.resolve(p.type), tps, bounds); }); } fix(); }
    const out = tps.map(p => fixed.get(p)); return out.every(t => t) ? out as Type[] : null;
  }
  /** Compares a parameter's type with what was given for it, and notes what each type parameter has to be. */
  private unify(p: Type, a: Type, tps: TypeParam[], bounds: Map<TypeParam, Val[]>) {
    if (a.k === 'null' || !mentionsParam(p, tps)) return;
    switch (p.k) {
      case 'param': { const l = bounds.get(p.p), v = this.val(a, '$', { line: 0, col: 0, start: 0, end: 0 }); if (l) l.push(v); else bounds.set(p.p, [v]); return; }
      case 'array': if (a.k === 'array') this.unify(p.elem, a.elem, tps, bounds); else if (a.k === 'error') this.unify(p.elem, a, tps, bounds); return;
      case 'nullable': this.unify(p.elem, a.k === 'nullable' ? a.elem : a, tps, bounds); return;
      case 'tuple': if (a.k === 'tuple') p.items.forEach((x, i) => a.items[i] && this.unify(x, a.items[i], tps, bounds)); return;
      case 'named': { if (a.k === 'error') { p.args.forEach(x => this.unify(x, a, tps, bounds)); return; } const seen = this.R.as(a, p.def); if (seen) p.args.forEach((x, i) => this.unify(x, seen.args[i], tps, bounds)); return; }
    }
  }

  // --- lambdas and method names as values ---------------------------------------------------

  private readonly tried = new Map<A.Expr, Map<string, LambdaInfo>>();
  /** Which lambda parameters are being tried out, so that results aren't mixed up. */
  protected around = '';
  /** What a lambda returns when its parameters have these types. */
  returnsOf(e: Extract<A.Expr, { k: 'lambda' }>, params: Param[]): LambdaInfo | null {
    if (e.params.length !== params.length) return null;
    const key = this.around + '|' + params.map(p => keyOf(p.type)).join(); let m = this.tried.get(e); if (!m) this.tried.set(e, m = new Map());
    let r = m.get(key);
    if (!r) {
      const before = this.around, probing = this.probing; this.around = key; this.probing = 0;
      this.dry++; const t = this.trial(() => this.lambda(e, params, null)); this.dry--; this.around = before; this.probing = probing;
      m.set(key, r = { ...t.r, js: '', ok: t.ok });
    }
    return r;
  }
  protected fitsLambda(e: Extract<A.Expr, { k: 'lambda' }>, to: Type): boolean {
    const s = this.sig(to); if (!s || s.params.length !== e.params.length) return false;
    if (e.params.some((p, i) => p.type && !same(this.resolve(p.type), s.params[i].type))) return false;
    const r = this.returnsOf(e, s.params); if (!r || !r.ok) return true;
    if (s.ret.k === 'void') return r.stmt || !r.vals.length;
    return r.vals.length ? !r.falls && r.vals.every(v => v.k === 'open' || this.fits(v, s.ret)) : !r.falls;
  }
  protected fitsGroup(g: Group, to: Type): boolean {
    const s = this.sig(to); if (!s) return false;
    const c = this.pick(this.allOf(g), this.groupArgs(g, s), g.targs); if (!c) return false;
    const r = sub(c.f.m.ret, c.map); return s.ret.k === 'void' || r.k === 'error' || same(r, s.ret) || isRef(r) && this.R.inherits(r, s.ret);
  }
  private allOf(g: Group) { return g.ms.length || !g.obj ? g.ms : this.extensions(g.name); }
  private groupArgs(g: Group, s: Sig): ArgV[] {
    const args: ArgV[] = s.params.map((p, i) => ({ mode: modeOf(p), v: this.val(p.type, 'a' + i, g.at, { pure: true }), at: g.at }));
    return g.ms.length || !g.obj ? args : [{ v: g.obj, at: g.at }, ...args];
  }
  /** A method as a value: `button.Clicked += Jump;` */
  protected methodValue(v: Val, to: Type): Val | null {
    const g = v.group!, s = this.sig(to); if (!s) return null;
    const args = this.groupArgs(g, s), c = this.pick(this.allOf(g), args, g.targs), at = v.at;
    if (!c) return this.err('CS0123', `'${g.name}' doesn't fit ${show(to)}, which needs ${s.params.length ? `(${s.params.map(p => show(p.type)).join(', ')})` : 'no inputs'}. It is ${g.ms.map(f => showMethod(f.m)).join(' or ')}`, at);
    const r = sub(c.f.m.ret, c.map);
    if (s.ret.k !== 'void' && !same(r, s.ret) && !(isRef(r) && this.R.inherits(r, s.ret))) return this.err('CS0407', `'${g.name}' returns ${show(r)}, but ${show(to)} needs ${show(s.ret)}`, at);
    const m = c.f.m; this.checkObject(g, c.f);
    if (g.local && !m.tps.length) return this.val(to, g.local.js, at, { pure: true });
    if (!m.owner.ext && !m.tps.length && !m.isExtension && !c.expanded && c.slots.every(x => x !== null)) {
      if (m.isStatic) return this.val(to, `${this.cls(c.f.owner)}.${m.js}`, at);
      const bind = this.out.rt('bind');
      if (!g.obj || g.obj.isBase) return this.val(to, `${bind}(${this.fn.self},${g.obj ? 'super' : this.fn.self}.${m.js})`, at);
      return this.val(to, this.once(g.obj, o => `${bind}(${o.js},${o.js}?.${m.js})`), at);
    }
    // Anything else gets a small function around it.
    const names = s.params.map((_, i) => 'a' + i), needsHold = g.obj?.k === 'val' && !g.obj.isBase;
    const obj = needsHold ? { ...g.obj!, js: 'o', pure: true } : g.obj, full = g.ms.length || !g.obj ? args : [{ v: obj!, at }, ...args.slice(1)];
    const call = this.finishCall(c, { ...g, obj }, full.map(a => a.mode ? { ...a, v: { ...a.v, place: undefined } } : a), at);
    const fn = `(${names.join(',')})=>${s.ret.k === 'void' ? `{${call.js};}` : `(${call.js})`}`;
    return this.val(to, needsHold ? `((o)=>${fn})(${g.obj!.js})` : fn, at);
  }

  // --- calling ---------------------------------------------------------------------------------

  call(g: Group, args: ArgV[], at: A.At): Val {
    let ms = g.ms; const shown = ms.filter(f => this.canSee(f.m));
    if (ms.length && !shown.length) return this.err('CS0122', `'${g.name}' is ${ms[0].m.access} in ${ms[0].m.owner.name}. Write 'public' in front of it there to use it from here`, g.at);
    ms = shown;
    if (g.targs) { const fit = ms.filter(f => f.m.tps.length === g.targs!.length); if (ms.length && !fit.length) return this.err('CS0308', ms[0].m.tps.length ? `'${g.name}' needs ${ms[0].m.tps.length} type${ms[0].m.tps.length > 1 ? 's' : ''} in < >` : `'${g.name}' doesn't take types in < >`, g.at); ms = fit; }
    const r = this.tryAll(ms, args, g.targs);
    if (r.hits.length) return this.finishCall(this.best(r.hits, args), g, args, at);
    if (g.obj?.k === 'val' && !g.obj.isBase) {
      const ext = this.extensions(g.name).filter(f => !g.targs || f.m.tps.length === g.targs.length), all = [{ v: g.obj, at: g.obj.at }, ...args], x = this.tryAll(ext, all, g.targs);
      if (x.hits.length) return this.finishCall(this.best(x.hits, all), g, all, at);
      if (!ms.length && ext.length) return this.explain(ext, x.misses, all, g, 1);
    }
    if (args.some(a => a.v.t.k === 'error' && a.v.k === 'val' && !a.a?.decl)) return this.bad(at);
    return this.explain(ms, r.misses, args, g, 0);
  }

  /** Says as exactly as possible why no method took the arguments. */
  private explain(ms: Found<Method>[], misses: Miss[], args: ArgV[], g: Group, skip: number): Val {
    const given = args.length - skip, list = () => { const l = [...new Set(ms.map(f => this.describe(f.m, skip)))]; return l.slice(0, 4).join(', ') + (l.length > 4 ? ', …' : ''); };
    const counted = misses.filter(m => m.why !== 'few' && m.why !== 'many' && !m.expanded), one = misses.length === 1 ? misses[0] : counted.length === 1 ? counted[0] : null;
    if (one) {
      const m = one.f.m, name = `${this.describe(m, skip)}`;
      switch (one.why) {
        case 'many': { const max = m.params.length - skip; return this.err('CS1501', `'${g.name}' takes ${max ? `${max} value${max > 1 ? 's' : ''}` : 'no values'}, but gets ${given}: ${name}`, g.at); }
        case 'few': return this.err('CS7036', `'${g.name}' also needs a value for '${m.params[one.i].name}': ${name}`, g.at);
        case 'name': return this.err('CS1739', `'${g.name}' has no parameter called '${args[one.i].name}': ${name}`, args[one.i].at);
        case 'infer': {
          const bad = args.findIndex(a => a.v.e?.k === 'lambda' && this.sig(m.params[args.indexOf(a)]?.type)?.params.length !== a.v.e.params.length);
          if (bad >= 0) { const s = this.sig(m.params[bad]?.type); if (s) return this.err('CS1593', this.wrongInputs((args[bad].v.e as Extract<A.Expr, { k: 'lambda' }>).params.length, s.params.length), args[bad].at); }
          return this.err('CS0411', `C# can't work out the type for ${name}. Write it yourself: ${g.name}<${m.tps.map(() => 'int').join(', ')}>(…)`, g.at);
        }
        case 'bound': return this.err('CS0311', `'${g.name}' only works with ${show(one.type!)}, and ${show(this.mapped(one, one.i))} isn't one`, g.at);
        case 'mode': { const p = m.params[Math.min(one.i, m.params.length - 1)], want = modeOf(p); return this.err(want ? 'CS1620' : 'CS1615', want ? `'${g.name}' can change this variable, so write '${want}' in front of it` : `'${args[one.i].mode}' isn't needed here`, args[one.i].at); }
        case 'arg': return this.explainArg(one, args[one.i], g, skip);
      }
    }
    if (counted.length) {
      // An argument that none of them take?
      const i = counted.every(m => m.why === 'arg' && m.i === counted[0].i) ? counted[0].i : -1;
      if (i >= skip) { const v = args[i].v; return this.err('CS1503', `No version of '${g.name}' takes ${v.k === 'open' ? 'this' : v.k === 'group' ? `the method '${v.group!.name}'` : show(v.t)} here. There is ${list()}`, args[i].at); }
      if (i >= 0 || counted.every(m => m.why === 'arg')) return this.err('CS1503', `No version of '${g.name}' takes these values together. There is ${list()}`, g.at);
    }
    return this.err('CS1501', `No version of '${g.name}' takes ${given} value${given === 1 ? '' : 's'}. There is ${list()}`, g.at);
  }
  private mapped(m: Miss, i: number): Type { return m.map?.get(m.f.m.tps[i]) ?? ERROR; }
  private explainArg(one: Miss, a: ArgV, g: Group, skip: number): Val {
    const to = one.type!, j = one.f.m.params.findIndex((_, k) => a.name ? one.f.m.params[k].name === a.name : k === one.i), p = one.f.m.params[Math.min(j < 0 ? one.i : j, one.f.m.params.length - 1)];
    if (a.v.e?.k === 'lambda') { const s = this.sig(to); if (s) { if (s.params.length !== a.v.e.params.length) return this.err('CS1593', this.wrongInputs(a.v.e.params.length, s.params.length), a.at); this.to(a.v, to, a.at); return this.bad(a.at); } }
    if (one.i < skip) return this.err('CS1929', `'${g.name}' works on ${show(to)}, not on ${show(a.v.t)}`, g.at);
    if (a.mode === 'ref' || a.mode === 'out') return this.err('CS1503', `'${p.name}' of ${this.describe(one.f.m, skip)} is ${show(to)}, but this variable is ${show(a.v.t)}`, a.at);
    const why = this.whyNot(a.v, to)[1]; return this.err('CS1503', `The value for '${p.name}' of ${this.describe(one.f.m, skip)} doesn't fit. ${why}`, a.at);
  }
  protected wrongInputs(has: number, wants: number) { return `This lambda takes ${has} input${has === 1 ? '' : 's'}, but it will be given ${wants}`; }
  describe(m: Method, skip = 0) { return showMethod(skip ? { ...m, params: m.params.slice(skip) } : m); }

  /** Is there an object to call the method on, or too many? */
  protected checkObject(g: Group, f: Found<Method>): boolean {
    const m = f.m; if (g.local) return true;
    if (m.isStatic) { if (g.obj?.k === 'val' && !m.isExtension && !g.obj.isBase) { this.err('CS0176', `'${m.name}' is static: it belongs to the class, not to one object. Write ${m.owner.name}.${m.name}(…)`, g.obj.at); return false; } return true; }
    if (g.obj?.k === 'type') { this.err('CS0120', `'${m.name}' works on one ${m.owner.name} object, but this is the class ${m.owner.name} itself. Use a variable that holds ${/^[AEIOU]/.test(m.owner.name) ? 'an' : 'a'} ${m.owner.name}, or make the method static`, g.obj.at); return false; }
    if (!g.obj) return this.checkThis(m, g.from, g.at);
    return true;
  }
  protected checkThis(m: Member, from: TypeDef | undefined, at: A.At): boolean {
    if (from && from !== this.def) { this.err('CS0120', `'${m.name}' belongs to a ${from.name} object, and this code is in '${this.def.name}'. Keep the ${from.name} in a variable and use that`, at); return false; }
    if (this.fn.kind === 'init' && !this.fn.isStatic) { this.err('CS0236', `A starting value can't use '${m.name}', because the object isn't ready yet. Set it in Awake(), Start() or a constructor`, at); return false; }
    if (this.fn.isStatic) { this.err('CS0120', `'${m.name}' belongs to an object, but this is a static method, which has none. Make '${m.name}' static too, or make this method not static`, at); return false; }
    return true;
  }

  protected finishCall(c: Cand, g: Group, args: ArgV[], at: A.At): Val {
    const m = c.f.m, map = c.map;
    if (!this.checkObject(g, c.f)) return this.bad(at);
    if (g.obj?.isBase && m.abstract) return this.err('CS0205', `'${m.name}' is abstract in ${m.owner.name}: there is no base version to call`, g.at);
    const js = m.params.map((p, i) => {
      const slot = c.slots[i], t = sub(p.type, map);
      if (slot === null) return this.defaultValue(p, t, m);
      if (!Array.isArray(slot)) return this.pass(args[slot], p, t, m);
      const elem = (t as Extract<Type, { k: 'array' }>).elem, one: Param = { ...p, type: (p.type as Extract<Type, { k: 'array' }>).elem, mode: undefined }, items = slot.map(j => this.pass(args[j], one, elem, m)).join(',');
      return m.owner.ext && isRef(elem) ? `[${items}]` : `${this.tok(elem)}.from([${items}])`;
    });
    const ret = sub(m.ret, map);
    if (g.local) return this.val(ret, `${g.local.js}(${[...this.tokensFor(m, map), ...js].join(',')})`, at, { fresh: true });
    return this.val(ret, this.write(c.f, map, g.obj, js, g.at), at, { fresh: !m.owner.ext || m.ret.k !== 'param' });
  }
  private tokensFor(m: Method, map: Map<TypeParam, Type> | null) { return m.tps.length && !m.erased ? m.tps.map(p => this.tok(map!.get(p)!)) : []; }
  /** A call of exactly this method, with arguments already in JavaScript. */
  write(f: Found<Method>, map: Map<TypeParam, Type> | null, obj: Val | null, args: string[], _at?: A.At): string {
    const m = f.m, d = m.owner, self = m.isStatic ? null : !obj ? this.fn.self : obj.isBase ? 'super' : needsBox(obj.t) && d.via === 'obj' ? this.box(obj) : obj.js;
    if (m.inline) return this.fill(m.inline, self, args);
    const toks = this.tokensFor(m, map);
    if (d.via && !obj?.isBase) return `${this.via(d.via)}.${m.js}(${[...self === null ? [] : [self], ...self !== null && d.via === 'enm' ? [this.tok(obj!.t)] : [], ...toks, ...args].join(',')})`;
    return `${self ?? this.cls(f.owner)}.${m.js}(${[...toks, ...args].join(',')})`;
  }
  fill(template: string, self: string | null, args: string[]): string { return template.replace(/\$(\d)/g, (_, n) => n === '0' ? self ?? '' : args[Number(n) - 1] ?? 'null'); }

  /** One argument, in the form the method expects. */
  private pass(a: ArgV, p: Param, t: Type, m: Method): string {
    if (modeOf(p)) return this.reference(a, t);
    const v = this.to(a.v, t, a.at);
    return m.owner.ext && isStruct(v.t) && p.type.k !== 'param' ? v.js : this.keep(v);
  }
  /** A variable itself instead of its value. */
  protected reference(a: ArgV, t: Type): string {
    if (a.a?.decl) return this.declareOut(a, t).js;
    const p = a.v.place;
    if (a.v.t.k === 'error' || !p && a.v.js.startsWith('{')) return a.v.js;
    if (!p) return /^a\d+$/.test(a.v.js) ? a.v.js : this.err('CS1510', `'${a.mode}' needs a variable`, a.at).js;
    if (p.what === 'prop' || p.what === 'index') return this.err('CS0206', `'${p.name}' is a property, so it can't be passed with ${a.mode}. Copy it to a variable first`, a.at).js;
    if (p.no) return this.err(p.no[0], p.no[1], a.at).js;
    if (p.local) { this.flow = without(this.flow, p.local); return p.local.js; }
    if (!p.ref) return this.err('CS1510', `'${a.mode}' needs a variable`, a.at).js;
    const js = p.ref(p.obj, p.args); return p.pre.length ? `(${p.pre.join(',')},${js})` : js;
  }

  callOperator(op: Found<Method>, args: Val[], at: A.At): Val {
    const m = op.m, js = args.map(a => m.owner.ext ? a.js : this.keep(a)), t = sub(m.ret, op.map);
    return this.val(t, m.inline ? this.fill(m.inline, null, js) : `${this.cls(op.owner)}.${m.js}(${js.join(',')})`, at, { fresh: true });
  }
  /** An operator the types define themselves, such as + on Vector3. */
  protected userOperator(op: string, args: Val[], at: A.At): Val | null {
    const ms: Found<Method>[] = [], done = new Set<TypeDef>();
    for (const a of args) for (let b: Type | null = a.t.k === 'nullable' ? a.t.elem : a.t; b?.k === 'named'; b = this.R.baseOf(b)) { if (done.has(b.def)) continue; done.add(b.def); for (const m of b.def.ops) if (m.name === op && m.params.length === args.length) ms.push({ m, map: argMap(b), owner: b, depth: 0 }); }
    if (!ms.length) return null;
    const list: ArgV[] = args.map(v => ({ v, at: v.at })), c = this.pick(ms, list);
    if (c) return this.callOperator(c.f, args.map((a, i) => this.to(a, c.types[i])), at);
    // Vector3? + Vector3?: only when both are there.
    if (args.some(a => a.t.k === 'nullable') && args.every(a => a.t.k !== 'null')) {
      const inner = args.map(a => a.t.k === 'nullable' ? { ...a, t: a.t.elem } : a), x = this.pick(ms, inner.map(v => ({ v, at: v.at }))); if (!x) return null;
      const r = sub(x.f.m.ret, x.map), isBool = primOf(r) === 'bool';
      return this.val(isBool ? r : { k: 'nullable', elem: r }, this.onceAll(inner, vs => `(${vs.filter((_, i) => args[i].t.k === 'nullable').map(v => v.js + '==null').join('||')}?${op === '==' || op === '!=' ? `${vs[0].js}${op}${vs[1].js}` : isBool ? 'false' : 'null'}:${this.callOperator(x.f, vs.map((v, i) => this.to(v, x.types[i])), at).js})`), at, { fresh: true });
    }
    return null;
  }
  onceAll(vs: Val[], f: (vs: Val[]) => string): string {
    const pre: string[] = [], names = vs.map(v => { if (v.pure) return v; const t = this.temp(); pre.push(`${t}=${v.js}`); return { ...v, js: t, pure: true, place: undefined }; });
    return pre.length ? `(${pre.join(',')},${f(names)})` : f(names);
  }

  /** Names close to a wrong one, most likely first. */
  protected closest(name: string, names: Iterable<string>): string | null {
    let best: string | null = null, score = Math.max(1, Math.floor(name.length / 3)) + 0.5;
    for (const n of names) { if (n === name || n.includes('$') || n.includes('.')) continue; const d = distance(name, n) + (n[0] === name[0] ? 0 : 0.25); if (d < score) { score = d; best = n; } }
    return best;
  }
  *memberNames(t: Type): Generator<string> { for (const b of this.everyBase(t)) if (b.k === 'named') for (const [n, ms] of b.def.members) if (ms.some(m => this.canSee(m))) yield n; }
  protected groupVal(g: Group, at: A.At): Val { return { k: 'group', t: VOID, js: '', at, group: g }; }
}
export const isSystem = (t: Type, name: string): t is Named & { readonly system: true } => t.k === 'named' && t.def.ext && t.def.name === name && t.def.ns.startsWith('System');
export { isValue };
