// CharacterController: a body for people. It walks along walls and up steps, and only moves when a script says so.
import { Time } from '../core/index';
import { MonoBehaviour, send, state } from '../core/index';
import { Vector3 } from '../math/index';
import { core, f64 } from '../wasm';
import { Collider } from './collider';
import { ControllerColliderHit } from './collision';
import { watched } from './watched';
import { MOVED, NONE, PhysicsWorld } from './world';

export class CharacterController extends Collider {
  declare center: Vector3; declare radius: number; declare height: number;
  /** Steeper than this can't be walked up, in degrees. */
  slopeLimit = 45;
  /** Steps up to this height are climbed. */
  stepOffset = 0.3;
  /** Only there because scripts for Unity set it. */
  skinWidth = 0.08; minMoveDistance = 0;
  /** What the last Move touched: 1 sides, 2 above, 4 below. */
  collisionFlags = 0;
  protected readonly kind = 1;
  private own = -1; private speed = new Vector3(0, 0, 0); private fall = 0; private big = new Vector3(0.5, 0.5, 0); private mid = new Vector3(0, 0, 0);

  get isGrounded() { return (this.collisionFlags & 4) !== 0; }
  /** How fast the last Move really was. */
  get velocity() { return this.speed.$clone(); }
  override _detach() { super._detach(); if (this.own >= 0) PhysicsWorld.now.dropBody(this.own); this.own = -1; this.collisionFlags = 0; this.fall = 0; this.speed.Set(0, 0, 0); }
  override _onMove() { const w = PhysicsWorld.now; if (w.writing !== this) w.colliderMoved(this); }
  protected override _owner() { return null; }
  protected _measure(s: Vector3, o: { size: Vector3 }) { const r = Math.max(0.01, this.radius * Math.max(s.x, s.z)); o.size.Set(r, Math.max(0, this.height * s.y / 2 - r), 0); }
  override _sync() {
    if (!this._on || !this._stale) return; this._stale = false;
    const w = PhysicsWorld.now, t = this._go._t, s = t.lossyScale, o = { size: this.big }, p = this.mid = t.TransformPoint(this.center); this._measure(new Vector3(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)), o);
    if (this.own < 0) { this.own = w.addBody(null); core.body_set(w.at, this.own, MOVED, 1, 0, 0, 0, 0, 1); }
    const at = w.slot(this.own); f64().set([p.x, p.y, p.z, 0, 0, 0, 1], at); core.body_moved(w.at, this.own);
    if (this._shape < 0) { this._shape = core.shape_new(w.at, this.own, 1, o.size.x, o.size.y, 0, 0, 0, 0, 0, 0, 0, 1, this._go.layer, this.isTrigger ? 1 : 0); w.colliders[this._shape] = this; } else core.shape_move(w.at, this._shape, this.own, o.size.x, o.size.y, 0, 0, 0, 0, 0, 0, 0, 1);
    const m = this.sharedMaterial; core.shape_set(w.at, this._shape, this._go.layer, this.isTrigger ? 1 : 0, m?.staticFriction ?? 0.6, m?.dynamicFriction ?? 0.6, m?.bounciness ?? 0, m?.frictionCombine ?? 0, m?.bounceCombine ?? 0);
  }

  /** Moves by this much, as far as there is room. Gravity isn't added: that is up to the script. */
  Move(motion: Vector3): number {
    if (!this._on || !Number.isFinite(motion.x + motion.y + motion.z)) return 0;
    const w = this._now(); w.sync(); const p = this.mid, s = Math.abs(this._go._t.lossyScale.y); core.walk(w.at, this._shape, p.x, p.y, p.z, motion.x, motion.y, motion.z, this.big.x, this.big.y, Math.max(0, this.stepOffset) * s, Math.cos(Math.min(89, this.slopeLimit) * Math.PI / 180));
    const h = core.hits(w.at) / 8; let F = f64(); const nx = F[h + 2], ny = F[h + 3], nz = F[h + 4], count = F[h + 9]; this.collisionFlags = F[h + 8]; const listeners = this._go._components.filter(c => c instanceof MonoBehaviour && 'OnControllerColliderHit' in c) as MonoBehaviour[], hits: ControllerColliderHit[] = [];
    if (listeners.length) for (let i = 1; i <= count; i++) { const k = h + i * 12, o = w.colliders[F[k]]; if (!o) continue; const x = new ControllerColliderHit(this, o); x.point.Set(F[k + 2], F[k + 3], F[k + 4]); x.normal.Set(F[k + 5], F[k + 6], F[k + 7]); x.moveDirection.Set(F[k + 8], F[k + 9], F[k + 10]); x.moveLength = motion.magnitude; hits.push(x); }
    const t = this._go._t, dt = Time.deltaTime || 1, d = new Vector3(nx - p.x, ny - p.y, nz - p.z), at = t.position; this.speed.Set(d.x / dt, d.y / dt, d.z / dt);
    if (d.x || d.y || d.z) { w.writing = this; t.position = new Vector3(at.x + d.x, at.y + d.y, at.z + d.z); w.writing = null; p.Set(nx, ny, nz); const b = w.slot(this.own); F = f64(); F[b] = nx; F[b + 1] = ny; F[b + 2] = nz; core.body_moved(w.at, this.own); }
    for (const x of hits) for (const l of listeners) if (l._on) send(state.engine, l, 'OnControllerColliderHit', x);
    return this.collisionFlags;
  }
  /** Walks at this speed, in m/s, and falls by itself. Call it once per frame. */
  SimpleMove(speed: Vector3): boolean {
    const dt = Time.deltaTime; this.fall = this.isGrounded ? -1 : this.fall + PhysicsWorld.now.gravity[1] * dt; this.Move(new Vector3(speed.x * dt, this.fall * dt, speed.z * dt)); return this.isGrounded;
  }
}
watched(CharacterController, { center: new Vector3(0, 0, 0), radius: 0.5, height: 2 });
void NONE;
