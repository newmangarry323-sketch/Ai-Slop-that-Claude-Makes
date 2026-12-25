import type { Diagnostic } from './ast';

export type TokenKind = 'id' | 'kw' | 'num' | 'str' | 'char' | 'interp' | 'op' | 'eof';
export interface InterpPart { tokens: Token[]; align?: Token[]; format?: string }
export interface Token {
  t: TokenKind; v: string; start: number; end: number; line: number; col: number;
  /** Decoded value of a literal. */
  value?: unknown;
  /** Type of a number, or the pieces of an interpolated string. */
  num?: 'int' | 'uint' | 'long' | 'ulong' | 'float' | 'double' | 'decimal';
  parts?: (string | InterpPart)[];
  /** The /// comment just above. */
  doc?: string;
}

const KEYWORDS = new Set(`abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while`.split(' '));
const OPS = ['??=', '<<=', '...', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '->', '::', '..'];
const isIdStart = (c: string) => /[\p{L}_]/u.test(c);
const isIdPart = (c: string) => /[\p{L}\p{Nd}_]/u.test(c);
const isDigit = (c: string) => c >= '0' && c <= '9';
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', '\\': '\\', '"': '"', "'": "'", a: '\x07', b: '\b', f: '\f', v: '\v', e: '\x1b' };

/** Splits C# source into tokens. Reports problems to `errors` and carries on. */
/** The text of a `///` comment: only the summary, without tags. */
function plain(doc: string): string | undefined {
  const main = /<summary>([^]*?)<\/summary>/.exec(doc)?.[1] ?? doc.replace(/<(param|returns|remarks|typeparam|exception|example)\b[^]*?(<\/\1>|$)/g, '');
  return main.replace(/<(?:see|seealso|paramref|typeparamref)\s+(?:cref|name|langword)="(?:\w:)?([^"]*)"\s*\/?>/g, '$1').replace(/<\/?\w+[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() || undefined;
}

export class Lexer {
  private i = 0; private line = 1; private lineStart = 0;
  private doc = ''; private ifs: { active: boolean; taken: boolean; parent: boolean }[] = [];
  readonly errors: Diagnostic[] = [];
  constructor(private s: string, private file: string, private symbols = new Set(['SLOPWORKS'])) { }

  tokens(): Token[] {
    const out: Token[] = [];
    for (;;) { const t = this.next(); out.push(t); if (t.t === 'eof') return out; }
  }

  private error(code: string, message: string, start = this.i, length = 1, line = this.line, lineStart = this.lineStart) {
    this.errors.push({ file: this.file, line, col: start - lineStart + 1, length, code, message, severity: 'error' });
  }
  private newline() { this.line++; this.lineStart = this.i; }

  /** Skips spaces, comments and # lines. */
  private skip() {
    const s = this.s;
    for (;;) {
      const c = s[this.i];
      if (c === undefined) return;
      if (c === '\n') { this.i++; this.newline(); continue; }
      if (c === ' ' || c === '\t' || c === '\r' || c === '\uFEFF' || c === '\u00A0') { this.i++; continue; }
      if (c === '/' && s[this.i + 1] === '/') {
        let e = s.indexOf('\n', this.i); if (e < 0) e = s.length;
        if (s[this.i + 2] === '/' && s[this.i + 3] !== '/') this.doc += s.slice(this.i + 3, e).trim() + '\n';
        this.i = e; continue;
      }
      if (c === '/' && s[this.i + 1] === '*') {
        const e = s.indexOf('*/', this.i + 2), stop = e < 0 ? s.length : e + 2;
        if (e < 0) this.error('CS1035', 'This comment is never closed. Add */');
        while (this.i < stop) { if (s[this.i] === '\n') { this.i++; this.newline(); } else this.i++; }
        continue;
      }
      if (c === '#' && /^\s*$/.test(s.slice(this.lineStart, this.i))) { this.directive(); continue; }
      return;
    }
  }

  private directive() {
    let e = this.s.indexOf('\n', this.i); if (e < 0) e = this.s.length;
    const text = this.s.slice(this.i + 1, e).replace(/\/\/.*$/, '').trim(), [, word = '', rest = ''] = /^(\w+)\s*(.*)$/.exec(text) ?? [];
    this.i = e;
    const top = this.ifs[this.ifs.length - 1];
    if (word === 'if') {
      const on = this.condition(rest);
      this.ifs.push({ active: on, taken: on, parent: true });
      if (!on) this.skipInactive();
    } else if (word === 'elif' || word === 'else' || word === 'endif') {
      if (!top) { this.error('CS1028', `Unexpected #${word}: there is no #if before it`); return; }
      if (word === 'endif') this.ifs.pop();
      else { top.active = false; this.skipInactive(); }
    } else if (word === 'define') this.symbols.add(rest);
    // #region, #pragma, #nullable… have no effect here.
  }

  /** Jumps over the lines of an #if branch that isn't used. */
  private skipInactive() {
    let depth = 0;
    while (this.i < this.s.length) {
      if (this.s[this.i] === '\n') { this.i++; this.newline(); }
      let e = this.s.indexOf('\n', this.i); if (e < 0) e = this.s.length;
      const m = /^\s*#\s*(\w+)\s*(.*)$/.exec(this.s.slice(this.i, e).replace(/\/\/.*$/, '').trimEnd());
      if (m) {
        const top = this.ifs[this.ifs.length - 1];
        if (m[1] === 'if') depth++;
        else if (m[1] === 'endif') { if (depth-- === 0) { this.i = e; this.ifs.pop(); return; } }
        else if (depth === 0 && !top.taken && (m[1] === 'else' || (m[1] === 'elif' && this.condition(m[2])))) { this.i = e; top.active = top.taken = true; return; }
      }
      this.i = e;
    }
    this.error('CS1027', '#endif is missing');
  }

  private condition(text: string): boolean {
    const toks = text.match(/\w+|&&|\|\||==|!=|[!()]/g) ?? []; let p = 0;
    const prim = (): boolean => {
      const t = toks[p++];
      if (t === '!') return !prim();
      if (t === '(') { const v = or(); p++; return v; }
      return t === 'true' || (t !== 'false' && this.symbols.has(t ?? ''));
    };
    const and = (): boolean => { let v = prim(); while (toks[p] === '&&') { p++; const r = prim(); v = v && r; } return v; };
    const or = (): boolean => { let v = and(); while (toks[p] === '||') { p++; const r = and(); v = v || r; } return v; };
    return or();
  }

  next(): Token {
    this.skip();
    const s = this.s, start = this.i, line = this.line, col = start - this.lineStart + 1, c = s[start];
    const doc = this.doc ? plain(this.doc) : undefined; this.doc = '';
    const make = (t: TokenKind, extra: Partial<Token> = {}): Token => ({ t, v: s.slice(start, this.i), start, end: this.i, line, col, doc, ...extra });
    if (c === undefined) return make('eof');

    if (isIdStart(c) || (c === '@' && isIdStart(s[start + 1] ?? ''))) {
      this.i++;
      while (this.i < s.length && isIdPart(s[this.i])) this.i++;
      const word = s.slice(start, this.i);
      return c === '@' ? make('id', { v: word.slice(1) }) : make(KEYWORDS.has(word) ? 'kw' : 'id');
    }
    if (isDigit(c) || (c === '.' && isDigit(s[start + 1] ?? ''))) return this.number(make);
    if (c === '"') return s.startsWith('"""', start) && s[start + 3] !== undefined ? this.rawString(make) : this.string(make, false);
    if (c === '@' && s[start + 1] === '"') { this.i++; return this.string(make, true); }
    if (c === '$' && s[start + 1] === '"') { this.i++; return this.interpolated(make, false); }
    if ((c === '$' && s[start + 1] === '@' || c === '@' && s[start + 1] === '$') && s[start + 2] === '"') { this.i += 2; return this.interpolated(make, true); }
    if (c === "'") return this.char(make);
    // "?." followed by a digit is "? .5"; "?[" is handled in the parser.
    const op = OPS.find(o => s.startsWith(o, start) && !(o === '?.' && isDigit(s[start + 2] ?? '')));
    if (op) { this.i += op.length; return make('op'); }
    this.i++;
    if (!'+-*/%=<>!&|^~?:;,.(){}[]'.includes(c)) { this.error('CS1056', `Unexpected character '${c}'`, start); return this.next(); }
    return make('op');
  }

  private number(make: (t: TokenKind, x?: Partial<Token>) => Token): Token {
    const s = this.s, m = /^(0[xX][\da-fA-F_]+|0[bB][01_]+)([uUlL]*)|^(\d[\d_]*)?(\.\d[\d_]*)?([eE][+-]?\d+)?([fFdDmM]|[uUlL]{1,2})?/.exec(s.slice(this.i, this.i + 80))!;
    this.i += Math.max(1, m[0].length);
    const text = m[0].replace(/_/g, '');
    if (m[1] || (!m[4] && !m[5] && !/[fFdDmM]/.test(m[6] ?? ''))) {
      const suffix = (m[1] ? m[2] : m[6] ?? '').toLowerCase(), big = BigInt(text.replace(/[uUlL]+$/, ''));
      const u = suffix.includes('u'), l = suffix.includes('l');
      const num = !u && !l && big <= 0x7fffffffn ? 'int' : !l && big <= 0xffffffffn ? 'uint' : !u && big <= 0x7fffffffffffffffn ? 'long' : 'ulong';
      return make('num', { value: Number(big), num });
    }
    const last = text[text.length - 1].toLowerCase(), value = Number(text.replace(/[fFdDmM]$/, ''));
    return make('num', { value: last === 'f' ? Math.fround(value) : value, num: last === 'f' ? 'float' : last === 'm' ? 'decimal' : 'double' });
  }

  private escape(): string {
    const s = this.s, c = s[this.i + 1];
    const hex = (min: number, max: number) => {
      let n = 0; while (n < max && /[\da-fA-F]/.test(s[this.i + 2 + n] ?? '')) n++;
      if (n < min) { this.error('CS1009', 'This escape needs more hexadecimal digits'); this.i += 2 + n; return '?'; }
      const code = parseInt(s.slice(this.i + 2, this.i + 2 + n), 16); this.i += 2 + n;
      return String.fromCodePoint(Math.min(code, 0x10ffff));
    };
    if (c === 'u') return hex(4, 4);
    if (c === 'U') return hex(8, 8);
    if (c === 'x') return hex(1, 4);
    if (c !== undefined && c in ESCAPES) { this.i += 2; return ESCAPES[c]; }
    this.error('CS1009', `'\\${c ?? ''}' is not a known escape. For a plain backslash write \\\\`, this.i, 2);
    this.i += 2; return c ?? '';
  }

  private string(make: (t: TokenKind, x?: Partial<Token>) => Token, verbatim: boolean): Token {
    const s = this.s, open = this.i; let v = ''; this.i++;
    for (;;) {
      const c = s[this.i];
      if (c === undefined || (c === '\n' && !verbatim)) { this.error('CS1010', 'This text is never closed. Add a " at the end', open); break; }
      if (c === '"') {
        if (verbatim && s[this.i + 1] === '"') { v += '"'; this.i += 2; continue; }
        this.i++; break;
      }
      if (c === '\\' && !verbatim) { v += this.escape(); continue; }
      v += c; this.i++;
      if (c === '\n') this.newline();
    }
    return make('str', { value: v });
  }

  private rawString(make: (t: TokenKind, x?: Partial<Token>) => Token): Token {
    const quotes = /^"+/.exec(this.s.slice(this.i))![0], from = this.i + quotes.length, end = this.s.indexOf(quotes, from);
    this.error('CS9000', 'Raw strings (""") are not supported. Use @"…" for text over several lines');
    const stop = end < 0 ? this.s.length : end + quotes.length;
    while (this.i < stop) { if (this.s[this.i++] === '\n') this.newline(); }
    return make('str', { value: this.s.slice(from, end < 0 ? undefined : end) });
  }

  private char(make: (t: TokenKind, x?: Partial<Token>) => Token): Token {
    const s = this.s, open = this.i; this.i++;
    let v = '';
    while (s[this.i] !== undefined && s[this.i] !== "'" && s[this.i] !== '\n') { if (s[this.i] === '\\') v += this.escape(); else v += s[this.i++]; }
    if (s[this.i] === "'") this.i++; else this.error('CS1010', "This character is never closed. Add a '", open);
    if (v.length !== 1) this.error(v ? 'CS1012' : 'CS1011', v ? "Single quotes hold exactly one character. For text use double quotes" : 'There is no character between the quotes', open, this.i - open);
    return make('char', { value: v.charCodeAt(0) || 0 });
  }

  private interpolated(make: (t: TokenKind, x?: Partial<Token>) => Token, verbatim: boolean): Token {
    const s = this.s, open = this.i, parts: (string | InterpPart)[] = []; let text = ''; this.i++;
    const flush = () => { if (text) parts.push(text); text = ''; };
    for (;;) {
      const c = s[this.i];
      if (c === undefined || (c === '\n' && !verbatim)) { this.error('CS1010', 'This text is never closed. Add a " at the end', open); break; }
      if (c === '"') {
        if (verbatim && s[this.i + 1] === '"') { text += '"'; this.i += 2; continue; }
        this.i++; break;
      }
      if (c === '{') {
        if (s[this.i + 1] === '{') { text += '{'; this.i += 2; continue; }
        flush(); this.i++; parts.push(this.hole()); continue;
      }
      if (c === '}') {
        if (s[this.i + 1] !== '}') this.error('CS8086', "Write }} to show a closing brace in $\"…\"");
        text += '}'; this.i += s[this.i + 1] === '}' ? 2 : 1; continue;
      }
      if (c === '\\' && !verbatim) { text += this.escape(); continue; }
      text += c; this.i++;
      if (c === '\n') this.newline();
    }
    flush();
    return make('interp', { parts });
  }

  /** The part between { and } in an interpolated string. */
  private hole(): InterpPart {
    const read = (): { tokens: Token[]; stop: string } => {
      const tokens: Token[] = []; let depth = 0;
      for (;;) {
        this.skip();
        const c = this.s[this.i];
        if (depth === 0 && (c === '}' || c === ':' || c === ',' || c === '"' && tokens.length > 0 && tokens[tokens.length - 1].t !== 'op')) { tokens.push(this.eof()); return { tokens, stop: c }; }
        const t = this.next();
        if (t.t === 'eof') { this.error('CS1010', 'This { is never closed'); tokens.push(t); return { tokens, stop: '' }; }
        if (t.v === '(' || t.v === '[' || t.v === '{') depth++; else if (t.v === ')' || t.v === ']' || t.v === '}') depth--;
        tokens.push(t);
      }
    };
    const { tokens, stop } = read(), part: InterpPart = { tokens };
    let end = stop;
    if (end === ',') { this.i++; const a = read(); part.align = a.tokens; end = a.stop; }
    if (end === ':') {
      const from = ++this.i;
      while (this.i < this.s.length && this.s[this.i] !== '}' && this.s[this.i] !== '"' && this.s[this.i] !== '\n') this.i++;
      part.format = this.s.slice(from, this.i); end = this.s[this.i];
    }
    if (end === '}') this.i++; else this.error('CS8076', 'A } is missing in this $"…" text');
    return part;
  }
  private eof(): Token { return { t: 'eof', v: '', start: this.i, end: this.i, line: this.line, col: this.i - this.lineStart + 1 }; }
}
