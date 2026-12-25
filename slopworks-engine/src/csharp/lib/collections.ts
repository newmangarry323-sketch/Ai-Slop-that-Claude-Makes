// Lists, dictionaries, sets, queues and stacks, in .NET's order and with its errors.
import { Enumerator, Seq, T, type Type, arrayOf, compare, cp, eq, ext, hash, iter, iterBoxed, str, typeOf } from '../runtime';
import { ArgumentException, InvalidOperationException, KeyNotFoundException, NotSupportedException, badArg, fail, nullArg, outOfList, outOfRange } from './exceptions';
import { arrLib } from './system';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
interface Ref { v: Any }
const G = 'System.Collections.Generic.';
const changed = (): never => fail(InvalidOperationException, 'Collection was modified; enumeration operation may not execute.');
const changedAfter = (): never => fail(InvalidOperationException, 'Collection was modified after the enumerator was instantiated.');
const need = (x: Any, name: string) => { if (x === null || x === undefined) nullArg(name); return x; };
const tooFar = (): never => fail(ArgumentException, 'Offset and length were out of bounds for the array or count is greater than the number of elements from index to the end of the source collection.');
const span = (i: number, n: number, len: number) => { if (i < 0) outOfRange('index', 'Non-negative number required.'); if (n < 0) outOfRange('count', 'Non-negative number required.'); if (i + n > len) tooFar(); };
/** Copies items into an array. */
const pour = (xs: Any[], to: Any, at: number) => arrLib.copyPart(xs, 0, to, at, xs.length);
const nameOf = (o: Any) => typeOf(o).text;

export class List {
  static $full = G + 'List`1';
  _a: Any[] = []; _v = 0;
  constructor(readonly T: Type, items?: Any) { if (items !== undefined) for (const x of iter(need(items, 'collection'))) this._a.push(cp(x)); }
  static $sized(t: Type, n: number) { if (n < 0) outOfRange('capacity', 'Non-negative number required.'); return new List(t); }
  static of(t: Type, a: Any[]) { const l = new List(t); l._a = a; return l; }
  get Count() { return this._a.length; } get Capacity() { return Math.max(4, this._a.length); } set Capacity(n) { if (n < this._a.length) outOfRange('value', 'capacity was less than the current size.'); }
  get_Item(i: number) { const a = this._a; if (i < 0 || i >= a.length) outOfList(); return a[i]; } set_Item(i: number, x: Any) { const a = this._a; if (i < 0 || i >= a.length) outOfList(); a[i] = x; this._v++; }
  *[Symbol.iterator](): Iterator<Any> { const v = this._v; for (let i = 0; i < this._a.length; i++) { yield this._a[i]; if (this._v !== v) changed(); } }
  GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); }
  Add(x: Any) { this._a.push(x); this._v++; } AddRange(xs: Any) { const all = [...iter(need(xs, 'collection'))]; for (const x of all) this._a.push(cp(x)); this._v++; } Insert(i: number, x: Any) { if (i < 0 || i > this._a.length) outOfRange('index', 'Index must be within the bounds of the List.'); this._a.splice(i, 0, x); this._v++; } InsertRange(i: number, xs: Any) { if (i < 0 || i > this._a.length) outOfList(); this._a.splice(i, 0, ...[...iter(need(xs, 'collection'))].map(cp)); this._v++; }
  Remove(x: Any) { const i = this.IndexOf(x); if (i < 0) return false; this._a.splice(i, 1); this._v++; return true; } RemoveAt(i: number) { if (i < 0 || i >= this._a.length) outOfList(); this._a.splice(i, 1); this._v++; } RemoveRange(i: number, n: number) { span(i, n, this._a.length); this._a.splice(i, n); this._v++; }
  RemoveAll(f: Any) { need(f, 'match'); const n = this._a.length; this._a = this._a.filter(x => !f(x)); if (this._a.length !== n) this._v++; return n - this._a.length; } Clear() { this._a.length = 0; this._v++; }
  Contains(x: Any) { return this.IndexOf(x) >= 0; } IndexOf(x: Any, from = 0) { const a = this._a; if (x === null || typeof x !== 'object') return a.indexOf(x, from); for (let i = from; i < a.length; i++) if (eq(x, a[i])) return i; return -1; } LastIndexOf(x: Any) { for (let i = this._a.length - 1; i >= 0; i--) if (eq(this._a[i], x)) return i; return -1; }
  Find(f: Any) { need(f, 'match'); for (const x of this._a) if (f(x)) return x; return this.T.def(); } FindLast(f: Any) { const i = this.FindLastIndex(f); return i < 0 ? this.T.def() : this._a[i]; } FindIndex(f: Any) { need(f, 'match'); return this._a.findIndex(x => f(x)); } FindLastIndex(f: Any) { need(f, 'match'); for (let i = this._a.length - 1; i >= 0; i--) if (f(this._a[i])) return i; return -1; } FindAll(f: Any) { need(f, 'match'); return List.of(this.T, this._a.filter(x => f(x)).map(cp)); } Exists(f: Any) { return this.FindIndex(f) >= 0; } TrueForAll(f: Any) { need(f, 'match'); return this._a.every(x => f(x)); }
  Sort() { this._a.sort(compare); this._v++; } SortBy(f: Any) { need(f, 'comparison'); this._a.sort((a, b) => f(a, b)); this._v++; } SortWith(c: Any) { this._a.sort(c ? (a, b) => c.Compare(a, b) : compare); this._v++; } Reverse() { this._a.reverse(); this._v++; } BinarySearch(x: Any) { return arrLib.BinarySearch(this._a, x); }
  ForEach(f: Any) { need(f, 'action'); const v = this._v; for (let i = 0; i < this._a.length; i++) { f(this._a[i]); if (this._v !== v) changed(); } } GetRange(i: number, n: number) { span(i, n, this._a.length); return List.of(this.T, this._a.slice(i, i + n).map(cp)); } ToArray() { return this.T.from(this._a.map(cp)); } CopyTo(to: Any, at = 0) { pour(this._a, need(to, 'array'), at); } ConvertAll(r: Type, f: Any) { return List.of(r, this._a.map(x => f(x))); } TrimExcess() { } AsReadOnly() { return this; }
  ToString() { return nameOf(this); }
}

export class KeyValuePair {
  static $full = G + 'KeyValuePair`2';
  constructor(readonly K: Type, readonly V: Type, readonly Key: Any = K.def(), readonly Value: Any = V.def()) { }
  $clone() { return this; } Deconstruct(k: Ref, v: Ref) { k.v = this.Key; v.v = this.Value; } ToString() { return `[${this.K.str(this.Key)}, ${this.V.str(this.Value)}]`; } Equals(o: Any) { return o instanceof KeyValuePair && eq(o.Key, this.Key) && eq(o.Value, this.Value); } GetHashCode() { return hash(this.Key) ^ hash(this.Value); }
}

const GONE = Symbol('removed');
/** Finds things by key. Slots of removed items are used again, latest first, as .NET does. */
class Table {
  keys: Any[] = []; vals: Any[] = []; version = 0; count = 0;
  private free: number[] = []; private plain = new Map<Any, number>(); private hashed: Map<number, number> | null = null; private next: number[] = [];
  constructor(private readonly cmp: { Equals(a: Any, b: Any): boolean; GetHashCode(x: Any): number } | null = null) { }
  /** Keys that JavaScript's Map compares the way C# would. */
  private direct(k: Any) { return this.cmp === null && (typeof k !== 'object' || k.GetHashCode === undefined || k.$ref === true); }
  find(k: Any): number {
    if (this.direct(k)) return this.plain.get(k) ?? -1;
    if (!this.hashed) return -1;
    const c = this.cmp; for (let i = this.hashed.get(c ? c.GetHashCode(k) : k.GetHashCode()) ?? -1; i >= 0; i = this.next[i]) if (c ? c.Equals(this.keys[i], k) : eq(this.keys[i], k)) return i;
    return -1;
  }
  add(k: Any, v: Any) {
    const i = this.free.length ? this.free.pop()! : this.keys.length; this.keys[i] = k; this.vals[i] = v; this.count++; this.version++;
    if (this.direct(k)) this.plain.set(k, i); else { this.hashed ??= new Map(); const h = this.cmp ? this.cmp.GetHashCode(k) : k.GetHashCode(); this.next[i] = this.hashed.get(h) ?? -1; this.hashed.set(h, i); }
  }
  remove(k: Any): number {
    const i = this.find(k); if (i < 0) return -1;
    if (this.direct(k)) this.plain.delete(k); else { const h = this.cmp ? this.cmp.GetHashCode(k) : k.GetHashCode(), first = this.hashed!.get(h)!; if (first === i) { if (this.next[i] < 0) this.hashed!.delete(h); else this.hashed!.set(h, this.next[i]); } else { let p = first; while (this.next[p] !== i) p = this.next[p]; this.next[p] = this.next[i]; } }
    this.keys[i] = GONE; this.count--; this.free.push(i); return i;
  }
  clear() { this.keys.length = this.vals.length = this.free.length = this.next.length = 0; this.plain.clear(); this.hashed = null; this.count = 0; }
  *slots(): Generator<number> { const v = this.version; for (let i = 0; i < this.keys.length; i++) if (this.keys[i] !== GONE) { yield i; if (this.version !== v) changed(); } }
}

class KeyCollection { constructor(readonly d: Dictionary, readonly T: Type) { } get Count() { return this.d.Count; } *[Symbol.iterator]() { for (const i of this.d._slots()) yield this.d._t.keys[i]; } GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); } CopyTo(to: Any, at: number) { pour([...this], to, at); } Contains(k: Any) { return this.d.ContainsKey(k); } ToString() { return nameOf(this); } }
class ValueCollection { constructor(readonly d: Dictionary, readonly T: Type) { } get Count() { return this.d.Count; } *[Symbol.iterator]() { for (const i of this.d._slots()) yield this.d._t.vals[i]; } GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); } CopyTo(to: Any, at: number) { pour([...this], to, at); } ToString() { return nameOf(this); } }

export class Dictionary {
  static $full = G + 'Dictionary`2';
  _t: Table; private keys: KeyCollection | null = null; private values: ValueCollection | null = null;
  constructor(readonly K: Type, readonly V: Type, cmp: Any = null) { this._t = new Table(cmp); }
  static $sized(k: Type, v: Type, _: number) { return new this(k, v); } static $with(k: Type, v: Type, cmp: Any) { return new this(k, v, cmp); } static $copy(k: Type, v: Type, o: Any) { const d = new this(k, v); for (const p of iter(need(o, 'dictionary'))) d.Add(cp(p.Key), cp(p.Value)); return d; }
  _slots(): Iterable<number> { return this._t.slots(); }
  *[Symbol.iterator](): Iterator<KeyValuePair> { for (const i of this._slots()) yield new KeyValuePair(this.K, this.V, this._t.keys[i], this._t.vals[i]); }
  GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); }
  get Count() { return this._t.count; } get Keys() { return this.keys ??= new KeyCollection(this, this.K); } get Values() { return this.values ??= new ValueCollection(this, this.V); }
  get_Item(k: Any) { const i = this._t.find(k ?? nullArg('key')); return i < 0 ? fail(KeyNotFoundException, `The given key '${this.K.str(k)}' was not present in the dictionary.`) : this._t.vals[i]; }
  set_Item(k: Any, v: Any) { const i = this._t.find(k ?? nullArg('key')); if (i < 0) this._t.add(k, v); else this._t.vals[i] = v; }
  Add(k: Any, v: Any) { if (!this.TryAdd(k, v)) fail(ArgumentException, `An item with the same key has already been added. Key: ${this.K.str(k)}`); } TryAdd(k: Any, v: Any) { if (this._t.find(k ?? nullArg('key')) >= 0) return false; this._t.add(k, v); return true; }
  ContainsKey(k: Any) { return this._t.find(k ?? nullArg('key')) >= 0; } ContainsValue(v: Any) { for (const x of this.Values) if (eq(x, v)) return true; return false; } TryGetValue(k: Any, r: Ref) { const i = this._t.find(k ?? nullArg('key')); r.v = i < 0 ? this.V.def() : cp(this._t.vals[i]); return i >= 0; }
  Remove(k: Any) { return this._t.remove(k ?? nullArg('key')) >= 0; } RemoveGet(k: Any, r: Ref) { const i = this._t.remove(k ?? nullArg('key')); r.v = i < 0 ? this.V.def() : this._t.vals[i]; return i >= 0; } Clear() { this._t.clear(); }
  GetValueOrDefault(k: Any) { const i = this._t.find(k ?? nullArg('key')); return i < 0 ? this.V.def() : this._t.vals[i]; } GetValueOr(k: Any, other: Any) { const i = this._t.find(k ?? nullArg('key')); return i < 0 ? other : this._t.vals[i]; }
  ToString() { return nameOf(this); }
}
/** Slots in order of key. */
function* sorted(t: Table): Generator<number> { const v = t.version, all: number[] = []; for (let i = 0; i < t.keys.length; i++) if (t.keys[i] !== GONE) all.push(i); all.sort((a, b) => compare(t.keys[a], t.keys[b])); for (const i of all) { yield i; if (t.version !== v) changedAfter(); } }
export class SortedDictionary extends Dictionary { static override $full = G + 'SortedDictionary`2'; override _slots() { return sorted(this._t); } override set_Item(k: Any, v: Any) { super.set_Item(k, v); this._t.version++; } override Remove(k: Any) { const r = super.Remove(k); if (r) this._t.version++; return r; } }
export class SortedList extends SortedDictionary { static override $full = G + 'SortedList`2'; }

export class HashSet {
  static $full = G + 'HashSet`1';
  _t = new Table();
  constructor(readonly T: Type) { }
  static $from(t: Type, xs: Any) { const s = new this(t); s.UnionWith(need(xs, 'collection')); return s; }
  protected slots(): Iterable<number> { return this._t.slots(); }
  *[Symbol.iterator](): Iterator<Any> { for (const i of this.slots()) yield this._t.keys[i]; } GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); } get Count() { return this._t.count; }
  Add(x: Any) { if (x === null) x = undefined; if (this._t.find(x) >= 0) return false; this._t.add(x, null); return true; } Remove(x: Any) { return this._t.remove(x) >= 0; } Contains(x: Any) { return this._t.find(x) >= 0; } Clear() { this._t.clear(); }
  UnionWith(xs: Any) { for (const x of [...iter(xs)]) this.Add(cp(x)); } private other(xs: Any) { return xs instanceof HashSet ? xs : HashSet.$from(this.T, xs); } IntersectWith(xs: Any) { const o = this.other(xs); for (const x of [...this]) if (!o.Contains(x)) this.Remove(x); } ExceptWith(xs: Any) { for (const x of [...iter(xs)]) this.Remove(x); }
  Overlaps(xs: Any) { for (const x of iter(xs)) if (this.Contains(x)) return true; return false; } IsSubsetOf(xs: Any) { const o = this.other(xs); return [...this].every(x => o.Contains(x)); } IsSupersetOf(xs: Any) { return [...iter(xs)].every(x => this.Contains(x)); } SetEquals(xs: Any) { const o = this.other(xs); return o.Count === this.Count && this.IsSubsetOf(o); }
  RemoveWhere(f: Any) { need(f, 'match'); let n = 0; for (const x of [...this]) if (f(x)) { this.Remove(x); n++; } return n; } CopyTo(to: Any, at = 0) { pour([...this], to, at); } ToString() { return nameOf(this); }
}
export class SortedSet extends HashSet { static override $full = G + 'SortedSet`1'; protected override slots() { return sorted(this._t); } get Min() { for (const x of this) return x; return this.T.def(); } get Max() { let m = this.T.def(); for (const x of this) m = x; return m; } }

const empty = (what: string): never => fail(InvalidOperationException, what + ' empty.');
export class Queue {
  static $full = G + 'Queue`1'; private a: Any[] = []; private head = 0; private v = 0;
  constructor(readonly T: Type) { } static $sized(t: Type, _: number) { return new Queue(t); } static $from(t: Type, xs: Any) { const q = new Queue(t); for (const x of iter(need(xs, 'collection'))) q.a.push(cp(x)); return q; }
  *[Symbol.iterator](): Iterator<Any> { const v = this.v; for (let i = this.head; i < this.a.length; i++) { yield this.a[i]; if (this.v !== v) changed(); } } GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); } get Count() { return this.a.length - this.head; }
  Enqueue(x: Any) { this.a.push(x); this.v++; } Dequeue() { if (this.head >= this.a.length) empty('Queue'); const x = this.a[this.head]; this.a[this.head++] = null; this.v++; if (this.head > 32 && this.head * 2 > this.a.length) { this.a = this.a.slice(this.head); this.head = 0; } return x; } Peek() { return this.head < this.a.length ? this.a[this.head] : empty('Queue'); }
  TryDequeue(r: Ref) { const ok = this.Count > 0; r.v = ok ? this.Dequeue() : this.T.def(); return ok; } TryPeek(r: Ref) { const ok = this.Count > 0; r.v = ok ? cp(this.Peek()) : this.T.def(); return ok; } Contains(x: Any) { return this.a.slice(this.head).some(y => eq(x, y)); } Clear() { this.a = []; this.head = 0; this.v++; } ToArray() { return this.T.from(this.a.slice(this.head).map(cp)); } ToString() { return nameOf(this); }
}
export class Stack {
  static $full = G + 'Stack`1'; private a: Any[] = []; private v = 0;
  constructor(readonly T: Type) { } static $sized(t: Type, _: number) { return new Stack(t); } static $from(t: Type, xs: Any) { const s = new Stack(t); for (const x of iter(need(xs, 'collection'))) s.a.push(cp(x)); return s; }
  *[Symbol.iterator](): Iterator<Any> { const v = this.v; for (let i = this.a.length - 1; i >= 0; i--) { yield this.a[i]; if (this.v !== v) changedAfter(); } } GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); } get Count() { return this.a.length; }
  Push(x: Any) { this.a.push(x); this.v++; } Pop() { if (!this.a.length) empty('Stack'); this.v++; return this.a.pop(); } Peek() { return this.a.length ? this.a[this.a.length - 1] : empty('Stack'); } TryPop(r: Ref) { const ok = this.a.length > 0; r.v = ok ? this.Pop() : this.T.def(); return ok; } TryPeek(r: Ref) { const ok = this.a.length > 0; r.v = ok ? cp(this.Peek()) : this.T.def(); return ok; }
  Contains(x: Any) { return this.a.some(y => eq(x, y)); } Clear() { this.a = []; this.v++; } ToArray() { return this.T.from(this.a.map(cp).reverse()); } ToString() { return nameOf(this); }
}
/** Lowest priority first, on a binary heap. */
export class PriorityQueue {
  static $full = G + 'PriorityQueue`2'; private a: { x: Any; p: Any }[] = [];
  constructor(readonly T: Type, readonly P: Type) { } get Count() { return this.a.length; } Clear() { this.a = []; } Peek() { return this.a.length ? this.a[0].x : empty('Queue'); }
  Enqueue(x: Any, p: Any) { const a = this.a; let i = a.length; a.push({ x, p }); while (i > 0) { const u = i - 1 >> 1; if (compare(a[u].p, p) <= 0) break; a[i] = a[u]; i = u; } a[i] = { x, p }; }
  private take() { const a = this.a, top = a[0], last = a.pop()!; if (a.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && compare(a[c + 1].p, a[c].p) < 0) c++; if (compare(a[c].p, last.p) >= 0) break; a[i] = a[c]; i = c; } a[i] = last; } return top; }
  Dequeue() { return this.a.length ? this.take().x : empty('Queue'); } TryDequeue(x: Ref, p: Ref) { const ok = this.a.length > 0, t = ok ? this.take() : null; x.v = t ? t.x : this.T.def(); p.v = t ? t.p : this.P.def(); return ok; }
}
export class LinkedListNode { static $full = G + 'LinkedListNode`1'; Next: LinkedListNode | null = null; Previous: LinkedListNode | null = null; constructor(readonly T: Type, public Value: Any) { } }
export class LinkedList {
  static $full = G + 'LinkedList`1'; First: LinkedListNode | null = null; Last: LinkedListNode | null = null; Count = 0; private v = 0;
  constructor(readonly T: Type) { }
  *[Symbol.iterator](): Iterator<Any> { const v = this.v; for (let n = this.First; n; n = n.Next) { yield n.Value; if (this.v !== v) changedAfter(); } } GetEnumerator() { return new Enumerator(this[Symbol.iterator]()); }
  private put(x: Any, before: LinkedListNode | null, after: LinkedListNode | null) { const n = new LinkedListNode(this.T, x); n.Previous = before; n.Next = after; if (before) before.Next = n; else this.First = n; if (after) after.Previous = n; else this.Last = n; this.Count++; this.v++; return n; }
  AddFirst(x: Any) { return this.put(x, null, this.First); } AddLast(x: Any) { return this.put(x, this.Last, null); } AddAfter(n: LinkedListNode, x: Any) { return this.put(x, n, n.Next); } AddBefore(n: LinkedListNode, x: Any) { return this.put(x, n.Previous, n); }
  RemoveNode(n: LinkedListNode) { if (n.Previous) n.Previous.Next = n.Next; else this.First = n.Next; if (n.Next) n.Next.Previous = n.Previous; else this.Last = n.Previous; this.Count--; this.v++; } Remove(x: Any) { const n = this.Find(x); if (n) this.RemoveNode(n); return !!n; }
  RemoveFirst() { if (!this.First) fail(InvalidOperationException, 'The LinkedList is empty.'); this.RemoveNode(this.First!); } RemoveLast() { if (!this.Last) fail(InvalidOperationException, 'The LinkedList is empty.'); this.RemoveNode(this.Last!); } Find(x: Any) { for (let n = this.First; n; n = n.Next) if (eq(n.Value, x)) return n; return null; } Contains(x: Any) { return !!this.Find(x); } Clear() { this.First = this.Last = null; this.Count = 0; this.v++; } ToString() { return nameOf(this); }
}

export class Comparer { static $full = G + 'Comparer`1'; constructor(private readonly f: (a: Any, b: Any) => number = compare) { } static Default = new Comparer(); static Create(f: Any) { return new Comparer(f); } Compare(a: Any, b: Any) { return this.f(a, b); } }
export class EqualityComparer { static $full = G + 'EqualityComparer`1'; static Default = new EqualityComparer(); Equals(a: Any, b: Any) { return eq(a, b); } GetHashCode(x: Any) { return hash(x); } }

/** Collections known only by an interface: arrays, library collections or a script's own. */
const isArray = (x: Any): boolean => Array.isArray(x) || ArrayBuffer.isView(x);
const fixed = (): never => fail(NotSupportedException, 'Collection was of a fixed size.');
const nre = (x: Any) => { if (x === null || x === undefined) x.GetEnumerator(); return x; };
export const collLib = {
  GetEnumerator: (x: Any) => { nre(x); return isArray(x) ? new Enumerator(x[Symbol.iterator]()) : typeof x === 'string' ? new Enumerator(iter(x)[Symbol.iterator]()) : x.GetEnumerator(); },
  Count: (x: Any) => isArray(x) ? x.length : nre(x).Count, Add: (x: Any, v: Any) => isArray(x) ? fixed() : x.Add(v), Remove: (x: Any, v: Any) => isArray(x) ? fixed() : x.Remove(v), Clear: (x: Any) => isArray(x) ? fixed() : x.Clear(), Contains: (x: Any, v: Any) => isArray(x) ? arrLib.IndexOf(x, v) >= 0 : x.Contains(v), CopyTo: (x: Any, to: Any, i: number) => isArray(x) ? arrLib.CopyTo(x, to, i) : x.CopyTo(to, i),
  get_Item: (x: Any, i: number) => { if (!isArray(x)) return x.get_Item(i); if (i < 0 || i >= x.length) outOfList(); return x[i]; }, set_Item: (x: Any, i: number, v: Any) => { if (!isArray(x)) x.set_Item(i, v); else { if (i < 0 || i >= x.length) outOfList(); x[i] = v; } }, IndexOf: (x: Any, v: Any) => isArray(x) ? arrLib.IndexOf(x, v) : x.IndexOf(v), Insert: (x: Any, i: number, v: Any) => isArray(x) ? fixed() : x.Insert(i, v), RemoveAt: (x: Any, i: number) => isArray(x) ? fixed() : x.RemoveAt(i),
  get_GetBoxed: (x: Any, i: number) => isArray(x) ? arrLib.GetBoxed(x, i) : x.T.box(x.get_Item(i)), set_GetBoxed: (x: Any, i: number, v: Any) => { if (isArray(x)) arrLib.SetBoxed(x, v, i); else x.set_Item(i, x.T.cast(v)); },
};

// --- LINQ -------------------------------------------------------------------------------------

const seq = (g: () => Iterator<Any>) => new Seq(g);
const none = (): never => fail(InvalidOperationException, 'Sequence contains no elements'), noMatch = (): never => fail(InvalidOperationException, 'Sequence contains no matching element');
const src = (s: Any) => { need(s, 'source'); return s; };
class Grouping extends Seq { constructor(readonly Key: Any, readonly items: Any[]) { super(() => items[Symbol.iterator]()); } }
class Ordered extends Seq {
  constructor(readonly s: Any, readonly by: { f: (x: Any) => Any; dir: number }[]) { super(() => this.run()); }
  *run() { const keys = [...iter(this.s)].map(x => ({ x, k: this.by.map(b => b.f(x)) })); keys.sort((a, b) => { for (let i = 0; i < this.by.length; i++) { const c = compare(a.k[i], b.k[i]); if (c) return c * this.by[i].dir; } return 0; }); for (const e of keys) yield e.x; }
}
const count = (s: Any): number | undefined => isArray(s) ? s.length : typeof s.Count === 'number' ? s.Count : undefined;
function* distinct(s: Any, skip?: Any) { const seen = HashSet.$from(T.object, skip ?? []); for (const x of iter(s)) if (seen.Add(x)) yield x; }
const best = (dir: number) => (s: Any) => { let any = false, m: Any; for (const x of iter(src(s))) if (!any || compare(x, m) * dir > 0) { any = true; m = x; } return any ? m : none(); };
const bestBy = (dir: number) => (s: Any, f: Any) => { let any = false, m: Any, k: Any; for (const x of iter(src(s))) { const y = f(x); if (!any || compare(y, k) * dir > 0) { any = true; m = x; k = y; } } return any ? m : none(); };
const mapped = (s: Any, f: Any) => { const out: Any[] = []; for (const x of iter(src(s))) out.push(f(x)); return out; };
const sum = (s: Any) => { let t = 0; for (const x of iter(src(s))) t += x; return t; };
const average = (s: Any) => { let t = 0, n = 0; for (const x of iter(src(s))) { t += x; n++; } return n ? t / n : none(); };
const find = (s: Any, f: Any): { x: Any } | null => { for (const x of iter(src(s))) if (!f || f(x)) return { x }; return null; };
const findLast = (s: Any, f: Any): { x: Any } | null => { let r: { x: Any } | null = null; for (const x of iter(src(s))) if (!f || f(x)) r = { x }; return r; };
const single = (s: Any, f: Any): { x: Any } | null => { let r: { x: Any } | null = null; for (const x of iter(src(s))) if (!f || f(x)) { if (r) fail(InvalidOperationException, `Sequence contains more than one ${f ? 'matching ' : ''}element`); r = { x }; } return r; };
const at = (s: Any, i: number): { x: Any } | null => { let n = 0; if (i >= 0) for (const x of iter(src(s))) if (n++ === i) return { x }; return null; };
export const Enumerable = {
  Where: (s: Any, f: Any) => { src(s); return seq(function* () { let i = 0; for (const x of iter(s)) if (f(x, i++)) yield x; }); }, Select: (s: Any, f: Any) => { src(s); return seq(function* () { let i = 0; for (const x of iter(s)) yield f(x, i++); }); }, SelectMany: (s: Any, f: Any) => { src(s); return seq(function* () { for (const x of iter(s)) yield* iter(f(x)); }); },
  OrderBy: (s: Any, f: Any) => new Ordered(src(s), [{ f, dir: 1 }]), OrderByDescending: (s: Any, f: Any) => new Ordered(src(s), [{ f, dir: -1 }]), ThenBy: (s: Ordered, f: Any) => new Ordered(s.s, [...s.by, { f, dir: 1 }]), ThenByDescending: (s: Ordered, f: Any) => new Ordered(s.s, [...s.by, { f, dir: -1 }]),
  Take: (s: Any, n: number) => { src(s); return seq(function* () { if (n > 0) { let i = 0; for (const x of iter(s)) { yield x; if (++i >= n) return; } } }); }, Skip: (s: Any, n: number) => { src(s); return seq(function* () { let i = 0; for (const x of iter(s)) if (i++ >= n) yield x; }); }, TakeWhile: (s: Any, f: Any) => seq(function* () { for (const x of iter(s)) { if (!f(x)) return; yield x; } }), SkipWhile: (s: Any, f: Any) => seq(function* () { let on = false; for (const x of iter(s)) { on ||= !f(x); if (on) yield x; } }), TakeLast: (s: Any, n: number) => seq(function* () { const a = [...iter(s)]; yield* a.slice(Math.max(0, a.length - n)); }), SkipLast: (s: Any, n: number) => seq(function* () { const a = [...iter(s)]; yield* a.slice(0, Math.max(0, a.length - n)); }),
  Distinct: (s: Any) => { src(s); return seq(() => distinct(s)); }, Reverse: (s: Any) => { src(s); return seq(function* () { const a = [...iter(s)]; for (let i = a.length - 1; i >= 0; i--) yield a[i]; }); }, Concat: (a: Any, b: Any) => seq(function* () { yield* iter(src(a)); yield* iter(b); }), Append: (s: Any, x: Any) => seq(function* () { yield* iter(s); yield x; }), Prepend: (s: Any, x: Any) => seq(function* () { yield x; yield* iter(s); }), Union: (a: Any, b: Any) => seq(() => distinct(Enumerable.Concat(a, b))), Intersect: (a: Any, b: Any) => seq(function* () { const o = HashSet.$from(T.object, b); for (const x of iter(a)) if (o.Remove(x)) yield x; }), Except: (a: Any, b: Any) => seq(() => distinct(a, b)),
  GroupBy: (s: Any, f: Any) => { src(s); return seq(function* () { const t = new Table(), order: Grouping[] = []; for (const x of iter(s)) { const k = f(x) ?? undefined, i = t.find(k); if (i < 0) { const g = new Grouping(k ?? null, [x]); t.add(k, g); order.push(g); } else t.vals[i].items.push(x); } yield* order; }); }, Zip: (a: Any, b: Any, f: Any) => seq(function* () { const it = iter(b)[Symbol.iterator](); for (const x of iter(a)) { const y = it.next(); if (y.done) return; yield f(x, y.value); } }), Chunk: (t: Type, s: Any, n: number) => seq(function* () { let a: Any[] = []; for (const x of iter(s)) { a.push(x); if (a.length === n) { yield t.from(a); a = []; } } if (a.length) yield t.from(a); }),
  DefaultIfEmpty: (t: Type, s: Any) => Enumerable.DefaultIfEmptyValue(s, t.def()), DefaultIfEmptyValue: (s: Any, d: Any) => seq(function* () { let any = false; for (const x of iter(s)) { any = true; yield x; } if (!any) yield d; }), OfType: (t: Type, s: Any) => seq(function* () { for (const x of iterBoxed(s)) if (t.is(x)) yield t.cast(x); }), Cast: (t: Type, s: Any) => seq(function* () { for (const x of iterBoxed(s)) yield t.cast(x); }), AsEnumerable: (s: Any) => s,
  First: (s: Any, f?: Any) => (find(s, f) ?? (f ? noMatch() : none())).x, FirstOrDefault: (t: Type, s: Any, f?: Any) => { const r = find(s, f); return r ? r.x : t.def(); }, Last: (s: Any, f?: Any) => (findLast(s, f) ?? (f ? noMatch() : none())).x, LastOrDefault: (t: Type, s: Any, f?: Any) => { const r = findLast(s, f); return r ? r.x : t.def(); }, Single: (s: Any, f?: Any) => (single(s, f) ?? (f ? noMatch() : none())).x, SingleOrDefault: (t: Type, s: Any, f?: Any) => { const r = single(s, f); return r ? r.x : t.def(); }, ElementAt: (s: Any, i: number) => (at(s, i) ?? outOfList()).x, ElementAtOrDefault: (t: Type, s: Any, i: number) => { const r = at(s, i); return r ? r.x : t.def(); },
  Any: (s: Any, f?: Any) => find(s, f) !== null, All: (s: Any, f: Any) => { for (const x of iter(src(s))) if (!f(x)) return false; return true; }, Contains: (s: Any, v: Any) => { if (s?.Contains && s.T) return s.Contains(v); for (const x of iter(src(s))) if (eq(x, v)) return true; return false; }, Count: (s: Any, f?: Any) => { const c = f ? undefined : count(src(s)); if (c !== undefined) return c; let n = 0; for (const x of iter(src(s))) if (!f || f(x)) n++; return n; }, SequenceEqual: (a: Any, b: Any) => { const x = [...iter(a)], y = [...iter(b)]; return x.length === y.length && x.every((v, i) => eq(v, y[i])); },
  Sum: sum, SumInt: (s: Any) => sum(s) | 0, SumBy: (s: Any, f: Any) => sum(mapped(s, f)), SumIntBy: (s: Any, f: Any) => sum(mapped(s, f)) | 0, Average: average, AverageBy: (s: Any, f: Any) => average(mapped(s, f)), Min: best(-1), Max: best(1), MinOf: (s: Any, f: Any) => best(-1)(mapped(s, f)), MaxOf: (s: Any, f: Any) => best(1)(mapped(s, f)), MinBy: bestBy(-1), MaxBy: bestBy(1),
  Aggregate: (s: Any, f: Any) => { let any = false, r: Any; for (const x of iter(src(s))) { r = any ? f(r, x) : x; any = true; } return any ? r : none(); }, AggregateFrom: (s: Any, r: Any, f: Any) => { for (const x of iter(src(s))) r = f(r, x); return r; },
  ToList: (t: Type, s: Any) => new List(t, src(s)), ToArray: (t: Type, s: Any) => t.from([...iter(src(s))].map(cp)), ToHashSet: (t: Type, s: Any) => HashSet.$from(t, src(s)), ToDictionary: (t: Type, k: Type, s: Any, f: Any) => Enumerable.ToDictionaryOf(t, k, t, s, f, (x: Any) => x), ToDictionaryOf: (_: Type, k: Type, v: Type, s: Any, f: Any, g: Any) => { const d = new Dictionary(k, v); for (const x of iter(src(s))) d.Add(f(x), cp(g(x))); return d; },
  Range: (a: number, n: number) => { if (n < 0) outOfRange('count'); return seq(function* () { for (let i = 0; i < n; i++) yield a + i; }); }, Repeat: (x: Any, n: number) => { if (n < 0) outOfRange('count'); return seq(function* () { for (let i = 0; i < n; i++) yield x; }); }, Empty: () => seq(function* () { }),
};
export const collections = { List, KeyValuePair, Dictionary, SortedDictionary, SortedList, HashSet, SortedSet, Queue, Stack, PriorityQueue, LinkedList, LinkedListNode, Comparer, EqualityComparer, Enumerable };
void ext; void arrayOf; void badArg; void str;
