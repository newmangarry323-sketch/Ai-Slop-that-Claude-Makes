// Colliders: the shapes that physics uses. They don't have to look like what one sees.
import { Behaviour, state, type Transform } from '../core/index';
import { Bounds, Quaternion, type Ray, type Ref, Vector3 } from '../math/index';
import { type Mesh, MeshFilter } from '../render/index';
import { core, f64, u32 } from '../wasm';
import type { RaycastHit } from './collision';
import { PhysicsMaterial } from './material';
import { readHit } from './physics';
import { Rigidbody } from './rigidbody';
import { watched } from './watched';
import { NONE, PhysicsWorld } from './world';

/** Turns the y axis into the x or the z axis. */
const TURNS = [new Quaternion(0, 0, -Math.SQRT1_2, Math.SQRT1_2), Quaternion.identity, new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2)];
const plain = new PhysicsMaterial('Default');
export abstract class Collider extends Behaviour {
  /** Things go through, and scripts are told about it. */
  declare isTrigger: boolean;
  /** The shape's number in the core, or -1. */
  _shape = -1;
  _stale = false;
  _body: Rigidbody | null = null;
  private stuff: PhysicsMaterial | null = null;
  private readonly sent = new Float64Array(16);
  /** Which kind of shape: 0 ball, 1 capsule, 2 box, 3 mesh, 4 blocks. */
  protected abstract readonly kind: number;
  /** Fills in how large it is and where its middle is, on its object. `s`: how much that is stretched. */
  protected abstract _measure(s: Vector3, out: { size: Vector3; center: Vector3; turn: Quaternion | null }): void;

  get sharedMaterial(): PhysicsMaterial | null { return this.stuff; }
  set sharedMaterial(m: PhysicsMaterial | null) { if (m === this.stuff) return; this.stuff?._users.delete(this); this.stuff = m; if (this._on) m?._users.add(this); this._changed(); }
  /** Its own copy: changing it doesn't change other colliders. */
  get material(): PhysicsMaterial { const m = this.stuff; if (m && !m._asset) return m; const c = m ? m._copy() : new PhysicsMaterial(); c._name = (m?._name ?? 'Default') + ' (Instance)'; this.sharedMaterial = c; return c; }
  set material(m: PhysicsMaterial | null) { this.sharedMaterial = m; }
  get attachedRigidbody(): Rigidbody | null { this._now(); return this._body; }

  override _attach() { const t = this._go._t; (t._watch ??= []).push(this); this.stuff?._users.add(this); this._stale = false; PhysicsWorld.now.colliderMoved(this); }
  override _detach() {
    const t = this._go._t, w = PhysicsWorld.now; t._watch = t._watch!.filter(x => x !== this); this.stuff?._users.delete(this); this._body = null;
    if (this._shape >= 0) { core.shape_drop(w.at, this._shape); w.colliders[this._shape] = null; this._shape = -1; }
  }
  override _changed() { if (this._on) PhysicsWorld.now.colliderMoved(this); }
  _onMove() { const w = PhysicsWorld.now; if (!w.writing || !this._body) w.colliderMoved(this); }
  /** Makes sure that physics knows where it is. */
  _now(): PhysicsWorld { const w = PhysicsWorld.now; if (this._on && this._stale) w.sync(); return w; }

  _sync() {
    if (!this._on || !this._stale) return; this._stale = false;
    const w = PhysicsWorld.now, t = this._go._t, body = this._body = this._owner(t), s = t.lossyScale, out = { size: new Vector3(0, 0, 0), center: new Vector3(0, 0, 0), turn: null as Quaternion | null }, m = this.stuff && !this.stuff._dead ? this.stuff : plain;
    s.Set(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)); this._measure(s, out); let p = out.center, q = out.turn ?? Quaternion.identity;
    if (body) {
      const top = body._go._t; for (let x = t; x !== top; x = x._parent!) { p = Vector3.op_Addition(Quaternion.op_Multiply(x._q, new Vector3(p.x * x._s.x, p.y * x._s.y, p.z * x._s.z)) as Vector3, x._p); q = Quaternion.op_Multiply(x._q, q) as Quaternion; }
      const k = top.lossyScale; p = new Vector3(p.x * k.x, p.y * k.y, p.z * k.z); void t._matrix;
    } else { p = t.TransformPoint(p); q = Quaternion.op_Multiply(t.rotation, q) as Quaternion; }
    const now = [body ? body._i : NONE, out.size.x, out.size.y, out.size.z, p.x, p.y, p.z, q.x, q.y, q.z, q.w], look = [this._go.layer, this.isTrigger ? 1 : 0, m.staticFriction, m.dynamicFriction, m.bounciness], old = this.sent, isNew = this._shape < 0;
    if (isNew) { this._shape = core.shape_new(w.at, now[0], this.kind, now[1], now[2], now[3], now[4], now[5], now[6], now[7], now[8], now[9], now[10], look[0], look[1]); w.colliders[this._shape] = this; }
    else if (now.some((x, i) => Math.abs(x - old[i]) > 1e-9 * (1 + Math.abs(x)))) core.shape_move(w.at, this._shape, now[0], now[1], now[2], now[3], now[4], now[5], now[6], now[7], now[8], now[9], now[10]);
    old.set(now); this._upload(w, s, isNew);
    if (isNew || look.some((x, i) => x !== old[11 + i]) || this.mixes !== m.frictionCombine + m.bounceCombine * 4) { core.shape_set(w.at, this._shape, look[0], look[1], look[2], look[3], look[4], m.frictionCombine, m.bounceCombine); this.mixes = m.frictionCombine + m.bounceCombine * 4; old.set(look, 11); }
  }
  private mixes = -1;
  protected _upload(_w: PhysicsWorld, _s: Vector3, _isNew: boolean) { }
  /** The Rigidbody it belongs to: on the same object, or the nearest one above. */
  protected _owner(t: Transform): Rigidbody | null { for (let x: Transform | null = t; x; x = x._parent) for (const c of x._go._components) if (c instanceof Rigidbody && c._on) return c; return null; }

  /** The box around it in the world. */
  get bounds(): Bounds { const w = this._now(), b = new Bounds(); if (this._shape < 0) return b; core.shape_bounds(w.at, this._shape); const F = f64(), h = core.hits(w.at) / 8; b.SetMinMax(new Vector3(F[h + 2], F[h + 3], F[h + 4]), new Vector3(F[h + 5], F[h + 6], F[h + 7])); return b; }
  /** The point of it that is nearest to `p`, or `p` itself if that is inside. */
  ClosestPoint(p: Vector3): Vector3 { const w = this._now(); if (this._shape < 0) return p.$clone(); core.shape_closest(w.at, this._shape, p.x, p.y, p.z); const F = f64(), h = core.hits(w.at) / 8; return new Vector3(F[h + 2], F[h + 3], F[h + 4]); }
  ClosestPointOnBounds(p: Vector3): Vector3 { return this.bounds.ClosestPoint(p); }
  /** A ray that only looks at this collider. */
  Raycast(ray: Ray, hit: Ref<RaycastHit>, maxDistance = Infinity): boolean {
    const w = this._now(), { origin: o, direction: d } = ray, n = this._shape < 0 ? 0 : core.shape_ray(w.at, this._shape, o.x, o.y, o.z, d.x, d.y, d.z, Math.min(maxDistance, 1e7)); hit.v = readHit(w, n ? 0 : -1); return n > 0;
  }
}
watched(Collider, { isTrigger: false });

export class BoxCollider extends Collider {
  declare center: Vector3; declare size: Vector3;
  protected readonly kind = 2;
  protected _measure(s: Vector3, o: { size: Vector3; center: Vector3 }) { const h = this.size; o.size = new Vector3(Math.abs(h.x) * s.x / 2, Math.abs(h.y) * s.y / 2, Math.abs(h.z) * s.z / 2); o.center = this.center; }
}
watched(BoxCollider, { center: new Vector3(0, 0, 0), size: new Vector3(1, 1, 1) });

export class SphereCollider extends Collider {
  declare center: Vector3; declare radius: number;
  protected readonly kind = 0;
  protected _measure(s: Vector3, o: { size: Vector3; center: Vector3 }) { o.size.x = Math.max(0, this.radius) * Math.max(s.x, s.y, s.z); o.center = this.center; }
}
watched(SphereCollider, { center: new Vector3(0, 0, 0), radius: 0.5 });

export class CapsuleCollider extends Collider {
  declare center: Vector3; declare radius: number; declare height: number;
  /** Which way it is long: 0 x, 1 y, 2 z. */
  declare direction: number;
  protected readonly kind = 1;
  protected _measure(s: Vector3, o: { size: Vector3; center: Vector3; turn: Quaternion | null }) {
    const d = this.direction, [long, a, b] = d === 0 ? [s.x, s.y, s.z] : d === 2 ? [s.z, s.x, s.y] : [s.y, s.x, s.z], r = Math.max(0, this.radius) * Math.max(a, b); o.size.Set(r, Math.max(0, this.height * long / 2 - r), 0); o.center = this.center; o.turn = d === 1 ? null : TURNS[d];
  }
}
watched(CapsuleCollider, { center: new Vector3(0, 0, 0), radius: 0.5, height: 2, direction: 1 });

/** Takes the shape of a mesh, triangle by triangle. For things that stand still: ground, walls, buildings. */
export class MeshCollider extends Collider {
  declare sharedMesh: Mesh | null;
  protected readonly kind = 3;
  private uploaded = ''; private warned = false;
  override _attach() { if (!this.sharedMesh) this.sharedMesh = this._go.GetComponent(MeshFilter)?.sharedMesh ?? null; super._attach(); }
  protected _measure() { }
  protected override _upload(w: PhysicsWorld, _: Vector3, isNew: boolean) {
    const m = this.sharedMesh && !this.sharedMesh._dead ? this.sharedMesh : null, s = this._go._t.lossyScale, key = m ? `${m.GetInstanceID()} ${m._version} ${s.x.toFixed(6)} ${s.y.toFixed(6)} ${s.z.toFixed(6)}` : '';
    if (this._body && !this._body.isKinematic && !this.warned) { this.warned = true; state.engine.warn(`'${this.name}' has a MeshCollider and falls, because of the Rigidbody on '${this._body.name}'. Meshes don’t notice other meshes. Use box, sphere or capsule colliders instead, or switch on Is Kinematic.`, this); }
    if (key === this.uploaded && !isNew) return; this.uploaded = key; const pos = m?._pos ?? new Float32Array(0), index = m?._index ?? new Uint32Array(0), a = core.take(pos.length * 8), b = core.take(index.length * 4), F = f64(), U = u32(), k = [s.x, s.y, s.z], flip = s.x * s.y * s.z < 0;
    for (let i = 0; i < pos.length; i++) F[a / 8 + i] = pos[i] * k[i % 3]; for (let i = 0; i < index.length; i++) U[b / 4 + i] = index[flip ? i - i % 3 + [0, 2, 1][i % 3] : i];
    core.shape_mesh(w.at, this._shape, a, pos.length / 3, b, index.length); core.give(a, pos.length * 8); core.give(b, index.length * 4);
  }
}
watched(MeshCollider, { sharedMesh: null });
