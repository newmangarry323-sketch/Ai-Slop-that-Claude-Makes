// Components: the parts an object is made of. Scripts are components too.
import type { Coroutine, Enumerator } from './coroutine';
import type { GameObject } from './gameobject';
import { alive, EngineObject, type Kind, state } from './object';
import type { Transform } from './transform';

export class Component extends EngineObject {
  _go!: GameObject;
  /** Working in the scene right now: its object is active and it is enabled. */
  _on = false;
  /** Its number in the file it is saved in. */
  _id = '';
  /** The placed prefab it came with, if any. */
  _instance: GameObject | null = null;

  get gameObject(): GameObject { return this._live()._go; }
  get transform(): Transform { return this._live()._go._t; }
  override get name(): string { return this._go ? this._go._name : this._name; }
  override set name(v: string) { this._go.name = v; }
  get tag() { return this.gameObject.tag; }
  set tag(v: string) { this.gameObject.tag = v; }

  CompareTag(tag: string) { return this.gameObject.CompareTag(tag); }
  GetComponent<T>(kind: Kind<T>) { return this.gameObject.GetComponent(kind); }
  TryGetComponent<T>(kind: Kind<T>, out: { v: T | null }) { return this.gameObject.TryGetComponent(kind, out); }
  GetComponents<T>(kind: Kind<T>) { return this.gameObject.GetComponents(kind); }
  GetComponentInChildren<T>(kind: Kind<T>, includeInactive = false) { return this.gameObject.GetComponentInChildren(kind, includeInactive); }
  GetComponentsInChildren<T>(kind: Kind<T>, includeInactive = false) { return this.gameObject.GetComponentsInChildren(kind, includeInactive); }
  GetComponentInParent<T>(kind: Kind<T>, includeInactive = false) { return this.gameObject.GetComponentInParent(kind, includeInactive); }
  GetComponentsInParent<T>(kind: Kind<T>, includeInactive = false) { return this.gameObject.GetComponentsInParent(kind, includeInactive); }
  SendMessage(method: string, value?: unknown, options = 0) { this.gameObject.SendMessage(method, value, options); }
  SendMessageUpwards(method: string, value?: unknown) { this.gameObject.SendMessageUpwards(method, value); }
  BroadcastMessage(method: string, value?: unknown) { this.gameObject.BroadcastMessage(method, value); }

  // For the engine's own components. These also run while editing, unlike a script's messages.
  /** It starts to count: put it into the physics world, the list of lights, and so on. */
  _attach() { }
  /** It stops counting. */
  _detach() { }
  /** Values were changed from outside: loaded from a file, or in the Inspector. */
  _changed() { }
  /** Whether it should be on when its object is. */
  _wanted() { return true; }
}

/** A component that can be switched on and off. */
export class Behaviour extends Component {
  _enabled = true;
  get enabled() { return this._enabled; }
  set enabled(v: boolean) { if (v === this._enabled) return; this._enabled = v; if (this._go) state.engine.life.refresh(this); }
  get isActiveAndEnabled() { return this._on; }
  override _wanted() { return this._enabled; }
}

/** What scripts inherit from. */
export class MonoBehaviour extends Behaviour {
  _awake = false;
  _started = false;

  StartCoroutine(routine: Enumerator | string, value: unknown = undefined): Coroutine | null { return state.engine.routines.start(this._live() as MonoBehaviour, routine, value); }
  StopCoroutine(which: Coroutine | Enumerator | string) { state.engine.routines.stop(this, which); }
  StopAllCoroutines() { state.engine.routines.stopAll(this); }
  Invoke(method: string, delay: number) { state.engine.timers.add(this, method, delay, 0); }
  InvokeRepeating(method: string, delay: number, every: number) { state.engine.timers.add(this, method, delay, every); }
  CancelInvoke(method: string | undefined = undefined) { state.engine.timers.cancel(this, method); }
  IsInvoking(method: string | undefined = undefined) { return state.engine.timers.has(this, method); }
}

/** Stands in for a script that isn't there (any more), so that nothing set on it gets lost. */
export class MissingScript extends Component {
  _saved: { id: string; type: string; script?: string } | null = null;
}
/** The name shown for a component. */
export const isScript = (c: Component): c is MonoBehaviour => c instanceof MonoBehaviour && alive(c);
