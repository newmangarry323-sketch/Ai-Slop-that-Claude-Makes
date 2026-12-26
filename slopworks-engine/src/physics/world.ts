// Keeps the engine's objects and the physics world in Rust (core/src/physics) in step.
import { type Component, type Engine, type GameObject, MonoBehaviour, send, state, type System } from '../core/index';
import { core, f64, why } from '../wasm';
import type { Collider } from './collider';
import { Collision, ContactPoint } from './collision';
import type { Rigidbody } from './rigidbody';

/** Where a body's numbers are, counted from its start. The same order as `Body` in core/src/physics/mod.rs. */
export const AT = { pos: 0, rot: 3, vel: 7, ang: 10, awake: 19, to: 20, toRot: 23, planned: 27, com: 28 };
export const NONE = 0xffffffff;
/** For bodies: moved by plan, or falling freely. */
export const MOVED = 1, FREE = 2;

const forgotten = new FinalizationRegistry<number>(w => core.world_drop(w));
export class PhysicsWorld implements System {
  readonly at = core.world_new();
  readonly colliders: (Collider | null)[] = [];
  readonly bodies: (Rigidbody | null)[] = [];
  /** The body that physics is moving right now. */
  writing: object | null = null;
  gravity: [number, number, number];
  private movedColliders: Collider[] = [];
  private movedBodies: Rigidbody[] = [];
  private again: Rigidbody[] = [];
  private readonly size = core.body_size() / 8;
  private base = 0;
  /** The place of every body before the last step: 7 numbers each. */
  private before7 = new Float64Array(0);
  private broken = false;

  constructor(private readonly engine: Engine) { forgotten.register(this, this.at); this.gravity = [...engine.project.settings.gravity]; this.reset(); }
  static get now(): PhysicsWorld { return state.engine.part(PhysicsWorld); }

  reset() { this.setGravity(this.engine.project.settings.gravity); for (let i = 0; i < 32; i++) core.layers(this.at, i, -1); }
  setGravity(g: readonly number[]) { this.gravity = [g[0], g[1], g[2]]; core.gravity(this.at, g[0], g[1], g[2]); }

  // --- bodies -------------------------------------------------------------------------------------

  addBody(b: Rigidbody | null): number { const i = core.body_new(this.at); this.bodies[i] = b; this.base = core.bodies(this.at) / 8; return i; }
  dropBody(i: number) { core.body_drop(this.at, i); this.bodies[i] = null; }
  /** Where the numbers of a body start in `f64()`. */
  slot(i: number) { return this.base + i * this.size; }
  private grow() { if (this.before7.length < this.bodies.length * 7) { const n = new Float64Array(this.bodies.length * 14); n.set(this.before7); this.before7 = n; } return this.before7; }
  /** A jump: nothing is shown in between. */
  jumped(i: number) { const s = this.slot(i); this.grow().set(f64().subarray(s, s + 7), i * 7); }

  // --- keeping up with the scene --------------------------------------------------------------------

  colliderMoved(c: Collider) { if (c._stale) return; c._stale = true; this.movedColliders.push(c); }
  bodyMoved(b: Rigidbody) { if (this.writing === b) return; if (this.writing && !b.isKinematic) { this.again.push(b); return; } if (b._stale) return; b._stale = true; this.movedBodies.push(b); }
  /** The colliders under an object may have got another body, or none. */
  regroup(g: GameObject) { for (const x of g._tree()) for (const c of x._components) if (c._on && '_shape' in c) this.colliderMoved(c as unknown as Collider); }
  /** Tells the physics world what was moved or changed since the last time. */
  sync() {
    if (this.movedBodies.length) for (const b of this.movedBodies.splice(0)) b._sync();
    if (this.movedColliders.length) for (const c of this.movedColliders.splice(0)) c._sync();
  }

  // --- time ---------------------------------------------------------------------------------------------

  /** Before FixedUpdate: puts things where they really are, for scripts that look. */
  before() { this.sync(); for (const b of this.bodies) if (b?._shown) { b._shown = false; this.put(b, f64(), this.slot(b._i)); } this.settle(); }
  fixed(dt: number) {
    if (this.broken) return;
    this.sync();
    const n = this.bodies.length, old = this.grow(); let F = f64();
    for (let i = 0; i < n; i++) if (this.bodies[i]) { const s = this.slot(i); for (let k = 0; k < 7; k++) old[i * 7 + k] = F[s + k]; }
    try { core.step(this.at, dt); } catch (e) { this.broken = true; this.engine.fail(new Error(`Physics had to stop: ${why() || String(e)}`), null); return; }
    F = f64();
    for (let i = 0; i < n; i++) { const b = this.bodies[i]; if (b && this.moves(F, i)) this.put(b, F, this.slot(i)); }
    this.settle(); this.tell();
  }
  /** Before Update: shows things in between the last two steps, so that they move smoothly at any frame rate. */
  between(part: number) {
    this.sync(); const F = f64(), old = this.before7;
    for (const b of this.bodies) {
      if (!b || b.interpolation !== 1) continue;
      const i = b._i, s = this.slot(i); if (!this.moves(F, i)) { if (b._shown) { b._shown = false; this.put(b, F, s); } continue; }
      const o = i * 7, l = lerped; let d = 0; for (let k = 3; k < 7; k++) d += old[o + k] * F[s + k];
      for (let k = 0; k < 7; k++) l[k] = old[o + k] + ((k > 2 && d < 0 ? -F[s + k] : F[s + k]) - old[o + k]) * part;
      const q = 1 / (Math.hypot(l[3], l[4], l[5], l[6]) || 1); for (let k = 3; k < 7; k++) l[k] *= q;
      b._shown = true; this.put(b, l, 0);
    }
    this.settle();
  }
  private moves(F: Float64Array, i: number) { const s = this.slot(i), o = i * 7, old = this.before7; for (let k = 0; k < 7; k++) if (F[s + k] !== old[o + k]) return true; return false; }
  /** Moves an object to where its body is. */
  private put(b: Rigidbody, a: Float64Array, s: number) {
    this.writing = b; b._go._t._put(a[s], a[s + 1], a[s + 2], a[s + 3], a[s + 4], a[s + 5], a[s + 6]); this.writing = null; const l = b._last; for (let k = 0; k < 7; k++) l[k] = a[s + k];
  }
  /** Bodies that hang on other bodies were moved with them. They have a place of their own. */
  private settle() { for (let n = 0; this.again.length && n < 1000; n++) { const b = this.again.pop()!; if (b._on) this.put(b, b._shown ? b._last.slice() : f64(), b._shown ? 0 : this.slot(b._i)); } }

  // --- telling scripts what touches ---------------------------------------------------------------------------

  private tell() {
    const n = core.event_count(this.at); if (!n) return;
    const e0 = core.events(this.at) / 8, p0 = core.points(this.at) / 8, calls: [MonoBehaviour, string, Collider | Collision][] = [], F = f64();
    for (let i = 0; i < n; i++) {
      const e = e0 + i * 9, trigger = F[e + 1] !== 0, name = (trigger ? TRIGGER : COLLISION)[F[e]], a = this.colliders[F[e + 2]], b = this.colliders[F[e + 3]]; if (!a || !b) continue;
      for (let side = 0; side < 2; side++) {
        const me = side ? b : a, other = side ? a : b, own = me.attachedRigidbody; let what: Collider | Collision | null = trigger ? other : null;
        for (const g of own && own._go !== me._go ? [own._go, me._go] : [me._go]) for (const c of g._components as Component[]) {
          if (!(c instanceof MonoBehaviour) || typeof (c as unknown as Record<string, unknown>)[name] !== 'function') continue;
          what ??= this.collision(F, me, other, side ? -1 : 1, e, p0); calls.push([c, name, what]);
        }
      }
    }
    for (const [s, name, what] of calls) if (s._on && !(what instanceof Collision ? what.collider : what)._dead) send(this.engine, s, name, what);
  }
  private collision(F: Float64Array, me: Collider, other: Collider, sign: number, e: number, p0: number): Collision {
    const c = new Collision(other); c.relativeVelocity.Set(F[e + 6] * sign, F[e + 7] * sign, F[e + 8] * sign);
    for (let k = 0; k < F[e + 5]; k++) {
      const p = p0 + (F[e + 4] + k) * 8, x = new ContactPoint(me, other); x.point.Set(F[p], F[p + 1], F[p + 2]); x.normal.Set(F[p + 3] * sign, F[p + 4] * sign, F[p + 5] * sign); x.separation = F[p + 6];
      const j = F[p + 7]; x.impulse.Set(x.normal.x * j, x.normal.y * j, x.normal.z * j); c.impulse.Set(c.impulse.x + x.impulse.x, c.impulse.y + x.impulse.y, c.impulse.z + x.impulse.z); c.contacts.push(x);
    }
    return c;
  }
}
const lerped = new Float64Array(7), COLLISION = ['OnCollisionEnter', 'OnCollisionStay', 'OnCollisionExit'], TRIGGER = ['OnTriggerEnter', 'OnTriggerStay', 'OnTriggerExit'];
