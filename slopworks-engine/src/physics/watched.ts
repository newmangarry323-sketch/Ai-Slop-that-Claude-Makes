import { Quaternion, Vector3 } from '../math/index';
/** Gives a class properties that call `_changed` when they are set. Values are copied on the way in and out. */
export function watched(cls: { prototype: object }, values: Record<string, unknown>) {
  for (const [name, first] of Object.entries(values)) {
    const own = '_v_' + name, value = first instanceof Vector3 || first instanceof Quaternion; Object.defineProperty(cls.prototype, own, { value: first, writable: true });
    Object.defineProperty(cls.prototype, name, {
      configurable: true, get(this: Record<string, unknown>) { return value ? (this[own] as Vector3).$clone() : this[own]; },
      set(this: Record<string, unknown> & { _changed(): void }, v: unknown) { if (v === this[own]) return; this[own] = value ? (v as Vector3).$clone() : v; this._changed(); },
    });
  }
}
