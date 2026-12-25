// Collects the JavaScript of one C# file: the names it needs from elsewhere, and
// line breaks that put every statement on the line it has in the C# file.
import type { Const } from './types';

/** Marks where a C# line starts. `layout` turns these into line breaks. */
export const mark = (line: number) => `\x01${line}\x02`;
export function layout(js: string): string {
  let line = 1, out = '';
  for (const part of js.split('\x01')) {
    const cut = part.indexOf('\x02');
    if (cut >= 0) { const want = Number(part.slice(0, cut)); if (want > line) { out += '\n'.repeat(want - line); line = want; } }
    const text = part.slice(cut + 1); out += text;
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) line++;
  }
  return out;
}

const RESERVED = new Set(`arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield undefined NaN Infinity`.split(' '));
/** A C# name as a JavaScript variable. */
export const variable = (name: string) => RESERVED.has(name) ? name + '$' : name;
export const text = (s: string) => JSON.stringify(s).replace(/[\u2028\u2029]/g, c => c === '\u2028' ? '\\u2028' : '\\u2029');
export function literal(c: Const): string {
  if (typeof c === 'string') return text(c);
  if (typeof c !== 'number') return String(c);
  return c !== c ? '(0/0)' : c === Infinity ? '(1/0)' : c === -Infinity ? '(-1/0)' : Object.is(c, -0) ? '(-0)' : c < 0 ? `(${c})` : String(c);
}

export class FileOut {
  private readonly used = new Set(['$rt', '$x', '$M', '$f', '$i', '$e', '$n', '$this', '$l', '$v', '$j', '$o', '$a', '$k', '$w', '$_', '$slop']);
  private readonly known = new Map<string, string>();
  private readonly consts: string[] = [];
  private readonly lets: string[] = [];
  private readonly links: string[] = [];

  unique(base: string): string { let n = base; for (let i = 2; this.used.has(n) || /^\$t\d*$/.test(n); i++) n = base + i; this.used.add(n); return n; }
  /** Something that exists before any script does. */
  now(key: string, base: string, js: () => string): string {
    let n = this.known.get(key);
    if (!n) { const value = js(); this.known.set(key, n = this.unique(base)); this.consts.push(`${n}=${value}`); }
    return n;
  }
  /** Something that needs all scripts to be there. */
  later(key: string, base: string, js: () => string): string {
    let n = this.known.get(key);
    if (!n) { const value = js(); this.known.set(key, n = this.unique(base)); this.lets.push(n); this.links.push(`${n}=${value};`); }
    return n;
  }
  /** A function of the runtime: `$rt.div` as `$div`. */
  rt(name: string): string { return this.now('rt:' + name, '$' + name, () => '$rt.' + name); }

  finish(path: string, body: string, order: string): string {
    const head = `$slop(${text(path)},($rt,$x)=>{"use strict";const $M=Math,$f=Math.fround,$i=$rt.i${this.consts.map(c => ',' + c).join('')};${this.lets.length ? `let ${this.lets.join(',')};` : ''}`;
    return layout(`${head}${body}\nreturn()=>{${order}${this.links.join('')}};});`) + `\n//# sourceURL=${encodeURI(path)}`;
  }
}
