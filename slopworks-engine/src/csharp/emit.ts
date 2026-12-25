// Writes C# classes, structs, interfaces and enums as JavaScript.
import type * as A from './ast';
import type { Declarer, Report, TypeTable } from './declare';
import { FileOut, mark, text, variable } from './out';
import { CLEAR, Fn, NO_SCAN, scan } from './scope';
import { Stmts } from './stmts';
import { type Field, type Member, type Method, type Prop, type Type, type TypeDef, VOID, isStruct } from './types';

const PAIRS: Record<string, string> = { '==': '!=', '!=': '==', '<': '>', '>': '<', '<=': '>=', '>=': '<=' };

export class Emitter extends Stmts {
  /** The types each type mentions, to start static values in an order that works. */
  readonly mentions = new Map<TypeDef, Set<TypeDef>>();
  private readonly defOf = new Map<A.TypeDecl, TypeDef>();
  private statics: string[] = []; private zeros: string[] = [];
  constructor(table: TypeTable, declarer: Declarer, report: Report) { super(table, declarer, report); for (const d of table.all) this.defOf.set(d.decl!, d); }

  unit(unit: A.CompilationUnit): { out: FileOut; body: string } {
    this.out = new FileOut(); return { body: unit.types.map(t => this.type(this.defOf.get(t)!)).join(''), out: this.out };
  }

  private type(def: TypeDef): string {
    const d = def.decl!, { def: d0, file, uses, lets, own, mtps, fn, statics, zeros, line } = this;
    Object.assign(this, { def, file: def.file, uses: new Set(), lets: new Map(), own: '', mtps: [], statics: [], zeros: [], line: d.at.line, fn: new Fn(null, 'init', true, null, NO_SCAN), flow: CLEAR }); this.mentions.set(def, this.uses);
    this.attributes(d.attrs);
    const info = [`n:${text(def.id)}`, `s:${text(def.name)}`, `k:"${def.kind}"`], params = def.tps.map(p => '$$' + p.name).join(','); let build = 'null';
    if (def.tps.length) info.push(`p:${def.tps.length}`);
    if (def.kind === 'enum') {
      const ms = [...def.members.values()].flat() as Field[]; ms.forEach(m => this.checkConst(m));
      info.push(`e:[${ms.map(m => `[${text(m.name)},${this.constant(m)}]`).join(',')}]`); if (def.attrs.some(a => a.name === 'Flags')) info.push('f:true');
    } else if (def.kind !== 'delegate') {
      if (def.ifaces.length) { this.early++; info.push(`i:(${params})=>[${def.ifaces.map(i => this.tok(i)).join(',')}]`); this.early--; }
      const a = this.declarer.aliases.get(def); if (a) info.push(`a:${JSON.stringify(a)}`);
      if (def.kind !== 'interface') build = this.classOf(def, params);
    }
    Object.assign(this, { def: d0, file, uses, lets, own, mtps, fn, statics, zeros, line });
    return `${mark(d.at.line)}$rt.def({${info.join(',')}},${build});`;
  }

  private classOf(def: TypeDef, params: string): string {
    const decl = def.decl!, struct = def.kind === 'struct', name = variable(def.name), byDecl = new Map<unknown, Member>(); if (def.tps.length) this.own = name;
    for (const list of def.members.values()) for (const m of list) if (m.k !== 'field' && m.decl) byDecl.set(m.decl, m);
    const parts: { js: string; t: Type }[] = [], starts: string[] = [], mine = def.ctors; let out = '', head = '', starter = '';
    if (struct) this.checkSelf(def);
    // A struct's values are set by its JavaScript constructor, so its starting values wait for the C# ones.
    const place = (js: string, t: Type, init: A.Expr | undefined, isStatic: boolean, at: A.At): string => {
      this.line = at.line; const mk = mark(at.line);
      if (isStatic) {
        const late = isStruct(t) && !(t.k === 'named' && t.def.ext) || t.k === 'param' || t.k === 'tuple'; if (late) this.zeros.push(`${this.cls(def.self)}.${js}=${this.zero(t)};`);
        let s = `${mk}static ${js}=${late ? 'null' : this.zero(t)};`; if (init) { const n = '$s' + this.statics.length; this.statics.push(n); s += `static ${n}(){${this.cls(def.self)}.${js}=${this.initial(init, t, true, at)};}`; } return s;
      }
      if (struct) { parts.push({ js, t }); if (init) starts.push(`this.${js}=${this.initial(init, t, false, at)};`); return ''; }
      return `${mk}${js}=${init ? this.initial(init, t, false, at) : this.zero(t)};`;
    };
    for (const m of decl.members) {
      this.line = m.at.line; this.attributes(m.attrs);
      switch (m.k) {
        case 'field': for (const d of m.decls) {
          const f = def.members.get(d.name)?.find(x => x.k === 'field' && x.at!.start === d.at.start) as Field | undefined; if (!f) continue;
          if (f.isConst) this.checkConst(f); else out += place(f.js, f.type, f.init, f.isStatic, d.at);
        } break;
        case 'prop': { const p = byDecl.get(m) as Prop | undefined; if (p && !m.isEvent) out += this.prop(def, p, m, place); break; }
        case 'method': { const f = byDecl.get(m) as Method | undefined; if (f && m.body && !f.abstract) out += mark(m.at.line) + this.method(def, f, f.js, m.body, `'${m.name}'`); break; }
        case 'ctor': {
          const c = mine.find(x => x.decl === m), body = m.body ?? { k: 'block' as const, stmts: [], at: m.at };
          if (m.mods.includes('static')) { const f = this.func({ kind: 'ctor', isStatic: true, ret: VOID, params: [], body, at: m.at, what: 'This' }); out += `${mark(m.at.line)}static $c0()${f.js}`; starter = '$c0'; break; }
          if (!c) break; if (!m.body) this.err('CS0501', `The constructor of '${def.name}' has no body. Add { } after it`, m.at);
          const f = this.func({ kind: 'ctor', isStatic: false, ret: VOID, params: c.params, body, at: m.at, what: 'This', before: () => (struct && m.chain?.kind !== 'this' ? '\x04' : '') + this.chained(def, m), after: 'return this;' });
          out += `${mark(m.at.line)}${c.js}(${f.names})${f.js}`; break;
        }
        case 'operator': {
          const o = def.ops.find(x => x.decl === m); if (!o || !m.body) break;
          if (!m.mods.includes('static') || !m.mods.includes('public')) this.err('CS0558', `The operator ${m.op} has to be 'public static'`, m.at);
          const other = PAIRS[m.op]; if (other && m.params.length === 2 && !def.ops.some(x => x.name === other)) this.err('CS0216', `A type with its own ${m.op} also needs its own ${other}`, m.at);
          out += mark(m.at.line) + this.method(def, o, o.js, m.body, `The operator ${m.op}`); break;
        }
        case 'typedecl': out += `${mark(m.decl.at.line)}static{${this.type(this.defOf.get(m.decl)!)}}`; break;
      }
    }
    if (struct) {
      const self = this.cls(def.self); head = `constructor(${parts.map((p, i) => `$${i}=${this.zero(p.t)}`).join(',')}){${parts.map((p, i) => `this.${p.js}=$${i};`).join('')}}$clone(){return new ${self}(${parts.map(p => this.keep(this.val(p.t, 'this.' + p.js, decl.at))).join(',')});}`;
      out = out.replace(/\x04/g, () => starts.join(''));
    } else if (!mine.length) { const need = this.baseNeeds(def.self); if (need) this.err('CS7036', need, decl.at); }
    if (this.zeros.length) out += `static $sd(){${this.zeros.join('')}}`;
    if (this.statics.length || starter) out += `static $cctor(){${[...this.statics, ...starter ? [starter] : []].map(s => `${this.cls(def.self)}.${s}();`).join('')}}`;
    let base = ''; if (!struct) { this.early++; base = ` extends ${def.base ? this.cls(def.base) : '$rt.Obj'}`; if (def.base?.k === 'named' && def.base.def.ext && def.base.args.length) head = `constructor(){super(${def.base.args.map(a => this.tok(a)).join(',')});}`; this.early--; }
    const js = `class ${name}${base}{${head}${out}}`; return this.lets.size ? `(${params})=>{let ${[...this.lets.values()].join(',')};return ${js}}` : `(${params})=>${js}`;
  }

  /** The value a field starts with. */
  private initial(e: A.Expr, t: Type, isStatic: boolean, at: A.At): string {
    const { pending, fn, flow } = this, mine = this.fn = new Fn(null, 'init', isStatic, null, scan(e)); this.pending = []; this.flow = CLEAR; this.line = at.line;
    const js = this.at(e.at.line) + this.keep(this.to(this.value(e), t)), vars = [...mine.temps, ...this.pending]; Object.assign(this, { pending, fn, flow });
    return vars.length ? `(()=>{let ${vars.join(',')};return (${js});})()` : js;
  }
  private checkConst(f: Field) {
    if (!f.init) return; const { fn } = this; this.fn = new Fn(null, 'init', true, null, NO_SCAN); this.line = f.at!.line;
    const v = this.value(f.init), t = f.owner.kind === 'enum' ? this.C.int : f.type; this.fn = fn; if (v.t.k === 'error') return;
    const x = f.owner.kind === 'enum' ? this.explicit(v, t) ?? this.to(v, t) : this.to(v, t);
    if (x.t.k !== 'error' && x.c === undefined && v.t.k !== 'null') this.err('CS0133', `The value of a const has to be known before the game runs. Use 'static readonly' instead of 'const' to allow this`, f.init.at);
  }
  /** A struct inside itself would never end. */
  private checkSelf(def: TypeDef) {
    const seen = new Set<TypeDef>(), walk = (d: TypeDef): boolean => { if (seen.has(d)) return false; seen.add(d); return [...d.members.values()].flat().some(m => !m.isStatic && (m.k === 'field' || m.k === 'prop' && m.auto) && m.type.k === 'named' && m.type.def.kind === 'struct' && !m.type.def.ext && (m.type.def === def || walk(m.type.def))); };
    if (walk(def)) this.err('CS0523', `'${def.name}' contains itself, so it would never end. Make it a class`, def.decl!.at);
  }
  private attributes(list: A.Attr[]) {
    for (const a of list) { const node = (name: string): Extract<A.TypeNode, { k: 'tname' }> => ({ k: 'tname', name, qual: a.qual, args: [], at: a.at }), ctx = this.ctx(); if (!this.declarer.lookup(node(a.name), ctx) && !this.declarer.lookup(node(a.name + 'Attribute'), ctx)) this.declarer.unknownType(node(a.name), ctx); }
  }

  private method(def: TypeDef, m: Method, js: string, body: A.Block | A.Expr, what: string, prefix = ''): string {
    const f = this.func({ kind: 'method', isStatic: m.isStatic, ret: m.ret, params: m.params, tps: m.tps, body, at: m.at!, what }), s = m.isStatic ? 'static ' : '', all = [...m.tps.map(p => '$$' + p.name), ...f.names ? [f.names] : []].join(',');
    if (!f.item) return `${s}${prefix}${js}(${all})${f.js}`;
    return `${s}${prefix}${js}(${all}){return ${this.out.rt(f.plain ? 'seq' : 'enu')}(${m.isStatic ? 'null' : 'this'},${this.cls(def.self)}${m.isStatic ? '' : '.prototype'}.${js}$y,[${all}]);}${s}*${js}$y(${all})${f.js}`;
  }

  private prop(def: TypeDef, p: Prop, m: A.PropDecl, place: (js: string, t: Type, init: A.Expr | undefined, isStatic: boolean, at: A.At) => string): string {
    if (p.abstract) return '';
    if (p.auto && !p.virtual) return place(p.js, p.type, m.init, p.isStatic, m.at);
    let out = p.auto ? place('$b_' + p.js, p.type, m.init, p.isStatic, m.at) : '';
    const above = p.override ? this.inherited(def, p) : null, mk = mark(m.at.line);
    if (p.auto) { out += `${mk}get ${p.js}(){return this.$b_${p.js};}`; if (m.set) out += `set ${p.js}($v){this.$b_${p.js}=$v;}`; }
    else {
      if (m.init) this.err('CS8050', `Only properties written as { get; set; } can have a starting value`, m.init.at);
      const as = (a: A.Accessor, set: boolean): string => {
        if (!a.body) { this.err('CS0501', `The '${set ? 'set' : 'get'}' of '${m.name}' has no body, but the other half has one. Give both a body, or neither`, a.at); return ''; }
        const f: Method = { ...p, k: 'method', tps: [], ret: set ? VOID : p.type, params: set ? [...p.params, { name: 'value', type: p.type, at: a.at }] : p.params, isExtension: false, erased: false, decl: undefined, at: a.at };
        return mark(a.at.line) + this.method(def, f, m.params ? `${set ? 'set' : 'get'}_${p.js}` : p.js, a.body, `The '${set ? 'set' : 'get'}' of ${m.params ? '[ ]' : `'${m.name}'`}`, m.params ? '' : set ? 'set ' : 'get ');
      };
      if (m.get) out += as(m.get, false); if (m.set) out += as(m.set, true);
    }
    // JavaScript would lose the half that isn't replaced.
    if (above && !m.params) { if (!m.get && above.get) out += `get ${p.js}(){return super.${p.js};}`; if (!m.set && above.set) out += `set ${p.js}($v){super.${p.js}=$v;}`; }
    return out;
  }
  private inherited(def: TypeDef, p: Prop): Prop | null {
    const out: Prop[] = []; for (let b = this.R.baseOf(def.self); b?.k === 'named'; b = this.R.baseOf(b)) for (const m of b.def.members.get(p.name) ?? []) if (m.k === 'prop' && m.js === p.js) out.push(m);
    return out.length ? { ...out[0], get: out.find(x => x.get)?.get, set: out.find(x => x.set)?.set } : null;
  }

  /** `: base(…)`, `: this(…)`, or the call C# adds by itself. */
  private chained(def: TypeDef, m: A.CtorDecl): string {
    const args = m.chain ? this.args(m.chain.args) : [], done = (js: string) => js ? js + ';' : '';
    if (m.chain?.kind === 'this') return done(this.construct(def.self, args, m.at, 'this').js);
    if (def.kind === 'struct' || !def.base) { if (args.length) this.err('CS1729', `'${def.name}' has no base class that takes values`, m.at); return ''; }
    if (!m.chain) { const need = this.baseNeeds(def.self); if (need) { this.err('CS7036', need.replace(/\. Give .*$/, `. Add it after the brackets: ${def.name}(…) : base(…)`), m.at); return ''; } }
    return def.base.k === 'named' ? done(this.construct(def.base, args, m.at, 'super').js) : '';
  }
}
