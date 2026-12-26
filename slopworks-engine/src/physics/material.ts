import { EngineObject } from '../core/index';
import { watched } from './watched';

/** How slippery and how bouncy a collider is. */
export class PhysicsMaterial extends EngineObject {
  /** Friction while something slides, and while it lies still. 0 is ice, 1 is rubber. */
  declare dynamicFriction: number; declare staticFriction: number;
  /** 0 doesn't bounce, 1 keeps all of its speed. */
  declare bounciness: number;
  /** How it works together with the material of the other thing: 0 average, 1 multiply, 2 the smaller one, 3 the larger one. */
  declare frictionCombine: number; declare bounceCombine: number;
  readonly _users = new Set<{ _changed(): void }>();
  constructor(name = '') { super(); this._name = name; }
  _changed() { for (const c of this._users) c._changed(); }
  override _copy() { const m = new PhysicsMaterial(this._name); for (const k of Object.keys(START) as (keyof typeof START)[]) m[k] = this[k]; return m; }
}
const START = { dynamicFriction: 0.6, staticFriction: 0.6, bounciness: 0, frictionCombine: 0, bounceCombine: 0 };
watched(PhysicsMaterial, START);
