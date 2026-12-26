// Names and numbers, the way people read and type them.

/** `moveSpeed` in a script is "Move speed" in the Inspector. */
export function labelOf(name: string): string {
  const words = name.replace(/^(m_|_+|shared(?=[A-Z]))/, '').match(/\d+D(?![a-z])|[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g) ?? [name];
  return words.map((w, i) => /^\d*[A-Z]+$/.test(w) ? w : i ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1)).join(' ');
}
/** A number without the dust of its calculation: 0.3 and not 0.30000000000000004. */
export function tidy(n: number): string { return !Number.isFinite(n) ? String(n) : Number.isInteger(n) && Math.abs(n) < 1e15 ? String(n || 0) : Math.abs(n) < 1e-6 ? '0' : String(Number(n.toPrecision(7))); }

const FUNCTIONS: Record<string, (x: number) => number> = { sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil };
/** Number fields can calculate: `2*(3+1)`, or `+=2` for two more than it is. Null: that isn't a number. */
export function calc(text: string, now = 0): number | null {
  const s = text.trim().replace(/(\d),(\d)/g, '$1.$2'), more = /^([-+*/])=(.*)$/.exec(s); if (more) { const by = calc(more[2]); return by === null ? null : calc(`(${now})${more[1]}(${by})`); }
  const all = s.match(/\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|[a-z]+|\S/gi) ?? []; let i = 0; if (!all.length) return null;
  const fail = (): never => { throw 0; }, eat = (t: string) => all[i] === t && !!++i;
  const sum = (): number => { let a = product(); for (; ;) if (eat('+')) a += product(); else if (eat('-')) a -= product(); else return a; };
  const product = (): number => { let a = sign(); for (; ;) if (eat('*')) a *= sign(); else if (eat('/')) a /= sign(); else if (eat('%')) a %= sign(); else return a; };
  const sign = (): number => eat('-') ? -sign() : eat('+') ? sign() : power();
  const power = (): number => { const a = one(); return eat('^') ? a ** sign() : a; };
  const one = (): number => { const t = all[i++]; if (t === '(') { const a = sum(); return eat(')') ? a : fail(); } if (/^[\d.]/.test(t ?? '') && t !== '.') return Number(t); if (/^pi$/i.test(t ?? '')) return Math.PI; const f = FUNCTIONS[t?.toLowerCase()]; if (f && all[i] === '(') return f(one()); return fail(); };
  try { const a = sum(); return i === all.length && Number.isFinite(a) ? a : null; } catch { return null; }
}
