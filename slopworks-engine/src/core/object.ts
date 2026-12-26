// What everything in the engine has in common: a name, and that it can be destroyed.
import { Exception } from '../csharp/lib/exceptions';
import { Obj, type Type, typeOf } from '../csharp/runtime';
import type { Quaternion, Vector3 } from '../math/index';
import type { Engine } from './engine';
import type { Transform } from './transform';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Cls<T = any> = abstract new (...a: any[]) => T;
/** A class, or a type the way scripts pass one: `GetComponent<Light>()`. */
export type Kind<T = any> = Cls<T> | Type;

/** The engine that is running now. There is only ever one. */
export const state: { engine: Engine } = { engine: null! };

export class MissingReferenceException extends Exception { static override $full = 'Slopworks.MissingReferenceException'; }

let lastNumber = 0;
/** Scripts know this class as `Object`. */
export class EngineObject extends Obj {
  _name = '';
  /** Destroyed. Scripts see it as null from then on. */
  _dead = false;
  /** Which asset of the project this is, or '' for things made in a scene. */
  _asset = '';
  private readonly number = ++lastNumber;

  get name(): string { return this._name; }
  set name(v: string) { this._name = v; }
  GetInstanceID() { return this.number; }
  override GetHashCode() { return this.number; }
  override Equals(o: unknown) { return same(this, o as EngineObject | null); }
  override ToString() { return this._dead ? 'null' : `${this.name} (${typeOf(this).FullName})`; }
  /** Stops scripts that go on using something after it was destroyed. */
  protected _live(): this { if (this._dead) gone(this); return this; }
  /** Frees what JavaScript can't clean up by itself, such as textures on the graphics card. */
  _dispose() { }
  /** For Instantiate. Null: it can't be copied. */
  _copy(): EngineObject | null { return null; }

  // Filled in by lifecycle.ts and copy.ts, which know about scenes.
  static Instantiate: <T extends EngineObject>(original: T | null, place?: Vector3 | Transform | null, rotation?: Quaternion | boolean, parent?: Transform | null) => T;
  static Destroy: (o: EngineObject | null, delay?: number) => void;
  static DestroyImmediate: (o: EngineObject | null) => void;
  static DontDestroyOnLoad: (o: EngineObject) => void;
  static FindObjectOfType: <T>(kind: Kind<T>, includeInactive?: boolean) => T | null;
  static FindObjectsOfType: <T>(kind: Kind<T>, includeInactive?: boolean) => T[];
  /** `(kind, sort)` or `(kind, inactive, sort)`. They are always in the order of the Hierarchy. */
  static FindObjectsByType<T>(kind: Kind<T>, first: number, second: number | undefined = undefined): T[] { return EngineObject.FindObjectsOfType(kind, second !== undefined && first === 1); }
}

function gone(o: EngineObject): never {
  throw new MissingReferenceException().$ctor(`The ${typeOf(o).Name} '${o.name}' has been destroyed, but a script still uses it. Check that it isn't null first.`);
}
export const alive = (o: EngineObject | null | undefined): boolean => o !== null && o !== undefined && !o._dead;
/** `a == b` for engine objects: destroyed ones equal null. */
export const same = (a: EngineObject | null | undefined, b: EngineObject | null | undefined): boolean => a === b || (alive(a) ? a : null) === (alive(b) ? b : null);

/** Is this object of that class or type? */
export const isA = (o: object, kind: Kind): boolean => typeof kind === 'function' ? o instanceof kind : typeof kind.cls === 'function' && kind.kind === 'class' ? o instanceof kind.cls : kind.is(o);
export const classOf = <T>(kind: Kind<T>): Cls<T> => (typeof kind === 'function' ? kind : kind.cls) as Cls<T>;
/** A list to give to scripts: an array that knows what it holds. */
export const arrayFor = <T>(kind: Kind<T>, items: T[]): T[] => typeof kind === 'function' ? items : kind.from(items);
