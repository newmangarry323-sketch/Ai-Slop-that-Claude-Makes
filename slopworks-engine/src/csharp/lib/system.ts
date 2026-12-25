// Numbers, arrays, enums, maths, console, conversion, random numbers, dates.
import { parseReal, parseWhole, type NumKind } from '../format';
import { Box, Enumerator, MDArray, T, Type, bind, calls, combine, compare, cp, eq, hash, iter, remove, sameDelegate, str, typeOf } from '../runtime';
import { ArgumentException, FormatException, OverflowException, NullReferenceException, badArg, fail, nullArg, outOfRange, IndexOutOfRangeException } from './exceptions';
import { composite, enumFormat, number } from './text';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
interface Ref { v: Any }
const nothing = (x: Any) => x === null || x === undefined;
const badNumber = (s: string): never => fail(FormatException, `The input string '${s}' was not in a correct format.`);

/** The members every number type has. */
function numeric(t: Type) {
  const kind = t.prim as NumKind;
  return {
    ToString: (x: number, f?: Any) => number(x, f, kind),
    CompareTo: (x: number, o: Any) => { const y = o instanceof Box ? o.v : o; return nothing(y) ? 1 : compare(x, y); },
    Equals: (x: number, o: Any) => o instanceof Box ? o.t === t && (o.v === x || x !== x && o.v !== o.v) : x === o || x !== x && o !== o,
    GetHashCode: (x: number) => hash(x),
  };
}
const LIMITS: Record<string, [bigint, bigint, string]> = {
  sbyte: [-128n, 127n, 'a signed byte'], byte: [0n, 255n, 'an unsigned byte'], short: [-32768n, 32767n, 'an Int16'], ushort: [0n, 65535n, 'a UInt16'], int: [-2147483648n, 2147483647n, 'an Int32'], uint: [0n, 4294967295n, 'a UInt32'], long: [-(1n << 63n), (1n << 63n) - 1n, 'an Int64'], ulong: [0n, (1n << 64n) - 1n, 'a UInt64'],
};
function wholeType(t: Type) {
  const [lo, hi, name] = LIMITS[t.prim];
  return {
    ...numeric(t),
    Parse: (s: string) => { if (nothing(s)) nullArg('s'); const v = parseWhole(s); if (v === null) return badNumber(s); if (v < lo || v > hi) fail(OverflowException, `Value was either too large or too small for ${name}.`); return Number(v); },
    TryParse: (s: string, r: Ref) => { const v = nothing(s) ? null : parseWhole(s), ok = v !== null && v >= lo && v <= hi; r.v = ok ? Number(v) : 0; return ok; },
  };
}
function realType(t: Type) {
  const fit = t.prim === 'float' ? Math.fround : (x: number) => x;
  return {
    ...numeric(t),
    Parse: (s: string) => { if (nothing(s)) nullArg('s'); const v = parseReal(s); return v === null ? badNumber(s) : fit(v); },
    TryParse: (s: string, r: Ref) => { const v = nothing(s) ? null : parseReal(s); r.v = fit(v ?? 0); return v !== null; }, TryParseStyle: (s: string, _a: Any, _b: Any, r: Ref) => { const v = nothing(s) ? null : parseReal(s); r.v = fit(v ?? 0); return v !== null; },
    IsNaN: Number.isNaN, IsInfinity: (x: number) => x === Infinity || x === -Infinity, IsPositiveInfinity: (x: number) => x === Infinity, IsNegativeInfinity: (x: number) => x === -Infinity, IsFinite: Number.isFinite,
  };
}
export const numbers = Object.fromEntries([...Object.keys(LIMITS).map(k => [k, wholeType((T as Any)[k])]), ['float', realType(T.float)], ['double', realType(T.double)]]);
const boolText = (s: string) => /^\s*true\s*$/i.test(s) ? true : /^\s*false\s*$/i.test(s) ? false : null;
export const boolLib = {
  ToString: (x: boolean) => x ? 'True' : 'False', CompareTo: (x: boolean, o: Any) => Number(x) - Number(o), Equals: (x: boolean, o: Any) => x === o, GetHashCode: (x: boolean) => x ? 1 : 0,
  Parse: (s: string) => { if (nothing(s)) nullArg('value'); return boolText(s) ?? fail(FormatException, `String '${s}' was not recognized as a valid Boolean.`); }, TryParse: (s: string, r: Ref) => { const v = nothing(s) ? null : boolText(s); r.v = v ?? false; return v !== null; },
};
/** Interfaces such as IComparable, when the real type is only known while running. */
export const cmpLib = { CompareTo: (a: Any, b: Any) => { if (nothing(a)) fail(NullReferenceException); return compare(a, b); }, Equals: (a: Any, b: Any) => { if (nothing(a)) fail(NullReferenceException); return eq(a, b); }, ToString: (a: Any, f: string, p: Any) => a instanceof Box || typeof a === 'number' ? composite(`{0:${f ?? ''}}`, [a]) : a.ToString(f, p) };

// --- arrays -----------------------------------------------------------------

const data = (a: Any): Any => a instanceof MDArray ? a.a : a;
const boxer = (a: Any): Type => a instanceof MDArray ? a.t : typeOf(a).args[0];
const range = (a: Any, i: number, n: number) => { if (i < 0) outOfRange('index', 'Non-negative number required.'); if (n < 0) outOfRange('length', 'Non-negative number required.'); if (i + n > a.length) fail(ArgumentException, 'Offset and length were out of bounds for the array or count is greater than the number of elements from index to the end of the source collection.'); };
const sort = (a: Any, by: (x: Any, y: Any) => number) => { if (nothing(a)) nullArg('array'); a.sort(by); };
function copyPart(s: Any, i: number, d: Any, j: number, n: number) {
  s = data(s); d = data(d); if (nothing(s)) nullArg('sourceArray'); if (nothing(d)) nullArg('destinationArray');
  if (i + n > s.length) badArg("Source array was not long enough. Check the source index, length, and the array's lower bounds.", 'sourceArray');
  if (j + n > d.length) badArg("Destination array was not long enough. Check the destination index, length, and the array's lower bounds.", 'destinationArray');
  if (s === d && i < j) for (let k = n - 1; k >= 0; k--) d[j + k] = cp(s[i + k]); else for (let k = 0; k < n; k++) d[j + k] = cp(s[i + k]);
}
export const arrLib = {
  copyPart,
  Rank: (a: Any) => a instanceof MDArray ? a.d.length : a.length >= 0 ? 1 : 1, Length: (a: Any) => a.length as number,
  GetLength: (a: Any, d: number) => { const ds = a instanceof MDArray ? a.d : [a.length]; if (d < 0 || d >= ds.length) fail(IndexOutOfRangeException); return ds[d]; }, GetUpperBound: (a: Any, d: number) => arrLib.GetLength(a, d) - 1, GetLowerBound: () => 0,
  Clone: (a: Any): Any => { if (a instanceof MDArray) return new MDArray(arrLib.Clone(a.a), a.d, a.t); const c = a.slice(); if (Array.isArray(a)) for (let i = 0; i < c.length; i++) c[i] = cp(c[i]); if (a.$t) Object.defineProperty(c, '$t', { value: a.$t }); return c; },
  CopyTo: (a: Any, to: Any, i: number) => copyPart(a, 0, to, i, data(a).length), GetBoxed: (a: Any, i: number) => { if (i < 0 || i >= a.length) fail(IndexOutOfRangeException); return boxer(a).box(a[i]); }, SetBoxed: (a: Any, v: Any, i: number) => { if (i < 0 || i >= a.length) fail(IndexOutOfRangeException); a[i] = boxer(a).cast(v); },
  Walk: (a: Any) => { const t = boxer(a), it = data(a)[Symbol.iterator](); return new Enumerator({ next: () => { const r = it.next(); return r.done ? r : { done: false, value: t.box(r.value) }; } }); },
  Sort: (a: Any) => { if (nothing(a)) nullArg('array'); if (ArrayBuffer.isView(a)) (a as Any).sort(); else a.sort(compare); }, SortBy: sort, SortWith: (a: Any, c: Any) => sort(a, c ? (x, y) => c.Compare(x, y) : compare),
  SortPart: (a: Any, i: number, n: number) => { range(a, i, n); const p = Array.from(a.slice(i, i + n)).sort(compare); for (let k = 0; k < n; k++) a[i + k] = p[k]; }, SortPairs: (k: Any, v: Any) => { const p = Array.from(k, (x, i) => [x, v[i]]).sort((x, y) => compare(x[0], y[0])); p.forEach((x, i) => { k[i] = x[0]; v[i] = x[1]; }); },
  Reverse: (a: Any) => { if (nothing(a)) nullArg('array'); a.reverse(); }, ReversePart: (a: Any, i: number, n: number) => { range(a, i, n); for (let l = i, r = i + n - 1; l < r; l++, r--) { const t = a[l]; a[l] = a[r]; a[r] = t; } },
  IndexOf: (a: Any, v: Any, i = 0) => { if (nothing(a)) nullArg('array'); for (; i < a.length; i++) if (eq(a[i], v)) return i; return -1; }, LastIndexOf: (a: Any, v: Any) => { for (let i = a.length - 1; i >= 0; i--) if (eq(a[i], v)) return i; return -1; },
  BinarySearch: (a: Any, v: Any) => { let lo = 0, hi = a.length - 1; while (lo <= hi) { const m = lo + hi >> 1, c = compare(a[m], v); if (c === 0) return m; if (c < 0) lo = m + 1; else hi = m - 1; } return ~lo; },
  Copy: (s: Any, d: Any, n: number) => copyPart(s, 0, d, 0, n), CopyPart: copyPart,
  Clear: (a: Any, i = 0, n = data(a).length) => { const d = data(a); if (i < 0 || n < 0 || i + n > d.length) fail(IndexOutOfRangeException); const t = boxer(a), fresh = t.kind === 'struct' || t.kind === 'tuple'; if (fresh) for (let k = i; k < i + n; k++) d[k] = t.def(); else d.fill(t.def(), i, i + n); },
  Resize: (t: Type, r: Ref, n: number) => { if (n < 0) outOfRange('newSize', 'Non-negative number required.'); const old = r.v, a = t.arr(n); if (old) for (let i = Math.min(n, old.length) - 1; i >= 0; i--) a[i] = old[i]; r.v = a; },
  Fill: (a: Any, v: Any, i = 0, n = a.length - i) => { range(a, i, n); for (let k = i; k < i + n; k++) a[k] = cp(v); },
  Find: (t: Type, a: Any, f: Any) => { match(f); for (let i = 0; i < a.length; i++) if (f(a[i])) return a[i]; return t.def(); }, FindLast: (t: Type, a: Any, f: Any) => { match(f); for (let i = a.length - 1; i >= 0; i--) if (f(a[i])) return a[i]; return t.def(); }, FindIndex: (a: Any, f: Any) => { match(f); for (let i = 0; i < a.length; i++) if (f(a[i])) return i; return -1; },
  FindAll: (t: Type, a: Any, f: Any) => { match(f); return t.from(Array.from(a).filter(x => f(x)).map(cp)); }, Exists: (a: Any, f: Any) => arrLib.FindIndex(a, f) >= 0, TrueForAll: (a: Any, f: Any) => { match(f); for (let i = 0; i < a.length; i++) if (!f(a[i])) return false; return true; },
  ConvertAll: (_: Type, r: Type, a: Any, f: Any) => { const out = r.arr(a.length); for (let i = 0; i < a.length; i++) out[i] = f(a[i]); return out; }, ForEach: (a: Any, f: Any) => { for (let i = 0; i < a.length; i++) f(a[i]); }, Empty: (t: Type) => t.arr(0),
};
const match = (f: Any) => { if (nothing(f)) nullArg('match'); };

// --- enums and delegates --------------------------------------------------------

function parseEnum(t: Type, s: string | null, ignore = false): number | null {
  if (nothing(s)) nullArg('value');
  let v = 0; const text = s!.trim(); if (!text) return null;
  if (/^[+-]?\d+$/.test(text)) return Number(text);
  for (const part of text.split(',')) { const n = part.trim(), m = t.members!.find(([k]) => k === n || ignore && k.toLowerCase() === n.toLowerCase()); if (!m) return null; v |= m[1]; }
  return v;
}
const mustParse = (t: Type, s: string, ignore = false): number => parseEnum(t, s, ignore) ?? badEnum(s);
const badEnum = (s: string): never => fail(ArgumentException, s.trim() ? `Requested value '${s}' was not found.` : 'Must specify valid information for parsing in the string.');
const valuesOf = (t: Type) => t.members ? t.members.map(m => m[1]) : fail(ArgumentException, 'Type provided must be an Enum.');
export const enmLib = {
  ToString: (x: number, t: Type, f?: string | null) => enumFormat(t, x, typeof f === 'string' ? f : null), CompareTo: (x: number, _t: Type, o: Any) => compare(x, o instanceof Box ? o.v : o), Equals: (x: number, t: Type, o: Any) => o instanceof Box ? o.t === t && o.v === x : x === o && !(o === null), GetHashCode: (x: number) => x | 0, HasFlag: (x: number, _t: Type, f: Any) => { const y = f instanceof Box ? f.v : f; return (x & y) === y; },
  Parse: mustParse, ParseType: (t: Type, s: string, ignore = false) => t.box(mustParse(t, s, ignore)), TryParse: (t: Type, s: string, r: Ref) => { const v = nothing(s) ? null : parseEnum(t, s); r.v = v ?? 0; return v !== null; }, TryParseCase: (t: Type, s: string, ignore: boolean, r: Ref) => { const v = nothing(s) ? null : parseEnum(t, s, ignore); r.v = v ?? 0; return v !== null; },
  GetValues: (t: Type) => t.from(valuesOf(t)), ValuesOf: (t: Type) => t.from(valuesOf(t)), GetNames: (t: Type) => T.string.from(t.members!.map(m => m[0])), NamesOf: (t: Type) => T.string.from(t.members!.map(m => m[0])),
  GetName: (t: Type, v: Any) => { const x = v instanceof Box ? v.v : v; return t.members!.find(m => m[1] === x)?.[0] ?? null; }, IsDefined: (t: Type, v: Any) => typeof v === 'string' ? t.members!.some(m => m[0] === v) : valuesOf(t).includes(v instanceof Box ? v.v : v),
};
export const fnLib = { GetInvocationList: (f: Any) => { if (nothing(f)) fail(NullReferenceException); return T.object.from(calls(f)); }, Same: sameDelegate, Combine: combine, Remove: remove, bind };

// --- maths ------------------------------------------------------------------------

const even = (x: number) => { const f = Math.floor(x), d = x - f; return Object.is(x, -0) ? x : d < 0.5 ? (f === 0 && x < 0 ? -0 : f) : d > 0.5 ? (f + 1 === 0 ? -0 : f + 1) : f % 2 === 0 ? f : f + 1 === 0 ? -0 : f + 1; };
const away = (x: number) => Math.sign(x) * Math.floor(Math.abs(x) + 0.5);
const roundTo = (x: number, n: number, f: (x: number) => number) => { if (n < 0 || n > 15) outOfRange('digits', 'Rounding digits must be between 0 and 15, inclusive.'); if (Math.abs(x) >= 1e16) return x; const p = 10 ** n; return f(x * p) / p; };
const clamp = (x: number, lo: number, hi: number) => { if (lo > hi) fail(ArgumentException, `'${str(lo)}' cannot be greater than ${str(hi)}.`); return x < lo ? lo : x > hi ? hi : x; };
const sign = (x: number) => { if (x !== x) fail(OverflowException, 'Function does not accept floating point Not-a-Number values.'); return x > 0 ? 1 : x < 0 ? -1 : 0; };
export const MathLib = { Clamp: clamp, Log: (x: number, b?: number) => b === undefined ? Math.log(x) : b === 2 ? Math.log2(x) : b === 10 ? Math.log10(x) : Math.log(x) / Math.log(b), Round: (x: number, n?: number) => n === undefined ? even(x) : roundTo(x, n, even), RoundHow: (x: number, mode: number) => mode ? away(x) : even(x), RoundHow2: (x: number, n: number, mode: number) => roundTo(x, n, mode ? away : even), Sign: sign, DivRem: (a: number, b: number, r: Ref) => { if (b === 0) fail(DivideByZeroException); r.v = a % b + 0; return Math.trunc(a / b); } };
import { DivideByZeroException } from './exceptions';
export const MathFLib = { Round: (x: number, n?: number) => Math.fround(n === undefined ? even(x) : roundTo(x, n, even)), Sign: sign };

export class Random {
  static $full = 'System.Random';
  private s: Int32Array | null = null; private i = 0; private j = 21;
  constructor(seed?: number) {
    if (seed === undefined) return;
    // The subtractive generator .NET uses for a given seed (Knuth, The Art of Computer Programming vol. 2, 3.2.2).
    const s = this.s = new Int32Array(56), MAX = 2147483647; let mj = 161803398 - (seed === -2147483648 ? MAX : Math.abs(seed)), mk = 1, ii = 0; s[55] = mj;
    for (let i = 1; i < 55; i++) { if ((ii += 21) >= 55) ii -= 55; s[ii] = mk; mk = mj - mk | 0; if (mk < 0) mk += MAX; mj = s[ii]; }
    for (let k = 1; k < 5; k++) for (let i = 1; i < 56; i++) { let n = i + 30; if (n >= 55) n -= 55; s[i] -= s[1 + n]; if (s[i] < 0) s[i] += MAX; }
  }
  private sample(): number { const s = this.s; if (!s) return Math.floor(Math.random() * 2147483647); if (++this.i >= 56) this.i = 1; if (++this.j >= 56) this.j = 1; let r = s[this.i] - s[this.j] | 0; if (r === 2147483647) r--; if (r < 0) r += 2147483647; return s[this.i] = r; }
  NextDouble() { return this.s ? this.sample() * (1 / 2147483647) : Math.random(); } NextSingle() { return Math.fround(this.NextDouble()); } Next() { return this.sample(); }
  NextBelow(n: number) { if (n < 0) outOfRange('maxValue', `maxValue ('${n}') must be a non-negative value.`, n); return Math.floor(this.NextDouble() * n); } NextBetween(a: number, b: number) { if (a > b) outOfRange('minValue', "'minValue' cannot be greater than maxValue."); return Math.floor(this.NextDouble() * (b - a)) + a; }
}

// --- console, conversion, environment -------------------------------------------------

export const io = { write: (_: string): void => { } };
const chars = (a: ArrayLike<number>) => String.fromCharCode(...Array.from(a));
export const Console: Record<string, (...a: Any[]) => void> = {
  // Console.WriteLine(int) and the like know the type, so `1E+15` and `x` come out right.
  ...Object.fromEntries(['bool', 'char', 'int', 'uint', 'long', 'ulong', 'float', 'double'].flatMap(k => { const t = (T as Any)[k] as Type; return [['WriteLine_' + k, (x: Any) => io.write(t.str(x) + '\n')], ['Write_' + k, (x: Any) => io.write(t.str(x))]]; })),
  WriteLine: (x: Any = '') => io.write(str(x) + '\n'), WriteLineFormat: (f: string, a: Any) => io.write(composite(f, a) + '\n'), WriteLineChars: (a: Any) => io.write(chars(a) + '\n'),
  Write: (x: Any) => io.write(str(x)), WriteFormat: (f: string, a: Any) => io.write(composite(f, a)),
};
const toInt = (x: Any): number => { if (nothing(x)) return 0; if (x instanceof Box) return x.t === T.char ? x.v : toInt(x.v); if (typeof x === 'string') return numbers.int.Parse(x); if (typeof x === 'boolean') return x ? 1 : 0; const r = even(x); if (!(r >= -2147483648 && r <= 2147483647)) fail(OverflowException, 'Value was either too large or too small for an Int32.'); return r + 0; };
const toNum = (x: Any): number => nothing(x) ? 0 : x instanceof Box ? toNum(x.v) : typeof x === 'string' ? numbers.double.Parse(x) : Number(x);
export const Convert = {
  Int: toInt, CharInt: (c: number) => c, Num: toNum, Bool: (x: Any) => typeof x === 'string' ? boolLib.Parse(x) : !!x, Text: (x: Any) => str(x), Byte: (x: number) => { const r = even(x); if (r < 0 || r > 255) fail(OverflowException, 'Value was either too large or too small for an unsigned byte.'); return r; }, Char: (x: number) => x & 65535,
  Radix: (x: number, r: number) => (r === 10 ? x : x >>> 0).toString(r), FromRadix: (s: string, r: number) => { const t = s.trim().replace(r === 16 ? /^0x/i : /^$/, ''), v = parseInt(t, r); return Number.isNaN(v) ? badNumber(s) : v | 0; },
};
const started = performance.now();
export const Environment = { get TickCount() { return Math.floor(performance.now() - started) | 0; } };
export const GC = { Collect() { } };
export class EventArgs { static $full = 'System.EventArgs'; static Empty = new EventArgs(); $ctor() { return this; } Equals(o: unknown) { return this === o; } }
export class CultureInfo { static $full = 'System.Globalization.CultureInfo'; static InvariantCulture = new CultureInfo(); static CurrentCulture = CultureInfo.InvariantCulture; }
export class Guid { static $full = 'System.Guid'; constructor(private readonly t = '00000000-0000-0000-0000-000000000000') { } static NewGuid() { return new Guid('xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16))); } $clone() { return new Guid(this.t); } ToString() { return this.t; } Equals(o: Any) { return o instanceof Guid && o.t === this.t; } GetHashCode() { return hash(this.t); } }

// --- dates and times ----------------------------------------------------------------------

const pad = (n: number, w: number) => String(n).padStart(w, '0');
const MONTHS = 'January February March April May June July August September October November December'.split(' '), DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
export class DateTime {
  static $full = 'System.DateTime';
  private readonly d: Date;
  constructor(y: number | Date = 1, mo = 1, d = 1, h = 0, mi = 0, s = 0) { if (y instanceof Date) { this.d = y; return; } const t = new Date(0); t.setUTCFullYear(y, mo - 1, d); t.setUTCHours(h, mi, s, 0); if (mo < 1 || mo > 12 || d < 1 || t.getUTCDate() !== d) outOfRange(null as Any, 'Year, Month, and Day parameters describe an un-representable DateTime.'); this.d = t; }
  static get Now() { const n = new Date(); return new DateTime(new Date(n.getTime() - n.getTimezoneOffset() * 60000)); } static get UtcNow() { return new DateTime(new Date()); } static get Today() { const n = DateTime.Now; return new DateTime(n.Year, n.Month, n.Day); }
  get Year() { return this.d.getUTCFullYear(); } get Month() { return this.d.getUTCMonth() + 1; } get Day() { return this.d.getUTCDate(); } get Hour() { return this.d.getUTCHours(); } get Minute() { return this.d.getUTCMinutes(); } get Second() { return this.d.getUTCSeconds(); } get Millisecond() { return this.d.getUTCMilliseconds(); } get DayOfWeek() { return this.d.getUTCDay(); }
  private plus(ms: number) { return new DateTime(new Date(this.d.getTime() + ms)); } AddDays(n: number) { return this.plus(n * 864e5); } AddHours(n: number) { return this.plus(n * 36e5); } AddSeconds(n: number) { return this.plus(n * 1000); }
  static op_Subtraction(a: DateTime, b: DateTime) { return new TimeSpan(a.d.getTime() - b.d.getTime(), true); } static op_LessThan(a: DateTime, b: DateTime) { return a.d < b.d; } static op_GreaterThan(a: DateTime, b: DateTime) { return a.d > b.d; }
  $clone() { return this; } Equals(o: Any) { return o instanceof DateTime && o.d.getTime() === this.d.getTime(); } GetHashCode() { return hash(this.d.getTime() % 2147483647); } CompareTo(o: Any) { return compare(this.d.getTime(), o.d.getTime()); }
  ToString(f?: string | null) {
    const p: Record<string, () => string> = { yyyy: () => pad(this.Year, 4), yy: () => pad(this.Year % 100, 2), MMMM: () => MONTHS[this.Month - 1], MMM: () => MONTHS[this.Month - 1].slice(0, 3), MM: () => pad(this.Month, 2), M: () => String(this.Month), dddd: () => DAYS[this.DayOfWeek], ddd: () => DAYS[this.DayOfWeek].slice(0, 3), dd: () => pad(this.Day, 2), d: () => String(this.Day), HH: () => pad(this.Hour, 2), H: () => String(this.Hour), hh: () => pad((this.Hour + 11) % 12 + 1, 2), h: () => String((this.Hour + 11) % 12 + 1), mm: () => pad(this.Minute, 2), m: () => String(this.Minute), ss: () => pad(this.Second, 2), s: () => String(this.Second), fff: () => pad(this.Millisecond, 3), tt: () => this.Hour < 12 ? 'AM' : 'PM' };
    const std: Record<string, string> = { d: 'MM/dd/yyyy', t: 'HH:mm', T: 'HH:mm:ss', D: 'dddd, dd MMMM yyyy', g: 'MM/dd/yyyy HH:mm', G: 'MM/dd/yyyy HH:mm:ss', s: 'yyyy-MM-ddTHH:mm:ss' };
    return (!f ? std.G : f.length === 1 ? std[f] ?? f : f).replace(/'([^']*)'|\\(.)|yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d|HH|H|hh|h|mm|m|ss|s|fff|tt/g, (m, q, e) => q ?? e ?? p[m]());
  }
}
export class TimeSpan {
  static $full = 'System.TimeSpan';
  private readonly t: number;
  constructor(h = 0, m: number | true = 0, s = 0) { this.t = m === true ? h : ((h * 60 + m) * 60 + s) * 1000; }
  static FromMilliseconds(x: number) { return new TimeSpan(x, true); } static FromSeconds(x: number) { return new TimeSpan(x * 1000, true); } static FromMinutes(x: number) { return new TimeSpan(x * 6e4, true); } static FromHours(x: number) { return new TimeSpan(x * 36e5, true); }
  get TotalMilliseconds() { return this.t; } get TotalSeconds() { return this.t / 1000; } get TotalMinutes() { return this.t / 6e4; } get TotalHours() { return this.t / 36e5; } get TotalDays() { return this.t / 864e5; }
  get Days() { return Math.trunc(this.t / 864e5); } get Hours() { return Math.trunc(this.t / 36e5) % 24; } get Minutes() { return Math.trunc(this.t / 6e4) % 60; } get Seconds() { return Math.trunc(this.t / 1000) % 60; } get Milliseconds() { return Math.trunc(this.t) % 1000; }
  $clone() { return this; } Equals(o: Any) { return o instanceof TimeSpan && o.t === this.t; } GetHashCode() { return hash(this.t); } CompareTo(o: Any) { return compare(this.t, o.t); }
  ToString(f?: string | null) {
    const a = Math.abs, d = a(this.Days), h = a(this.Hours), m = a(this.Minutes), s = a(this.Seconds), ticks = Math.round(a(this.t) % 1000 * 1e4);
    if (!f || f === 'c') return `${this.t < 0 ? '-' : ''}${d ? d + '.' : ''}${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)}${ticks ? '.' + pad(ticks, 7) : ''}`;
    const p: Record<string, string> = { d: String(d), dd: pad(d, 2), h: String(h), hh: pad(h, 2), m: String(m), mm: pad(m, 2), s: String(s), ss: pad(s, 2), f: String(Math.floor(ticks / 1e6)), ff: pad(Math.floor(ticks / 1e5), 2), fff: pad(Math.floor(ticks / 1e4), 3) };
    return f.replace(/'([^']*)'|\\(.)|dd|d|hh|h|mm|m|ss|s|fff|ff|f/g, (x, q, e) => q ?? e ?? p[x]);
  }
}
export class Stopwatch {
  static $full = 'System.Diagnostics.Stopwatch'; private sum = 0; private from = -1;
  static StartNew() { const s = new Stopwatch(); s.Start(); return s; } get IsRunning() { return this.from >= 0; } private get ms() { return this.sum + (this.from >= 0 ? performance.now() - this.from : 0); }
  Start() { if (this.from < 0) this.from = performance.now(); } Stop() { this.sum = this.ms; this.from = -1; } Reset() { this.sum = 0; this.from = -1; } Restart() { this.Reset(); this.Start(); } get ElapsedMilliseconds() { return Math.floor(this.ms); } get Elapsed() { return TimeSpan.FromMilliseconds(this.ms); }
}
export { iter };
