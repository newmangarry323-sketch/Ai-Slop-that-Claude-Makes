// Variables inside a method: where they can be seen, and whether they have a value yet.
import type * as A from './ast';
import type { Val } from './convert';
import type { Const, Method, Type } from './types';

export interface Local {
  name: string; js: string; t: Type; at: A.At; fn: Fn;
  /** Kept as `{ v: value }`, so that other methods can change it (ref and out). */
  ref: boolean;
  /** Why it can't be given another value. */
  fixed?: 'foreach' | 'using' | 'const' | 'in';
  c?: Const;
  /** A method inside a method. */
  method?: Method;
  isOut?: boolean;
}

/** What is known at one point in the code: which variables have no value yet, and whether the point can be reached. */
export interface Flow { readonly un: ReadonlySet<Local>; readonly dead: boolean }
const NONE: ReadonlySet<Local> = new Set();
export const CLEAR: Flow = { un: NONE, dead: false }, DEAD: Flow = { un: NONE, dead: true };
export const merge = (a: Flow, b: Flow): Flow => a.dead ? b : b.dead || a.un === b.un ? a : { dead: false, un: new Set([...a.un, ...b.un]) };
export const without = (f: Flow, l: Local): Flow => { if (!f.un.has(l)) return f; const un = new Set(f.un); un.delete(l); return { ...f, un }; };
export const withUnset = (f: Flow, l: Local): Flow => f.dead ? f : { ...f, un: new Set([...f.un, l]) };

/** A loop or switch that `break` and `continue` can leave. */
export interface Exit { loop: boolean; breaks: Flow; continues: Flow }

/** One JavaScript function being written. */
export class Fn {
  readonly temps: string[] = [];
  readonly scopes: Map<string, Local>[] = [new Map()];
  readonly exits: Exit[] = [];
  /** JavaScript names already given to variables that were moved out of their block. */
  readonly moved = new Map<string, number>();
  loops = false;
  /** For iterators: the type of the items, and what the method gives back. */
  item: Type | null = null;
  self = 'this';
  /** What a lambda returns, while that is being found out. */
  readonly vals: Val[] = [];
  /** Above zero inside a try that has a catch, and inside a catch. */
  guarded = 0; catching = 0;
  constructor(
    readonly parent: Fn | null, readonly kind: 'method' | 'ctor' | 'lambda' | 'local' | 'init', readonly isStatic: boolean,
    /** What it has to return. Null while that still has to be found out (lambdas). */
    readonly ret: Type | null,
    /** Names used with ref or out, and names used inside lambdas, in the whole method. */
    readonly scan: Scan,
  ) { if (parent) this.self = parent.self; }
  /** `var x` in this function and the ones around it. */
  find(name: string): Local | undefined {
    for (let f: Fn | null = this; f; f = f.parent) for (let i = f.scopes.length - 1; i >= 0; i--) { const l = f.scopes[i].get(name); if (l) return l; }
    return undefined;
  }
  *visible(): Generator<Local> { for (let f: Fn | null = this; f; f = f.parent) for (let i = f.scopes.length - 1; i >= 0; i--) yield* f.scopes[i].values(); }
}

/** What a method's code does that matters before translating it. */
export interface Scan { refs: Set<string>; captured: Set<string>; localFns: boolean; yields: boolean }
export const NO_SCAN: Scan = { refs: new Set(), captured: new Set(), localFns: false, yields: false };
export function scan(node: unknown): Scan {
  const out: Scan = { refs: new Set(), captured: new Set(), localFns: false, yields: false };
  const walk = (n: unknown, inner: boolean, own: boolean): void => {
    if (Array.isArray(n)) { for (const x of n) walk(x, inner, own); return; }
    if (n === null || typeof n !== 'object') return;
    const x = n as { k?: string; mode?: string; e?: { k: string; name?: string }; name?: string };
    if ((x.mode === 'ref' || x.mode === 'out') && x.e?.k === 'name') out.refs.add(x.e.name!);
    if (inner && x.k === 'name') out.captured.add(x.name!);
    if (x.k === 'localfn') out.localFns = true;
    if (x.k === 'yield' && own) out.yields = true;
    const nested = x.k === 'lambda' || x.k === 'localfn';
    for (const key in n) if (key !== 'at' && key !== 'nameAt') walk((n as Record<string, unknown>)[key], inner || nested, own && !nested);
  };
  walk(node, false, true); return out;
}
