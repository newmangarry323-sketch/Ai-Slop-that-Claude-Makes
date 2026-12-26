// Coroutines: methods that can wait. And Invoke: calling a method later.
import type { MonoBehaviour } from './component';
import type { Engine } from './engine';
import { callMethod, findMethod } from './life';
import { state } from './object';

/** What a C# iterator looks like from here. */
export interface Enumerator { Current: unknown; MoveNext(): boolean; Dispose?(): void }

export class YieldInstruction { }
export class WaitForSeconds extends YieldInstruction { constructor(readonly seconds: number) { super(); } }
export class WaitForFixedUpdate extends YieldInstruction { }
export class WaitForEndOfFrame extends YieldInstruction { }
/** Waits for as long as `keepWaiting` is true. Scripts can make their own kinds. */
export class CustomYieldInstruction { $ctor() { return this; } get keepWaiting() { return false; } Reset() { } }
/** Also goes on while the game is paused with Time.timeScale = 0. */
export class WaitForSecondsRealtime extends CustomYieldInstruction { private readonly until: number; constructor(seconds: number) { super(); this.until = state.engine.clock.real + seconds; } override get keepWaiting() { return state.engine.clock.real < this.until; } }
export class WaitUntil extends CustomYieldInstruction { constructor(private readonly test: () => boolean) { super(); } override get keepWaiting() { return !this.test(); } }
export class WaitWhile extends CustomYieldInstruction { constructor(private readonly test: () => boolean) { super(); } override get keepWaiting() { return this.test(); } }

type Phase = 'update' | 'fixed' | 'end';
export class Coroutine extends YieldInstruction {
  done = false;
  /** When it goes on: in which part of a frame, after which time, and what it still waits for. */
  _phase: Phase = 'update'; _frame = 0; _until = 0; _wait: { keepWaiting: boolean } | null = null;
  /** The coroutine that waits for this one, and the one this waits for. */
  _above: Coroutine | null = null; _below: Coroutine | null = null;
  constructor(readonly _owner: MonoBehaviour, readonly _steps: Enumerator, readonly _name: string) { super(); }
}

export class Routines {
  private list: Coroutine[] = [];
  constructor(private readonly engine: Engine) { }

  start(owner: MonoBehaviour, routine: Enumerator | string, value?: unknown): Coroutine | null {
    let steps = routine as Enumerator, name = '';
    if (typeof routine === 'string') { const f = findMethod(owner, routine, value === undefined || value === null ? 0 : 1); if (!f) { this.engine.warn(`StartCoroutine: '${owner.name}' has no method called '${routine}'.`, owner); return null; } name = routine; steps = f.call(owner, value) as Enumerator; }
    if (!steps) { this.engine.warn('StartCoroutine was given nothing to run.', owner); return null; }
    if (!owner._go._active) { this.engine.warn(`'${owner.name}' is switched off, so it can't run a coroutine.`, owner); return null; }
    const c = new Coroutine(owner, steps, name); this.list.push(c); this.advance(c); return c;
  }
  /** Runs up to the next `yield`. */
  private advance(c: Coroutine) {
    let more = false; try { more = c._steps.MoveNext(); } catch (e) { this.engine.fail(e, c._owner); }
    if (c.done) return; // it stopped itself
    if (!more) { c.done = true; const up = c._above; if (up && !up.done) { up._below = null; this.advance(up); } return; }
    const y = c._steps.Current as object | null, clock = this.engine.clock;
    c._phase = 'update'; c._frame = clock.frame; c._until = 0; c._wait = null;
    if (y instanceof WaitForSeconds) c._until = clock.time + y.seconds;
    else if (y instanceof WaitForFixedUpdate) c._phase = 'fixed';
    else if (y instanceof WaitForEndOfFrame) c._phase = 'end';
    else if (y instanceof Coroutine) { if (!y.done) { y._above = c; c._below = y; } }
    else if (y && typeof y === 'object' && 'keepWaiting' in y) c._wait = y as { keepWaiting: boolean };
    else if (y && typeof y === 'object' && 'MoveNext' in y) { const k = new Coroutine(c._owner, y as Enumerator, ''); k._above = c; c._below = k; this.list.push(k); this.advance(k); }
  }
  step(phase: Phase) {
    const { frame, time } = this.engine.clock;
    for (const c of this.list.slice()) {
      if (c.done || c._phase !== phase || c._below || phase === 'update' && c._frame >= frame || c._until > time + 1e-6) continue;
      if (c._wait) { let wait = false; try { wait = c._wait.keepWaiting; } catch (e) { this.engine.fail(e, c._owner); c.done = true; continue; } if (wait) continue; }
      this.advance(c);
    }
    if (this.list.some(c => c.done)) this.list = this.list.filter(c => !c.done);
  }
  private end(c: Coroutine) {
    if (c.done) return; c.done = true;
    if (c._below) this.end(c._below); try { c._steps.Dispose?.(); } catch (e) { this.engine.fail(e, c._owner); } // runs `finally` blocks
  }
  stop(owner: MonoBehaviour, which: Coroutine | Enumerator | string) { for (const c of this.list.slice()) if (c === which || c._owner === owner && (c._steps === which || typeof which === 'string' && c._name === which)) this.end(c); }
  stopAll(owner: MonoBehaviour) { for (const c of this.list.slice()) if (c._owner === owner) this.end(c); }
  clear() { this.list = []; }
}

interface Timer { owner: MonoBehaviour; method: string; at: number; every: number }
export class Timers {
  private list: Timer[] = [];
  constructor(private readonly engine: Engine) { }
  add(owner: MonoBehaviour, method: string, delay: number, every: number) {
    if (!findMethod(owner, method, 0)) { this.engine.warn(`Invoke: '${owner.name}' has no method called '${method}' without parameters.`, owner); return; }
    this.list.push({ owner, method, at: this.engine.clock.time + Math.max(0, delay), every });
  }
  cancel(owner: MonoBehaviour, method?: string) { this.list = this.list.filter(t => t.owner !== owner || method !== undefined && t.method !== method); }
  has(owner: MonoBehaviour, method?: string) { return this.list.some(t => t.owner === owner && (method === undefined || t.method === method)); }
  step() {
    const now = this.engine.clock.time + 1e-6;
    for (const t of this.list.slice()) while (t.at <= now && this.list.includes(t)) {
      if (t.every > 0) t.at += t.every; else this.list.splice(this.list.indexOf(t), 1);
      callMethod(t.owner, t.method); if (t.every <= 0) break;
    }
  }
  clear() { this.list = []; }
}
