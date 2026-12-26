// Operators: numbers, text, comparing, and working out constants while compiling.
import type * as A from './ast';
import { Calls } from './calls';
import { type Val, wrap } from './convert';
import { literal, text } from './out';
import { type Const, type Type, NUM, isDelegate, isEnum, isInt, isInterface, isNum, isRef, isValue, primOf, same, show, argMap, sub } from './types';

const SMALL = new Set(['sbyte', 'byte', 'short', 'ushort', 'int', 'uint']);
const COMPARE = new Set(['==', '!=', '<', '>', '<=', '>=']);
const isText = (t: Type) => primOf(t) === 'string', isBool = (t: Type) => primOf(t) === 'bool';

export abstract class Ops extends Calls {
  num(name: string): Type { return this.table.prim(name).self; }

  // --- text -----------------------------------------------------------------------

  /** The JavaScript text of a value, or a number that JavaScript turns into the right text. */
  textOf(v: Val): string {
    const t = v.t, p = primOf(t);
    if (typeof v.c === 'string') return text(v.c);
    if (v.c !== undefined && !isEnum(t) && (p === 'int' || p === 'bool' || p === 'char')) return text(p === 'char' ? String.fromCharCode(v.c as number) : p === 'bool' ? v.c ? 'True' : 'False' : String(v.c));
    if (t.k === 'null') return '""';
    if (p === 'string') return v.sure ? v.js : `(${v.js}??"")`;
    if (p && SMALL.has(p)) return v.js;
    if (p === 'bool') return `(${v.js}?"True":"False")`;
    if (p === 'char') return `${this.out.rt('chr')}(${v.js})`;
    if (isNum(t) || isEnum(t) || t.k === 'nullable' || t.k === 'tuple' || t.k === 'param') return `${this.tok(t)}.str(${v.js})`;
    return `${this.out.rt('str')}(${v.js})`;
  }
  private concat(l: Val, r: Val, at: A.At): Val {
    if (typeof l.c === 'string' && typeof r.c === 'string') return this.constVal(this.C.string, l.c + r.c, at);
    return this.val(this.C.string, `(${this.textOf(l)}+${this.textOf(r)})`, at, { sure: true });
  }
  constVal(t: Type, c: Const, at: A.At): Val { return this.val(t, literal(c), at, { c, pure: true, sure: typeof c === 'string' }); }

  // --- two values --------------------------------------------------------------------

  binary(op: string, l: Val, r: Val, at: A.At): Val {
    if (l.t.k === 'error' || r.t.k === 'error') return { ...this.bad(at), t: COMPARE.has(op) ? this.C.bool : l.t.k === 'error' ? l.t : r.t };
    for (const v of [l, r]) if (v.k === 'type' || v.k === 'ns' || v.t.k === 'void' && v.k === 'val') { const [c, m] = this.whyNot(v, this.C.object); return this.err(c, m, v.at); }
    if (l.k !== 'val' || r.k !== 'val') return this.binaryOpen(op, l, r, at);
    if (op === '+' && (isText(l.t) || isText(r.t))) return this.concat(l, r, at);
    const user = this.userOperator(op, [l, r], at); if (user) return user;
    if (op === '==' || op === '!=') { const e = this.equal(l, r, op, at); if (e) return e; }
    if (isDelegate(l.t) && isDelegate(r.t) && (op === '+' || op === '-') && (this.typeFits(r.t, l.t))) return this.val(l.t, `${this.out.rt(op === '+' ? 'combine' : 'remove')}(${l.js},${r.js})`, at);
    if (l.t.k === 'nullable' || r.t.k === 'nullable') { const n = this.lifted(op, l, r, at); if (n) return n; }
    if (isBool(l.t) && isBool(r.t) && (op === '&' || op === '|' || op === '^')) {
      if (typeof l.c === 'boolean' && typeof r.c === 'boolean') return this.constVal(this.C.bool, op === '&' ? l.c && r.c : op === '|' ? l.c || r.c : l.c !== r.c, at);
      return this.val(this.C.bool, op === '^' ? `(${l.js}!==${r.js})` : `!!(${l.js}${op}${r.js})`, at);
    }
    if (isEnum(l.t) || isEnum(r.t)) { const e = this.enumOp(op, l, r, at); if (e) return e; }
    if (isNum(l.t) && isNum(r.t)) { const n = this.numeric(op, l, r, at); if (n) return n; }
    const p = this.simple(l), q = this.simple(r); if ((p || q) && this.works(() => this.binary(op, p ?? l, q ?? r, at))) return this.binary(op, p ?? l, q ?? r, at);
    return this.wrongTypes(op, l, r, at);
  }
  /** What a type such as LayerMask turns into by itself: a number, true or false. */
  private simple(v: Val): Val | null {
    if (v.k !== 'val' || v.t.k !== 'named' || primOf(v.t) || isEnum(v.t)) return null;
    for (let b: Type | null = v.t; b?.k === 'named'; b = this.R.baseOf(b)) for (const m of b.def.ops) if (m.name === 'implicit' && primOf(m.ret) && same(sub(m.params[0].type, argMap(b)), b)) return this.implicit(v, m.ret);
    return null;
  }
  /** Tries something without reporting mistakes. */
  private works(f: () => Val): boolean { this.quiet++; const before = this.failed; this.failed = false; const t = f().t, ok = !this.failed && t.k !== 'error'; this.quiet--; this.failed = before; return ok; }
  /** One side is a method or lambda: `clicked += Jump`, `callback == null`. */
  private binaryOpen(op: string, l: Val, r: Val, at: A.At): Val {
    if (l.k === 'val' && (isDelegate(l.t) || op === '==' || op === '!=') && r.k !== 'val' && this.fits(r, l.t)) return this.binary(op, l, this.to(r, l.t), at);
    if (r.k === 'val' && (isDelegate(r.t) || op === '==' || op === '!=') && l.k !== 'val' && this.fits(l, r.t)) return this.binary(op, this.to(l, r.t), r, at);
    const v = l.k === 'val' ? r : l;
    if (v.k === 'group' && l.k === 'val' && isDelegate(l.t)) return this.to(r, l.t);
    if (v.k === 'open' && v.e?.k === 'lambda' && l.k === 'val' && isDelegate(l.t)) return this.to(r, l.t);
    if (v.k === 'group') { const [c, m] = this.whyNot(v, this.C.object); return this.err(c, m, v.at); }
    return this.err('CS0019', `'${op}' can't be used with this`, at);
  }
  wrongTypes(op: string, l: Val, r: Val, at: A.At): Val {
    const a = show(l.t), b = show(r.t), how = isText(l.t) !== isText(r.t) && (isNum(l.t) || isNum(r.t)) ? '. Text has to be turned into a number first, with int.Parse(…) or float.Parse(…)'
      : isValue(l.t) && r.t.k === 'null' || isValue(r.t) && l.t.k === 'null' ? `. ${isValue(l.t) ? a : b} is never null` : (op === '==' || op === '!=') && isValue(l.t) && same(l.t, r.t) ? `. Use .Equals(…), or give ${a} an operator ${op}` : '';
    return this.err('CS0019', same(l.t, r.t) ? `'${op}' doesn't work on ${a} values${how}` : `'${op}' doesn't work between ${a} and ${b}${how}`, at);
  }

  private lifted(op: string, l: Val, r: Val, at: A.At): Val | null {
    const inner = [l, r].map(v => v.t.k === 'nullable' ? { ...v, t: v.t.elem, place: undefined } : v);
    if (inner.some(v => v.t.k === 'null')) return COMPARE.has(op) ? this.val(this.C.bool, 'false', at) : this.val(l.t.k === 'null' ? r.t : l.t, 'null', at);
    this.quiet++; const f = this.failed; this.failed = false; const probe = this.binary(op, { ...inner[0], js: '$', c: undefined }, { ...inner[1], js: '$', c: undefined }, at), ok = !this.failed; this.quiet--; this.failed = f;
    if (!ok || probe.t.k === 'error') return null;
    return this.val(COMPARE.has(op) ? this.C.bool : { k: 'nullable', elem: probe.t }, this.onceAll(inner, vs => {
      const gone = vs.filter((_, i) => [l, r][i].t.k === 'nullable').map(v => `${v.js}==null`).join('||'), go = this.binary(op, vs[0], vs[1], at).js;
      return `(${gone}?${COMPARE.has(op) ? 'false' : 'null'}:${go})`;
    }), at);
  }

  // --- == and != ------------------------------------------------------------------------

  /** Compares with == or !=, or gives null if these can't be compared. */
  equal(l: Val, r: Val, op: string, at: A.At): Val | null {
    const eq = op === '==', bool = this.C.bool, a = l.t.k === 'nullable' ? l.t.elem : l.t, b = r.t.k === 'nullable' ? r.t.elem : r.t, strict = eq ? '===' : '!==', loose = eq ? '==' : '!=';
    if (l.c !== undefined && r.c !== undefined && typeof l.c === typeof r.c && typeof l.c !== 'object') return this.constVal(bool, (l.c === r.c) === eq, at);
    if (l.t.k === 'null' || r.t.k === 'null') {
      const v = l.t.k === 'null' ? r : l; if (v.t.k === 'null') return this.constVal(bool, eq, at);
      return isRef(v.t) || v.t.k === 'nullable' || v.t.k === 'param' ? this.val(bool, `(${v.js}${loose}null)`, at) : null;
    }
    const both = this.val(bool, `(${l.js}${strict}${r.js})`, at);
    // The engine calculates with more digits than a float has, so they are cut off first.
    const kinds = [primOf(l.t), primOf(r.t)], cut = (v: Val) => v.c !== undefined || v.js.startsWith('$f(') ? v.js : `$f(${v.js})`;
    if (isNum(l.t) && isNum(r.t) && kinds.includes('float') && !kinds.includes('double')) return this.val(bool, `(${cut(l)}${strict}${cut(r)})`, at);
    if (isNum(a) && isNum(b) || isBool(a) && isBool(b) || isText(a) && isText(b)) return both;
    if (isEnum(a) || isEnum(b)) return same(a, b) || isEnum(a) && r.c === 0 || isEnum(b) && l.c === 0 ? both : null;
    if (a.k === 'tuple' || b.k === 'tuple') return this.typeFits(a, b) || this.typeFits(b, a) ? this.val(bool, `${eq ? '' : '!'}${this.out.rt('eq')}(${l.js},${r.js})`, at) : null;
    if (isDelegate(a) && isDelegate(b)) return same(a, b) || primOf(a) ? this.val(bool, `${eq ? '' : '!'}${this.out.rt('sameDelegate')}(${l.js},${r.js})`, at) : null;
    if (isRef(a) && isRef(b)) return this.R.inherits(a, b) || this.R.inherits(b, a) || isInterface(a) || isInterface(b) ? both : null;
    return null;
  }

  // --- numbers ------------------------------------------------------------------------------

  /** The type both numbers become before calculating with them. */
  private promoted(l: Val, r: Val): string | null {
    const p = primOf(l.t)!, q = primOf(r.t)!;
    for (const x of ['double', 'float']) if (p === x || q === x) return x;
    if (p === 'ulong' || q === 'ulong') { const other = p === 'ulong' ? r : l; return NUM[primOf(other.t)!].min < 0 && !(typeof other.c === 'number' && other.c >= 0) ? null : 'ulong'; }
    if (p === 'long' || q === 'long') return 'long';
    if (p === 'uint' || q === 'uint') { const other = p === 'uint' ? r : l; return NUM[primOf(other.t)!].min < 0 && !(typeof other.c === 'number' && other.c >= 0) ? 'long' : 'uint'; }
    return 'int';
  }
  private numeric(op: string, l: Val, r: Val, at: A.At): Val | null {
    if (op === '<<' || op === '>>') return this.shift(op, l, r, at);
    const p = this.promoted(l, r); if (!p) return this.err('CS0034', `'${op}' is unclear between ${show(l.t)} and ${show(r.t)}: convert one of them, like (long)x`, at);
    const t = this.num(p), a = this.to(l, t), b = this.to(r, t), x = a.js, y = b.js, real = p === 'float' || p === 'double', wide = p === 'long' || p === 'ulong';
    const known = typeof a.c === 'number' && typeof b.c === 'number' ? fold(op, a.c, b.c, p) : undefined;
    if (known === null) return this.err('CS0020', 'This divides by zero', at);
    if (known !== undefined) return typeof known === 'boolean' ? this.constVal(this.C.bool, known, at) : this.constVal(t, known, at);
    if (COMPARE.has(op)) return this.val(this.C.bool, `(${x}${op === '==' ? '===' : op === '!=' ? '!==' : op}${y})`, at);
    const safe = typeof b.c === 'number' && b.c !== 0 && b.c !== -1, whole = (js: string) => p === 'int' ? `(${js}|0)` : p === 'uint' ? `(${js}>>>0)` : js, done = (js: string) => this.val(t, js, at);
    switch (op) {
      case '+': case '-': return done(p === 'float' ? `$f(${x}${op}${y})` : real || wide ? `(${x}${op}${y})` : whole(`${x}${op}${y}`));
      case '*': return done(p === 'float' ? `$f(${x}*${y})` : real || wide ? `(${x}*${y})` : p === 'int' ? `$M.imul(${x},${y})` : `($M.imul(${x},${y})>>>0)`);
      case '/': return done(p === 'float' ? `$f(${x}/${y})` : real ? `(${x}/${y})` : safe ? wide ? `($M.trunc(${x}/${y})+0)` : whole(`${x}/${y}`) : `${this.out.rt(p === 'int' ? 'div' : p === 'uint' ? 'udiv' : 'ldiv')}(${x},${y})`);
      case '%': return done(p === 'float' ? `$f(${x}%${y})` : real ? `(${x}%${y})` : safe && !wide ? whole(`${x}%${y}`) : `${this.out.rt('mod')}(${x},${y})`);
      case '&': case '|': case '^': return real ? null : done(wide ? `${this.out.rt('big')}("${op}",${x},${y},${p === 'long'})` : p === 'uint' ? `((${x}${op}${y})>>>0)` : `(${x}${op}${y})`);
    }
    return null;
  }
  private shift(op: string, l: Val, r: Val, at: A.At): Val | null {
    if (!isInt(l.t) || !this.typeFits(r.t, this.C.int) && r.c === undefined) return null;
    const p = ['uint', 'long', 'ulong'].includes(primOf(l.t)!) ? primOf(l.t)! : 'int', t = this.num(p), a = this.to(l, t), b = this.to(r, this.C.int);
    if (typeof a.c === 'number' && typeof b.c === 'number') return this.constVal(t, fold(op, a.c, b.c, p) as number, at);
    if (p === 'int') return this.val(t, `(${a.js}${op}${b.js})`, at);
    if (p === 'uint') return this.val(t, op === '<<' ? `((${a.js}<<${b.js})>>>0)` : `(${a.js}>>>${b.js})`, at);
    return this.val(t, `${this.out.rt('big')}("${op}",${a.js},${b.js},${p === 'long'})`, at);
  }
  private enumOp(op: string, l: Val, r: Val, at: A.At): Val | null {
    const t = isEnum(l.t) ? l.t : r.t, whole = (v: Val) => isInt(v.t) || isEnum(v.t), asInt = (v: Val): Val => ({ ...v, t: this.C.int });
    if (!whole(l) || !whole(r)) return null;
    const sameEnum = same(l.t, r.t) || l.c === 0 || r.c === 0, calc = (type: Type) => { const v = this.numeric(op, asInt(l), asInt(r), at)!; return { ...v, t: type }; };
    if (COMPARE.has(op)) return sameEnum ? calc(this.C.bool) : null;
    if (op === '&' || op === '|' || op === '^') return sameEnum ? calc(t) : null;
    if (op === '-') return same(l.t, r.t) ? calc(this.C.int) : isEnum(l.t) ? calc(t) : null;
    return op === '+' && isEnum(l.t) !== isEnum(r.t) ? calc(t) : null;
  }

  // --- one value ------------------------------------------------------------------------------

  unary(op: string, v: Val, at: A.At): Val {
    if (v.t.k === 'error') return this.bad(at);
    if (v.k !== 'val' || v.t.k === 'void') { const [c, m] = this.whyNot(v, this.C.object); return this.err(c, m, v.at); }
    const user = this.userOperator(op, [v], at); if (user) return user;
    if (v.t.k === 'nullable') { const elem = v.t.elem; return this.val(v.t, this.once(v, x => `(${x.js}==null?null:${this.unary(op, this.val(elem, x.js, v.at), at).js})`), at); }
    if (op === '!') { const b = this.implicit(v, this.C.bool); if (b) return typeof b.c === 'boolean' ? this.constVal(this.C.bool, !b.c, at) : this.val(this.C.bool, `!${b.js}`, at); }
    let p = primOf(v.t); const js = v.js;
    if (op === '~' && isEnum(v.t)) return typeof v.c === 'number' ? this.constVal(v.t, ~v.c, at) : this.val(v.t, `(~${js})`, at);
    if (p && p in NUM) {
      if (['sbyte', 'byte', 'short', 'ushort', 'char'].includes(p)) p = 'int';
      if (p === 'uint' && op === '-') p = 'long';
      const t = this.num(p), real = p === 'float' || p === 'double', wide = p === 'long' || p === 'ulong';
      if (op === '+') return { ...this.to(v, t), place: undefined };
      if (op === '-' && p !== 'ulong') return typeof v.c === 'number' ? this.constVal(t, real ? -v.c : wrap(0 - v.c, p), at) : this.val(t, real ? `(-${js})` : wide ? `(0-${js})` : `(-${js}|0)`, at);
      if (op === '~' && !real) return typeof v.c === 'number' ? this.constVal(t, fold('~', v.c, 0, p) as number, at) : this.val(t, wide ? `${this.out.rt('big')}("~",${js},0,${p === 'long'})` : p === 'uint' ? `(~${js}>>>0)` : `(~${js})`, at);
    }
    const s = this.simple(v); if (s && this.works(() => this.unary(op, s, at))) return this.unary(op, s, at);
    return this.err('CS0023', `'${op}' doesn't work on ${show(v.t)}${op === '!' && isNum(v.t) ? '. It turns true into false; to check for zero, write == 0' : ''}`, at);
  }

  /** Whether `x` can be in a constant: numbers, text, true/false. */
  isConstType(t: Type) { return isNum(t) || isText(t) || isBool(t) || isEnum(t); }
}

/** Calculates with constants. Null means dividing by zero. */
export function fold(op: string, a: number, b: number, p: string): number | boolean | null | undefined {
  switch (op) { case '==': return a === b; case '!=': return a !== b; case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b; }
  if (p === 'float' || p === 'double') { const x = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : op === '%' ? a % b : undefined; return x === undefined ? x : wrap(x, p); }
  if ((op === '/' || op === '%') && b === 0) return null;
  const x = BigInt(a), y = BigInt(b), bits = p === 'long' || p === 'ulong' ? 64 : 32; let r: bigint;
  switch (op) {
    case '+': r = x + y; break; case '-': r = x - y; break; case '*': r = x * y; break; case '/': r = x / y; break; case '%': r = x % y; break;
    case '&': r = x & y; break; case '|': r = x | y; break; case '^': r = x ^ y; break; case '~': r = ~x; break;
    case '<<': r = x << (y & BigInt(bits - 1)); break; case '>>': r = x >> (y & BigInt(bits - 1)); break; default: return undefined;
  }
  return Number(p === 'int' || p === 'long' ? BigInt.asIntN(bits, r) : BigInt.asUintN(bits, r));
}
