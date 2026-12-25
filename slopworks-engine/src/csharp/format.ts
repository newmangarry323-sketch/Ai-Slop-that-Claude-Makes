// Numbers as text and back, following .NET's rules with the invariant culture.

export type NumKind = 'float' | 'double' | 'int' | 'uint' | 'long' | 'ulong' | 'short' | 'ushort' | 'byte' | 'sbyte';
const isReal = (k: NumKind) => k === 'float' || k === 'double';
const BITS: Partial<Record<NumKind, bigint>> = { int: 32n, uint: 32n, long: 64n, ulong: 64n, short: 16n, ushort: 16n, byte: 8n, sbyte: 8n };

/** A decimal number: 0.d × 10^p. Zero has no digits. */
interface Dec { neg: boolean; d: string; p: number }

const scratch = new DataView(new ArrayBuffer(8));
/** Every digit of a double, with nothing rounded. */
function exact(x: number): Dec {
  const neg = x < 0 || Object.is(x, -0), a = Math.abs(x);
  if (a === 0) return { neg, d: '', p: 0 };
  if (Number.isSafeInteger(a)) return trim(neg, String(a), 0);
  scratch.setFloat64(0, a);
  const hi = scratch.getUint32(0), e = hi >>> 20, m = (BigInt(hi & 0xfffff) << 32n | BigInt(scratch.getUint32(4))) + (e ? 1n << 52n : 0n), shift = (e || 1) - 1075;
  return shift >= 0 ? trim(neg, (m << BigInt(shift)).toString(), 0) : trim(neg, (m * 5n ** BigInt(-shift)).toString(), shift);
}
/** From whole digits times 10^exp. */
function trim(neg: boolean, digits: string, exp: number): Dec {
  const p = digits.length + exp; let end = digits.length;
  while (end > 0 && digits.charCodeAt(end - 1) === 48) end--;
  return { neg, d: digits.slice(0, end), p: end ? p : 0 };
}
/** Keeps the first `n` digits. Exact halves go to the even neighbour, or away from zero. */
function cut(v: Dec, n: number, even: boolean): Dec {
  if (n >= v.d.length) return v;
  if (n < 0) return { neg: v.neg, d: '', p: 0 };
  const keep = v.d.slice(0, n), next = v.d.charCodeAt(n) - 48, last = n ? keep.charCodeAt(n - 1) - 48 : 0;
  const up = next > 5 || next === 5 && (v.d.length > n + 1 || !even || last % 2 === 1);
  if (!up) return trim(v.neg, keep || '0', v.p - n);
  return trim(v.neg, (BigInt(keep || '0') + 1n).toString(), v.p - n);
}
/** Fewest digits that still read back as the same number. */
function shortest(x: number, kind: NumKind): Dec {
  const a = Math.abs(x), neg = x < 0 || Object.is(x, -0);
  if (a === 0) return { neg, d: '', p: 0 };
  let s = a.toExponential();
  if (kind === 'float') { const f = Math.fround(a); for (let n = 0; n < 9; n++) { s = f.toExponential(n); if (Math.fround(Number(s)) === f) break; } }
  const [m, e] = s.split('e'); return trim(neg, m.replace('.', ''), Number(e) - m.replace('.', '').length + 1);
}
const digitAt = (v: Dec, i: number) => i >= 0 && i < v.d.length ? v.d[i] : '0';
const whole = (v: Dec) => { if (v.p <= 0) return '0'; let s = ''; for (let i = 0; i < v.p; i++) s += digitAt(v, i); return s; };
const decimals = (v: Dec, n: number) => { let s = ''; for (let i = 0; i < n; i++) s += digitAt(v, v.p + i); return s; };
const thousands = (s: string) => s.replace(/\B(?=(\d{3})+$)/g, ',');
const exponent = (e: number, width: number, plus = true) => (e < 0 ? '-' : plus ? '+' : '') + String(Math.abs(e)).padStart(width, '0');

function plain(v: Dec, kind: NumKind, limit: number, upper = true): string {
  const sign = v.neg ? '-' : '';
  if (!v.d) return sign + '0';
  if (v.p > limit || v.p < -4 + 1) return `${sign}${v.d[0]}${v.d.length > 1 ? '.' + v.d.slice(1) : ''}${upper ? 'E' : 'e'}${exponent(v.p - 1, 2)}`;
  const dec = v.d.length - Math.max(v.p, v.d.length ? v.p : 0);
  return sign + whole(v) + (dec > 0 ? '.' + decimals(v, dec) : '');
}

/** What `x.ToString()` gives. */
export function numberText(x: number, kind: NumKind): string {
  if (!isReal(kind)) return Number.isSafeInteger(x) ? String(x) : BigInt(x).toString();
  if (Number.isInteger(x) && x !== 0 && Math.abs(x) < 1e6) return String(x);
  if (!Number.isFinite(x)) return special(x);
  const v = shortest(x, kind);
  return plain(v, kind, Math.max(v.d.length, kind === 'float' ? 9 : 17));
}
const special = (x: number) => Number.isNaN(x) ? 'NaN' : x > 0 ? 'Infinity' : '-Infinity';

/** Raised for a format string .NET doesn't accept. Turned into a FormatException by the library. */
export class BadFormat extends Error { }

/** What `x.ToString(format)` gives. */
export function formatNumber(x: number, format: string | null | undefined, kind: NumKind): string {
  if (!format) return numberText(x, kind);
  if (isReal(kind) && !Number.isFinite(x)) return special(x);
  const m = /^([A-Za-z])(\d{0,9})$/.exec(format);
  if (!m) return custom(x, format, kind);
  const letter = m[1].toUpperCase(), upper = m[1] === letter, n = m[2] === '' ? -1 : Number(m[2]);
  const value = kind === 'float' ? Math.fround(x) : x;
  const v = isReal(kind) || Number.isSafeInteger(value) ? exact(value) : trim(value < 0, BigInt(Math.abs(value)).toString(), 0), minus = v.neg && (isReal(kind) || v.d) ? '-' : '';
  switch (letter) {
    case 'D': if (isReal(kind)) break; return minus + whole(v).padStart(n, '0');
    case 'X': { if (isReal(kind)) break; const h = BigInt.asUintN(Number(BITS[kind]), BigInt(value)).toString(16).padStart(n, '0'); return upper ? h.toUpperCase() : h; }
    case 'F': case 'N': { const d = n < 0 ? 2 : n, r = cut(v, v.p + d, true), w = whole(r); return minus + (letter === 'N' ? thousands(w) : w) + (d ? '.' + decimals(r, d) : ''); }
    case 'C': { const d = n < 0 ? 2 : n, r = cut(v, v.p + d, true), s = '¤' + thousands(whole(r)) + (d ? '.' + decimals(r, d) : ''); return minus ? `(${s})` : s; }
    case 'P': { const d = n < 0 ? 2 : n, big = { ...v, p: v.d ? v.p + 2 : 0 }, r = cut(big, big.p + d, true); return `${minus}${thousands(whole(r))}${d ? '.' + decimals(r, d) : ''} %`; }
    case 'E': { const d = n < 0 ? 6 : n, r = cut(v, d + 1, true); return `${minus}${digitAt(r, 0)}${d ? '.' + Array.from({ length: d }, (_, i) => digitAt(r, i + 1)).join('') : ''}${upper ? 'E' : 'e'}${exponent(r.d ? r.p - 1 : 0, 3)}`; }
    case 'R': if (isReal(kind)) return numberText(x, kind); break;
    case 'G': {
      if (n <= 0) return numberText(x, kind);
      const r = cut(v, n, true); r.neg = !!minus;
      return plain(r, kind, n, upper);
    }
  }
  throw new BadFormat();
}

/** Formats made of 0, #, comma, point, percent and text, such as "0.00" or "#,##0". */
function custom(x: number, format: string, kind: NumKind): string {
  const sections = splitSections(format);
  const digits = kind === 'float' ? 7 : kind === 'double' ? 15 : 99;
  let v = isReal(kind) ? cut(exact(kind === 'float' ? Math.fround(x) : x), digits, true) : exact(x), f = sections[0];
  let first = true; // only the first section shows a minus sign by itself
  if (v.neg && v.d && sections[1]) { f = sections[1]; first = false; } else if (!v.d && sections[2]) { f = sections[2]; first = false; }
  let out = render(v, f);
  if (out.zero && v.d && sections.length > 1) { f = sections[2] || sections[0]; first = !sections[2]; out = render({ neg: v.neg, d: '', p: 0 }, f); }
  return (v.neg && first && out.digits ? '-' : '') + out.text;
}
function splitSections(format: string): string[] {
  const out = ['']; let quote = '';
  for (let i = 0; i < format.length; i++) {
    const c = format[i];
    if (c === '\\') { out[out.length - 1] += c + (format[++i] ?? ''); continue; }
    if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === ';') { out.push(''); continue; }
    out[out.length - 1] += c;
  }
  return out;
}
function render(v: Dec, f: string): { text: string; zero: boolean; digits: boolean } {
  type Tok = { t: '0' | '#' | '.' | 's' | 'e'; s: string };
  const toks: Tok[] = []; let intSlots = 0, fracSlots = 0, firstZero = -1, lastZero = -1, seenPoint = false, scale = 0, group = false, pendingCommas = 0, exp: { width: number; plus: boolean; upper: string } | null = null;
  for (let i = 0; i < f.length; i++) {
    const c = f[i];
    if (c === '0' || c === '#') {
      if (pendingCommas && !seenPoint) { if (intSlots) group = true; pendingCommas = 0; }
      toks.push({ t: c, s: c });
      if (seenPoint) { fracSlots++; if (c === '0') lastZero = fracSlots; } else { if (c === '0' && firstZero < 0) firstZero = intSlots; intSlots++; }
    } else if (c === '.') { if (!seenPoint) { seenPoint = true; scale -= 3 * pendingCommas; pendingCommas = 0; toks.push({ t: '.', s: '.' }); } }
    else if (c === ',') { if (!seenPoint) pendingCommas++; }
    else if (c === '%') { scale += 2; toks.push({ t: 's', s: '%' }); } else if (c === '‰') { scale += 3; toks.push({ t: 's', s: c }); }
    else if (c === '\\') toks.push({ t: 's', s: f[++i] ?? '' });
    else if (c === '"' || c === "'") { let s = ''; while (++i < f.length && f[i] !== c) s += f[i]; toks.push({ t: 's', s }); }
    else if ((c === 'E' || c === 'e') && /^[Ee][+-]?0+/.test(f.slice(i))) { const m = /^[Ee]([+-]?)(0+)/.exec(f.slice(i))!; exp = { width: m[2].length, plus: m[1] === '+', upper: c }; toks.push({ t: 'e', s: '' }); i += m[0].length - 1; }
    else toks.push({ t: 's', s: c });
  }
  if (pendingCommas) scale -= 3 * pendingCommas;
  let e = 0, r: Dec = { ...v, p: v.d ? v.p + scale : 0 };
  if (exp) { e = r.d ? r.p - intSlots : 0; r = cut({ ...r, p: r.d ? intSlots : 0 }, intSlots + fracSlots, false); if (r.d && r.p > intSlots) { e += r.p - intSlots; r.p = intSlots; } } else r = cut(r, r.p + fracSlots, false);
  const intDigits = r.p > 0 ? whole(r) : '', minInt = firstZero < 0 ? 0 : intSlots - firstZero, ints = intDigits.padStart(minInt, '0'), fracDigits = Math.max(lastZero, r.d ? r.d.length - r.p : 0, 0);
  // Digits go into the slots from the right; the first slot takes whatever is left over.
  let slot = 0, frac = 0, text = '', at = 0;
  const put = (count: number) => { for (let k = 0; k < count; k++) { text += ints[at++]; const left = ints.length - at; if (group && left > 0 && left % 3 === 0) text += ','; } };
  for (const t of toks) switch (t.t) {
    case 's': text += t.s; break;
    case '.': if (fracDigits > 0 && fracSlots) text += '.'; break;
    case 'e': text += exp!.upper + exponent(e, exp!.width, exp!.plus); break;
    default:
      if (at < ints.length || slot < intSlots) { if (slot < intSlots) { slot++; const left = intSlots - slot, want = ints.length - left - at; if (want > 0) put(want); break; } }
      frac++; if (frac <= fracDigits) text += digitAt(r, r.p + frac - 1);
  }
  return { text, zero: !r.d, digits: !!r.d || minInt > 0 || lastZero > 0 };
}

/** Reads a number the way `float.Parse` does. Gives null if the text isn't one. */
export function parseReal(text: string): number | null {
  const s = text.trim();
  if (/^[+-]?(\d[\d,]*\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  const w = s.toLowerCase(); return w === 'nan' || w === '-nan' ? NaN : w === 'infinity' || w === '+infinity' || w === '∞' ? Infinity : w === '-infinity' || w === '-∞' ? -Infinity : null;
}
/** Reads a whole number. Gives null if the text isn't one. */
export function parseWhole(text: string): bigint | null { const s = text.trim(); return /^[+-]?\d+$/.test(s) ? BigInt(s.replace('+', '')) : null; }
