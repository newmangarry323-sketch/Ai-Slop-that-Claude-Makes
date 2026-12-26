// The things a scene is made of. An object by itself is only a name and a place; its components make it do something.
import { NullReferenceException, fail } from '../csharp/lib/exceptions';
import { Behaviour, Component, MonoBehaviour } from './component';
import { callMethod } from './life';
import { arrayFor, type Cls, classOf, EngineObject, isA, type Kind, state } from './object';
import { infoOf } from './registry';
import type { Scene } from './scene';
import { Transform } from './transform';
import { fill } from './values';

let building = 0;
export class GameObject extends EngineObject {
  _components: Component[] = [];
  readonly _t: Transform;
  /** Its own switch. */
  _self = true;
  /** Its own switch and all of those above it are on, and it is in a scene. */
  _active = false;
  _scene: Scene | null = null;
  tag = 'Untagged';
  private _layer = 0;
  isStatic = false;
  /** Stays when another scene is loaded. */
  _stays = false;
  /** Its number in the file it is saved in. */
  _id = '';
  /** For the parts of a placed prefab: the object on top of it. */
  _instance: GameObject | null = null;
  /** For the top of a placed prefab: which prefab. */
  _prefab = '';
  /** For a placed prefab that can't be found: what was saved about it. */
  _lost: object | null = null;

  /** For scripts: `new GameObject("Lamp", typeof(Light))`. */
  static $With(name: string, kinds: Kind[]) { return new GameObject(name, ...kinds); }
  constructor(name = 'New Game Object', ...kinds: Kind[]) {
    super();
    this._name = name; this._t = new Transform(); this._t._go = this; this._components.push(this._t);
    if (building) return;
    this._enter(state.engine.scene); state.engine.scene._root(this); state.engine.life.update(this);
    for (const k of kinds) this.AddComponent(k);
  }
  /** An object that isn't in a scene (yet). */
  static _loose(name: string): GameObject { building++; try { return new GameObject(name); } finally { building--; } }

  get gameObject(): GameObject { return this._live(); }
  get layer() { return this._layer; }
  set layer(v: number) { if (v === this._layer) return; this._layer = v; for (const c of this._components) if (c._on) c._changed(); }
  get transform(): Transform { return this._live()._t; }
  get scene(): Scene | null { return this._scene; }
  get activeSelf() { return this._live()._self; }
  get activeInHierarchy() { return this._live()._active; }
  SetActive(on: boolean) { if (this._live()._self === on) return; this._self = on; state.engine.life.update(this); }
  CompareTag(tag: string) { return this._live().tag === tag; }

  /** Notes which scene this object and everything below it is in. */
  _enter(scene: Scene | null) { if (scene === this._scene) return; for (const g of this._tree()) g._scene = scene; }
  /** This object and everything below it. */
  *_tree(): Generator<GameObject> { yield this; for (const k of this._t._kids) yield* k._go._tree(); }

  // --- components ------------------------------------------------------------------------

  AddComponent<T>(kind: Kind<T>): T | null {
    this._live();
    if (!kind) return fail(NullReferenceException, 'AddComponent needs to know what to add.') as null;
    const C = classOf(kind) as unknown as (new () => Component) & Cls, info = infoOf(C), engine = state.engine;
    if (!(C?.prototype instanceof Component) || C as unknown === Behaviour || C as unknown === MonoBehaviour) { engine.warn(`'${(C as unknown as { name?: string } | undefined)?.name ?? String(kind)}' is not a component, so it can't be added to '${this.name}'.`, this); return null; }
    if (info?.single && this._components.some(c => infoOf(c)?.name === info.name)) { engine.warn(`'${this.name}' already has a ${info.name}, and there can only be one.`, this); return null; }
    for (const name of info?.requires ?? []) { const K = engine.kind(name); if (K && !this._components.some(c => isA(c, K))) this.AddComponent(K); }
    const c = this._attachNew(C); engine.life.wake(c);
    return c as T;
  }
  /** Makes a component of this class, without starting it. */
  _attachNew<T extends Component>(C: new () => T): T {
    const c = new C(), info = infoOf(C as unknown as Cls); (c as { $ctor?(): unknown }).$ctor?.(); if (info?.script) fill(c, info.fields);
    c._go = this; this._components.push(c);
    return c;
  }

  GetComponent<T>(kind: Kind<T>): T | null { const cs = this._live()._components; for (let i = 0; i < cs.length; i++) if (isA(cs[i], kind)) return cs[i] as T; return null; }
  TryGetComponent<T>(kind: Kind<T>, out: { v: T | null }): boolean { out.v = this.GetComponent(kind); return out.v !== null; }
  GetComponents<T>(kind: Kind<T>): T[] { return arrayFor(kind, this._live()._components.filter(c => isA(c, kind)) as T[]); }
  GetComponentInChildren<T>(kind: Kind<T>, includeInactive = false): T | null {
    if (includeInactive || this._live()._active) { const c = this.GetComponent(kind); if (c) return c; }
    for (const k of this._t._kids) { const c = k._go.GetComponentInChildren(kind, includeInactive); if (c) return c; }
    return null;
  }
  GetComponentsInChildren<T>(kind: Kind<T>, includeInactive = false): T[] {
    const out: T[] = []; this._live();
    for (const g of this._tree()) if (includeInactive || g._active) for (const c of g._components) if (isA(c, kind)) out.push(c as T);
    return arrayFor(kind, out);
  }
  /** Looks at this object first, then at the ones it is in. */
  GetComponentInParent<T>(kind: Kind<T>, includeInactive = false): T | null { for (let t: Transform | null = this.transform; t; t = t._parent) { const c = includeInactive || t._go._active ? t._go.GetComponent(kind) : null; if (c) return c; } return null; }
  GetComponentsInParent<T>(kind: Kind<T>, includeInactive = false): T[] { const out: T[] = []; for (let t: Transform | null = this.transform; t; t = t._parent) if (includeInactive || t._go._active) for (const c of t._go._components) if (isA(c, kind)) out.push(c as T); return arrayFor(kind, out); }

  // --- messages ------------------------------------------------------------------------------

  /** Calls a method by name on every script of this object. */
  /** `options` 1: it doesn't matter if nobody has it. */
  SendMessage(method: string, value?: unknown, options = 0) { if (!this._tell(method, value) && !options) state.engine.warn(`SendMessage: '${this.name}' has no script with a method called '${method}'.`, this); }
  SendMessageUpwards(method: string, value?: unknown) { for (let t: Transform | null = this.transform; t; t = t._parent) t._go._tell(method, value); }
  BroadcastMessage(method: string, value?: unknown) { for (const g of [...this._live()._tree()]) if (g._active) g._tell(method, value); }
  private _tell(method: string, value: unknown): boolean { let found = false; for (const s of [...this._live()._components]) if ('Invoke' in s && callMethod(s as MonoBehaviour, method, value)) found = true; return found; }

  // --- finding --------------------------------------------------------------------------------------

  /** The first active object with this name, or path: `Find("Player/Camera")`. */
  static Find(name: string): GameObject | null {
    const path = name.split('/').filter(x => x), last = path[path.length - 1];
    for (const g of state.engine.scene.objects()) {
      if (!g._active || g._name !== last) continue;
      let t: Transform | null = g._t, i = path.length - 1; while (i > 0 && t) { t = t._parent; i--; if (t && t._go._name !== path[i]) t = null; }
      if (t && (name[0] !== '/' || !t._parent)) return g;
    }
    return null;
  }
  static FindWithTag(tag: string): GameObject | null { for (const g of state.engine.scene.objects()) if (g._active && g.tag === tag) return g; return null; }
  static FindGameObjectsWithTag(tag: string): GameObject[] { return arrayFor(GameObject, [...state.engine.scene.objects()].filter(g => g._active && g.tag === tag)); }

  /** A basic shape with a collider. Filled in by the renderer. */
  static CreatePrimitive: (type: number) => GameObject;

  /** Destroys right away, instead of at the end of the frame. */
  _destroyNow() { state.engine.life.destroy(this); }
}
