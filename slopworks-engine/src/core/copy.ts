// Making copies of objects, and removing them: Instantiate and Destroy.
import { ArgumentException, fail } from '../csharp/lib/exceptions';
import { Quaternion, Vector3 } from '../math/index';
import { Behaviour, Component, MissingScript } from './component';
import { GameObject } from './gameobject';
import { alive, arrayFor, type Cls, EngineObject, isA, type Kind, state } from './object';
import { infoOf } from './registry';
import { Transform } from './transform';
import { copy } from './values';

/** Copies an object with everything below it. The copy isn't in the scene yet. */
export function copyObject(from: GameObject): { top: GameObject; twin: Map<EngineObject, EngineObject> } {
  const twin = new Map<EngineObject, EngineObject>(), later: (() => void)[] = [], other = (o: EngineObject) => twin.get(o) ?? o;
  const visit = (g: GameObject, parent: Transform | null): GameObject => {
    const n = GameObject._loose(g._name); twin.set(g, n); twin.set(g._t, n._t);
    n._self = g._self; n.tag = g.tag; n.layer = g.layer; n.isStatic = g.isStatic; n._t._copyFrom(g._t);
    if (parent) { n._t._parent = parent; parent._kids.push(n._t); }
    for (const c of g._components) {
      if (c === (g._t as Component)) continue;
      const k = n._attachNew(c.constructor as new () => Component); twin.set(c, k);
      if (c instanceof MissingScript) { (k as MissingScript)._saved = c._saved; continue; }
      if (c instanceof Behaviour) (k as Behaviour)._enabled = c._enabled;
      later.push(() => { copyValues(c, k, other); (k as Component)._changed(); });
    }
    for (const k of g._t._kids) visit(k._go, n._t);
    return n;
  };
  const top = visit(from, null); for (const f of later) f();
  return { top, twin };
}
/** Copies what is set in the Inspector from one object to another of the same class. */
export function copyValues(from: EngineObject, to: EngineObject, other: (o: EngineObject) => EngineObject = o => o) {
  const a = from as unknown as Record<string, unknown>, b = to as unknown as Record<string, unknown>;
  for (const f of infoOf(from)?.fields ?? []) b[f.js] = copy(a[f.js], f.type, other);
}

EngineObject.Instantiate = <T extends EngineObject>(original: T | null, place: Vector3 | Transform | null = null, rotation: Quaternion | boolean | undefined = undefined, parent: Transform | null = null): T => {
  const engine = state.engine; if (!alive(original)) return fail(ArgumentException, 'The object you want to instantiate is null.');
  if (!(original instanceof GameObject) && !(original instanceof Component)) { const c = original!._copy(); if (!c) return fail(ArgumentException, `'${original!.name}' can't be copied.`); c._name = original!.name + '(Clone)'; return c as T; }
  const from = original instanceof Component ? original._go : original, { top, twin } = copyObject(from), t = top._t, up = place instanceof Transform ? place : parent; top._name = from._name + '(Clone)';
  if (alive(up)) { t._parent = up!; up!._kids.push(t); }
  if (place instanceof Vector3) { t.position = place; t.rotation = rotation instanceof Quaternion ? rotation : t.rotation; } else if (rotation === true && alive(up)) { t.position = from._t.position; t.rotation = from._t.rotation; }
  const scene = alive(up) ? up!._go._scene : engine.scene; if (!alive(up)) scene!._root(top); else top._enter(scene);
  engine.life.update(top);
  return (original instanceof Component ? twin.get(original) : top) as T;
};
EngineObject.Destroy = (o, delay = 0) => state.engine.life.doom(o, delay);
EngineObject.DestroyImmediate = o => state.engine.life.destroy(o);
EngineObject.DontDestroyOnLoad = o => { const g = o instanceof Component ? o._go : o; if (g instanceof GameObject) { if (g._t._parent) state.engine.warn(`DontDestroyOnLoad only works for objects without a parent, and '${g._name}' has one.`, g); else g._stays = true; } };

function search<T>(kind: Kind<T>, includeInactive: boolean, first: boolean): T[] {
  const out: T[] = [];
  for (const g of state.engine.scene.objects()) {
    if (!includeInactive && !g._active) continue;
    if (isA(g, kind)) out.push(g as T); for (const c of g._components) if (isA(c, kind)) out.push(c as T);
    if (first && out.length) break;
  }
  return out;
}
EngineObject.FindObjectOfType = <T>(kind: Kind<T>, includeInactive = false) => search(kind, includeInactive, true)[0] ?? null;
EngineObject.FindObjectsOfType = <T>(kind: Kind<T>, includeInactive = false) => arrayFor(kind as Kind<T>, search(kind, includeInactive, false));
export type { Cls };
