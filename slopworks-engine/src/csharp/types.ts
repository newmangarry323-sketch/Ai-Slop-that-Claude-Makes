// What the compiler knows about types and their members, and how types relate.
import type * as A from './ast';

export type Access = 'public' | 'private' | 'protected' | 'internal';
export type Const = number | string | boolean | null;

export interface TypeParam { name: string; constraints: Type[]; isClass: boolean }
export type Type =
  | { k: 'named'; def: TypeDef; args: Type[] }
  | { k: 'array'; elem: Type; rank: number }
  | { k: 'nullable'; elem: Type }
  | { k: 'param'; p: TypeParam }
  | { k: 'tuple'; items: Type[]; names: (string | undefined)[] }
  | { k: 'void' } | { k: 'null' } | { k: 'error' };
export type Named = Extract<Type, { k: 'named' }>;

export const VOID: Type = { k: 'void' }, NULL: Type = { k: 'null' }, ERROR: Type = { k: 'error' };

export interface FileCtx { path: string; usings: string[]; statics: string[]; aliases: Map<string, string>; reported: Set<string> }

interface MemberBase {
  name: string; owner: TypeDef; isStatic: boolean; access: Access;
  /** Its name in the generated JavaScript. */
  js: string;
  /** Template written straight into the output, for engine and library members. */
  inline?: string;
  virtual: boolean; abstract: boolean; override: boolean; sealed: boolean;
  doc?: string; attrs: A.Attr[]; at?: A.At;
}
export interface Field extends MemberBase { k: 'field'; type: Type; isConst: boolean; readonly: boolean; isEvent: boolean; init?: A.Expr; value?: Const; evaluating?: boolean }
export interface Prop extends MemberBase { k: 'prop'; type: Type; params: Param[]; get?: Access; set?: Access; auto: boolean; decl?: A.PropDecl }
export interface Method extends MemberBase {
  k: 'method'; tps: TypeParam[]; params: Param[]; ret: Type; isExtension: boolean;
  /** Generic, but its code doesn't need the type arguments. */
  erased: boolean;
  decl?: A.MethodDecl | A.CtorDecl | A.OperatorDecl;
}
export interface Param { name: string; type: Type; mode?: 'ref' | 'out' | 'in' | 'params'; def?: A.Expr; at?: A.At }
export type Member = Field | Prop | Method;

export class TypeDef {
  readonly members = new Map<string, Member[]>();
  readonly nested = new Map<string, TypeDef>();
  readonly derived: TypeDef[] = [];
  ctors: Method[] = [];
  ops: Method[] = [];
  base: Type | null = null;
  ifaces: Type[] = [];
  /** Type parameters, those of enclosing types first. */
  tps: TypeParam[] = [];
  delegate?: { params: Param[]; ret: Type };
  /** C# keyword this type stands behind, such as `int`. */
  prim?: string;
  via?: string;
  twoStep = false;
  abstract = false; sealed = false; isStatic = false;
  decl?: A.TypeDecl; doc?: string; attrs: A.Attr[] = [];
  access: Access = 'internal';
  self!: Named;
  constructor(readonly name: string, readonly ns: string, readonly kind: A.TypeDecl['kind'], readonly ext: boolean, readonly outer: TypeDef | null, readonly file: FileCtx) { }

  /** Name with namespace and outer types, as `GetType()` prints it. */
  get fullName(): string { return this.outer ? `${this.outer.fullName}+${this.name}` : this.ns ? `${this.ns}.${this.name}` : this.name; }
  /** Unique key: two types may share a name if they take different numbers of type arguments. */
  get id(): string { return this.fullName + (this.tps.length ? '`' + this.tps.length : ''); }
  add(m: Member) { const l = this.members.get(m.name); if (l) l.push(m); else this.members.set(m.name, [m]); }
}

export const named = (def: TypeDef, args: Type[] = []): Named => ({ k: 'named', def, args });

// --- numbers ---------------------------------------------------------------

export interface NumInfo { int: boolean; min: number; max: number; wrap(js: string): string }
const range = (min: number, max: number, wrap: (js: string) => string): NumInfo => ({ int: true, min, max, wrap });
export const NUM: Record<string, NumInfo> = {
  sbyte: range(-128, 127, x => `(${x} << 24 >> 24)`), byte: range(0, 255, x => `(${x} & 255)`),
  short: range(-32768, 32767, x => `(${x} << 16 >> 16)`), ushort: range(0, 65535, x => `(${x} & 65535)`), char: range(0, 65535, x => `(${x} & 65535)`),
  int: range(-2147483648, 2147483647, x => `(${x} | 0)`), uint: range(0, 4294967295, x => `(${x} >>> 0)`),
  long: range(-9223372036854775808, 9223372036854775807, x => `$M.trunc(${x})`), ulong: range(0, 18446744073709551615, x => `$M.trunc(${x})`),
  float: { int: false, min: -Infinity, max: Infinity, wrap: x => x }, double: { int: false, min: -Infinity, max: Infinity, wrap: x => x },
};
const WIDENS: Record<string, string> = {
  sbyte: 'short int long float double', byte: 'short ushort int uint long ulong float double', short: 'int long float double',
  ushort: 'int uint long ulong float double', char: 'ushort int uint long ulong float double', int: 'long float double',
  uint: 'long ulong float double', long: 'float double', ulong: 'float double', float: 'double', double: '',
};
export const widens = (from: string, to: string) => ` ${WIDENS[from]} `.includes(` ${to} `);

// --- questions about types ---------------------------------------------------

export const primOf = (t: Type): string | undefined => t.k === 'named' ? t.def.prim : undefined;
export const isPrim = (t: Type, name: string) => t.k === 'named' && t.def.prim === name;
export const isNum = (t: Type) => { const p = primOf(t); return p !== undefined && p in NUM; };
export const isInt = (t: Type) => { const p = primOf(t); return p !== undefined && NUM[p]?.int === true; };
export const isEnum = (t: Type) => t.k === 'named' && t.def.kind === 'enum';
export const isDelegate = (t: Type): t is Named & { readonly delegate: true } => t.k === 'named' && t.def.kind === 'delegate';
export const isInterface = (t: Type) => t.k === 'named' && t.def.kind === 'interface';
/** Structs that are objects in JavaScript, so they have to be copied when C# copies them. */
export const isStruct = (t: Type): boolean => t.k === 'tuple' || t.k === 'named' && t.def.kind === 'struct' && !t.def.prim || t.k === 'nullable' && isStruct(t.elem);
export const isValue = (t: Type): boolean => t.k === 'tuple' || t.k === 'nullable' || t.k === 'named' && (t.def.kind === 'enum' || t.def.kind === 'struct');
/** Holds a reference (or null): classes, interfaces, arrays, delegates, text. */
export const isRef = (t: Type): boolean => t.k === 'null' || t.k === 'array' || t.k === 'named' && !isValue(t) || t.k === 'param' && t.p.isClass;
/** Values that need wrapping to remember their type inside an `object`. int, bool and string don't. */
export const needsBox = (t: Type): boolean => t.k === 'param' ? !t.p.isClass : t.k === 'nullable' ? needsBox(t.elem) : isEnum(t) || isNum(t) && primOf(t) !== 'int' || t.k === 'tuple';
/** Might `t` be a struct when the program runs? */
export const mayBeStruct = (t: Type) => isStruct(t) || t.k === 'param' && !t.p.isClass;

export function same(a: Type, b: Type): boolean {
  if (a === b) return true;
  if (a.k !== b.k) return false;
  switch (a.k) {
    case 'named': { const o = b as Named; return a.def === o.def && a.args.length === o.args.length && a.args.every((x, i) => same(x, o.args[i])); }
    case 'array': return a.rank === (b as typeof a).rank && same(a.elem, (b as typeof a).elem);
    case 'nullable': return same(a.elem, (b as typeof a).elem);
    case 'param': return a.p === (b as typeof a).p;
    case 'tuple': { const o = b as typeof a; return a.items.length === o.items.length && a.items.every((x, i) => same(x, o.items[i])); }
    default: return true;
  }
}

/** Fills in type arguments. */
export function sub(t: Type, map: Map<TypeParam, Type> | null): Type {
  if (!map || !map.size) return t;
  switch (t.k) {
    case 'named': return t.args.length ? { k: 'named', def: t.def, args: t.args.map(a => sub(a, map)) } : t;
    case 'array': return { k: 'array', elem: sub(t.elem, map), rank: t.rank };
    case 'nullable': { const e = sub(t.elem, map); return e.k === 'nullable' ? e : { k: 'nullable', elem: e }; }
    case 'param': return map.get(t.p) ?? t;
    case 'tuple': return { k: 'tuple', items: t.items.map(a => sub(a, map)), names: t.names };
    default: return t;
  }
}
export const argMap = (t: Type): Map<TypeParam, Type> | null => t.k === 'named' && t.args.length ? new Map(t.def.tps.map((p, i) => [p, t.args[i] ?? ERROR])) : null;

export const mentionsParam = (t: Type, ps?: TypeParam[]): boolean => t.k === 'param' ? !ps || ps.includes(t.p) : t.k === 'named' ? t.args.some(a => mentionsParam(a, ps))
  : t.k === 'array' || t.k === 'nullable' ? mentionsParam(t.elem, ps) : t.k === 'tuple' ? t.items.some(a => mentionsParam(a, ps)) : false;

/** The type as you'd write it in C#. */
export function show(t: Type): string {
  switch (t.k) {
    case 'named': {
      const base = t.def.prim ?? (t.def.outer ? show(named(t.def.outer)) + '.' : '') + t.def.name;
      return t.args.length ? `${base}<${t.args.slice(t.def.outer?.tps.length ?? 0).map(show).join(', ')}>`.replace('<>', '') : base;
    }
    case 'array': return `${show(t.elem)}[${','.repeat(t.rank - 1)}]`;
    case 'nullable': return show(t.elem) + '?';
    case 'param': return t.p.name;
    case 'tuple': return `(${t.items.map((x, i) => show(x) + (t.names[i] ? ' ' + t.names[i] : '')).join(', ')})`;
    case 'void': return 'void';
    case 'null': return 'null';
    default: return '?';
  }
}
export const showParams = (ps: Param[]) => ps.map(p => (p.mode ? p.mode + ' ' : '') + show(p.type) + ' ' + p.name).join(', ');
export const showMethod = (m: Method) => `${m.name}${m.tps.length ? `<${m.tps.map(p => p.name).join(', ')}>` : ''}(${showParams(m.params)})`;

const COVARIANT = new Set(['IEnumerable', 'IEnumerator', 'IReadOnlyList', 'IReadOnlyCollection', 'IGrouping', 'IOrderedEnumerable']);
/** Can a list of `a` be used where a list of `b` is expected, and so on? */
function argsFit(def: TypeDef, a: Type[], b: Type[], up: (x: Type, y: Type) => boolean): boolean {
  return a.every((x, i) => same(x, b[i]) || x.k === 'error' || b[i].k === 'error' || (def.kind === 'delegate'
    ? def.name === 'Func' && i === a.length - 1 || def.name === 'Converter' && i === 1 ? isRef(x) && up(x, b[i]) : isRef(b[i]) && up(b[i], x)
    : COVARIANT.has(def.name) ? isRef(x) && up(x, b[i]) : (def.name === 'IComparer' || def.name === 'IComparable') && isRef(b[i]) && up(b[i], x)));
}

/** Types the compiler itself needs, looked up once when the library is loaded. */
export interface Core {
  object: Type; string: Type; bool: Type; int: Type; uint: Type; long: Type; float: Type; double: Type; char: Type; array: Type; enum: Type; delegate: Type; valueType: Type; type: Type; exception: Type;
  enumerable: TypeDef; enumerator: TypeDef; enumerablePlain: TypeDef; enumeratorPlain: TypeDef; ilist: TypeDef; ireadonlylist: TypeDef; icollection: TypeDef; ireadonlycollection: TypeDef; disposable: Type;
}

export class Relations {
  constructor(readonly core: Core) { }

  baseOf(t: Type): Type | null {
    switch (t.k) {
      case 'named': return t.def.base ? sub(t.def.base, argMap(t)) : t.def.prim === 'object' || t.def.kind === 'interface' ? null
        : t.def.kind === 'enum' ? this.core.enum : t.def.kind === 'delegate' ? this.core.delegate : t.def.kind === 'struct' ? this.core.valueType : this.core.object;
      case 'array': return this.core.array;
      case 'tuple': return this.core.valueType;
      case 'param': return t.p.constraints.find(c => c.k === 'named' && c.def.kind === 'class') ?? this.core.object;
      default: return null;
    }
  }
  interfacesOf(t: Type): Type[] {
    switch (t.k) {
      case 'named': { const m = argMap(t); return t.def.ifaces.map(i => sub(i, m)); }
      case 'array': return t.rank > 1 ? [] : [this.core.ilist, this.core.ireadonlylist].map(d => named(d, [t.elem]));
      case 'param': return t.p.constraints.filter(isInterface);
      default: return [];
    }
  }
  /** `t` and everything it inherits from or implements, nearest first. */
  *ancestors(t: Type, seen = new Set<string>()): Generator<Type> {
    const key = show(t); if (seen.has(key)) return; seen.add(key);
    yield t;
    const base = this.baseOf(t); if (base) yield* this.ancestors(base, seen);
    for (const i of this.interfacesOf(t)) yield* this.ancestors(i, seen);
  }
  /** `t` seen as `def`: List<int> seen as IEnumerable is IEnumerable<int>. */
  as(t: Type, def: TypeDef): Named | null {
    for (const a of this.ancestors(t)) if (a.k === 'named' && a.def === def) return a;
    return null;
  }
  /** Can a reference to `a` be stored in a variable of type `b` without a cast? */
  inherits(a: Type, b: Type): boolean {
    if (same(a, b) || a.k === 'error' || b.k === 'error') return true;
    if (a.k === 'null') return isRef(b) || b.k === 'nullable';
    if (isPrim(b, 'object')) return true;
    if (a.k === 'array' && b.k === 'array') return a.rank === b.rank && isRef(a.elem) && isRef(b.elem) && this.inherits(a.elem, b.elem);
    if (b.k !== 'named') return false;
    for (const x of this.ancestors(a)) if (x.k === 'named' && x.def === b.def && argsFit(b.def, x.args, b.args, (p, q) => this.inherits(p, q))) return true;
    return false;
  }
  isException(t: Type) { return this.inherits(t, this.core.exception); }
}
