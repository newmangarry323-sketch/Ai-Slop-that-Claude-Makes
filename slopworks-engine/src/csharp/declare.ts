// Turns parsed files into linked types: resolves names, inheritance and members,
// chooses the JavaScript name of everything, and reports what doesn't fit together.
import type * as A from './ast';
import {
  type Access, type Field, type FileCtx, type Member, type Method, type Named, type Param, type Prop, type Relations, type Type, type TypeParam,
  ERROR, NUM, TypeDef, VOID, argMap, isInterface, isRef, named, same, show, showMethod, sub,
} from './types';

export interface Ctx { file: FileCtx; ns: string; def: TypeDef | null; tps: TypeParam[] }
export type Report = (code: string, message: string, at: A.At, file: FileCtx, severity?: 'error' | 'warning') => void;

/** The engine's namespace, and the names other engines' scripts use for the same things. */
export const ENGINE_NS = 'Slopworks';
const NS_ALIAS: Record<string, string> = { UnityEngine: ENGINE_NS, 'UnityEngine.UI': ENGINE_NS, 'UnityEngine.SceneManagement': ENGINE_NS, 'UnityEngine.Events': ENGINE_NS };
/** The engine's own name for a namespace scripts may know by another one. */
export const nsName = (name: string) => NS_ALIAS[name] ?? name;
const KNOWN_ELSEWHERE = /^(System|UnityEngine|UnityEditor|Unity|TMPro)(\.|$)/;

/** Methods the engine calls by name. They keep their plain name in the output. */
export const MESSAGES = new Set(`Awake OnEnable Start Update FixedUpdate LateUpdate OnDisable OnDestroy OnGUI OnValidate Reset OnApplicationQuit OnApplicationPause OnApplicationFocus OnDrawGizmos OnDrawGizmosSelected
OnCollisionEnter OnCollisionStay OnCollisionExit OnTriggerEnter OnTriggerStay OnTriggerExit OnControllerColliderHit OnMouseDown OnMouseUp OnMouseEnter OnMouseExit OnMouseOver OnBecameVisible OnBecameInvisible Generate`.split(/\s+/));
const JS_MEMBER = new Set(['constructor', 'prototype', '__proto__', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'toLocaleString', 'propertyIsEnumerable', 'arguments', 'caller']);
const JS_STATIC = new Set(['name', 'length', 'prototype', 'arguments', 'caller', 'apply', 'bind', 'call']);

/** How many letters have to be added, removed, changed or swapped to get from one name to the other. */
export function distance(a: string, b: string): number {
  a = a.toLowerCase(); b = b.toLowerCase();
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1); // two letters swapped
    }
    before = last; last = row;
  }
  return last[b.length];
}
/** " Did you mean 'x'?" for the closest name, or nothing. */
export function didYouMean(name: string, names: Iterable<string>): string {
  let best = '', score = Math.max(1, Math.floor(name.length / 3)) + 0.5;
  for (const n of names) { if (n === name || n.includes('$')) continue; const d = distance(name, n) + (n[0] === name[0] ? 0 : 0.25); if (d < score) { score = d; best = n; } }
  return best ? ` Did you mean '${best}'?` : '';
}

const attrArg = (attrs: A.Attr[], name: string): string | undefined => { const a = attrs.find(x => x.name === name); return a && a.args[0]?.e.k === 'lit' ? String((a.args[0].e as { value: unknown }).value) : a ? '' : undefined; };
const ARITY = (name: string, n: number) => n ? `${name}\`${n}` : name;

export class TypeTable {
  readonly namespaces = new Map<string, Map<string, TypeDef>>();
  readonly prims = new Map<string, TypeDef>();
  readonly extensions = new Map<string, Method[]>();
  readonly all: TypeDef[] = [];
  relations!: Relations;
  constructor(readonly parent: TypeTable | null) { if (parent) this.relations = parent.relations; }

  find(ns: string, key: string): TypeDef | undefined { return this.namespaces.get(ns)?.get(key) ?? this.parent?.find(ns, key); }
  hasNs(ns: string): boolean { for (const n of this.namespaces.keys()) if (n === ns || n.startsWith(ns + '.')) return true; return this.parent?.hasNs(ns) ?? false; }
  prim(name: string): TypeDef { return this.prims.get(name) ?? this.parent!.prim(name); }
  extensionsNamed(name: string): Method[] { return [...this.extensions.get(name) ?? [], ...this.parent?.extensionsNamed(name) ?? []]; }
  *names(ns: string): Generator<string> { for (const d of this.namespaces.get(ns)?.values() ?? []) yield d.name; if (this.parent) yield* this.parent.names(ns); }
  *everything(): Generator<TypeDef> { yield* this.all; if (this.parent) yield* this.parent.everything(); }
}

export class Declarer {
  /** `using` lines, looked up once all namespaces are known. */
  private readonly waiting: { file: FileCtx; name: string; inside: string; at: A.At }[] = [];
  constructor(readonly table: TypeTable, readonly ext: boolean, readonly report: Report) { }

  /** Adds the types of one file. Call `link` once all files are in. */
  addUnit(unit: A.CompilationUnit): FileCtx {
    const file: FileCtx = { path: unit.file, usings: [], statics: [], aliases: new Map(), reported: new Set() };
    for (const u of unit.usings) {
      const name = NS_ALIAS[u.name] ?? u.name;
      if (u.alias) file.aliases.set(u.alias, name); else if (u.isStatic) file.statics.push(name); else this.waiting.push({ file, name, inside: u.ns, at: u.at });
    }
    for (const t of unit.types) this.addType(t, NS_ALIAS[t.ns] ?? t.ns, null, file);
    return file;
  }

  private addType(decl: A.TypeDecl, ns: string, outer: TypeDef | null, file: FileCtx) {
    const def = new TypeDef(decl.name, ns, decl.kind, this.ext, outer, file), key = ARITY(decl.name, decl.tparams.length);
    def.decl = decl; def.doc = decl.doc; def.attrs = decl.attrs;
    def.abstract = decl.mods.includes('abstract'); def.sealed = decl.mods.includes('sealed') || decl.kind === 'struct'; def.isStatic = decl.mods.includes('static');
    def.access = this.ext ? 'public' : accessOf(decl.mods, outer ? 'private' : 'internal');
    def.tps = [...outer?.tps ?? [], ...decl.tparams.map(p => ({ name: p.name, constraints: [], isClass: false }))];
    def.self = named(def, def.tps.map(p => ({ k: 'param', p })));
    if (this.ext) {
      def.prim = attrArg(decl.attrs, 'Prim'); def.via = attrArg(decl.attrs, 'Via'); def.twoStep = attrArg(decl.attrs, 'Ctor') !== undefined;
      if (def.prim) this.table.prims.set(def.prim, def);
    }
    if (decl.mods.includes('partial')) this.report('CS0260', "'partial' classes are not supported: put the whole class in one place", decl.at, file);
    const space = outer ? outer.nested : getOrAdd(this.table.namespaces, ns, () => new Map<string, TypeDef>());
    if (space.has(key)) this.report('CS0101', `There are two types called '${decl.name}'. Rename one of them`, decl.at, file);
    else space.set(key, def);
    this.table.all.push(def);
    for (const m of decl.members) if (m.k === 'typedecl') this.addType(m.decl, ns, def, file);
  }

  link() {
    const mine = this.table.all;
    for (const { file, name, inside, at } of this.waiting) {
      let full = name; // inside `namespace Game`, `using Items;` can mean Game.Items
      for (let ns = inside; ns; ns = ns.includes('.') ? ns.slice(0, ns.lastIndexOf('.')) : '') if (this.table.hasNs(`${ns}.${name}`)) { full = `${ns}.${name}`; break; }
      file.usings.push(full);
      if (!this.ext && !this.table.hasNs(full) && !KNOWN_ELSEWHERE.test(full)) this.report('CS0246', `The namespace '${name}' doesn't exist.${didYouMean(name, this.namespaceNames())}`, at, file);
    }
    for (const def of mine) this.header(def);
    for (const def of mine) this.breakCycles(def);
    for (const def of mine) { this.members(def); }
    // Bases before derived, so that overrides can take over the names chosen there.
    const done = new Set<TypeDef>();
    const visit = (def: TypeDef) => { if (done.has(def)) return; done.add(def); if (def.base?.k === 'named' && !def.base.def.ext) visit(def.base.def); this.nameMembers(def); };
    if (!this.ext) mine.forEach(visit);
  }
  private *namespaceNames() { for (let t: TypeTable | null = this.table; t; t = t.parent) yield* t.namespaces.keys(); }

  ctx(def: TypeDef, tps: TypeParam[] = []): Ctx { return { file: def.file, ns: def.ns, def, tps }; }

  private header(def: TypeDef) {
    const decl = def.decl!, ctx = this.ctx(def), own = def.tps.slice(def.outer?.tps.length ?? 0);
    decl.tparams.forEach((p, i) => this.constrain(own[i], p, ctx));
    for (const b of decl.bases) {
      const t = this.resolve(b, { ...ctx, def: def.outer, tps: own });
      if (t.k === 'error') continue;
      if (def.kind === 'enum') continue; // enum X : byte
      if (isInterface(t)) { def.ifaces.push(t); continue; }
      if (t.k !== 'named' || t.def.kind !== 'class') { this.report('CS0509', `'${def.name}' can't inherit from '${show(t)}': only from classes and interfaces`, b.at, def.file); continue; }
      if (def.kind !== 'class') this.report('CS0527', `A ${def.kind} can't inherit from a class`, b.at, def.file);
      else if (def.base) this.report('CS1721', `'${def.name}' can only inherit from one class. '${show(def.base)}' is already its base`, b.at, def.file);
      else if ((t.def.sealed || t.def.isStatic) && !this.ext) this.report('CS0509', `'${def.name}' can't inherit from '${show(t)}', because it is ${t.def.isStatic ? 'static' : 'sealed'}`, b.at, def.file);
      else def.base = t;
    }
    if (def.kind === 'delegate') def.delegate = { params: this.params(decl.params!, ctx), ret: this.resolve(decl.ret!, ctx, true) };
  }
  private constrain(p: TypeParam, node: A.TParam, ctx: Ctx) {
    for (const c of node.constraints) { const t = this.resolve(c, ctx); if (t.k !== 'error') { p.constraints.push(t); if (t.k === 'named' && t.def.kind === 'class') p.isClass = true; } }
  }
  private breakCycles(def: TypeDef) {
    const seen = new Set<TypeDef>([def]);
    for (let b = def.base; b?.k === 'named'; b = b.def.base) {
      if (seen.has(b.def)) { this.report('CS0146', `'${def.name}' ends up inheriting from itself`, def.decl!.at, def.file); def.base = null; return; }
      seen.add(b.def);
    }
  }

  private params(ps: A.Param[], ctx: Ctx): Param[] {
    return ps.map(p => ({ name: p.name, type: this.resolve(p.type, ctx), mode: p.mode === 'this' ? undefined : p.mode, def: p.def, at: p.at }));
  }

  private members(def: TypeDef) {
    const decl = def.decl!, ctx = this.ctx(def), iface = def.kind === 'interface', dflt: Access = this.ext || iface || def.kind === 'enum' ? 'public' : 'private';
    const base = (m: A.Member) => {
      const has = (w: string) => m.mods.includes(w);
      return {
        owner: def, isStatic: has('static') || def.isStatic && m.k !== 'enumm', access: accessOf(m.mods, dflt), doc: m.doc, attrs: m.attrs, at: m.at,
        virtual: has('virtual') || has('abstract') || has('override') || iface, abstract: has('abstract') || iface, override: has('override'), sealed: has('sealed'),
        inline: this.ext ? attrArg(m.attrs, 'Inline') : undefined,
      };
    };
    const js = (m: A.Member, name: string) => this.ext ? attrArg(m.attrs, 'JS') ?? name : name;
    const add = (m: Member) => {
      const others = def.members.get(m.name);
      if (others && !this.ext && (m.k !== 'method' || others[0].k !== 'method') && m.name !== 'this') this.report('CS0102', `'${def.name}' already has something called '${m.name}'`, m.at!, def.file);
      else if (m.name === def.name && !this.ext) this.report('CS0542', `'${m.name}' can't have the same name as the class it is in`, m.at!, def.file);
      def.add(m);
    };
    let lastEnum: Field | undefined;
    for (const m of decl.members) switch (m.k) {
      case 'enumm': {
        const f: Field = { ...base(m), k: 'field', name: m.name, js: m.name, isStatic: true, type: named(def), isConst: true, readonly: true, isEvent: false, init: m.value ?? (lastEnum && nextEnum(lastEnum, m.at)) };
        if (!f.init) f.value = 0;
        lastEnum = f; add(f); break;
      }
      case 'field': {
        const type = this.resolve(m.type, ctx), isConst = m.mods.includes('const');
        if (iface) this.report('CS0525', `Interfaces can't contain fields like '${m.decls[0].name}'. Use a property: ${show(type)} ${m.decls[0].name} { get; }`, m.at, def.file);
        for (const d of m.decls) {
          if (isConst && !d.init) this.report('CS0145', `The constant '${d.name}' needs a value`, d.at, def.file);
          if (def.isStatic && !isConst && !m.mods.includes('static') && !this.ext) this.report('CS0708', `'${def.name}' is a static class, so '${d.name}' has to be static too`, d.at, def.file);
          add({ ...base(m), k: 'field', name: d.name, js: js(m, d.name), at: { ...d.at }, isStatic: isConst || base(m).isStatic, type, isConst, readonly: isConst || m.mods.includes('readonly'), isEvent: m.isEvent, init: d.init });
        }
        break;
      }
      case 'prop': {
        const b = base(m), bodies = [m.get, m.set].filter(a => a), auto = !this.ext && !m.isEvent && !iface && !b.abstract && !m.params && bodies.length > 0 && bodies.every(a => a!.body === null);
        const acc = (a?: A.Accessor) => a && accessOf(a.mods, b.access);
        if (m.isEvent && !this.ext) this.report('CS0000', 'Events with their own add and remove are not supported', m.at, def.file);
        if (auto && !m.get) this.report('CS8051', `The property '${m.name}' needs a 'get'`, m.at, def.file);
        const prop: Prop = { ...b, k: 'prop', name: m.name, js: js(m, m.params ? 'Item' : m.name), type: this.resolve(m.type, ctx), params: this.params(m.params ?? [], ctx), get: acc(m.get), set: acc(m.set), auto, decl: m };
        if (m.iface) this.explicit(def, prop, this.resolve(m.iface, ctx)); else add(prop);
        break;
      }
      case 'method': {
        const tps: TypeParam[] = m.tparams.map(p => ({ name: p.name, constraints: [], isClass: false })), c = this.ctx(def, tps);
        m.tparams.forEach((p, i) => this.constrain(tps[i], p, c));
        const b = base(m), params = this.params(m.params, c), ret = this.resolve(m.ret, c, true), isExtension = m.params[0]?.mode === 'this';
        if (iface && m.body) this.report('CS8652', `Methods in an interface can't have a body here. Put the code in a class`, m.at, def.file);
        if (!this.ext && !iface && !b.abstract && !m.body) this.report('CS0501', `The method '${m.name}' has no body. Add { } after it`, m.at, def.file);
        if (b.abstract && m.body && !iface) this.report('CS0500', `'${m.name}' is abstract, so it can't have a body`, m.at, def.file);
        if (b.abstract && !iface && !def.abstract && !this.ext) this.report('CS0513', `'${m.name}' is abstract, but the class '${def.name}' isn't. Write 'abstract class ${def.name}'`, m.at, def.file);
        if (def.isStatic && !b.isStatic && !this.ext) this.report('CS0708', `'${def.name}' is a static class, so '${m.name}' has to be static too`, m.at, def.file);
        if (def.isStatic || m.mods.includes('static')) b.isStatic = true;
        const method: Method = { ...b, k: 'method', name: m.name, js: js(m, m.name), tps, params, ret, isExtension, erased: attrArg(m.attrs, 'Erased') !== undefined, decl: m };
        if (m.iface) { this.explicit(def, method, this.resolve(m.iface, c)); break; }
        const twin = def.members.get(m.name)?.find(x => x.k === 'method' && x.params.length === params.length && x.tps.length === tps.length && x.params.every((p, i) => same(p.type, params[i].type) && !!p.mode === !!params[i].mode));
        if (twin && !this.ext) this.report('CS0111', `'${def.name}' already has a method ${showMethod(method)}`, m.at, def.file);
        add(method);
        if (isExtension) getOrAdd(this.table.extensions, m.name, () => []).push(method);
        break;
      }
      case 'ctor': {
        const isStatic = m.mods.includes('static');
        const c: Method = { ...base(m), isStatic, k: 'method', name: isStatic ? '.cctor' : '.ctor', js: this.ext ? attrArg(m.attrs, 'JS') ?? '' : '$ctor', tps: [], params: this.params(m.params, ctx), ret: VOID, isExtension: false, erased: false, decl: m };
        if (isStatic) def.add(c); else def.ctors.push(c);
        break;
      }
      case 'operator': {
        const params = this.params(m.params, ctx), ret = this.resolve(m.ret, ctx);
        const js = attrArg(m.attrs, 'JS') ?? opName(m.op, params.length) + (m.op === 'implicit' || m.op === 'explicit' ? '_' + code(ret) + (this.ext ? '' : '$' + code(params[0].type)) : this.ext ? '' : '$' + params.map(p => code(p.type)).join('$'));
        def.ops.push({ ...base(m), k: 'method', name: m.op, js, isStatic: true, tps: [], params, ret, isExtension: false, erased: false, decl: m });
        break;
      }
    }
  }

  /** `void IThing.Go()`: only reachable through the interface. Gets its final JavaScript name in nameMembers. */
  private explicit(def: TypeDef, m: Method | Prop, iface: Type) {
    if (iface.k !== 'named') return;
    const target = iface.def.members.get(m.name)?.[0];
    if (!target) { this.report('CS0539', `'${show(iface)}' has no '${m.name}'`, m.at!, def.file); return; }
    m.name = `${show(iface)}.${m.name}`; m.virtual = true; m.access = 'public';
    this.explicits.set(m, target); def.add(m);
  }
  private readonly explicits = new Map<Member, Member>();

  // --- names in the output, overriding, interfaces ----------------------------

  private nameMembers(def: TypeDef) {
    if (def.kind === 'enum' || def.kind === 'delegate') return;
    const R = this.table.relations, isScript = def.base ? [...R.ancestors(def.base)].some(t => t.k === 'named' && t.def.ext && (t.def.name === 'Component' || t.def.name === 'ScriptableObject' || t.def.name === 'VoxelGenerator')) : false;
    const inherited = new Map<string, Member>();
    for (let b = def.base; b?.k === 'named'; b = b.def.base) for (const [, ms] of b.def.members) for (const m of ms) if (!m.isStatic && !inherited.has(m.js)) inherited.set(m.js, m);
    for (const list of def.members.values()) for (const m of list) {
      if (this.explicits.has(m)) continue;
      if (m.override) {
        const o = this.overridden(def, m);
        if (o) { m.js = o.js; if (m.k === 'prop' && o.k === 'prop') { m.get ??= o.get; m.set ??= o.set; } if (m.k === 'method' && o.k === 'method' && !same(m.ret, o.ret) && !R.inherits(m.ret, o.ret)) this.report('CS0508', `'${m.name}' returns ${show(m.ret)}, but the method it overrides returns ${show(o.ret)}`, m.at!, def.file); continue; }
      }
      let js = m.name === 'this' && m.k === 'prop' ? 'Item' + suffix(m.params) : m.k === 'method' && !(isScript && MESSAGES.has(m.name)) ? m.name + suffix(m.params, m.tps.length) : m.name;
      if (m.isStatic ? JS_STATIC.has(js) || JS_MEMBER.has(js) : js.startsWith('_') || JS_MEMBER.has(js)) js += '$';
      const clash = m.isStatic ? undefined : inherited.get(js);
      if (clash && !(isScript && MESSAGES.has(m.name))) {
        if (clash.access !== 'private' && !def.decl!.members.some(d => d.at === m.at && d.mods.includes('new')) && !m.owner.decl!.members.some(d => 'decls' in d && d.mods.includes('new') && d.decls.some(x => x.name === m.name)))
          this.report('CS0108', `'${m.name}' hides the one inherited from '${clash.owner.name}'.${clash.virtual ? " Write 'override' to replace it, or 'new' if hiding is intended" : " Rename it, or write 'new' if hiding is intended"}`, m.at!, def.file, 'warning');
        js += '$' + def.name;
      }
      m.js = js;
    }
    def.ctors.forEach(c => { c.js = '$ctor' + suffix(c.params); });
    // `object IEnumerator.Current` next to `int Current`: the public one keeps the name.
    for (const list of def.members.values()) for (const m of list) { const target = this.explicits.get(m); if (target) m.js = [...def.members.values()].some(l => l.some(o => o !== m && !this.explicits.has(o) && o.js === target.js)) ? target.js + '$' + m.name.replace(/\W+/g, '_') : target.js; }
    if (!def.abstract && def.kind === 'class') this.checkAbstract(def);
    if (def.kind !== 'interface') this.bindInterfaces(def);
  }

  private overridden(def: TypeDef, m: Member): Member | null {
    let near: Member | undefined;
    for (let t = this.table.relations.baseOf(def.self); t?.k === 'named'; t = this.table.relations.baseOf(t)) {
      const map = argMap(t);
      for (const o of t.def.members.get(m.name) ?? []) {
        near ??= o;
        if (o.k !== m.k || o.isStatic) continue;
        const ps = (o as Method | Prop).params, mine = (m as Method | Prop).params;
        if (o.k === 'field' || ps.length !== mine.length || !ps.every((p, i) => same(sub(p.type, map), mine[i].type) || p.type.k === 'param' && mine[i].type.k === 'param')) continue;
        if (!o.virtual && !o.owner.ext) { this.report('CS0506', `'${m.name}' can't be overridden, because it isn't marked 'virtual' in '${o.owner.name}'`, m.at!, def.file); return o; }
        if (o.sealed) this.report('CS0239', `'${m.name}' can't be overridden, because it is sealed in '${o.owner.name}'`, m.at!, def.file);
        return o;
      }
    }
    const names = [...this.inheritedNames(def)];
    this.report('CS0115', near ? `No '${m.name}' to override has these parameters. The one in '${near.owner.name}' is ${near.k === 'method' ? showMethod(near) : near.name}` : `There is no '${m.name}' in a base class to override.${didYouMean(m.name, names)}`, m.at!, def.file);
    return null;
  }
  private *inheritedNames(def: TypeDef) { for (let b = this.table.relations.baseOf(def.self); b?.k === 'named'; b = this.table.relations.baseOf(b)) yield* b.def.members.keys(); }

  private checkAbstract(def: TypeDef) {
    const have = new Set<string>();
    for (let t: Type | null = def.self; t?.k === 'named'; t = this.table.relations.baseOf(t)) for (const ms of t.def.members.values()) for (const m of ms) {
      if (m.isStatic || t.def.ext && !m.abstract) continue;
      if (m.abstract && !have.has(m.js)) this.report('CS0534', `'${def.name}' has to override '${m.k === 'method' ? showMethod(m) : m.name}' from '${t.def.name}'`, def.decl!.at, def.file);
      have.add(m.js);
    }
  }

  /** Makes sure every interface member has an implementation the interface can call. */
  private bindInterfaces(def: TypeDef) {
    const R = this.table.relations, aliases: [string, string, boolean][] = [];
    const ifaces = def.ifaces.flatMap(i => [...R.ancestors(i)]).filter((t): t is Named => t.k === 'named' && t.def.kind === 'interface');
    for (const i of ifaces) {
      const map = argMap(i);
      for (const ms of i.def.members.values()) for (const im of ms) {
        const impl = this.implementation(def, im, map);
        if (!impl) {
          if (i.def.ext && (i.def.name === 'IEnumerator' && im.name === 'Reset' || im.name === 'Dispose' && i.def.name !== 'IDisposable')) continue;
          if (im.k === 'method' && (im.decl as A.MethodDecl | undefined)?.body) continue; // already told that this doesn't work
          const what = im.k === 'method' ? `${show(sub(im.ret, map))} ${im.name}(${im.params.map(p => show(sub(p.type, map)) + ' ' + p.name).join(', ')})` : im.name;
          this.report('CS0535', `'${def.name}' says it is ${/^[AEIOU]/.test(i.def.name) ? 'an' : 'a'} ${show(i)}, but doesn't have a public '${what}'`, def.decl!.at, def.file);
        } else if (impl.js !== im.js) {
          const taken = [...def.members.values()].some(l => l.some(m => m !== impl && m.js === im.js));
          if (impl.owner === def && !impl.override && !aliases.some(a => a[1] === impl.js) && !taken) impl.js = im.js;
          else if (!taken) aliases.push([im.js, impl.js, im.k !== 'method']);
        }
      }
    }
    if (aliases.length) this.aliases.set(def, aliases);
  }
  readonly aliases = new Map<TypeDef, [string, string, boolean][]>();

  private implementation(def: TypeDef, im: Member, map: Map<TypeParam, Type> | null): Member | null {
    for (let t: Type | null = def.self; t?.k === 'named'; t = this.table.relations.baseOf(t)) {
      const own = argMap(t);
      for (const [name, list] of t.def.members) for (const m of list) {
        const explicit = this.explicits.get(m) === im;
        if (name !== im.name && !explicit || m.isStatic) continue;
        if (im.k !== 'method') { if (m.k === im.k || im.k === 'prop' && m.k === 'field' && m.isEvent || m.k === 'prop') return m; continue; }
        if (m.k !== 'method' || m.params.length !== im.params.length || m.tps.length !== im.tps.length) continue;
        const gen = m.tps.length ? new Map(im.tps.map((p, i) => [p, { k: 'param', p: m.tps[i] } as Type])) : null;
        if (m.params.every((p, i) => same(sub(p.type, own), sub(sub(im.params[i].type, map), gen))) && (explicit || m.access === 'public' || t!.k === 'named' && t.def.ext)) return m;
      }
    }
    return null;
  }

  // --- type names ---------------------------------------------------------------

  resolve(node: A.TypeNode, ctx: Ctx, voidOk = false): Type {
    switch (node.k) {
      case 'tarray': { const elem = this.resolve(node.elem, ctx); return elem.k === 'error' ? ERROR : { k: 'array', elem, rank: node.rank }; }
      case 'tnullable': { const elem = this.resolve(node.elem, ctx); return elem.k === 'error' || isRef(elem) || elem.k === 'nullable' ? elem : { k: 'nullable', elem }; }
      case 'ttuple': return { k: 'tuple', items: node.items.map(i => this.resolve(i.type, ctx)), names: node.items.map(i => i.name) };
    }
    if (!node.qual && !node.args.length) {
      if (node.name === 'void') { if (!voidOk) this.report('CS1547', "'void' can only be used for methods that return nothing", node.at, ctx.file); return voidOk ? VOID : ERROR; }
      if (node.name === 'decimal') { this.report('CS0000', "The 'decimal' type is not supported. Use float or double", node.at, ctx.file); return this.prim('double'); }
      if (node.name === 'object' || node.name in NUM || node.name === 'string' || node.name === 'bool') return this.prim(node.name);
    }
    const found = this.lookup(node, ctx);
    if (!found && node.name === 'ValueTuple' && node.args.length > 1) return { k: 'tuple', items: node.args.map(a => this.resolve(a, ctx)), names: node.args.map(() => undefined) };
    if (!found) { this.unknownType(node, ctx); node.args.forEach(a => this.resolve(a, ctx)); return ERROR; }
    if (found.k === 'param') return found;
    const args = node.args.map(a => this.resolve(a, ctx)), t: Type = named(found.def, [...found.args, ...args]);
    if (args.some(a => a.k === 'error')) return ERROR;
    if (t.def.kind === 'struct' && t.def.name === 'Nullable') return { k: 'nullable', elem: args[0] };
    return t;
  }
  prim(name: string): Type { return this.table.prim(name).self; }

  /** Finds a type by name. For a nested type in a generic one, `args` holds the outer arguments. */
  lookup(node: Extract<A.TypeNode, { k: 'tname' }>, ctx: Ctx): { k: 'def'; def: TypeDef; args: Type[] } | Extract<Type, { k: 'param' }> | null {
    const n = node.args.length, key = ARITY(node.name, n);
    if (node.qual) {
      if (node.qual.k !== 'tname') return null;
      const outer = this.lookup(node.qual, ctx);
      if (outer?.k === 'def') {
        const outerArgs = [...outer.args, ...node.qual.args.map(a => this.resolve(a, ctx))];
        for (let t: Type | null = named(outer.def, outerArgs); t?.k === 'named'; t = this.table.relations?.baseOf(t) ?? null) { const d = t.def.nested.get(key); if (d) return { k: 'def', def: d, args: t.args }; }
      }
      const ns = qualName(node.qual), d = ns && (this.table.find(NS_ALIAS[ns] ?? ns, key) ?? this.table.find(ctx.ns ? `${ctx.ns}.${ns}` : ns, key));
      return d ? { k: 'def', def: d, args: [] } : null;
    }
    if (!n) { const p = [...ctx.tps].reverse().find(x => x.name === node.name); if (p) return { k: 'param', p }; }
    for (let d = ctx.def; d; d = d.outer) {
      if (!n) { const p = d.tps.find(x => x.name === node.name); if (p) return { k: 'param', p }; }
      for (let t: Type | null = d.self; t?.k === 'named'; t = this.table.relations?.baseOf(t) ?? null) { const x = t.def.nested.get(key); if (x) return { k: 'def', def: x, args: t.args }; }
    }
    for (let ns = ctx.ns; ns; ns = ns.includes('.') ? ns.slice(0, ns.lastIndexOf('.')) : '') { const d = this.table.find(ns, key); if (d) return { k: 'def', def: d, args: [] }; }
    const global = this.table.find('', key); if (global) return { k: 'def', def: global, args: [] };
    const alias = ctx.file.aliases.get(node.name);
    if (alias && !n) { const cut = alias.lastIndexOf('.'), d = this.table.find(NS_ALIAS[alias.slice(0, cut)] ?? alias.slice(0, Math.max(0, cut)), alias.slice(cut + 1)); if (d) return { k: 'def', def: d, args: [] }; }
    let hit: TypeDef | undefined;
    for (const u of ctx.file.usings) { const d = this.table.find(u, key); if (d && (!hit || d.ns === ENGINE_NS)) hit = d; } // `Random` and `Object` mean the engine's
    return hit ? { k: 'def', def: hit, args: [] } : null;
  }

  unknownType(node: Extract<A.TypeNode, { k: 'tname' }>, ctx: Ctx) {
    const name = node.name, all = [...this.table.everything()].filter(d => !d.outer), hits = all.filter(d => d.name === name);
    if (ctx.file.reported.has(name)) return;
    ctx.file.reported.add(name);
    const visible = hits.find(d => !d.ns || ctx.file.usings.includes(d.ns) || ctx.ns.startsWith(d.ns));
    if (visible) { const want = visible.tps.length; this.report('CS0305', want ? `'${name}' needs ${want} type${want > 1 ? 's' : ''} in angle brackets, like ${name}<${visible.tps.map((_, i) => ['int', 'string', 'float'][i] ?? 'int').join(', ')}>` : `'${name}' doesn't take types in angle brackets`, node.at, ctx.file); return; }
    const same_ = hits.find(d => d.tps.length === node.args.length) ?? hits[0];
    this.report('CS0246', same_ ? `'${name}' is in ${same_.ns}. Add 'using ${same_.ns};' at the top of the file` : `There is no type called '${name}'.${didYouMean(name, new Set(all.filter(d => !d.ns || d.ns === ENGINE_NS || ctx.file.usings.includes(d.ns)).map(d => d.name)))}`, node.at, ctx.file);
  }
}

function getOrAdd<K, V>(map: Map<K, V>, key: K, make: () => V): V { let v = map.get(key); if (v === undefined) map.set(key, v = make()); return v; }
function accessOf(mods: string[], dflt: Access): Access { return mods.includes('public') ? 'public' : mods.includes('protected') ? 'protected' : mods.includes('private') ? 'private' : mods.includes('internal') ? 'internal' : dflt; }
const qualName = (n: A.TypeNode): string | null => n.k !== 'tname' || n.args.length ? null : n.qual ? `${qualName(n.qual)}.${n.name}` : n.name;
/** The value of an enum member without one: the member before it, plus one. */
const nextEnum = (prev: Field, at: A.At): A.Expr => ({ k: 'bin', op: '+', l: { k: 'name', name: prev.name, at }, r: { k: 'lit', type: 'int', value: 1, at }, at });

/** Short text for a type, used to tell overloads apart in the output. */
export function code(t: Type): string {
  switch (t.k) {
    case 'named': return (t.def.prim ?? (t.def.outer ? t.def.outer.name + '_' : '') + t.def.name) + (t.args.length ? '_' + t.args.map(code).join('_') : '');
    case 'array': return code(t.elem) + 'A' + (t.rank > 1 ? t.rank : '');
    case 'nullable': return code(t.elem) + 'N';
    case 'param': return t.p.name;
    case 'tuple': return 'T' + t.items.map(code).join('_');
    default: return t.k;
  }
}
const suffix = (ps: Param[], generics = 0) => (generics ? '$g' + generics : '') + ps.map(p => '$' + (p.mode === 'ref' || p.mode === 'out' ? 'r' : '') + code(p.type)).join('');

const OPS: Record<string, [string, string?]> = {
  '+': ['op_Addition', 'op_UnaryPlus'], '-': ['op_Subtraction', 'op_UnaryNegation'], '*': ['op_Multiply'], '/': ['op_Division'], '%': ['op_Modulus'], '==': ['op_Equality'], '!=': ['op_Inequality'], '<': ['op_LessThan'], '>': ['op_GreaterThan'], '<=': ['op_LessThanOrEqual'], '>=': ['op_GreaterThanOrEqual'],
  '&': ['op_BitwiseAnd'], '|': ['op_BitwiseOr'], '^': ['op_ExclusiveOr'], '<<': ['op_LeftShift'], '>>': ['op_RightShift'], '!': ['', 'op_LogicalNot'], '~': ['', 'op_OnesComplement'], '++': ['', 'op_Increment'], '--': ['', 'op_Decrement'], implicit: ['', 'op_Implicit'], explicit: ['', 'op_Explicit'], true: ['', 'op_True'], false: ['', 'op_False'],
};
export const opName = (op: string, arity: number) => (arity === 1 ? OPS[op]?.[1] : OPS[op]?.[0]) || 'op_Unknown';
