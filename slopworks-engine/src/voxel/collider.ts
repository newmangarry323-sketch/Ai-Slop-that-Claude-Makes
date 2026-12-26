import { Collider, PhysicsWorld } from '../physics/index';
import type { Vector3 } from '../math/index';
import { core } from '../wasm';

/** Stands for the whole block world in physics. The block world makes it by itself: it isn't in the list of components. */
export class BlockCollider extends Collider {
  readonly _blocks = true;
  protected readonly kind = 4;
  constructor(private readonly world: number) { super(); }
  protected _measure(_: Vector3, o: { size: Vector3 }) { o.size.Set(1, 1, 1); }
  protected override _owner() { return null; }
  protected override _upload(w: PhysicsWorld, _: Vector3, isNew: boolean) { if (isNew) { core.world_blocks(w.at, this.world, this._shape); current.set(w, [...(current.get(w) ?? []), this]); } }
  override _detach() {
    const w = PhysicsWorld.now, rest = (current.get(w) ?? []).filter(c => c !== this); current.set(w, rest); super._detach();
    const last = rest[rest.length - 1]; core.world_blocks(w.at, last?.world ?? 0, last?._shape ?? 0);
  }
}
/** Block worlds in the order in which they came. Things collide with the last one. */
const current = new WeakMap<PhysicsWorld, BlockCollider[]>();
