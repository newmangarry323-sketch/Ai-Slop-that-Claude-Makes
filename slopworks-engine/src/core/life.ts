// When things start, run and end: Awake, OnEnable, Start, OnDisable, OnDestroy.
import { Component, isScript, MissingScript, MonoBehaviour } from './component';
import type { Engine } from './engine';
import type { GameObject } from './gameobject';
import { EngineObject } from './object';

/** Runs a message such as `Update` on a script, if it has one. A mistake in it is reported, and the game goes on. */
export function send(engine: Engine, s: MonoBehaviour, message: string, value?: unknown) {
  const f = (s as unknown as Record<string, unknown>)[message]; if (typeof f !== 'function') return;
  try { const r = value === undefined ? f.call(s) : f.call(s, value); if (r && typeof r === 'object' && typeof r.MoveNext === 'function') engine.routines.start(s, r); }
  catch (e) { engine.fail(e, s); }
}

/** Finds a method by the name it has in C#. The compiler adds the kinds of values it takes: `Hit$int`. */
export function findMethod(s: object, name: string, values: number): ((...a: unknown[]) => unknown) | null {
  let near: ((...a: unknown[]) => unknown) | null = null;
  for (let p = s; p && p !== MonoBehaviour.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) {
    if (k !== name && !k.startsWith(name + '$')) continue;
    const f = Object.getOwnPropertyDescriptor(p, k)!.value; if (typeof f !== 'function') continue;
    if (f.length === values) return f; if (f.length < values || !values) near ??= f;
  }
  return near;
}
export function callMethod(s: MonoBehaviour, name: string, value?: unknown): boolean {
  const f = findMethod(s, name, value === undefined || value === null ? 0 : 1); if (!f) return false;
  try { const r = f.call(s, value) as { MoveNext?: unknown } | null; if (r && typeof r === 'object' && typeof r.MoveNext === 'function') s._go._scene?.engine.routines.start(s, r as never); }
  catch (e) { s._go._scene?.engine.fail(e, s); }
  return true;
}

export class Life {
  /** Scripts that still have to get their `Start`. */
  private waiting: MonoBehaviour[] = [];
  /** What `Destroy` was called for, and when it has to go. */
  private doomed: { o: EngineObject; at: number }[] = [];
  constructor(private readonly engine: Engine) { }

  /** Switches everything under an object on or off, after something changed about whether it is active. */
  update(...tops: GameObject[]) {
    const on: GameObject[] = [], off: GameObject[] = [];
    const visit = (g: GameObject, above: boolean) => {
      const now = above && g._self; if (now === g._active) return;
      g._active = now; (now ? on : off).push(g); for (const k of g._t._kids) visit(k._go, now);
    };
    for (const top of tops) { const parent = top._t._parent; visit(top, parent ? parent._go._active : top._scene !== null); }
    for (const g of off) for (const c of [...g._components]) { this.detach(c); if (isScript(c)) this.engine.routines.stopAll(c); }
    this.start(on);
  }
  /** Starts the components of these objects: the engine's own first, so that scripts find everything working. */
  private start(gs: GameObject[]) {
    const scripts: MonoBehaviour[] = [];
    for (const g of gs) for (const c of [...g._components]) if (c instanceof MonoBehaviour) scripts.push(c); else this.attach(c);
    for (const s of scripts) this.wake(s);
  }
  /** A new component, or one whose object became active. */
  wake(c: Component) {
    if (c._dead || !c._go._active) return;
    if (c instanceof MonoBehaviour && this.engine.playing && !c._awake) { c._awake = true; send(this.engine, c, 'Awake'); }
    this.attach(c);
  }
  /** `enabled` changed. */
  refresh(c: Component) { if (c._wanted()) this.wake(c); else this.detach(c); }

  private attach(c: Component) {
    if (c._on || c._dead || !c._go._active || !c._wanted() || c instanceof MissingScript) return;
    c._on = true; c._go._scene!._count(c); c._attach();
    if (!(c instanceof MonoBehaviour) || !this.engine.playing) return;
    if (!c._started) this.waiting.push(c);
    send(this.engine, c, 'OnEnable');
  }
  private detach(c: Component) {
    if (!c._on) return;
    c._on = false; if (c instanceof MonoBehaviour && this.engine.playing) send(this.engine, c, 'OnDisable');
    c._detach(); c._go._scene?._uncount(c);
  }

  /** `Start`, just before a script runs for the first time. */
  begin(s: MonoBehaviour) { if (s._started || !s._on) return; s._started = true; send(this.engine, s, 'Start'); }
  beginAll() { while (this.waiting.length) for (const s of this.waiting.splice(0)) this.begin(s); }

  // --- the end -----------------------------------------------------------------------------------

  doom(o: EngineObject | null, delay = 0) {
    if (!o || o._dead) return;
    if (!this.engine.playing) { this.destroy(o); return; }
    this.doomed.push({ o, at: this.engine.clock.time + delay });
  }
  /** At the end of a frame. */
  sweep() {
    if (!this.doomed.length) return;
    const now = this.engine.clock.time + 1e-6, due = this.doomed.filter(d => d.at <= now); this.doomed = this.doomed.filter(d => d.at > now);
    for (const d of due) this.destroy(d.o);
  }
  destroy(o: EngineObject | null) {
    if (!o || o._dead) return;
    if (o._asset || o instanceof Component && o._go._asset) { this.engine.warn(`'${o.name}' belongs to the project, so it can't be destroyed. Destroy the copy that Instantiate gives back.`, o); return; }
    if (o instanceof Component) {
      const go = o._go; if (o === go._t) { this.engine.warn(`The Transform of '${go.name}' can't be destroyed by itself. Destroy the whole object: Destroy(gameObject)`, go); return; }
      this.detach(o); this.farewell(o); go._components.splice(go._components.indexOf(o), 1); return;
    }
    if (!('_components' in o)) { o._dispose(); o._dead = true; return; }
    const top = o as GameObject, all = [...top._tree()];
    for (const g of all) for (const c of [...g._components]) this.detach(c);
    for (const g of all) { g._active = false; for (const c of g._components) this.farewell(c); }
    const t = top._t; if (t._parent) t._parent._kids.splice(t._parent._kids.indexOf(t), 1); else top._scene?._unroot(top);
    for (const g of all) { g._dead = true; g._scene = null; }
  }
  private farewell(c: Component) {
    if (c._dead) return;
    if (c instanceof MonoBehaviour) { this.engine.routines.stopAll(c); this.engine.timers.cancel(c); if (c._awake && this.engine.playing) send(this.engine, c, 'OnDestroy'); }
    c._dispose(); c._dead = true;
  }
  /** Forgets what was waiting, when play stops. */
  clear() { this.waiting = []; this.doomed = []; }
}
