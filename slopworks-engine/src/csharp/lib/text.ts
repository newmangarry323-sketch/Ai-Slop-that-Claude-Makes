// Text: string and char members, composite formatting, StringBuilder.
import { BadFormat, formatNumber, type NumKind } from '../format';
import { Box, T, type Type, enumText, iter, str, typeOf, eq } from '../runtime';
import { FormatException, badArg, fail, nullArg, outOfList, outOfRange } from './exceptions';
import { IndexOutOfRangeException } from './exceptions';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const nothing = (x: Any) => x === null || x === undefined;
/** Upper and lower case letter by letter, so the length never changes. */
const upper = (s: string) => { const u = s.toUpperCase(); return u.length === s.length ? u : Array.from({ length: s.length }, (_, i) => { const c = s[i].toUpperCase(); return c.length === 1 ? c : s[i]; }).join(''); };
const lower = (s: string) => { const u = s.toLowerCase(); return u.length === s.length ? u : Array.from({ length: s.length }, (_, i) => { const c = s[i].toLowerCase(); return c.length === 1 ? c : s[i]; }).join(''); };
/** Odd values of StringComparison ignore case. */
const fold = (s: string, how?: number) => how !== undefined && how & 1 ? upper(s) : s;
const order = (a: string, b: string) => a === b ? 0 : nothing(a) ? -1 : nothing(b) ? 1 : a < b ? -1 : 1;
const ch = String.fromCharCode;
const notNegative = (n: number, name: string) => { if (n < 0) outOfRange(name, `${name} ('${n}') must be a non-negative value.`, n); };
const SPACE = /[\s\u0085]+/;

function pieces(parts: string[], options = 0, count = 0): string[] {
  if (options & 2) parts = parts.map(p => p.trim());
  if (options & 1) parts = parts.filter(p => p !== '');
  return count ? parts : parts;
}
const strings = (a: string[]) => T.string.from(a);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const strLib = {
  Repeat: (c: number, n: number) => { notNegative(n, 'count'); return ch(c).repeat(n); },
  FromChars: (a: ArrayLike<number>, start = 0, n = a.length) => { let s = ''; for (let i = start; i < start + n; i++) s += ch(a[i]); return s; },
  get_At: (s: string, i: number) => { if (i < 0 || i >= s.length) fail(IndexOutOfRangeException); return s.charCodeAt(i); },
  Substring(s: string, start: number, n?: number) {
    const len = s.length; notNegative(start, 'startIndex');
    if (start > len) outOfRange('startIndex', 'startIndex cannot be larger than length of string.');
    if (n === undefined) return s.slice(start);
    notNegative(n, 'length'); if (start + n > len) outOfRange('length', 'Index and length must refer to a location within the string.');
    return s.slice(start, start + n);
  },
  IndexOf: (s: string, v: string, a?: number) => a === undefined ? s.indexOf(v ?? nullArg('value')) : s.indexOf(v ?? nullArg('value'), a),
  IndexOfHow: (s: string, v: string, how: number) => fold(s, how).indexOf(fold(v, how)),
  IndexOfChar: (s: string, c: number, from = 0) => s.indexOf(ch(c), from), LastIndexOf: (s: string, v: string) => s.lastIndexOf(v ?? nullArg('value')), LastIndexOfChar: (s: string, c: number) => s.lastIndexOf(ch(c)),
  IndexOfAny: (s: string, cs: ArrayLike<number>) => { for (let i = 0; i < s.length; i++) for (let j = 0; j < cs.length; j++) if (s.charCodeAt(i) === cs[j]) return i; return -1; },
  Contains: (s: string, v: string, how?: number) => fold(s, how).includes(fold(v ?? nullArg('value'), how)), ContainsChar: (s: string, c: number) => s.includes(ch(c)),
  StartsWith: (s: string, v: string, how?: number) => fold(s, how).startsWith(fold(v ?? nullArg('value'), how)), StartsWithChar: (s: string, c: number) => s.length > 0 && s.charCodeAt(0) === c,
  EndsWith: (s: string, v: string, how?: number) => fold(s, how).endsWith(fold(v ?? nullArg('value'), how)), EndsWithChar: (s: string, c: number) => s.length > 0 && s.charCodeAt(s.length - 1) === c,
  Replace: (s: string, a: string, b: string | null) => { if (nothing(a)) nullArg('oldValue'); if (a === '') badArg('The value cannot be an empty string.', 'oldValue'); return s.split(a).join(b ?? ''); }, ReplaceChar: (s: string, a: number, b: number) => s.split(ch(a)).join(ch(b)),
  ToUpper: upper, ToLower: lower,
  Trim: (s: string, cs?: ArrayLike<number>) => strLib.TrimEnd(strLib.TrimStart(s, cs), cs),
  TrimStart: (s: string, cs?: ArrayLike<number>) => { if (!cs?.length) return s.trimStart(); let i = 0; while (i < s.length && Array.prototype.includes.call(cs, s.charCodeAt(i))) i++; return s.slice(i); },
  TrimEnd: (s: string, cs?: ArrayLike<number>) => { if (!cs?.length) return s.trimEnd(); let i = s.length; while (i > 0 && Array.prototype.includes.call(cs, s.charCodeAt(i - 1))) i--; return s.slice(0, i); },
  PadLeft: (s: string, n: number, c = 32) => { notNegative(n, 'totalWidth'); return s.padStart(n, ch(c)); }, PadRight: (s: string, n: number, c = 32) => { notNegative(n, 'totalWidth'); return s.padEnd(n, ch(c)); },
  Insert: (s: string, i: number, v: string) => { if (nothing(v)) nullArg('value'); if (i < 0 || i > s.length) outOfRange('startIndex', `startIndex ('${i}') must be less than or equal to '${s.length}'.`, i); return s.slice(0, i) + v + s.slice(i); },
  Remove: (s: string, i: number, n?: number) => { notNegative(i, 'startIndex'); if (i > s.length || n === undefined && i >= s.length && s.length > 0 && i > s.length) outOfRange('startIndex', 'startIndex cannot be larger than length of string.'); if (n === undefined) return s.slice(0, i); notNegative(n, 'count'); if (i + n > s.length) outOfRange('count', 'Index and count must refer to a location within the string.'); return s.slice(0, i) + s.slice(i + n); },
  SplitChar: (s: string, c: number, options = 0) => strings(pieces(s.split(ch(c)), options)),
  SplitCount: (s: string, c: number, count: number, options = 0) => { const all = s.split(ch(c)); return strings(pieces(all.length <= count ? all : [...all.slice(0, count - 1), all.slice(count - 1).join(ch(c))], options)); },
  SplitChars: (s: string, cs: ArrayLike<number> | null, options = 0) => strings(pieces(cs?.length ? s.split(new RegExp(`[${escape(strLib.FromChars(cs)).replace(/-/g, '\\-')}]`)) : s.split(/[\s\u0085]/), options)),
  SplitText: (s: string, sep: string | null, options = 0) => strings(pieces(sep ? s.split(sep) : s.split(SPACE), options)), SplitTexts: (s: string, seps: string[], options = 0) => strings(pieces(s.split(new RegExp([...seps].filter(x => x).sort((a, b) => b.length - a.length).map(escape).join('|'))), options)),
  ToCharArray: (s: string) => { const a = new Uint16Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }, Clone: (s: string) => s,
  CompareTo: (s: string, o: Any) => order(s, o), Equals: (s: string, o: Any, how?: number) => { s.length; return how === undefined ? s === o : typeof o === 'string' && fold(s, how) === fold(o, how); }, GetHashCode: (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) ^ s.charCodeAt(i); return h; }, ToString: (s: string) => s.toString(),
  Chars: (s: string) => { const it = iter(s)[Symbol.iterator](); let cur = 0; return { get Current() { return cur; }, MoveNext() { const r = it.next(); cur = r.value ?? 0; return !r.done; }, Dispose() { }, Reset() { } }; },
  IsNullOrEmpty: (s: string | null) => nothing(s) || s === '', IsNullOrWhiteSpace: (s: string | null) => nothing(s) || s!.trim() === '',
  Join: (sep: string | null, a: ArrayLike<Any>) => Array.from(a, x => str(x)).join(sep ?? ''), JoinItems: (t: Type, sep: string | null, xs: Any) => { const out: string[] = []; for (const x of iter(xs)) out.push(t.str(x)); return out.join(sep ?? ''); },
  JoinChar: (sep: number, a: ArrayLike<Any>) => strLib.Join(ch(sep), a), JoinCharItems: (t: Type, sep: number, xs: Any) => strLib.JoinItems(t, ch(sep), xs),
  Concat: (a: ArrayLike<Any>) => strLib.Join('', a), ConcatItems: (t: Type, xs: Any) => strLib.JoinItems(t, '', xs),
  Format: (f: string, a: ArrayLike<Any> | null) => composite(f, a ?? [null]), FormatWith: (_: Any, f: string, a: ArrayLike<Any>) => composite(f, a),
  Compare: order, CompareCase: (a: string, b: string, ignore: boolean) => ignore && !nothing(a) && !nothing(b) ? order(upper(a), upper(b)) : order(a, b), CompareHow: (a: string, b: string, how: number) => strLib.CompareCase(a, b, !!(how & 1)),
  Same: (a: string, b: string) => a === b, SameHow: (a: string, b: string, how: number) => nothing(a) || nothing(b) ? a === b : fold(a, how) === fold(b, how),
};

const is = (re: RegExp) => (c: number) => re.test(ch(c));
export const charLib = {
  IsDigit: (c: number) => c >= 48 && c <= 57 || c > 127 && /\p{Nd}/u.test(ch(c)), IsLetter: (c: number) => (c | 32) >= 97 && (c | 32) <= 122 || c > 127 && /\p{L}/u.test(ch(c)), IsLetterOrDigit: (c: number) => charLib.IsLetter(c) || charLib.IsDigit(c), IsWhiteSpace: (c: number) => c === 32 || c >= 9 && c <= 13 || c > 127 && /[\s\u0085]/.test(ch(c)),
  IsUpper: is(/\p{Lu}/u), IsLower: is(/\p{Ll}/u), IsPunctuation: is(/\p{P}/u), IsNumber: is(/\p{N}/u), IsControl: is(/\p{Cc}/u), IsSymbol: is(/\p{S}/u),
  ToUpper: (c: number) => upper(ch(c)).charCodeAt(0), ToLower: (c: number) => lower(ch(c)).charCodeAt(0), GetNumericValue: (c: number) => charLib.IsDigit(c) && c < 58 ? c - 48 : -1,
  ToString: (c: number) => ch(c), Parse: (s: string) => { if (nothing(s)) nullArg('s'); if (s.length !== 1) fail(FormatException, 'String must be exactly one character long.'); return s.charCodeAt(0); },
  CompareTo: (c: number, o: Any) => c - (o instanceof Box ? o.v : o), Equals: (c: number, o: Any) => o instanceof Box ? o.t === T.char && o.v === c : c === o, GetHashCode: (c: number) => c | c << 16,
};

/** A value typed as object, with a format such as "F2". */
export function formatObject(x: Any, format: string | null): string {
  if (nothing(x)) return '';
  if (!format) return str(x);
  if (typeof x === 'number') return number(x, format, 'int');
  if (x instanceof Box) return formatAs(x.t, x.v, format);
  return typeof x === 'object' && typeof x.ToString === 'function' && x.ToString.length > 0 ? x.ToString(format) : str(x);
}
/** A value known to be of type `t`. */
export function formatAs(t: Type, x: Any, format: string | null): string {
  if (nothing(x)) return '';
  if (!format) return t.str(x);
  switch (t.kind) { case 'num': return number(x, format, t.prim as NumKind); case 'enum': return enumFormat(t, x, format); case 'nullable': return formatAs(t.args[0], x, format); case 'char': case 'bool': case 'string': return t.str(x); default: return formatObject(x, format); }
}
export function number(x: number, format: string | null | undefined, kind: NumKind): string {
  try { return formatNumber(x, typeof format === 'string' ? format : null, kind); } catch (e) { if (e instanceof BadFormat) return fail(FormatException, 'Format specifier was invalid.'); throw e; }
}
export function enumFormat(t: Type, v: number, format?: string | null): string {
  switch (format?.toUpperCase()) { case 'D': return String(v); case 'X': return (v >>> 0).toString(16).toUpperCase().padStart(8, '0'); default: return enumText(t, v); }
}
/** Fills to a width: positive aligns right, negative left. */
export const align = (s: string, width: number) => width < 0 ? s.padEnd(-width) : s.padStart(width);

/** `string.Format`: "{0} of {1:F1}". */
export function composite(f: string, args: ArrayLike<Any>): string {
  if (nothing(f)) nullArg('format');
  let out = '';
  const bad = (at: number, why: string): never => fail(FormatException, `Input string was not in a correct format. Failure to parse near offset ${at}. ${why}`);
  for (let i = 0; i < f.length; i++) {
    const c = f[i];
    if (c === '}') { if (f[i + 1] !== '}') bad(i + 1, 'Unexpected closing brace without a corresponding opening brace.'); out += '}'; i++; continue; }
    if (c !== '{') { out += c; continue; }
    if (f[i + 1] === '{') { out += '{'; i++; continue; }
    const end = f.indexOf('}', i); if (end < 0) bad(f.length, 'Format item ends prematurely.');
    const m = /^(\d+)\s*(?:,\s*(-?\d+)\s*)?(?::([^]*))?$/.exec(f.slice(i + 1, end)); if (!m) { bad(i + 1, 'Expected an ASCII digit.'); return out; }
    if (Number(m[1]) >= args.length) fail(FormatException, 'Index (zero based) must be greater than or equal to zero and less than the size of the argument list.');
    out += align(formatObject(args[Number(m[1])], m[3] ?? null), Number(m[2] ?? 0)); i = end;
  }
  return out;
}

export class StringBuilder {
  static $full = 'System.Text.StringBuilder';
  private s: string;
  constructor(text: string | null = '') { this.s = text ?? ''; }
  static $sized(_: number) { return new StringBuilder(); }
  get Length() { return this.s.length; } set Length(n: number) { this.s = n <= this.s.length ? this.s.slice(0, n) : this.s.padEnd(n, '\0'); }
  AppendText(t: string | null) { if (t) this.s += t; return this; } AppendCode(c: number) { this.s += ch(c); return this; } AppendRepeat(c: number, n: number) { this.s += ch(c).repeat(n); return this; } Append(x: Any) { this.s += str(x); return this; }
  AppendLine(t: string | null = '') { this.s += (t ?? '') + '\n'; return this; } AppendFormat(f: string, a: ArrayLike<Any>) { this.s += composite(f, a); return this; }
  Insert(i: number, x: Any) { if (i < 0 || i > this.s.length) outOfRange('index', 'Index was out of range. Must be non-negative and less than or equal to the size of the collection.'); this.s = this.s.slice(0, i) + str(x) + this.s.slice(i); return this; }
  Remove(i: number, n: number) { if (i < 0 || n < 0 || i + n > this.s.length) outOfList(); this.s = this.s.slice(0, i) + this.s.slice(i + n); return this; } Replace(a: string, b: string | null) { this.s = strLib.Replace(this.s, a, b); return this; } Clear() { this.s = ''; return this; }
  get_Item(i: number) { if (i < 0 || i >= this.s.length) fail(IndexOutOfRangeException); return this.s.charCodeAt(i); } set_Item(i: number, c: number) { if (i < 0 || i >= this.s.length) outOfList(); this.s = this.s.slice(0, i) + ch(c) + this.s.slice(i + 1); }
  ToString() { return this.s; } Equals(o: unknown) { return this === o; }
}

export const objLib = {
  ToString: (x: Any) => { if (nothing(x)) x.ToString(); return str(x); }, Equals: (x: Any, y: Any) => { if (nothing(x)) x.Equals(y); return eq(x, y); }, GetHashCode: (x: Any) => { if (nothing(x)) x.GetHashCode(); return hashOf(x); }, GetType: (x: Any) => { if (nothing(x)) x.GetType(); return typeOf(x); }, Same: eq,
};
import { hash as hashOf } from '../runtime';
