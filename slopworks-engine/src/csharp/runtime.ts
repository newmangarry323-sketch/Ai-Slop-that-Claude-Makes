// What translated scripts lean on while they run: types, boxing, equality, delegates,
// iterators, and loading the scripts themselves.
import { numberText, type NumKind } from './format';
import * as X from './lib/exceptions';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
type Kind = 'num' | 'bool' | 'char' | 'string' | 'object' | 'enum' | 'struct' | 'class' | 'interface' | 'delegate' | 'array' | 'nullable' | 'tuple' | 'void';
export type Class = (new () => Any) & { $t?: Type; $all?: Set<Type>; prototype: Any };

const ARRAYS: Record<string, new (n: number) => Any> = { sbyte: Int8Array, byte: Uint8Array, short: Int16Array, ushort: Uint16Array, char: Uint16Array, int: Int32Array, uint: Uint32Array, float: Float32Array, long: Float64Array, ulong: Float64Array, double: Float64Array };

/** A type at run time. Doubles as `System.Type`, so `typeof(X)` and `GetType()` give one. */
export class Type {
  cls: Class | null = null;
  /** For an enum: names and values in order of value. */
  members: [string, number][] | null = null;
  flags = false;
  /** Interfaces this interface extends. */
  extends: (() => Type[]) | null = null;
  constructor(readonly Name: string, readonly FullName: string, readonly kind: Kind, readonly args: Type[] = [], readonly prim: string = '') { }

  get text(): string { return this.kind === 'array' ? `${this.args[0].text}[${','.repeat(this.FullName.length)}]` : this.FullName + (this.args.length ? `[${this.args.map(a => a.text).join(',')}]` : ''); }
  get BaseType(): Type | null { const p = this.cls && Object.getPrototypeOf(this.cls); return p ? typeOfClass(p) : null; }
  get IsEnum() { return this.kind === 'enum'; }
  IsSubclassOf(o: Type) { return this !== o && !!this.cls && !!o.cls && this.cls.prototype instanceof o.cls; }
  IsAssignableFrom(o: Type) { return o === this || this === T.object || o.IsSubclassOf(this) || !!o.cls?.$all?.has(this); }
  IsInstanceOfType(o: Any) { return this.is(o); }
  ToString() { return this.text; }
  Equals(o: unknown) { return this === o; }
  GetHashCode() { return idOf(this); }

  /** `x is T`, for a value typed as object. */
  is(x: Any): boolean {
    if (x === null || x === undefined) return false;
    switch (this.kind) {
      case 'num': return this.prim === 'int' ? typeof x === 'number' : x instanceof Box && x.t === this;
      case 'char': case 'enum': case 'tuple': return x instanceof Box && x.t === this;
      case 'bool': return typeof x === 'boolean';
      case 'string': return typeof x === 'string';
      case 'object': return true;
      case 'struct': case 'class': if (ODD[this.FullName]) return ODD[this.FullName](x); return typeof this.cls === 'function' && x instanceof this.cls && (!this.args.length || !x.T || x.T === this.args[0]);
      case 'interface': { const all = x.constructor.$all as Set<Type> | undefined; return all ? all.has(this) : duck(this, x); }
      case 'delegate': return typeof x === 'function';
      case 'nullable': return this.args[0].is(x);
      case 'array': { const t = x.$t as Type | undefined, C = ARRAYS[this.args[0].prim]; return t ? t === this || this.args[0] === T.object && Array.isArray(x) || t.args[0].IsSubclassOf(this.args[0]) || this.args[0].kind === 'interface' && !!t.args[0].cls?.$all?.has(this.args[0]) : C ? x.constructor === C : x instanceof MDArray ? arrayOf(x.t, x.d.length) === this : Array.isArray(x); }
      default: return false;
    }
  }
  /** `default(T)` */
  def(): Any {
    switch (this.kind) {
      case 'num': case 'enum': case 'char': return 0;
      case 'bool': return false;
      case 'struct': return new this.cls!();
      case 'tuple': { const t = new Tup(this.args.length); this.args.forEach((a, i) => { (t as Any)['Item' + (i + 1)] = a.def(); }); return t; }
      default: return null;
    }
  }
  /** Text of a value known to be of this type. */
  str(x: Any): string {
    if (x === null || x === undefined) return '';
    switch (this.kind) {
      case 'num': return numberText(x, this.prim as NumKind);
      case 'bool': return x ? 'True' : 'False';
      case 'char': return String.fromCharCode(x);
      case 'string': return x;
      case 'enum': return enumText(this, x);
      case 'nullable': return this.args[0].str(x);
      case 'tuple': return `(${this.args.map((a, i) => a.str(x['Item' + (i + 1)])).join(', ')})`;
      case 'array': return this.text;
      case 'delegate': return this.text;
      default: return str(x);
    }
  }
  /** `(T)x`, from object. */
  cast(x: Any): Any {
    if (x === null || x === undefined) { if (this.kind === 'num' || this.kind === 'bool' || this.kind === 'char' || this.kind === 'enum' || this.kind === 'struct' || this.kind === 'tuple') return X.fail(X.NullReferenceException); return null; }
    if (this.kind === 'nullable') return this.args[0].cast(x);
    if (this.is(x)) return x instanceof Box ? x.v : x;
    if (this.kind === 'enum' && typeof x === 'number') return x;
    if (this.prim === 'int' && x instanceof Box && x.t.kind === 'enum') return x.v;
    return X.fail(X.InvalidCastException, `Unable to cast object of type '${typeOf(x).text}' to type '${this.text}'.`);
  }
  /** `x as T` */
  as(x: Any): Any { return this.is(x) ? x instanceof Box ? x.v : x : null; }
  /** As an object. Text, bool and int stay as they are. */
  box(x: Any): Any {
    if (x === null || x === undefined) return null;
    switch (this.kind) {
      case 'num': return this.prim === 'int' ? x : new Box(x, this);
      case 'enum': case 'char': case 'tuple': return new Box(x, this);
      case 'nullable': return this.args[0].box(x);
      default: return x;
    }
  }
  /** `new T[n]` */
  arr(n: number): Any {
    if (n < 0) X.fail(X.OverflowException);
    const C = ARRAYS[this.prim] ?? (this.kind === 'enum' ? Int32Array : null);
    if (C) { const a = new C(n); if (this.kind === 'enum' || this.prim.endsWith('long')) Object.defineProperty(a, '$t', { value: arrayOf(this) }); return a; } // others can be told apart by their class
    const a = new Array(n);
    if (this.kind === 'struct' || this.kind === 'tuple') for (let i = 0; i < n; i++) a[i] = this.def(); else a.fill(this.kind === 'bool' ? false : null);
    if (this.kind !== 'bool' && this.kind !== 'object') Object.defineProperty(a, '$t', { value: arrayOf(this), enumerable: false });
    return a;
  }
  /** An array holding these values. */
  from(items: ArrayLike<Any>): Any { const a = this.arr(items.length); for (let i = 0; i < items.length; i++) a[i] = items[i]; return a; }
  /** `new T()` */
  make(): Any { if (this.kind !== 'class' && this.kind !== 'struct') return this.def(); const o = new this.cls!(); return o.$ctor ? o.$ctor() : o; }
}

/** A number, letter, enum or tuple kept as an object, with its type. */
export class Box {
  constructor(readonly v: Any, readonly t: Type) { }
  Equals(o: Any): boolean { return o instanceof Box && o.t === this.t && eq(this.v, o.v); }
  GetHashCode(): number { return hash(this.v); }
  ToString(): string { return this.t.str(this.v); }
}

/** Several values together: `(1, "two")`. */
export class Tup {
  Item1: Any; Item2: Any; Item3: Any; Item4: Any; Item5: Any; Item6: Any; Item7: Any;
  constructor(readonly n: number, a: Any = null, b: Any = null, c: Any = null, d: Any = null, e: Any = null, f: Any = null, g: Any = null) { this.Item1 = a; this.Item2 = b; this.Item3 = c; this.Item4 = d; this.Item5 = e; this.Item6 = f; this.Item7 = g; }
  $clone() { return new Tup(this.n, cp(this.Item1), cp(this.Item2), cp(this.Item3), cp(this.Item4), cp(this.Item5), cp(this.Item6), cp(this.Item7)); }
  $list(): Any[] { return [this.Item1, this.Item2, this.Item3, this.Item4, this.Item5, this.Item6, this.Item7].slice(0, this.n); }
  Equals(o: Any): boolean { return o instanceof Tup && o.n === this.n && this.$list().every((x, i) => eq(x, o.$list()[i])); }
  GetHashCode(): number { return this.$list().reduce((h, x) => Math.imul(h, 31) + hash(x) | 0, 7); }
  CompareTo(o: Any): number { const a = this.$list(), b = o.$list(); for (let i = 0; i < a.length; i++) { const c = compare(a[i], b[i]); if (c) return c; } return 0; }
}

/** An array with more than one dimension. */
export class MDArray {
  constructor(readonly a: Any, readonly d: number[], readonly t: Type) { }
  get length() { return this.a.length; }
  i2(i: number, j: number) { const w = this.d[1]; if (i < 0 || j < 0 || i >= this.d[0] || j >= w) X.fail(X.IndexOutOfRangeException); return i * w + j; }
  i3(i: number, j: number, k: number) { const [x, y, z] = this.d; if (i < 0 || j < 0 || k < 0 || i >= x || j >= y || k >= z) X.fail(X.IndexOutOfRangeException); return (i * y + j) * z + k; }
  [Symbol.iterator]() { return this.a[Symbol.iterator](); }
}

// --- the types behind the keywords -------------------------------------------

const num = (prim: string, name: string) => new Type(name, 'System.' + name, 'num', [], prim);
export const T = {
  object: new Type('Object', 'System.Object', 'object', [], 'object'), string: new Type('String', 'System.String', 'string', [], 'string'), bool: new Type('Boolean', 'System.Boolean', 'bool', [], 'bool'), char: new Type('Char', 'System.Char', 'char', [], 'char'), void: new Type('Void', 'System.Void', 'void'),
  int: num('int', 'Int32'), uint: num('uint', 'UInt32'), long: num('long', 'Int64'), ulong: num('ulong', 'UInt64'), short: num('short', 'Int16'), ushort: num('ushort', 'UInt16'), byte: num('byte', 'Byte'), sbyte: num('sbyte', 'SByte'), float: num('float', 'Single'), double: num('double', 'Double'),
};
const made = new Map<string, Type>();
const uids = new WeakMap<object, number>(); let nextId = 1;
/** A number for telling objects apart; also the hash code of plain objects. */
export function idOf(o: object): number { let n = uids.get(o); if (!n) uids.set(o, n = nextId++); return n; }
const once = (key: string, make: () => Type) => { let t = made.get(key); if (!t) made.set(key, t = make()); return t; };
const keyOf = (args: Type[]) => args.map(idOf).join(',');
export const arrayOf = (t: Type, rank = 1) => once(`[${rank}]${idOf(t)}`, () => new Type(t.Name + `[${','.repeat(rank - 1)}]`, ' '.repeat(rank - 1), 'array', [t]));
export const nullableOf = (t: Type) => once('?' + idOf(t), () => new Type('Nullable`1', 'System.Nullable`1', 'nullable', [t]));
export const tupleOf = (...ts: Type[]) => once('()' + keyOf(ts), () => new Type('ValueTuple`' + ts.length, 'System.ValueTuple`' + ts.length, 'tuple', ts));

// --- values ----------------------------------------------------------------------

export function str(x: Any): string {
  switch (typeof x) {
    case 'string': return x;
    case 'number': return numberText(x, Number.isInteger(x) ? 'int' : 'double');
    case 'boolean': return x ? 'True' : 'False';
    case 'object': if (x === null) return ''; return typeof x.ToString === 'function' ? x.ToString() ?? '' : typeOf(x).text;
    case 'function': return typeOf(x).text;
    default: return '';
  }
}
export function eq(a: Any, b: Any): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return a == b;
  return typeof a === 'object' ? typeof a.Equals === 'function' && a.Equals(b) === true : typeof a === 'function' ? sameDelegate(a, b) : a !== a && b !== b;
}
export function hash(x: Any): number {
  switch (typeof x) {
    case 'number': return Number.isInteger(x) ? x | 0 : Math.fround(x) * 1000003 | 0;
    case 'string': { let h = 5381; for (let i = 0; i < x.length; i++) h = Math.imul(h, 33) ^ x.charCodeAt(i); return h; }
    case 'boolean': return x ? 1 : 0;
    default: return x == null ? 0 : typeof x.GetHashCode === 'function' ? x.GetHashCode() : idOf(x);
  }
}
/** Smaller, equal or larger: -1, 0 or 1. */
export function compare(a: Any, b: Any): number {
  if (a === b) return 0;
  if (a == null) return b == null ? 0 : -1;
  if (b == null) return 1;
  if (typeof a === 'object') {
    if (a instanceof Box) return compare(a.v, b.v);
    const f = a.CompareTo ?? b.CompareTo; if (!f) return X.fail(X.InvalidOperationException, 'Failed to compare two elements in the array.');
    return a.CompareTo ? a.CompareTo(b) : -b.CompareTo(a);
  }
  return a < b ? -1 : a > b ? 1 : a === b ? 0 : a !== a ? (b !== b ? 0 : -1) : 1;
}
/** Copies structs; leaves everything else alone. */
export const cp = (x: Any): Any => x !== null && typeof x === 'object' && x.$clone !== undefined ? x.$clone() : x;

export function typeOf(x: Any): Type {
  switch (typeof x) { case 'number': return Number.isInteger(x) ? T.int : T.double; case 'string': return T.string; case 'boolean': return T.bool; case 'function': return x.$t instanceof Type ? x.$t : ext('System.Action', 'delegate', null, []); }
  if (x instanceof Box) return x.t;
  if (x instanceof MDArray) return arrayOf(x.t, x.d.length);
  if (ArrayBuffer.isView(x)) { if ((x as Any).$t) return (x as Any).$t; for (const k of ['int', 'float', 'double', 'byte', 'char', 'uint', 'short', 'sbyte']) if (x.constructor === ARRAYS[k]) return arrayOf((T as Any)[k]); }
  if (Array.isArray(x)) return (x as Any).$t ?? arrayOf(typeof x[0] === 'boolean' ? T.bool : T.object);
  if (x instanceof Type) return ext('System.RuntimeType', 'class', null, []);
  return typeOfClass(x.constructor, x) ?? T.object;
}
/** The type of a class from the library, the engine or a script. */
function typeOfClass(C: Any, o?: Any): Type | null {
  if (Object.prototype.hasOwnProperty.call(C, '$t')) return C.$t;
  const args: Type[] = o ? [o.T ?? o.K, o.V].filter(t => t instanceof Type) : [];
  if (Object.prototype.hasOwnProperty.call(C, '$full')) { const t = ext(C.$full, C.prototype.$clone ? 'struct' : 'class', C, args); if (!args.length) C.$t = t; return t; }
  const up = Object.getPrototypeOf(C); return up && up !== Function.prototype ? typeOfClass(up, o) : null;
}

/** Classes that JavaScript's own values belong to. */
const ODD: Record<string, (x: Any) => boolean> = {
  'System.Array': x => Array.isArray(x) || ArrayBuffer.isView(x) || x instanceof MDArray, 'System.Enum': x => x instanceof Box && x.t.kind === 'enum', 'System.Delegate': x => typeof x === 'function', 'System.Type': x => x instanceof Type,
  'System.ValueType': x => typeof x === 'number' || typeof x === 'boolean' || x instanceof Box || typeOf(x).kind === 'struct',
};
const DUCK: Record<string, (x: Any) => boolean> = {
  IEnumerable: x => typeof x === 'string' || Array.isArray(x) || ArrayBuffer.isView(x) || typeof x.GetEnumerator === 'function', IEnumerator: x => typeof x.MoveNext === 'function',
  IComparable: x => typeof x !== 'object' || x instanceof Box || typeof x.CompareTo === 'function', IEquatable: x => typeof x !== 'object' || x instanceof Box || typeof x.Equals === 'function', IFormattable: x => typeof x === 'number' || x instanceof Box, IDisposable: x => typeof x.Dispose === 'function',
  ICollection: x => Array.isArray(x) || ArrayBuffer.isView(x) || x.Count !== undefined, IList: x => Array.isArray(x) || ArrayBuffer.isView(x) || typeof x.get_Item === 'function' && x._a !== undefined, IReadOnlyList: x => DUCK.IList(x), IReadOnlyCollection: x => DUCK.ICollection(x),
  IDictionary: x => typeof x.ContainsKey === 'function', IReadOnlyDictionary: x => typeof x.ContainsKey === 'function', ISet: x => typeof x.UnionWith === 'function', ICloneable: x => typeof x === 'string' || Array.isArray(x),
};
/** Does something from the library fit an interface? Judged by what it can do. */
function duck(t: Type, x: Any): boolean {
  const f = DUCK[t.Name.replace(/`.*/, '')]; if (!f || !f(x)) return false;
  const a = t.args[0]; return !a || !(x.T instanceof Type) || x.T === a || a === T.object;
}

// --- enums -------------------------------------------------------------------------

export function enumText(t: Type, v: number): string {
  const ms = t.members ?? [];
  for (const [n, x] of ms) if (x === v) return n;
  if (t.flags && v !== 0) {
    const names: string[] = []; let rest = v;
    for (let i = ms.length - 1; i >= 0; i--) { const [n, x] = ms[i]; if (x !== 0 && (rest & x) === x) { names.unshift(n); rest &= ~x; } }
    if (rest === 0) return names.join(', ');
  }
  return String(v);
}

// --- delegates -----------------------------------------------------------------------

type Fn = ((...a: Any[]) => Any) & { $o?: Any; $m?: Any; $list?: Fn[] };
/** A method together with the object it belongs to. */
export function bind(o: Any, f: Fn): Fn { if (o == null) X.fail(X.NullReferenceException); const g = f.bind(o) as Fn; g.$o = o; g.$m = f; return g; }
export const sameDelegate = (a: Fn | null, b: Fn | null): boolean => {
  if (a === b) return true; if (!a || !b) return a == b;
  if (a.$list || b.$list) return !!a.$list && !!b.$list && a.$list.length === b.$list.length && a.$list.every((f, i) => sameDelegate(f, b.$list![i]));
  return a.$m !== undefined && a.$m === b.$m && a.$o === b.$o;
};
export const calls = (f: Fn | null): Fn[] => f ? f.$list ?? [f] : [];
function many(list: Fn[]): Fn | null {
  if (list.length < 2) return list[0] ?? null;
  const g = ((...a: Any[]) => { let r; for (const f of list) r = f(...a); return r; }) as Fn; g.$list = list; return g;
}
export const combine = (a: Fn | null, b: Fn | null) => !a ? b : !b ? a : many([...calls(a), ...calls(b)]);
export function remove(a: Fn | null, b: Fn | null): Fn | null {
  const x = calls(a), y = calls(b); if (!y.length) return a;
  for (let i = x.length - y.length; i >= 0; i--) if (y.every((f, j) => sameDelegate(x[i + j], f))) return many([...x.slice(0, i), ...x.slice(i + y.length)]);
  return a;
}

// --- iterating ------------------------------------------------------------------------

/** Walks a JavaScript iterator the C# way. */
export class Enumerator {
  Current: Any = null;
  constructor(private readonly it: Iterator<Any>) { }
  MoveNext(): boolean { const r = this.it.next(); this.Current = r.done ? null : r.value; return !r.done; }
  Reset() { X.fail(X.NotSupportedException); }
  Dispose() { this.it.return?.(); }
  GetEnumerator() { return this; }
}
/** Something that can be walked again and again, made from a generator. */
export class Seq {
  constructor(private readonly start: () => Iterator<Any>) { }
  [Symbol.iterator](): Iterator<Any> { return this.start(); }
  GetEnumerator() { return new Enumerator(this.start()); }
  ToString() { return 'System.Collections.Generic.IEnumerable'; }
}
const walk = (e: Any): Iterable<Any> & Iterator<Any> => ({
  [Symbol.iterator]() { return this; },
  next() { let ok = false; try { ok = e.MoveNext(); } finally { if (!ok) e.Dispose?.(); } return ok ? { done: false, value: e.Current } : { done: true, value: undefined }; },
  return() { e.Dispose?.(); return { done: true, value: undefined }; },
});
function* codes(s: string) { for (let i = 0; i < s.length; i++) yield s.charCodeAt(i); }
/** Anything `foreach` accepts, as something `for…of` accepts. */
export function iter(x: Any): Iterable<Any> {
  if (typeof x === 'string') return codes(x);
  if (x === null || x === undefined) return X.fail(X.NullReferenceException);
  if (x[Symbol.iterator]) return x;
  return walk(x.MoveNext && !x.GetEnumerator ? x : x.GetEnumerator());
}
/** As `iter`, with every item as an object. */
export function* iterBoxed(x: Any): Iterable<Any> {
  const t: Type | null = x === null || x === undefined || typeof x === 'string' ? T.char : x.T instanceof Type ? x.T : ArrayBuffer.isView(x) || x instanceof MDArray || Array.isArray(x) ? typeOf(x).args[0] : null;
  for (const v of iter(x)) yield t ? t.box(v) : v;
}

// --- base classes ------------------------------------------------------------------------

/** What every script class without a base inherits from. */
export class Obj {
  $ctor(): this { return this; }
  ToString(): string { return typeOf(this).text; }
  Equals(o: unknown): boolean { return this === o; }
  GetHashCode(): number { return idOf(this); }
}
const STRUCT: Record<string, Any> = {
  $ctor() { return this; },
  ToString(this: Any) { return typeOf(this).text; },
  Equals(this: Any, o: Any) { if (o == null || o.constructor !== this.constructor) return false; for (const k of Object.keys(this)) if (!eq(this[k], o[k])) return false; return true; },
  GetHashCode(this: Any) { let h = 17; for (const k of Object.keys(this)) h = Math.imul(h, 31) + hash(this[k]) | 0; return h; },
};

// --- numbers and parts --------------------------------------------------------------------------

const zero = (): never => X.fail(X.DivideByZeroException);
const LONG = 9223372036854775808;
/** Whole numbers divide towards zero, and never by zero. */
const maths = {
  div: (a: number, b: number) => { if (b === 0) zero(); if (b === -1 && a === -2147483648) X.fail(X.OverflowException); return a / b | 0; },
  udiv: (a: number, b: number) => { if (b === 0) zero(); return Math.floor(a / b); },
  ldiv: (a: number, b: number) => { if (b === 0) zero(); return Math.trunc(a / b) + 0; },
  mod: (a: number, b: number) => { if (b === 0) zero(); return a % b + 0; },
  /** Casts from numbers with a decimal point. Too large or not a number gives the smallest value, as in .NET. */
  f2i: (x: number) => x > -2147483649 && x < 2147483648 ? x | 0 : -2147483648,
  f2l: (x: number) => x >= -LONG && x < LONG ? Math.trunc(x) + 0 : -LONG,
  f2ul: (x: number) => x !== x ? LONG : x >= 0 ? Math.trunc(x) + 0 : Number(BigInt.asUintN(64, BigInt(Math.trunc(Math.max(x, -LONG))))),
  u64: (x: number) => x < 0 ? x + 2 * LONG : x,
  big: (op: string, a: number, b: number, signed: boolean) => { const x = BigInt(Math.trunc(a)), y = BigInt(Math.trunc(b)), r = op === '&' ? x & y : op === '|' ? x | y : op === '^' ? x ^ y : op === '<<' ? x << (y & 63n) : op === '~' ? ~x : x >> (y & 63n); return Number(signed ? BigInt.asIntN(64, r) : BigInt.asUintN(64, r)); },
};
/** `a[from..to]`, for text and arrays. */
function part(a: Any, from: number, to: number, elem?: Type): Any {
  if (a === null || a === undefined) X.fail(X.NullReferenceException);
  if (from < 0 || from > a.length || to < from || to > a.length) X.outOfRange(elem ? 'length' : from < 0 || from > a.length ? 'startIndex' : 'length');
  return elem ? elem.from(Array.from(a.slice(from, to) as ArrayLike<Any>, cp)) : a.slice(from, to);
}

/** A variable passed with `ref` that lives in an object or an array. */
class FieldRef { constructor(private readonly o: Any, private readonly k: Any) { if (o == null) X.fail(X.NullReferenceException); } get v() { return this.o[this.k]; } set v(x) { this.o[this.k] = x; } }

// --- types by name --------------------------------------------------------------------------

/** A type from the library or the engine. */
export function ext(full: string, kind: Kind, cls: Any, args: Type[], members?: [string, number][], flags = false): Type {
  return once(full + '<' + keyOf(args), () => { const t = new Type(full.slice(Math.max(full.lastIndexOf('.'), full.lastIndexOf('+')) + 1), full, kind, args); t.cls = cls ?? null; if (cls && !args.length && kind !== 'interface') try { cls.$t = t; } catch { /* frozen */ } t.members = members ?? null; t.flags = flags; return t; });
}

// --- loops that never end ---------------------------------------------------------------------

let limit = 5000;
/** When the running piece of script started. The engine sets it before each frame. */
export const loopClock = { start: 0 };
/** How long (in milliseconds) one frame's scripts may take before a loop is stopped. */
export function setLoopLimit(ms: number) { limit = ms; loopClock.start = performance.now(); }
/** Called by loops now and then. Gives back 0, for their counter. */
function tick(): number { if (performance.now() - loopClock.start > limit) X.fail(X.EndlessLoopException); return 0; }

// --- loading scripts ----------------------------------------------------------------------------

export interface Script { path: string; js: string }
export interface Host { /** Engine classes by name. */ engine: Record<string, Any>; /** Where Console.Write goes. */ write(text: string): void; /** For mistakes in starting values of static variables. Without it, `load` stops there. */ failed?(error: unknown): void }
/** What the compiler says about each type. */
interface Def { n: string; s: string; k: Kind; p?: number; i?: (...t: Type[]) => Type[]; e?: [string, number][]; f?: boolean; a?: [string, string, boolean][] }
type Build = (...t: Type[]) => Class;

export type Library = Record<string, Any>;
let library: Library = {};
/** Set once by index.ts, which knows all of the library. */
export const setLibrary = (l: Library) => { library = l; };

export class Runtime {
  private readonly defs = new Map<string, { d: Def; build: Build | null }>();
  private readonly types = new Map<string, Type>();
  private readonly built: { cls: Any; id: string }[] = [];
  /** The order in which static values start, so that each finds what it needs. */
  private readonly order: Record<string, number> = {};
  private ready = false;
  readonly helpers: Library;
  constructor(readonly host: Host) {
    this.helpers = {
      ...library, T, Obj, Box, Tup, Type, MDArray, X, ex: X.caught, str, eq, hash, compare, cp, typeOf, bind, combine, remove, sameDelegate, iter, iterBoxed, tick, arrayOf, nullableOf, tupleOf, ext,
      def: (d: Def, build: Build | null) => { if (!this.defs.has(d.n)) this.defs.set(d.n, { d, build }); }, o: (order: Record<string, number>) => { Object.assign(this.order, order); }, u: (id: string, ...a: Type[]) => this.type(id, a), cls: (id: string, ...a: Type[]) => this.cls(id, a),
      i: (i: number, n: number) => { if (i < 0 || i >= n) X.fail(X.IndexOutOfRangeException); return i; },
      ...maths, part, set: (o: Any, v: Any) => { Object.assign(o, v); },
      nv: (x: Any) => x === null || x === undefined ? X.fail(X.InvalidOperationException, 'Nullable object must have a value.') : x,
      nn: (x: Any) => x === null || x === undefined ? X.fail(X.NullReferenceException) : x,
      ref: (o: Any, k: Any) => new FieldRef(o, k), thrower: (e: unknown) => { throw e; },
      noMatch: (x: string) => X.fail(X.SwitchExpressionException, `Non-exhaustive switch expression failed to match its input.\nUnmatched value was ${x}.`),
      seq: (o: Any, g: (...a: Any[]) => Iterator<Any>, a: Any[]) => new Seq(() => g.apply(o, a)), enu: (o: Any, g: (...a: Any[]) => Iterator<Any>, a: Any[]) => new Enumerator(g.apply(o, a)),
      md: (t: Type, ...d: number[]) => { if (d.some(n => n < 0)) X.fail(X.OverflowException); return new MDArray(t.arr(d.reduce((a, b) => a * b, 1)), d, t); },
      mdOf: (t: Type, d: number[], items: Any[]) => new MDArray(t.from(items), d, t),
      /** Length of a list while walking it, which stops when it has been changed. */
      len: (l: Any, version: number) => { if (l._v !== version) X.fail(X.InvalidOperationException, 'Collection was modified; enumeration operation may not execute.'); return l._a.length; },
    };
  }

  type(id: string, args: Type[]): Type {
    const key = args.length ? id + '<' + keyOf(args) : id; let t = this.types.get(key);
    if (!t) {
      const d = this.find(id, args)?.d; if (!d) throw new Error(`unknown type ${id}`);
      t = new Type(d.s, id, d.k, args); this.types.set(key, t);
      if (d.e) { t.members = [...d.e].sort((a, b) => (a[1] < 0 ? 1 : 0) - (b[1] < 0 ? 1 : 0) || a[1] - b[1]); t.flags = !!d.f; }
      if (d.k === 'interface') t.extends = () => d.i?.(...args) ?? [];
    }
    return t;
  }
  /** A nested type becomes known once the type around it is built. */
  private find(id: string, args: Type[]) {
    const known = this.defs.get(id); if (known) return known;
    for (let cut = id.lastIndexOf('+'); cut > 0; cut = id.lastIndexOf('+', cut - 1)) { const prefix = id.slice(0, cut); for (const [n, x] of this.defs) if (n.replace(/`\d+$/, '') === prefix && (x.d.p ?? 0) <= args.length) { this.cls(n, args.slice(0, x.d.p ?? 0)); const now = this.defs.get(id); if (now) return now; } }
    return undefined;
  }
  cls(id: string, args: Type[]): Class {
    const t = this.type(id, args); if (t.cls) return t.cls;
    const { d, build } = this.defs.get(id)!, C = build!(...args) as Any, P = C.prototype;
    t.cls = C; C.$t = t;
    if (d.k === 'struct') for (const k of Object.keys(STRUCT)) if (!Object.prototype.hasOwnProperty.call(P, k)) Object.defineProperty(P, k, { value: STRUCT[k], writable: true, configurable: true });
    const all = new Set<Type>(Object.getPrototypeOf(C).$all ?? []), add = (x: Type) => { if (all.has(x)) return; all.add(x); x.extends?.().forEach(add); };
    d.i?.(...args).forEach(add); C.$all = all;
    for (const [alias, name, isProp] of d.a ?? []) if (!Object.prototype.hasOwnProperty.call(P, alias)) Object.defineProperty(P, alias, isProp ? { get() { return this[name]; }, set(v) { this[name] = v; }, configurable: true } : { value(...a: Any[]) { return this[name](...a); }, writable: true, configurable: true });
    if (this.ready) { C.$sd?.(); C.$cctor?.(); } else this.built.push({ cls: C, id });
    return C;
  }
  finish(links: (() => void)[]): Map<string, Class> {
    for (const [id, x] of this.defs) if (!x.d.p && (x.d.k === 'class' || x.d.k === 'struct')) this.cls(id, []);
    links.forEach(f => f());
    this.built.forEach(b => b.cls.$sd?.());
    this.ready = true; loopClock.start = performance.now();
    for (const b of this.built.sort((x, y) => (this.order[x.id] ?? 0) - (this.order[y.id] ?? 0))) try { b.cls.$cctor?.(); } catch (e) { if (!this.host.failed) throw e; this.host.failed(e); }
    const out = new Map<string, Class>();
    for (const [id, t] of this.types) if (t.cls && !t.args.length) { out.set(id, t.cls); const short = id.slice(Math.max(id.lastIndexOf('.'), id.lastIndexOf('+')) + 1); if (!out.has(short)) out.set(short, t.cls); }
    return out;
  }
}

type Unit = ($rt: Library, $x: Record<string, Any>) => () => void;
function runScript(js: string) {
  if (typeof document === 'undefined') { (0, eval)(js); return; }
  const s = document.createElement('script'); s.textContent = js; document.head.append(s); s.remove();
}
/** Runs translated scripts and gives back their classes by name. Static values start fresh each time. */
export function load(scripts: Script[], host: Host): Map<string, Class> {
  const g = globalThis as Any, units: Unit[] = [], rt = new Runtime(host); if (library.io) library.io.write = host.write;
  if ((Error as Any).stackTraceLimit < 40) (Error as Any).stackTraceLimit = 40;
  for (const s of scripts) {
    const before = units.length; g.$slop = (_: string, u: Unit) => { units.push(u); };
    try { runScript(s.js); } finally { delete g.$slop; }
    if (units.length === before) throw new Error(`${s.path} could not be loaded`);
  }
  return rt.finish(units.map(u => u(rt.helpers, host.engine)));
}

// --- errors for people ------------------------------------------------------------------------------

export interface ScriptError { type: string; message: string; file: string; line: number; col: number; stack: string }
/** What went wrong and where, in terms of the C# files. */
export function describeError(e: unknown): ScriptError {
  const x = X.wrap(e), from = x._from ?? x, frames = X.scriptFrames(from.stack), top = frames[0], type = typeOf(x).Name;
  let message = x.Message;
  if (type === 'NullReferenceException') {
    const used = /\((?:reading|setting) '([^']+)'\)/.exec(x._from?.message ?? '')?.[1];
    message = `Something used here is null${used && !/^[_$]/.test(used) && used !== 'Symbol(Symbol.iterator)' ? ` (at '.${used.replace(/\$.*/, '').replace(/^(get|set)_Item$/, '[ ]')}')` : ''}: it was never set, or it has been destroyed.`;
  }
  const seen: string[] = []; for (const f of frames) { const s = `  at ${f.name || 'function'} (${f.file}:${f.line})`; if (seen.length < 12 && seen[seen.length - 1] !== s) seen.push(s); }
  return { type, message, file: top?.file ?? '', line: top?.line ?? 0, col: top?.col ?? 0, stack: seen.join('\n') };
}
