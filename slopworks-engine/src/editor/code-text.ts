// What the code editor knows about C# text: its colours, and what the keys do besides typing a letter.

export type TextKind = 'word' | 'type' | 'call' | 'text' | 'number' | 'note' | 'rule';
export interface Span { kind: TextKind; from: number; to: number }
const WORDS = new Set(('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach get global goto if implicit in init int interface internal is lock long nameof namespace new not null object ' +
  'operator or out override params partial private protected public readonly record ref required return sbyte sealed set short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using var virtual void volatile when where while with yield async await and').split(' '));
const NAME = /@?[\p{L}_][\p{L}\p{N}_]*/uy, NUMBER = /0[xX][\da-fA-F_]*[uUlL]*|0[bB][01_]*[uUlL]*|(?:\d[\d_]*(?:\.\d[\d_]*)?|\.\d[\d_]*)(?:[eE][-+]?\d+)?[fFdDmMuUlL]*/y;

/** Finds words of the language, types, calls, texts, numbers and notes. It has to cope with code that isn't finished. */
export function kindsIn(s: string): Span[] {
  const out: Span[] = [], n = s.length, open: { depth: number; raw: boolean }[] = []; let i = 0, before = '', word = '';
  const add = (kind: TextKind, from: number) => { i = Math.min(i, n); if (i > from) out.push({ kind, from, to: i }); };
  /** Goes on to the end of a text, or to a `{` in it, where code begins. */
  const text = (from: number, raw: boolean, filled: boolean) => {
    while (i < n) {
      const c = s[i]; if (c === '"') { if (raw && s[i + 1] === '"') { i += 2; continue; } i++; break; }
      if (c === '\\' && !raw) { i += 2; continue; } if (c === '\n' && !raw) break;
      if (c === '{' && filled) { if (s[i + 1] === '{') { i += 2; continue; } i++; open.push({ depth: 0, raw }); break; }
      i++;
    }
    add('text', from);
  };
  while (i < n) {
    const c = s[i], from = i, inner = open[open.length - 1];
    if (c === '\n') { while (open.length && !open[open.length - 1].raw) open.pop(); i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < n && s[i] !== '\n') i++; add('note', from); continue; }
    if (c === '/' && s[i + 1] === '*') { const end = s.indexOf('*/', i + 2); i = end < 0 ? n : end + 2; add('note', from); continue; }
    if (c === '#' && !s.slice(s.lastIndexOf('\n', i) + 1, i).trim()) { while (i < n && s[i] !== '\n') i++; add('rule', from); continue; }
    const quote = /^(?:\$@?|@\$?)?"/.exec(s.slice(i, i + 3)); if (quote) { const q = quote[0]; i += q.length; text(from, q.includes('@'), q.includes('$')); before = '"'; continue; }
    if (c === "'") { i++; while (i < n && s[i] !== "'" && s[i] !== '\n') i += s[i] === '\\' ? 2 : 1; if (s[i] === "'") i++; add('text', from); before = c; continue; }
    if (inner && c === '{') inner.depth++; if (inner && c === '}' && !inner.depth--) { open.pop(); i++; text(from, inner.raw, true); before = '"'; continue; }
    NUMBER.lastIndex = i; if (/[\d.]/.test(c) && NUMBER.test(s)) { i = NUMBER.lastIndex; add('number', from); before = '0'; continue; }
    NAME.lastIndex = i; if (NAME.test(s)) {
      i = NAME.lastIndex; const name = s.slice(from, i), big = /^\p{Lu}/u.test(name), called = /^\s*(?:<[\w\s,.<>[\]?]*>)?\s*\(/.test(s.slice(i, i + 80));
      if (WORDS.has(name) && before !== '.') add('word', from); else if (called && !(word === 'new' || before === '[')) add('call', from); else if (big && before !== '.') add('type', from); before = 'a'; word = name; continue;
    }
    before = c; word = ''; i++;
  }
  return out;
}

const SPECIAL: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
export const escape = (s: string) => s.replace(/[&<>]/g, c => SPECIAL[c]);
/** The code as HTML. Each line stands on its own, even within a long note. */
export function paint(s: string): string {
  let at = 0, out = ''; for (const { kind, from, to } of kindsIn(s)) { out += escape(s.slice(at, from)) + s.slice(from, to).split('\n').map(l => l && `<i class="${kind}">${escape(l)}</i>`).join('\n'); at = to; } return out + escape(s.slice(at));
}

// --- keys ----------------------------------------------------------------------------------------

/** Replaces the text from `from` to `to`, and selects something afterwards. */
export interface Edit { from: number; to: number; text: string; select: [number, number] }
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" }, STEP = 4, letter = (c: string | undefined) => !!c && /[\p{L}\p{N}_]/u.test(c);
const startOf = (s: string, at: number) => s.lastIndexOf('\n', at - 1) + 1, endOf = (s: string, at: number) => { const e = s.indexOf('\n', at); return e < 0 ? s.length : e; }, lead = (line: string) => /^[ \t]*/.exec(line)![0];

/** Does something to every line that is selected. `f` gives back the line, and `at` is where the change begins. */
function lines(s: string, a: number, b: number, f: (line: string) => { line: string; at: number }): Edit {
  const from = startOf(s, a), to = endOf(s, b > a && s[b - 1] === '\n' ? b - 1 : b), old = s.slice(from, to).split('\n'), done = old.map(f), text = done.map(d => d.line).join('\n');
  const move = (p: number) => { let i = 0, start = from; while (i < old.length - 1 && start + old[i].length < p) start += old[i++].length + 1; const more = done[i].line.length - old[i].length, new0 = from + done.slice(0, i).reduce((n, d) => n + d.line.length + 1, 0), x = p - start; return new0 + (x <= done[i].at && (more < 0 || a !== b) ? Math.min(x, done[i].line.length) : Math.max(done[i].at, x + more)); };
  return { from, to, text, select: a === b ? [move(a), move(a)] : [from === a ? from : move(a), move(b)] };
}

/** What a key does in the code, or null if it just does what it always does. `/` is Ctrl and /. */
export function edit(key: string, s: string, a: number, b: number, shift: boolean): Edit | null {
  const put = (text: string, back = 0, from = a, to = b): Edit => ({ from, to, text, select: [from + text.length - back, from + text.length - back] }), start = startOf(s, a), line = s.slice(start, a), next = s[b], last = s[a - 1];
  switch (key) {
    case 'Enter': { const pad = lead(line), opens = /\{\s*$/.test(line), rest = /^[ \t]*\}/.exec(s.slice(b, endOf(s, b))); if (!opens) return put('\n' + pad); const inner = '\n' + pad + ' '.repeat(STEP); return rest ? put(inner + '\n' + pad, pad.length + 1, a, b + rest[0].length - 1) : put(inner); }
    case 'Tab': {
      if (!shift && !s.slice(a, b).includes('\n')) { const col = [...line].reduce((n, c) => c === '\t' ? n + STEP - n % STEP : n + 1, 0); return put(' '.repeat(STEP - col % STEP)); }
      return lines(s, a, b, l => shift ? { line: l.replace(/^(\t| {1,4})/, ''), at: 0 } : { line: l.trim() ? ' '.repeat(STEP) + l : l, at: 0 });
    }
    case 'Backspace': {
      if (a !== b || !a) return null; if (last !== undefined && PAIRS[last] === next && next !== undefined) return { from: a - 1, to: a + 1, text: '', select: [a - 1, a - 1] };
      const n = line.length; if (n > 1 && /^ +$/.test(line)) { const less = (n - 1) % STEP + 1; return { from: a - less, to: a, text: '', select: [a - less, a - less] }; } return null;
    }
    case '/': {
      const all = s.slice(start, endOf(s, b > a && s[b - 1] === '\n' ? b - 1 : b)).split('\n').filter(l => l.trim()), off = all.every(l => /^\s*\/\//.test(l)), pad = Math.min(...all.map(l => lead(l).length)); if (!all.length) return null;
      return lines(s, a, b, l => !l.trim() ? { line: l, at: 0 } : off ? { line: l.replace(/^(\s*)\/\/ ?/, '$1'), at: lead(l).length } : { line: `${l.slice(0, pad)}// ${l.slice(pad)}`, at: pad });
    }
    case ')': case ']': case '}':
      if (a === b && next === key) return put(key, 0, a, a + 1); if (key !== '}' || line.trim() || !line) return null;
      { let deep = 0, i = start - 1; for (; i >= 0; i--) if (s[i] === '}') deep++; else if (s[i] === '{' && !deep--) break; return i < 0 ? null : put(lead(s.slice(startOf(s, i))) + '}', 0, start); }
    case '"': case "'": case '(': case '[': case '{':
      if (a === b && /["']/.test(key)) { if (next === key) return put(key, 0, a, a + 1); if (letter(last) || last === key || letter(next)) return put(key); }
      if (a !== b) return { from: a, to: b, text: key + s.slice(a, b) + PAIRS[key], select: [a + 1, b + 1] }; return letter(next) ? put(key) : put(key + PAIRS[key], 1);
  }
  return null;
}

/** Every place where it stands. */
export function find(s: string, what: string, exact: boolean): number[] { const out: number[] = [], [t, w] = exact ? [s, what] : [s.toLowerCase(), what.toLowerCase()]; if (w) for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + w.length)) out.push(i); return out; }
export function wordAt(s: string, at: number): { from: number; to: number; word: string } { let from = at, to = at; while (letter(s[from - 1])) from--; while (letter(s[to])) to++; return { from, to, word: s.slice(from, to) }; }
/** How well a name fits what was typed so far, from 0 (not at all) to 6 (it is the same). */
export function likeness(name: string, part: string): number {
  if (name === part) return 6; const n = name.toLowerCase(), p = part.toLowerCase(); return n === p ? 5 : name.startsWith(part) ? 4 : n.startsWith(p) ? 3 : name.replace(/[^A-Z]/g, '').toLowerCase().startsWith(p) ? 2 : n.includes(p) ? 1 : 0;
}
