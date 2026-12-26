// Rigidbody: with it, an object falls, bounces and can be pushed.
import { Component, state } from '../core/index';
import { Quaternion, Vector3 } from '../math/index';
import { core, f64 } from '../wasm';
import type { Collider } from './collider';
import { watched } from './watched';
import { AT, FREE, MOVED, PhysicsWorld } from './world';

const sub = (a: Vector3, b: Vector3) => new Vector3(a.x - b.x, a.y - b.y, a.z - b.z), cross = (a: Vector3, b: Vector3) => new Vector3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export class Rigidbody extends Component {
  declare mass: number;
  /** How fast it slows down by itself: 0 not at all. */
  declare linearDamping: number; declare angularDamping: number;
  declare useGravity: boolean;
  /** Moves only when a script tells it to. Nothing can push it, but it pushes others. */
  declare isKinematic: boolean;
  /** Directions it can't move in or turn around: see RigidbodyConstraints. */
  declare constraints: number;
  declare maxAngularVelocity: number;
  /** 1: shown in between two steps of physics, so that it moves smoothly. 0: not. */
  interpolation = 1;
  /** Only there because scripts for Unity set it: fast things never go through walls here. */
  collisionDetectionMode = 0;
  /** Its number in the core, or -1. */
  _i = -1;
  _stale = false;
  /** Shown somewhere in between, not where it really is. */
  _shown = false;
  /** The place it was given last: position, rotation. */
  readonly _last = new Float64Array(7);
  /** Its speed, while it isn't in the world: 3 numbers for moving, 3 for turning. */
  private kept = new Float64Array(6);
  private middle: Vector3 | null = null;

  override _attach() {
    const w = PhysicsWorld.now, t = this._go._t; (t._watch ??= []).push(this); this._i = w.addBody(this); this._stale = this._shown = false; this.apply(w); if (this.middle) this.centerOfMass = this.middle; this._last.fill(NaN); this._stale = true; this._sync(); f64().set(this.kept, w.slot(this._i) + AT.vel); w.regroup(this._go);
  }
  override _detach() { const w = PhysicsWorld.now, t = this._go._t, s = w.slot(this._i); this.kept.set(f64().subarray(s + AT.vel, s + AT.vel + 6)); t._watch = t._watch!.filter(x => x !== this); w.dropBody(this._i); this._i = -1; w.regroup(this._go); }
  override _changed() { if (this._on) this.apply(PhysicsWorld.now); }
  private apply(w: PhysicsWorld) {
    core.body_set(w.at, this._i, this.isKinematic ? MOVED : FREE, this.mass, this.linearDamping, this.angularDamping, this.useGravity ? 1 : 0, this.constraints >> 1 & 63, this.maxAngularVelocity);
    if (this.isKinematic) f64().fill(0, w.slot(this._i) + AT.vel, w.slot(this._i) + AT.vel + 6);
  }
  _onMove() { PhysicsWorld.now.bodyMoved(this); }
  /** Takes over the place of its object, after a script or a parent moved that. */
  _sync() {
    if (!this._on || !this._stale) return; this._stale = false;
    const w = PhysicsWorld.now, p = this._go._t.position, q = this._go._t.rotation, l = this._last, F = f64(), s = w.slot(this._i), here = Math.abs(p.x - l[0]) + Math.abs(p.y - l[1]) + Math.abs(p.z - l[2]) < 1e-7 * (1 + Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z)), turned = !(Math.abs(q.x * l[3] + q.y * l[4] + q.z * l[5] + q.w * l[6]) > 1 - 1e-12);
    if (here && !turned) return; if (!here) { F[s] = p.x; F[s + 1] = p.y; F[s + 2] = p.z; } if (turned) { F[s + 3] = q.x; F[s + 4] = q.y; F[s + 5] = q.z; F[s + 6] = q.w; } l.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w]); core.body_moved(w.at, this._i); w.jumped(this._i);
  }
  /** Its numbers, up to date. */
  private get at() { const w = PhysicsWorld.now; if (this._stale) this._sync(); return w.slot(this._i); }
  private vector(k: number) { if (this._i < 0) { const o = k - AT.vel; return o < 6 && o >= 0 ? new Vector3(this.kept[o], this.kept[o + 1], this.kept[o + 2]) : this.transform.position; } const s = this.at + k, F = f64(); return new Vector3(F[s], F[s + 1], F[s + 2]); }
  private setVector(k: number, v: Vector3) {
    if (!Number.isFinite(v.x + v.y + v.z)) { state.engine.warn(`The speed of '${this.name}' can't be ${v.ToString()}. Look for a division by zero in the calculation.`, this); return; }
    if (this._i < 0) { this.kept.set([v.x, v.y, v.z], k - AT.vel); return; } if (this.isKinematic) return; const s = this.at + k, F = f64(); F[s] = v.x; F[s + 1] = v.y; F[s + 2] = v.z; if (v.x || v.y || v.z) core.body_wake(PhysicsWorld.now.at, this._i);
  }

  get linearVelocity() { return this.vector(AT.vel); } set linearVelocity(v: Vector3) { this.setVector(AT.vel, v); }
  /** Radians per second around each axis. */
  get angularVelocity() { return this.vector(AT.ang); } set angularVelocity(v: Vector3) { this.setVector(AT.ang, v); }
  // The names from before Unity 6.
  get velocity() { return this.linearVelocity; } set velocity(v: Vector3) { this.linearVelocity = v; }
  get drag() { return this.linearDamping; } set drag(v: number) { this.linearDamping = v; }
  get angularDrag() { return this.angularDamping; } set angularDrag(v: number) { this.angularDamping = v; }
  get freezeRotation() { return (this.constraints & 112) === 112; } set freezeRotation(v: boolean) { this.constraints = v ? this.constraints | 112 : this.constraints & ~112; }

  /** Where it really is. The object may be shown a bit behind: see `interpolation`. */
  get position() { return this.vector(AT.pos); }
  set position(v: Vector3) { this.transform.position = v; this._sync(); }
  get rotation() { if (this._i < 0) return this.transform.rotation; const s = this.at + AT.rot, F = f64(); return new Quaternion(F[s], F[s + 1], F[s + 2], F[s + 3]); }
  set rotation(q: Quaternion) { this.transform.rotation = q; this._sync(); }
  /** Moves there during the next step, and takes along or pushes what is in the way. For kinematic bodies. */
  MovePosition(p: Vector3) { if (!this.isKinematic || this._i < 0) { this.position = p; return; } const s = this.plan(), F = f64(); F[s + AT.to] = p.x; F[s + AT.to + 1] = p.y; F[s + AT.to + 2] = p.z; }
  MoveRotation(q: Quaternion) { if (!this.isKinematic || this._i < 0) { this.rotation = q; return; } const n = q.normalized, s = this.plan(), F = f64(); F[s + AT.toRot] = n.x; F[s + AT.toRot + 1] = n.y; F[s + AT.toRot + 2] = n.z; F[s + AT.toRot + 3] = n.w; }
  Move(p: Vector3, q: Quaternion) { this.MovePosition(p); this.MoveRotation(q); }
  private plan() { const s = this.at, F = f64(); if (!F[s + AT.planned]) { F.copyWithin(s + AT.to, s, s + 7); F[s + AT.planned] = 1; } return s; }

  // --- pushing ------------------------------------------------------------------------------------------

  /** `mode`: 0 force, over time; 1 impulse, at once; 2 change of speed and 5 acceleration, both whatever it weighs. */
  AddForce(f: Vector3, mode = 0) { this.push(f, Vector3.zero, mode); }
  AddTorque(t: Vector3, mode = 0) { this.push(Vector3.zero, t, mode); }
  AddRelativeForce(f: Vector3, mode = 0) { this.push(Quaternion.op_Multiply(this.rotation, f) as Vector3, Vector3.zero, mode); }
  AddRelativeTorque(t: Vector3, mode = 0) { this.push(Vector3.zero, Quaternion.op_Multiply(this.rotation, t) as Vector3, mode); }
  /** A push at a point in the world. Off the middle it makes the body turn. */
  AddForceAtPosition(f: Vector3, p: Vector3, mode = 0) { this.push(f, cross(sub(p, this.worldCenterOfMass), f), mode); }
  /** Away from a point, weaker further away, nothing beyond `radius` (0: the same everywhere). `up` moves the point down, so that things fly higher. */
  AddExplosionForce(force: number, p: Vector3, radius: number, up = 0, mode = 0) {
    let near = this.worldCenterOfMass, best = Infinity; for (const c of this.shapes()) { const q = c.ClosestPoint(p), d = sub(q, p).sqrMagnitude; if (d < best) { best = d; near = q; } }
    const far = Math.sqrt(sub(near, p).sqrMagnitude), k = radius > 0 ? 1 - far / radius : 1; if (k <= 0) return; let d = sub(near, new Vector3(p.x, p.y - up, p.z)); if (d.sqrMagnitude < 1e-8) d = sub(this.worldCenterOfMass, new Vector3(p.x, p.y - up, p.z)); if (d.sqrMagnitude < 1e-8) d = Vector3.up;
    const n = d.normalized; this.AddForceAtPosition(new Vector3(n.x * force * k, n.y * force * k, n.z * force * k), near, mode);
  }
  private push(f: Vector3, t: Vector3, mode: number) { if (this._i < 0 || this.isKinematic) return; void this.at; core.body_push(PhysicsWorld.now.at, this._i, f.x, f.y, f.z, t.x, t.y, t.z, mode); }
  private shapes(): Collider[] { const w = PhysicsWorld.now; w.sync(); return w.colliders.filter((c): c is Collider => c?._body === this); }

  // --- the rest -----------------------------------------------------------------------------------------------

  /** Where its weight is, on its object. Worked out from its colliders, unless a script sets it. */
  get centerOfMass() { const c = this.worldCenterOfMass; return Quaternion.op_Multiply(Quaternion.Inverse(this.rotation), sub(c, this.position)) as Vector3; }
  set centerOfMass(v: Vector3) { this.middle = v.$clone(); if (this._i >= 0) core.body_center(PhysicsWorld.now.at, this._i, 1, v.x, v.y, v.z); }
  ResetCenterOfMass() { this.middle = null; if (this._i >= 0) core.body_center(PhysicsWorld.now.at, this._i, 0, 0, 0, 0); }
  get worldCenterOfMass() { if (this._i < 0) return this.transform.position; PhysicsWorld.now.sync(); return this.vector(AT.com); }
  /** How fast a point of it moves. */
  GetPointVelocity(p: Vector3) { const v = this.linearVelocity, r = cross(this.angularVelocity, sub(p, this.worldCenterOfMass)); return new Vector3(v.x + r.x, v.y + r.y, v.z + r.z); }
  GetRelativePointVelocity(p: Vector3) { return this.GetPointVelocity(this.transform.TransformPoint(p)); }
  /** Things that lie still fall asleep, to save work. They wake up when something touches them. */
  IsSleeping() { return this._i >= 0 && !this.isKinematic && f64()[this.at + AT.awake] === 0; }
  Sleep() { if (this._i < 0 || this.isKinematic) return; const s = this.at, F = f64(); F.fill(0, s + AT.vel, s + AT.vel + 6); F[s + AT.awake] = 0; }
  WakeUp() { if (this._i >= 0) core.body_wake(PhysicsWorld.now.at, this._i); }
}
watched(Rigidbody, { mass: 1, linearDamping: 0, angularDamping: 0.05, useGravity: true, isKinematic: false, constraints: 0, maxAngularVelocity: 50 });
