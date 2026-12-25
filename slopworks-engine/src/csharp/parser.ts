import { Lexer, type Token } from './lexer';
import type {
  Accessor, Arg, At, Attr, Block, CompilationUnit, CtorDecl, Declarator, Diagnostic, Expr, InitItem, Member, MethodDecl,
  Param, Pattern, Stmt, SwitchArm, TParam, TypeDecl, TypeNode,
} from './ast';

const PREDEFINED = new Set(['bool', 'byte', 'sbyte', 'char', 'decimal', 'double', 'float', 'int', 'uint', 'long', 'ulong', 'object', 'short', 'ushort', 'string', 'void']);
const MODIFIERS = new Set(['public', 'private', 'protected', 'internal', 'static', 'abstract', 'virtual', 'override', 'sealed', 'readonly', 'const', 'new', 'extern', 'unsafe', 'volatile']);
const SOFT_MODIFIERS = new Set(['partial', 'async', 'required']);
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '??=']);
const BINARY: Record<string, number> = {
  '??': 1, '||': 2, '&&': 3, '|': 4, '^': 5, '&': 6, '==': 7, '!=': 7, '<': 8, '>': 8, '<=': 8, '>=': 8, is: 8, as: 8,
  '<<': 9, '>>': 9, '+': 10, '-': 10, '*': 11, '/': 11, '%': 11,
};
/** Tokens that may follow the > of `Name<Types>` for it to be a generic name, from the C# standard. */
const AFTER_GENERIC = new Set(['(', ')', ']', '}', ':', ';', ',', '.', '?', '==', '!=', '|', '^', '&&', '||', '&', '[', '?.', '=>', '{']);

class SyntaxError_ extends Error { }

export class Parser {
  private p = 0;
  readonly errors: Diagnostic[] = [];
  private quiet = 0;
  constructor(private toks: Token[], private file: string) { }

  // --- tokens ---------------------------------------------------------------

  private get tok() { return this.toks[this.p]; }
  private peek(n = 1) { return this.toks[Math.min(this.p + n, this.toks.length - 1)]; }
  private is(v: string) { const t = this.tok; return t.v === v && (t.t === 'op' || t.t === 'kw'); }
  private isId(v: string) { return this.tok.t === 'id' && this.tok.v === v; }
  private atEnd(): boolean { return this.tok.t === 'eof'; }
  private advance() { const t = this.tok; if (t.t !== 'eof') this.p++; return t; }
  private eat(v: string) { if (this.is(v)) { this.p++; return true; } return false; }
  private prevEnd() { return this.toks[Math.max(0, this.p - 1)]; }
  private at(from: Token | At): At { return { line: from.line, col: from.col, start: from.start, end: Math.max(this.prevEnd().end, from.start) }; }

  private report(code: string, message: string, at: { line: number; col: number; start: number; end: number }) {
    if (this.quiet) return;
    const last = this.errors[this.errors.length - 1];
    if (last && last.line === at.line && last.col === at.col) return;
    this.errors.push({ file: this.file, line: at.line, col: at.col, length: Math.max(1, at.end - at.start), code, message, severity: 'error' });
  }
  /** Reports an error and gives up on the current statement or member. */
  private fail(code: string, message: string, at: Token = this.tok): never { this.report(code, message, at); throw new SyntaxError_(message); }

  private describe(t: Token) { return t.t === 'eof' ? 'the end of the file' : `'${t.v}'`; }

  /** Something is missing right after the previous token. */
  private missing(what: string, code: string) {
    const t = this.prevEnd();
    this.report(code, `${what} expected`, { line: t.line, col: t.col + (t.end - t.start), start: t.end, end: t.end + 1 });
  }
  private expect(v: string) {
    if (this.eat(v)) return;
    const code = v === ';' ? 'CS1002' : v === ')' ? 'CS1026' : v === '}' ? 'CS1513' : 'CS1003';
    this.missing(v, code);
    if (v !== ';') throw new SyntaxError_(v);
  }
  private semi() { if (!this.eat(';')) this.missing(';', 'CS1002'); }
  private ident(what = 'A name'): string {
    if (this.tok.t === 'id') return this.advance().v;
    if (this.tok.t === 'kw') this.fail('CS1041', `${what} was expected, but '${this.tok.v}' is a C# keyword and can't be used as a name`);
    this.fail('CS1001', `${what} was expected here, not ${this.describe(this.tok)}`);
  }
  /** Runs `f`; if it fails, puts everything back and returns null without reporting. */
  private attempt<T>(f: () => T | null): T | null {
    const p = this.p; this.quiet++;
    try { const r = f(); if (r === null) this.p = p; return r; }
    catch (e) { if (!(e instanceof SyntaxError_)) throw e; this.p = p; return null; }
    finally { this.quiet--; }
  }

  // --- types ----------------------------------------------------------------

  type(): TypeNode {
    const start = this.tok; let t: TypeNode;
    if (this.eat('(')) {
      const items: { type: TypeNode; name?: string }[] = [];
      do { const type = this.type(); items.push({ type, name: this.tok.t === 'id' ? this.advance().v : undefined }); } while (this.eat(','));
      this.expect(')');
      if (items.length < 2) this.fail('CS1001', 'A tuple type needs at least two parts', start);
      t = { k: 'ttuple', items, at: this.at(start) };
    } else t = this.typeName();
    return this.typeSuffix(t, start);
  }
  private typeSuffix(t: TypeNode, start: Token): TypeNode {
    if (this.is('?') && !this.quietTernary) { this.advance(); t = { k: 'tnullable', elem: t, at: this.at(start) }; }
    const ranks: number[] = [];
    while (this.is('[') && (this.peek().v === ']' || this.peek().v === ',')) {
      this.advance(); let rank = 1; while (this.eat(',')) rank++;
      if (!this.is(']')) { this.fail('CS1003', "']' expected"); }
      this.advance(); ranks.push(rank);
    }
    // int[][,] reads left to right: an array of two-dimensional arrays.
    for (const rank of ranks.reverse()) t = { k: 'tarray', elem: t, rank, at: this.at(start) };
    if (ranks.length && this.is('?') && !this.quietTernary) { this.advance(); t = { k: 'tnullable', elem: t, at: this.at(start) }; }
    return t;
  }
  /** After `as Type` and `is Type`, a ? starts `a ? b : c` instead of making the type nullable. */
  private quietTernary = false;

  private typeName(): TypeNode {
    const start = this.tok;
    if (start.t === 'kw' && PREDEFINED.has(start.v)) { this.advance(); return { k: 'tname', name: start.v, args: [], at: this.at(start) }; }
    let t: TypeNode | undefined;
    do {
      if (this.tok.t !== 'id') this.fail('CS1031', `A type was expected here, not ${this.describe(this.tok)}`);
      const name = this.advance().v, args = this.is('<') ? this.typeArgs() : [];
      if (this.is('::')) { this.advance(); continue; }
      t = { k: 'tname', name, args, qual: t, at: this.at(start) };
    } while (this.is('.') && this.peek().t === 'id' ? this.eat('.') : this.is('::') && this.eat('::'));
    if (!t) this.fail('CS1031', 'A type was expected here');
    return t;
  }
  private typeArgs(): TypeNode[] {
    this.expect('<'); const args: TypeNode[] = [];
    if (this.is('>') || this.is(',')) { while (this.eat(',')); this.expect('>'); return args; }
    do args.push(this.type()); while (this.eat(','));
    this.expect('>'); return args;
  }

  // --- expressions ----------------------------------------------------------

  expression(): Expr {
    const start = this.tok;
    if (this.isLambda()) return this.lambda();
    const l = this.conditional(0);
    let op = this.tok.v;
    if (this.tok.t === 'op' && op === '>' && this.peek().v === '>=' && this.peek().start === this.tok.end) { this.advance(); op = '>>='; }
    if (this.tok.t === 'op' && ASSIGN.has(op)) {
      this.advance();
      return { k: 'assign', op, l, r: this.is('{') ? this.arrayInit() : this.expression(), at: this.at(start) };
    }
    return l;
  }

  private isLambda(): boolean {
    const t = this.tok;
    if (t.t === 'id' && this.peek().v === '=>') return true;
    if (t.t === 'id' && t.v === 'async' && (this.peek().v === '(' || this.peek().t === 'id' && this.peek(2).v === '=>')) this.fail('CS8000', NO_ASYNC);
    if (this.is('delegate')) return true;
    if (!this.is('(')) return false;
    for (let i = this.p, depth = 0; i < this.toks.length; i++) {
      const v = this.toks[i].v, op = this.toks[i].t === 'op';
      if (op && v === '(') depth++;
      else if (op && v === ')' && --depth === 0) return this.toks[i + 1]?.v === '=>' && this.toks[i + 1].t === 'op';
      else if (op && (v === ';' || v === '{' || v === '}')) return false;
    }
    return false;
  }
  private lambda(): Expr {
    const start = this.tok, params: { name: string; type?: TypeNode; mode?: string; at: At }[] = [];
    const isDelegate = this.eat('delegate');
    if (this.tok.t === 'id' && !isDelegate) { const t = this.advance(); params.push({ name: t.v, at: this.at(t) }); }
    else if (this.eat('(')) {
      while (!this.is(')')) {
        const t = this.tok, mode = this.is('ref') || this.is('out') || this.is('in') ? this.advance().v : undefined;
        const untyped = this.tok.t === 'id' && (this.peek().v === ',' || this.peek().v === ')');
        const type = untyped ? undefined : this.type();
        params.push({ name: this.ident('A parameter name'), type, mode, at: this.at(t) });
        if (!this.eat(',')) break;
      }
      this.expect(')');
    }
    if (!isDelegate) this.expect('=>');
    const body = this.is('{') ? this.block() : this.is('throw') ? this.throwExpr() : this.expression();
    return { k: 'lambda', params, body, at: this.at(start) };
  }

  private conditional(min: number): Expr {
    const start = this.tok, c = this.binary(min);
    if (!this.is('?')) return c;
    this.advance();
    const a = this.is('throw') ? this.throwExpr() : this.expression();
    this.expect(':');
    const b = this.is('throw') ? this.throwExpr() : this.expression();
    return { k: 'cond', c, a, b, at: this.at(start) };
  }
  private throwExpr(): Expr { const t = this.advance(); return { k: 'throwx', e: this.expression(), at: this.at(t) }; }

  private binary(min: number): Expr {
    const start = this.tok; let l = this.unary();
    for (;;) {
      const t = this.tok; let op = t.v;
      if (t.t === 'kw' && op === 'switch' && this.peek().v === '{') { l = this.switchExpr(l, start); continue; }
      if (t.t !== 'op' && op !== 'is' && op !== 'as' || t.t === 'id') return l;
      let width = 1;
      if (op === '>' && this.peek().v === '>' && this.peek().start === t.end) {
        if (this.peek(2).v === '>=' && this.peek(2).start === this.peek().end) return l;
        op = '>>'; width = 2;
      } else if (op === '>' && this.peek().v === '>=' && this.peek().start === t.end) return l;
      else if (op === '..') {
        this.advance();
        const end = this.is(']') || this.is(')') || this.is(',') ? undefined : this.binary(9);
        l = { k: 'range', a: l, b: end, at: this.at(start) }; continue;
      }
      const prec = BINARY[op];
      if (!prec || prec < min || (prec === min && min > 0 && op !== '??')) return l;
      this.p += width;
      if (op === 'is') { l = { k: 'is', e: l, p: this.pattern(), at: this.at(start) }; continue; }
      if (op === 'as') { this.quietTernary = true; const type = this.type(); this.quietTernary = false; l = { k: 'as', e: l, type, at: this.at(start) }; continue; }
      if (op === '??') { const r = this.is('throw') ? this.throwExpr() : this.binary(1); l = { k: 'bin', op, l, r, at: this.at(start) }; continue; }
      const r = this.binary(prec);
      l = { k: 'bin', op, l, r, at: this.at(start) };
    }
  }

  private switchExpr(e: Expr, start: Token): Expr {
    this.advance(); this.expect('{'); const arms: SwitchArm[] = [];
    while (!this.is('}')) {
      const t = this.tok, p = this.pattern();
      const when = this.isId('when') ? (this.advance(), this.binary(0)) : undefined; // `when x => …` is not a lambda
      this.expect('=>');
      const value = this.is('throw') ? this.throwExpr() : this.expression();
      arms.push({ p, when, value, at: this.at(t) });
      if (!this.eat(',')) break;
    }
    this.expect('}');
    return { k: 'switchx', e, arms, at: this.at(start) };
  }

  // Patterns: what comes after `is`, `case`, or in a switch expression.
  private pattern(): Pattern {
    const start = this.tok; let l = this.patternAnd();
    while (this.isId('or')) { this.advance(); l = { k: 'pbin', op: 'or', l, r: this.patternAnd(), at: this.at(start) }; }
    return l;
  }
  private patternAnd(): Pattern {
    const start = this.tok; let l = this.patternUnary();
    while (this.isId('and')) { this.advance(); l = { k: 'pbin', op: 'and', l, r: this.patternUnary(), at: this.at(start) }; }
    return l;
  }
  private patternUnary(): Pattern {
    const start = this.tok, next = this.peek();
    if (this.isId('not') && next.v !== '.' ) { this.advance(); const p = this.patternUnary(); return { k: 'pnot', p, at: this.at(start) }; }
    if (this.isId('_') && next.v !== '.') { this.advance(); return { k: 'pdiscard', at: this.at(start) }; }
    if (this.isId('var') && next.t === 'id') { this.advance(); const name = this.ident(); return { k: 'pvar', name, at: this.at(start) }; }
    if (['<', '>', '<=', '>='].includes(this.tok.v) && this.tok.t === 'op') { const op = this.advance().v, e = this.binary(9); return { k: 'prel', op, e, at: this.at(start) }; }
    if (this.is('(')) {
      const inner = this.attempt(() => this.parts());
      if (inner) return inner.length === 1 ? inner[0] : { k: 'ppos', items: inner, name: this.patternName(), at: this.at(start) };
    }
    if (this.is('{')) return this.propPattern(undefined, start);
    // `Type name`, `Type { … }` or `Type` on its own look like expressions until we see what follows.
    const typed = this.attempt<Pattern>(() => {
      this.quietTernary = true;
      let type: TypeNode;
      try { type = this.type(); } finally { this.quietTernary = false; }
      const name = this.patternName(); if (name) return { k: 'ptype', type, name, at: this.at(start) };
      if (this.is('{') && type.k === 'tname') return this.propPattern(type, start);
      if (this.is('(') && type.k === 'tname') { const items = this.parts(); return items && { k: 'ppos', type, items, name: this.patternName(), at: this.at(start) }; }
      const simple = type.k === 'tname' && !type.args.length && !PREDEFINED.has(type.name);
      if (this.is('(') || (simple && ['+', '-', '*', '/', '|', '<<'].includes(this.tok.v))) return null;
      // A bare name could be a type or a constant; the type checker decides.
      return { k: 'ptype', type, at: this.at(start) };
    });
    if (typed) return typed;
    const e = this.binary(9);
    return { k: 'pconst', e, at: this.at(start) };
  }
  private propPattern(type: TypeNode | undefined, start: Token): Pattern {
    this.expect('{'); const props: { name: string; p: Pattern }[] = [];
    while (!this.is('}')) { const name = this.ident('A property name'); this.expect(':'); props.push({ name, p: this.pattern() }); if (!this.eat(',')) break; }
    this.expect('}');
    return { k: 'pprop', type, props, name: this.patternName(), at: this.at(start) };
  }
  private patternName(): string | undefined { return this.tok.t === 'id' && !['and', 'or', 'when'].includes(this.tok.v) ? this.advance().v : undefined; }
  /** `(pattern, pattern)` */
  private parts(): Pattern[] | null {
    this.advance(); const out: Pattern[] = [];
    do { if (this.tok.t === 'id' && this.peek().v === ':') { this.advance(); this.advance(); } out.push(this.pattern()); } while (this.eat(','));
    return this.eat(')') ? out : null;
  }

  private unary(): Expr {
    const t = this.tok;
    if (t.t === 'op') {
      if (t.v === '-' || t.v === '+' || t.v === '!' || t.v === '~') { this.advance(); const e = this.unary(); return { k: 'un', op: t.v, e, at: this.at(t) }; }
      if (t.v === '++' || t.v === '--') { this.advance(); const e = this.unary(); return { k: 'inc', op: t.v, prefix: true, e, at: this.at(t) }; }
      if (t.v === '^') { this.advance(); const e = this.unary(); return { k: 'fromend', e, at: this.at(t) }; }
      if (t.v === '..') { this.advance(); const b = this.is(']') ? undefined : this.binary(9); return { k: 'range', b, at: this.at(t) }; }
      if (t.v === '(') { const c = this.cast(); if (c) return c; }
      if (t.v === '&' || t.v === '*') this.fail('CS0214', 'Pointers (unsafe code) are not supported');
    }
    if (t.t === 'id' && t.v === 'await' && (this.peek().t === 'id' || this.peek().v === 'this' || this.peek().v === '(')) this.fail('CS4033', NO_ASYNC);
    return this.postfix(this.primary());
  }

  private cast(): Expr | null {
    const start = this.tok;
    const type = this.attempt(() => {
      this.advance();
      const type = this.type();
      if (!this.is(')')) return null;
      this.advance();
      const n = this.tok, simple = type.k === 'tname' && PREDEFINED.has(type.name) || type.k === 'tarray' || type.k === 'tnullable';
      const starts = n.t === 'id' || n.t === 'num' || n.t === 'str' || n.t === 'char' || n.t === 'interp' || n.v === '(' || n.v === '!' || n.v === '~'
        || (n.t === 'kw' && !['is', 'as', 'switch', 'in'].includes(n.v));
      if (n.t === 'id' && ['and', 'or', 'when'].includes(n.v)) return null;
      return starts || (simple && (n.v === '-' || n.v === '+' || n.v === '++' || n.v === '--')) ? type : null;
    });
    if (!type) return null;
    const e = this.unary();
    return { k: 'cast', type, e, at: this.at(start) };
  }

  private primary(): Expr {
    const t = this.tok;
    switch (t.t) {
      case 'num': {
        this.advance();
        if (t.num === 'decimal') { this.report('CS0000', "The 'decimal' type is not supported. Use float (1.5f) or double (1.5)", t); return { k: 'lit', type: 'double', value: t.value, at: this.at(t) }; }
        return { k: 'lit', type: t.num!, value: t.value, at: this.at(t) };
      }
      case 'str': this.advance(); return { k: 'lit', type: 'string', value: t.value, at: this.at(t) };
      case 'char': this.advance(); return { k: 'lit', type: 'char', value: t.value, at: this.at(t) };
      case 'interp': {
        this.advance();
        const sub = (toks: Token[]) => {
          const p = new Parser(toks, this.file); let e: Expr;
          try { e = p.expression(); if (p.tok.t !== 'eof') p.report('CS1003', `Unexpected ${p.describe(p.tok)} inside { }`, p.tok); }
          catch (x) { if (!(x instanceof SyntaxError_)) throw x; e = { k: 'lit', type: 'null', value: null, at: this.at(t) }; }
          if (!this.quiet) this.errors.push(...p.errors);
          return e;
        };
        return { k: 'interp', parts: t.parts!.map(x => typeof x === 'string' ? x : { e: sub(x.tokens), align: x.align && sub(x.align), format: x.format }), at: this.at(t) };
      }
      case 'id': {
        if (t.v === 'nameof' && this.peek().v === '(') { this.advance(); this.advance(); const e = this.expression(); this.expect(')'); return { k: 'nameof', e, at: this.at(t) }; }
        if (t.v === 'from' && this.peek().t === 'id' && this.peek(2).v === 'in') return this.query();
        if (t.v === 'var' && this.peek().v === '(') {
          this.advance(); this.advance(); const names: string[] = [];
          do names.push(this.ident()); while (this.eat(','));
          this.expect(')'); return { k: 'declx', type: null, names, at: this.at(t) };
        }
        this.advance();
        const targs = this.genericArgs();
        return { k: 'name', name: t.v, targs, at: this.at(t) };
      }
      case 'kw': break;
      case 'eof': this.missing('An expression', 'CS1525'); throw new SyntaxError_('eof');
    }
    if (t.v === '(' && t.t === 'op') {
      this.advance(); const items: { name?: string; e: Expr }[] = [];
      do {
        const name = this.tok.t === 'id' && this.peek().v === ':' ? (this.advance(), this.advance(), this.toks[this.p - 2].v) : undefined;
        items.push({ name, e: this.expression() });
      } while (this.eat(','));
      this.expect(')');
      return items.length > 1 ? { k: 'tuple', items, at: this.at(t) } : { ...items[0].e, at: this.at(t) };
    }
    switch (t.v) {
      case 'true': case 'false': this.advance(); return { k: 'lit', type: 'bool', value: t.v === 'true', at: this.at(t) };
      case 'null': this.advance(); return { k: 'lit', type: 'null', value: null, at: this.at(t) };
      case 'this': this.advance(); return { k: 'this', at: this.at(t) };
      case 'base': this.advance(); return { k: 'base', at: this.at(t) };
      case 'new': return this.creation();
      case 'typeof': { this.advance(); this.expect('('); const type = this.type(); this.expect(')'); return { k: 'typeof', type, at: this.at(t) }; }
      case 'default': {
        this.advance(); let type: TypeNode | null = null;
        if (this.eat('(')) { type = this.type(); this.expect(')'); }
        return { k: 'default', type, at: this.at(t) };
      }
      case 'checked': case 'unchecked': { this.advance(); this.expect('('); const e = this.expression(); this.expect(')'); return e; }
      case 'sizeof': case 'stackalloc': this.fail('CS0233', `'${t.v}' is not supported`);
    }
    if (PREDEFINED.has(t.v)) { this.advance(); return { k: 'type', type: { k: 'tname', name: t.v, args: [], at: this.at(t) }, at: this.at(t) }; }
    this.fail('CS1525', t.t === 'kw' ? `'${t.v}' can't be used here` : `A value was expected here, not ${this.describe(t)}`);
  }

  /** `from x in list where x > 2 orderby x select x * 2`, turned into the method calls it stands for. */
  private query(): Expr {
    const start = this.advance(); let v = this.ident(); this.expect('in');
    let e = this.conditional(0), done = false;
    const call = (name: string, body: Expr, at: At) => { const params = [{ name: v, at }]; e = { k: 'call', fn: { k: 'member', obj: e, name, cond: false, nameAt: at, at: e.at }, args: [{ e: { k: 'lambda', params, body, at: body.at } }], at: this.at(start) }; };
    while (!done) {
      const t = this.tok, at = this.at(t), word = t.t === 'id' ? t.v : '';
      if (word === 'where') { this.advance(); call('Where', this.expression(), at); }
      else if (word === 'orderby') {
        this.advance(); let name = 'OrderBy';
        do { const key = this.expression(), down = this.isId('descending'); if (down || this.isId('ascending')) this.advance(); call(name + (down ? 'Descending' : ''), key, at); name = 'ThenBy'; } while (this.eat(','));
      } else if (word === 'select') { this.advance(); const x = this.expression(); if (x.k !== 'name' || x.name !== v) call('Select', x, at); done = true; }
      else if (word === 'group') {
        this.advance(); const x = this.expression(); if (!this.isId('by')) this.fail('CS0743', "'by' was expected: group x by x.kind"); this.advance();
        if (x.k !== 'name' || x.name !== v) this.fail('CS0000', `Only whole items can be grouped here: group ${v} by …`);
        call('GroupBy', this.expression(), at); done = true;
      } else if (['let', 'join', 'from'].includes(word)) this.fail('CS0000', `'${word}' inside a query is not supported. Use a foreach loop instead`);
      else this.fail('CS0742', "A query has to end with 'select' or 'group'");
      if (done && this.isId('into')) { this.advance(); v = this.ident(); done = false; } // goes on with the results
    }
    return e;
  }

  private genericArgs(): TypeNode[] | undefined {
    if (!this.is('<')) return undefined;
    return this.attempt(() => {
      const args = this.typeArgs(), n = this.tok;
      return n.t === 'eof' || n.t === 'op' && AFTER_GENERIC.has(n.v) ? args : null;
    }) ?? undefined;
  }

  private postfix(e: Expr): Expr {
    const start = { line: e.at.line, col: e.at.col, start: e.at.start, end: e.at.end };
    for (;;) {
      const t = this.tok;
      if (t.t !== 'op') return e;
      if (t.v === '.' || (t.v === '?.')) {
        this.advance();
        const n = this.tok, name = this.ident(t.v === '.' ? 'A name after the dot' : 'A name after ?.'), nameAt = this.at(n), targs = this.genericArgs();
        e = { k: 'member', obj: e, name, targs, cond: t.v === '?.', nameAt, at: this.at(start) };
      } else if (t.v === '?' && this.peek().v === '[') { // no value starts with [, so this is a?[i], never a ? [...
        this.advance(); this.advance(); const args = this.args(']');
        e = { k: 'index', obj: e, args, cond: true, at: this.at(start) };
      } else if (t.v === '(') { this.advance(); const args = this.args(')'); e = { k: 'call', fn: e, args, at: this.at(start) }; }
      else if (t.v === '[') { this.advance(); const args = this.args(']'); e = { k: 'index', obj: e, args, cond: false, at: this.at(start) }; }
      else if (t.v === '++' || t.v === '--') { this.advance(); e = { k: 'inc', op: t.v, prefix: false, e, at: this.at(start) }; }
      else if (t.v === '!' && this.peek().v !== '=' && ['.', ';', ')', ',', '[', ']', '?.'].includes(this.peek().v)) this.advance(); // null-forgiving x!
      else return e;
    }
  }

  private args(close: string): Arg[] {
    const list: Arg[] = [];
    while (!this.is(close)) {
      const name = this.tok.t === 'id' && this.peek().v === ':' && this.peek(2).v !== ':' ? (this.advance(), this.advance(), this.toks[this.p - 2].v) : undefined;
      const mode = this.is('ref') || this.is('out') || this.is('in') ? this.advance().v as 'ref' | 'out' | 'in' : undefined;
      const start = this.tok;
      if (mode === 'out') {
        const decl = this.attempt(() => {
          if (this.isId('var') && this.peek().t === 'id') { this.advance(); return { type: null, name: this.ident() }; }
          const type = this.type();
          return this.tok.t === 'id' ? { type, name: this.ident() } : null;
        });
        if (decl) { list.push({ name, mode, decl, e: { k: 'name', name: decl.name, at: this.at(start) } }); if (!this.eat(',')) break; continue; }
      }
      list.push({ name, mode, e: this.expression() });
      if (!this.eat(',')) break;
      if (this.is(close)) this.fail('CS1525', `A value was expected after the comma`);
    }
    if (close === ']' && !list.length) this.fail('CS0443', 'An index was expected between [ and ]');
    this.expect(close); return list;
  }

  private creation(): Expr {
    const start = this.advance();
    if (this.is('[')) {
      let rank = 1; this.advance(); while (this.eat(',')) rank++; this.expect(']');
      return { k: 'newarr', elem: null, rank, sizes: [], init: this.arrayInit(), at: this.at(start) };
    }
    if (this.is('(')) { this.advance(); const args = this.args(')'); return { k: 'new', type: null, args, ...this.objectInit(), at: this.at(start) }; }
    if (this.is('{')) this.fail('CS0000', 'Anonymous types (new { … }) are not supported. Make a small class or use a tuple');
    const type = this.typeName();
    if (this.is('?') && this.peek().v === '[') this.advance();
    if (this.is('[')) {
      if (this.peek().v === ']' || this.peek().v === ',') {
        // new int[] { … }, new int[,] { … }, new int[][] { … }
        const full = this.typeSuffix(type, start) as Extract<TypeNode, { k: 'tarray' }>;
        if (!this.is('{')) this.fail('CS1586', 'An array needs a size, like new int[10], or values in { }');
        return { k: 'newarr', elem: full.elem, rank: full.rank, sizes: [], init: this.arrayInit(), at: this.at(start) };
      }
      this.advance(); const sizes = [this.expression()]; while (this.eat(',')) sizes.push(this.expression());
      this.expect(']');
      const elem = this.typeSuffix(type, start);
      return { k: 'newarr', elem, rank: sizes.length, sizes, init: this.is('{') ? this.arrayInit() : undefined, at: this.at(start) };
    }
    const args = this.eat('(') ? this.args(')') : [], init = this.objectInit();
    if (this.prevEnd().v !== ')' && !init.init) this.fail('CS1526', "After 'new' and a type, brackets are needed: new Thing()");
    return { k: 'new', type, args, ...init, at: this.at(start) };
  }
  private objectInit(): { init?: InitItem[]; collection?: boolean } {
    if (!this.is('{')) return {};
    this.advance(); const init: InitItem[] = []; let collection = true;
    while (!this.is('}')) {
      const start = this.tok;
      if (this.is('[')) {
        this.advance(); const index = [this.expression()]; while (this.eat(',')) index.push(this.expression());
        this.expect(']'); this.expect('='); collection = false;
        init.push({ index, value: this.initValue(), at: this.at(start) });
      } else if (this.tok.t === 'id' && this.peek().v === '=') {
        const name = this.advance().v; this.advance(); collection = false;
        init.push({ name, value: this.initValue(), at: this.at(start) });
      } else init.push({ value: this.initValue(), at: this.at(start) });
      if (!this.eat(',')) break;
    }
    this.expect('}'); return { init, collection };
  }
  private initValue(): Expr { return this.is('{') ? this.arrayInit() : this.expression(); }
  private arrayInit(): Expr {
    const start = this.tok, items: Expr[] = []; this.expect('{');
    while (!this.is('}')) { items.push(this.initValue()); if (!this.eat(',')) break; }
    this.expect('}'); return { k: 'arrinit', items, at: this.at(start) };
  }

  // --- statements -----------------------------------------------------------

  block(): Block {
    const start = this.tok; this.expect('{'); const stmts = this.statements();
    if (!this.eat('}')) { this.missing('}', 'CS1513'); }
    return { k: 'block', stmts, at: this.at(start) };
  }
  private statements(): Stmt[] {
    const out: Stmt[] = [];
    while (!this.is('}') && !this.atEnd()) {
      const before = this.p;
      try { out.push(this.statement()); }
      catch (e) { if (!(e instanceof SyntaxError_)) throw e; this.recover(before); }
      if (this.p === before) this.advance();
    }
    return out;
  }
  /** After a syntax error: skip to the end of this statement. */
  private recover(from: number) {
    let depth = 0;
    if (this.p === from) this.advance();
    for (let i = from; i < this.p; i++) { const v = this.toks[i]; if (v.t === 'op') { if (v.v === '{') depth++; else if (v.v === '}') depth = Math.max(0, depth - 1); } }
    while (!this.atEnd()) {
      const v = this.tok.t === 'op' ? this.tok.v : '';
      if (v === '}' && depth === 0) return;
      this.advance();
      if (v === '{') depth++;
      else if (v === '}' && --depth === 0) return;
      else if (v === ';' && depth === 0) return;
    }
  }

  statement(): Stmt {
    const t = this.tok, done = <S extends object>(s: S) => ({ ...s, at: this.at(t) }) as S & { at: At };
    if (t.t === 'op') {
      if (t.v === '{') return this.block();
      if (t.v === ';') { this.advance(); return done({ k: 'empty' as const }); }
    }
    if (t.t === 'kw') switch (t.v) {
      case 'if': {
        this.advance(); this.expect('('); const c = this.expression(); this.expect(')');
        const then = this.statement(), els = this.eat('else') ? this.statement() : undefined;
        return done({ k: 'if' as const, c, then, else: els });
      }
      case 'while': { this.advance(); this.expect('('); const c = this.expression(); this.expect(')'); return done({ k: 'while' as const, c, body: this.statement() }); }
      case 'do': {
        this.advance(); const body = this.statement();
        if (!this.eat('while')) this.fail('CS1003', "'while' was expected after the do { } block");
        this.expect('('); const c = this.expression(); this.expect(')'); this.semi();
        return done({ k: 'do' as const, body, c });
      }
      case 'for': return this.forLoop();
      case 'foreach': {
        this.advance(); this.expect('('); let type: TypeNode | null = null; const names: string[] = [];
        if (this.isId('var')) this.advance(); else type = this.type();
        if (!type && this.eat('(')) { do names.push(this.ident()); while (this.eat(',')); this.expect(')'); } else names.push(this.ident('A variable name'));
        if (!this.eat('in')) this.fail('CS1515', "'in' was expected: foreach (var item in list)");
        const e = this.expression(); this.expect(')');
        return done({ k: 'foreach' as const, type, names, e, body: this.statement() });
      }
      case 'switch': return this.switchStmt();
      case 'break': this.advance(); this.semi(); return done({ k: 'break' as const });
      case 'continue': this.advance(); this.semi(); return done({ k: 'continue' as const });
      case 'return': { this.advance(); const e = this.is(';') || this.is('}') ? undefined : this.expression(); this.semi(); return done({ k: 'return' as const, e }); }
      case 'throw': { this.advance(); const e = this.is(';') ? undefined : this.expression(); this.semi(); return done({ k: 'throw' as const, e }); }
      case 'try': return this.tryStmt();
      case 'ref': this.fail('CS0000', "'ref' variables are not supported. Use the field or array item itself instead");
      case 'goto': this.fail('CS0159', "'goto' is not supported. Use a loop, or a method with return");
      case 'lock': { this.advance(); this.expect('('); this.expression(); this.expect(')'); return this.statement(); }
      case 'checked': case 'unchecked': if (this.peek().v === '{') { this.advance(); return this.block(); } break;
      case 'unsafe': case 'fixed': this.fail('CS0227', `'${t.v}' code is not supported`);
      case 'using': {
        this.advance();
        if (this.eat('(')) {
          const decl = this.tryLocal(false), e = decl ? undefined : this.expression(); this.expect(')');
          return done({ k: 'using' as const, decl: decl ?? undefined, e, body: this.statement() });
        }
        const decl = this.tryLocal(true); if (!decl) this.fail('CS1003', "'using' inside a method needs a variable: using (var x = …) { }");
        return done({ k: 'using' as const, decl });
      }
      case 'const': {
        this.advance(); const type = this.type(), decls = this.declarators(); this.semi();
        return done({ k: 'local' as const, type, isConst: true, decls });
      }
      case 'else': this.fail('CS8641', "This 'else' has no 'if' before it. Is there a stray ; or } above?");
      case 'case': case 'default': if (t.v === 'case' || this.peek().v === ':') this.fail('CS1003', `'${t.v}' only works inside a switch`); break;
      case 'public': case 'private': case 'protected': case 'internal':
        this.fail('CS1513', `'${t.v}' can't be used inside a method. Is a } missing above this line?`);
      case 'class': case 'struct': case 'interface': case 'enum': this.fail('CS1513', `A ${t.v} can't be declared inside a method. Is a } missing above this line?`);
    }
    if (t.t === 'id' && t.v === 'yield') {
      if (this.peek().v === 'return') { this.advance(); this.advance(); const e = this.expression(); this.semi(); return done({ k: 'yield' as const, e }); }
      if (this.peek().v === 'break') { this.advance(); this.advance(); this.semi(); return done({ k: 'yield' as const }); }
    }
    if (t.t === 'kw' && t.v === 'static' || t.t === 'id' && t.v === 'async') {
      if (t.v === 'async' && (this.peek().t === 'id' || this.peek().t === 'kw')) this.fail('CS8000', NO_ASYNC);
      if (t.v === 'static') this.advance();
    }
    const fn = this.tryLocalFunction(); if (fn) return fn;
    const local = this.tryLocal(true); if (local) return local;
    const e = this.expression(); this.semi();
    return done({ k: 'expr' as const, e });
  }

  private declarators(): Declarator[] {
    const decls: Declarator[] = [];
    do {
      const t = this.tok, name = this.ident('A variable name');
      const init = this.eat('=') ? (this.is('{') ? this.arrayInit() : this.expression()) : undefined;
      decls.push({ name, init, at: this.at(t) });
    } while (this.eat(','));
    return decls;
  }
  /** `Type name…` starts a variable declaration; anything else is an expression. */
  private tryLocal(semi: boolean): Extract<Stmt, { k: 'local' }> | null {
    const start = this.tok;
    const type = this.attempt<{ t: TypeNode | null }>(() => {
      if (this.isId('var') && this.peek().t === 'id') { this.advance(); return { t: null }; }
      const t = this.type();
      return this.tok.t === 'id' && ['=', ';', ',', ':', ')', 'in'].includes(this.peek().v) || this.tok.t === 'id' && (this.peek().line > this.tok.line || this.peek().t === 'eof' || this.peek().v === '}') ? { t } : null;
    });
    if (!type) return null;
    const decls = this.declarators(); if (semi) this.semi();
    return { k: 'local', type: type.t, isConst: false, decls, at: this.at(start) };
  }
  private tryLocalFunction(): Stmt | null {
    const start = this.tok;
    const head = this.attempt(() => {
      const ret = this.type(); if (this.tok.t !== 'id') return null;
      const name = this.advance().v, tparams = this.is('<') ? this.tparams() : [];
      if (!this.is('(')) return null;
      const params = this.params(')');
      return this.is('{') || this.is('=>') ? { ret, name, tparams, params } : null;
    });
    if (!head) return null;
    const body = this.body();
    const fn: MethodDecl = { k: 'method', mods: [], attrs: [], ...head, body, at: this.at(start) };
    return { k: 'localfn', fn, at: this.at(start) };
  }
  private forLoop(): Stmt {
    const t = this.advance(); this.expect('('); const init: Stmt[] = [];
    if (!this.is(';')) {
      const local = this.tryLocal(false);
      if (local) init.push(local);
      else do { const s = this.tok, e = this.expression(); init.push({ k: 'expr', e, at: this.at(s) }); } while (this.eat(','));
    }
    this.forSemi(); const c = this.is(';') ? undefined : this.expression();
    this.forSemi(); const step: Expr[] = [];
    if (!this.is(')')) do step.push(this.expression()); while (this.eat(','));
    this.expect(')');
    return { k: 'for', init, c, step, body: this.statement(), at: this.at(t) };
  }
  private forSemi() { if (!this.eat(';')) { this.missing(';', 'CS1002'); throw new SyntaxError_('for'); } }

  private switchStmt(): Stmt {
    const t = this.advance(); this.expect('('); const e = this.expression(); this.expect(')'); this.expect('{');
    const sections: Extract<Stmt, { k: 'switch' }>['sections'] = [];
    while (!this.is('}') && !this.atEnd()) {
      const start = this.tok, labels: { p: Pattern | null; when?: Expr }[] = [];
      while (this.is('case') || this.is('default')) {
        if (this.advance().v === 'default') labels.push({ p: null });
        else { const p = this.pattern(); labels.push({ p, when: this.isId('when') ? (this.advance(), this.expression()) : undefined }); }
        this.expect(':');
      }
      if (!labels.length) this.fail('CS1003', "'case' or 'default' was expected inside the switch");
      const body: Stmt[] = [];
      while (!this.is('}') && !this.is('case') && !(this.is('default') && this.peek().v === ':') && !this.atEnd()) {
        const before = this.p;
        try { body.push(this.statement()); } catch (x) { if (!(x instanceof SyntaxError_)) throw x; this.recover(before); }
        if (this.p === before) this.advance();
      }
      sections.push({ labels, body, at: this.at(start) });
    }
    this.expect('}');
    return { k: 'switch', e, sections, at: this.at(t) };
  }
  private tryStmt(): Stmt {
    const t = this.advance(), body = this.block(), catches: Extract<Stmt, { k: 'try' }>['catches'] = [];
    while (this.is('catch')) {
      const c = this.advance(); let type: TypeNode | undefined, name: string | undefined, when: Expr | undefined;
      if (this.eat('(')) { type = this.type(); if (this.tok.t === 'id') name = this.advance().v; this.expect(')'); }
      if (this.isId('when')) { this.advance(); this.expect('('); when = this.expression(); this.expect(')'); }
      catches.push({ type, name, when, body: this.block(), at: this.at(c) });
    }
    const fin = this.eat('finally') ? this.block() : undefined;
    if (!catches.length && !fin) this.fail('CS1524', "A try block needs a 'catch' or 'finally' after it");
    return { k: 'try', body, catches, fin, at: this.at(t) };
  }

  // --- declarations ---------------------------------------------------------

  unit(): CompilationUnit {
    const u: CompilationUnit = { file: this.file, usings: [], types: [] };
    this.namespaceBody(u, '', true);
    return u;
  }
  private namespaceBody(u: CompilationUnit, ns: string, top: boolean) {
    while (this.tok.t !== 'eof' && !(this.is('}') && !top)) {
      const before = this.p;
      try {
        if (this.is('using') || this.isId('global') && this.peek().v === 'using') this.usingDirective(u, ns);
        else if (this.is('namespace')) {
          this.advance(); let name = this.ident(); while (this.eat('.')) name += '.' + this.ident();
          const full = ns ? `${ns}.${name}` : name;
          if (this.eat(';')) { this.namespaceBody(u, full, true); continue; }
          this.expect('{'); this.namespaceBody(u, full, false);
          if (!this.eat('}')) this.missing('}', 'CS1513');
        } else if (this.is('}')) { this.report('CS1022', 'This } closes nothing. Delete it, or look for a missing { above', this.tok); this.advance(); }
        else if (this.eat(';')) { /* stray semicolon after a type */ }
        else u.types.push(this.typeDecl(ns));
      } catch (e) { if (!(e instanceof SyntaxError_)) throw e; this.recoverMember(before); }
      if (this.p === before) this.advance();
    }
  }
  private usingDirective(u: CompilationUnit, ns: string) {
    const t = this.tok; if (this.isId('global')) this.advance(); this.advance();
    const isStatic = this.eat('static'); let alias: string | undefined;
    if (this.tok.t === 'id' && this.peek().v === '=') { alias = this.advance().v; this.advance(); }
    let name = this.ident('A namespace'); while (this.eat('.')) name += '.' + this.ident();
    if (this.is('<')) this.typeArgs();
    const at = this.at(t);
    this.semi(); u.usings.push({ name, alias, isStatic, ns, at });
  }

  private attributes(): Attr[] {
    const out: Attr[] = [];
    while (this.is('[')) {
      this.advance();
      if (this.tok.v !== ']' && this.peek().v === ':') { this.advance(); this.advance(); } // [field: X]
      while (!this.is(']')) {
        const t = this.tok, type = this.typeName(), args: { name?: string; e: Expr }[] = [];
        if (this.eat('(')) {
          while (!this.is(')')) {
            const name = this.tok.t === 'id' && (this.peek().v === '=' || this.peek().v === ':') ? (this.advance(), this.advance(), this.toks[this.p - 2].v) : undefined;
            args.push({ name, e: this.expression() }); if (!this.eat(',')) break;
          }
          this.expect(')');
        }
        const { name, qual } = type as Extract<TypeNode, { k: 'tname' }>; out.push({ name: name.replace(/Attribute$/, ''), qual, args, at: this.at(t) });
        if (!this.eat(',')) break;
      }
      this.expect(']');
    }
    return out;
  }
  private modifiers(): string[] {
    const mods: string[] = [];
    for (;;) {
      const t = this.tok;
      if (t.t === 'kw' && MODIFIERS.has(t.v) && !(t.v === 'new' && this.peek().v === '(')) { mods.push(t.v); this.advance(); }
      else if (t.t === 'id' && SOFT_MODIFIERS.has(t.v) && (this.peek().t === 'id' || this.peek().t === 'kw')) {
        if (t.v === 'async') this.fail('CS8000', NO_ASYNC);
        mods.push(t.v); this.advance();
      } else {
        if (mods.includes('unsafe')) this.fail('CS0227', "'unsafe' code is not supported");
        return mods;
      }
    }
  }

  private isTypeStart() { return this.is('class') || this.is('struct') || this.is('interface') || this.is('enum') || this.is('delegate') || this.isId('record') && this.peek().t === 'id'; }

  private typeDecl(ns: string): TypeDecl {
    const start = this.tok, doc = start.doc, attrs = this.attributes(), mods = this.modifiers();
    if (!this.isTypeStart()) {
      const what = this.tok;
      if (what.t === 'id' || PREDEFINED.has(what.v)) this.fail('CS0116', `${this.describe(what)} is outside of a class. Methods and variables have to be inside one. Is there an extra } above?`);
      this.fail('CS1022', `A class was expected here, not ${this.describe(what)}`);
    }
    return this.typeRest(ns, start, doc, attrs, mods);
  }
  private typeRest(ns: string, start: Token, doc: string | undefined, attrs: Attr[], mods: string[]): TypeDecl {
    if (this.isId('record')) this.fail('CS0000', "'record' types are not supported. Use a class or a struct");
    const kind = this.advance().v as TypeDecl['kind'];
    if (kind === 'delegate') {
      const ret = this.type(), name = this.ident('A name for the delegate'), tparams = this.is('<') ? this.tparams() : [], params = this.params(')');
      this.constraints(tparams); this.semi();
      return { kind, name, ns, mods, attrs, doc, tparams, bases: [], members: [], ret, params, at: this.at(start) };
    }
    const nameTok = this.tok, name = this.ident(`A name for the ${kind}`), tparams = this.is('<') ? this.tparams() : [], bases: TypeNode[] = [];
    if (this.eat(':')) do bases.push(this.type()); while (this.eat(','));
    this.constraints(tparams);
    if (!this.is('{')) { this.fail('CS1514', `{ expected after '${this.prevEnd().v}'`); }
    this.advance();
    const members: Member[] = [];
    if (kind === 'enum') {
      while (!this.is('}') && !this.atEnd()) {
        const m = this.tok, mattrs = this.attributes(), mname = this.ident('A name'), value = this.eat('=') ? this.expression() : undefined;
        members.push({ k: 'enumm', name: mname, value, mods: [], attrs: mattrs, doc: m.doc, at: this.at(m) });
        if (!this.eat(',')) break;
      }
    } else {
      while (!this.is('}') && !this.atEnd()) {
        const before = this.p;
        try { if (!this.eat(';')) this.member(name, kind, members); }
        catch (e) { if (!(e instanceof SyntaxError_)) throw e; this.recoverMember(before); }
        if (this.p === before) this.advance();
      }
    }
    if (!this.eat('}')) this.missing('}', 'CS1513');
    this.eat(';');
    return { kind, name, ns, mods, attrs, doc, tparams, bases, members, at: { ...this.at(start), line: nameTok.line, col: nameTok.col } };
  }
  /** After an error in a member: skip to where the next member probably starts. */
  private recoverMember(from: number) {
    let depth = 0;
    for (let i = from; i < this.p; i++) { const v = this.toks[i]; if (v.t === 'op') { if (v.v === '{') depth++; else if (v.v === '}') depth = Math.max(0, depth - 1); } }
    while (!this.atEnd()) {
      const t = this.tok, v = t.t === 'op' ? t.v : '';
      if (depth === 0 && (v === '}' || t.t === 'kw' && (t.v === 'public' || t.v === 'private' || t.v === 'protected' || t.v === 'class' || t.v === 'static') && this.p > from)) return;
      this.advance();
      if (v === '{') depth++; else if (v === '}') { if (--depth <= 0) return; } else if (v === ';' && depth === 0) return;
    }
  }

  private tparams(): TParam[] {
    this.expect('<'); const out: TParam[] = [];
    do { this.attributes(); if (this.is('in') || this.is('out')) this.advance(); out.push({ name: this.ident('A type name'), constraints: [] }); } while (this.eat(','));
    this.expect('>'); return out;
  }
  private constraints(tparams: TParam[]) {
    while (this.isId('where')) {
      this.advance(); const name = this.ident(), tp = tparams.find(p => p.name === name); this.expect(':');
      do {
        if (this.is('class') || this.is('struct')) { this.advance(); this.eat('?'); }
        else if (this.is('new')) { this.advance(); this.expect('('); this.expect(')'); }
        else { const t = this.type(); tp?.constraints.push(t); }
      } while (this.eat(','));
    }
  }
  private params(close: string): Param[] {
    this.expect(close === ')' ? '(' : '['); const out: Param[] = [];
    while (!this.is(close)) {
      const t = this.tok; this.attributes();
      let mode: Param['mode'];
      if (['ref', 'out', 'in', 'params', 'this'].includes(this.tok.v) && this.tok.t === 'kw') mode = this.advance().v as Param['mode'];
      const type = this.type(), name = this.ident('A parameter name'), def = this.eat('=') ? this.expression() : undefined;
      out.push({ name, type, mode, def, at: this.at(t) });
      if (!this.eat(',')) break;
    }
    this.expect(close); return out;
  }
  /** `{ … }`, `=> value;` or `;` for no body. */
  private body(): Block | Expr | null {
    if (this.is('{')) return this.block();
    if (this.eat('=>')) { const e = this.is('throw') ? this.throwExpr() : this.expression(); this.semi(); return e; }
    this.semi(); return null;
  }

  private member(typeName: string, kind: string, out: Member[]) {
    const start = this.tok, doc = start.doc, attrs = this.attributes(), mods = this.modifiers(), base = { mods, attrs, doc };
    let where = start; // the name, once we know where it is
    const push = (m: object) => out.push({ ...base, ...m, at: { ...this.at(start), line: where.line, col: where.col } } as Member);
    if (this.isTypeStart()) { const decl = this.typeRest('', start, doc, attrs, mods); push({ k: 'typedecl', decl }); return; }
    if (this.is('~')) { this.advance(); this.ident(); this.params(')'); this.body(); return; }
    // Constructor
    if (this.tok.t === 'id' && this.peek().v === '(') {
      const nameTok = this.tok, name = this.advance().v; where = nameTok;
      if (name !== typeName) this.fail('CS1520', `The method '${name}' needs a return type. Write 'void ${name}(…)' if it returns nothing`, nameTok);
      const params = this.params(')'); let chain: CtorDecl['chain'];
      if (this.eat(':')) { const w = this.advance().v; if (w !== 'base' && w !== 'this') this.fail('CS1018', "'base' or 'this' was expected"); this.expect('('); chain = { kind: w, args: this.args(')') }; }
      push({ k: 'ctor', name, params, chain, body: this.body() }); return;
    }
    if (this.is('implicit') || this.is('explicit')) {
      const op = this.advance().v; if (!this.eat('operator')) this.fail('CS1003', "'operator' expected");
      const ret = this.type(), params = this.params(')'); push({ k: 'operator', op, ret, params, body: this.body() }); return;
    }
    const isEvent = this.eat('event');
    const type = this.type();
    if (this.is('operator')) {
      this.advance(); let op = this.advance().v; if (op === '>' && this.is('>')) { this.advance(); op = '>>'; }
      const params = this.params(')'); push({ k: 'operator', op, ret: type, params, body: this.body() }); return;
    }
    where = this.tok;
    if (this.is('this')) { this.advance(); const params = this.params(']'); push({ k: 'prop', type, name: 'this', params, ...this.accessors() }); return; }
    const nameTok = this.tok, namePos = this.p; let name = this.ident('A name'), iface: TypeNode | undefined;
    // void IThing.Method() { }: explicit interface member
    if (this.is('.') || this.is('<') && kind !== 'interface' && this.explicitGeneric()) {
      this.p = namePos; const parts = this.typeName() as Extract<TypeNode, { k: 'tname' }>;
      if (parts.qual) { iface = parts.qual; name = parts.name; }
    }
    if (this.is('(') || this.is('<')) {
      const tparams = this.is('<') ? this.tparams() : [], params = this.params(')'); this.constraints(tparams);
      if (!this.is('{') && !this.is('=>') && !this.is(';')) { this.fail('CS1002', `{ was expected after ${name}(…)`); }
      const body = this.body();
      push({ k: 'method', ret: type, name, tparams, params, body, iface }); return;
    }
    if (this.is('{') || this.is('=>')) { push({ k: 'prop', type, name, isEvent, iface, ...this.accessors() }); return; }
    // Field
    this.p = namePos;
    if (type.k === 'tname' && type.name === 'void') this.fail('CS0670', `'${name}' can't be void. For a method, add brackets: void ${name}()`, nameTok);
    const decls = this.declarators();
    this.semi(); push({ k: 'field', type, decls, isEvent });
  }
  /** Are we at the < of `IThing<int>.Method`? */
  private explicitGeneric() {
    const p = this.p, yes = this.attempt(() => { this.typeArgs(); return this.is('.') || null; });
    this.p = p; return yes === true;
  }

  private accessors(): { get?: Accessor; set?: Accessor; init?: Expr } {
    if (this.is('=>')) { const t = this.advance(), e = this.expression(); this.semi(); return { get: { mods: [], body: e, at: this.at(t) } }; }
    this.expect('{'); const out: { get?: Accessor; set?: Accessor; init?: Expr } = {};
    while (!this.is('}')) {
      const t = this.tok; this.attributes(); const mods = this.modifiers(), w = this.tok.v;
      if (this.tok.t !== 'id' || !['get', 'set', 'init', 'add', 'remove'].includes(w)) this.fail('CS1014', `'get' or 'set' was expected, not ${this.describe(this.tok)}`);
      this.advance(); const body = this.body();
      out[w === 'get' || w === 'add' ? 'get' : 'set'] = { mods, body, at: this.at(t) };
    }
    this.expect('}');
    if (this.eat('=')) { out.init = this.is('{') ? this.arrayInit() : this.expression(); this.semi(); }
    return out;
  }
}

const NO_ASYNC = "async/await is not supported. Use a coroutine instead: IEnumerator with 'yield return', started with StartCoroutine(…)";

export function parse(source: string, file: string, symbols?: Set<string>): { unit: CompilationUnit; errors: Diagnostic[] } {
  const lexer = new Lexer(source, file, symbols), tokens = lexer.tokens(), parser = new Parser(tokens, file);
  const unit = parser.unit();
  const errors = [...lexer.errors, ...parser.errors].sort((a, b) => a.line - b.line || a.col - b.col);
  return { unit, errors };
}

export function parseExpression(source: string, file = 'expression'): { expr: Expr | null; errors: Diagnostic[] } {
  const lexer = new Lexer(source, file), parser = new Parser(lexer.tokens(), file); let expr: Expr | null = null;
  try { expr = parser.expression(); } catch (e) { if (!(e instanceof SyntaxError_)) throw e; }
  return { expr, errors: [...lexer.errors, ...parser.errors] };
}
