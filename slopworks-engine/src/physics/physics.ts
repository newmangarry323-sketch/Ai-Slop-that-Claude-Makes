// `Physics`: questions about what is where.
import { arrayFor, type Kind } from '../core/index';
import { Quaternion, type Ray, type Ref, Vector3 } from '../math/index';
import { core, f64 } from '../wasm';
import type { Collider } from './collider';
import { RaycastHit } from './collision';
import { PhysicsWorld } from './world';

/** Everything except the layer 'Ignore Raycast'. */
const USUAL = ~4;
const FAR = 1e7;
/** One of the hits that were just found. -1 gives an empty one. */
export function readHit(w: PhysicsWorld, i: number): RaycastHit {
  const x = new RaycastHit(); if (i < 0) return x; const F = f64(), h = core.hits(w.at) / 8 + i * 12, c = x.collider = w.colliders[F[h]] ?? null; x.distance = F[h + 1]; x.point.Set(F[h + 2], F[h + 3], F[h + 4]); x.normal.Set(F[h + 5], F[h + 6], F[h + 7]);
  if (c && 'sharedMesh' in c) x.triangleIndex = F[h + 8]; else if (c && '_blocks' in c) x.block.Set(F[h + 8], F[h + 9], F[h + 10]); return x;
}
const list = (kind: Kind<Collider> | null, w: PhysicsWorld, n: number): Collider[] => { const F = f64(), h = core.hits(w.at) / 8, out: Collider[] = []; for (let i = 0; i < n; i++) { const c = w.colliders[F[h + i * 12]]; if (c) out.push(c); } return kind ? arrayFor(kind, out) : out; };
const sorted = (w: PhysicsWorld, n: number) => Array.from({ length: n }, (_, i) => readHit(w, i)).sort((a, b) => a.distance - b.distance);

export class Physics {
  /** Whether rays and other questions also find triggers, if they don't say so themselves. */
  static queriesHitTriggers = true;
  static get gravity() { const g = PhysicsWorld.now.gravity; return new Vector3(g[0], g[1], g[2]); }
  static set gravity(v: Vector3) { PhysicsWorld.now.setGravity([v.x, v.y, v.z]); }
  /** What a question looks at: bits for the core. `t`: 0 as usual, 1 no triggers, 2 also triggers. */
  private static how(t: number, all: boolean) { return (t === 2 || t === 0 && Physics.queriesHitTriggers ? 1 : 0) | (all ? 2 : 0); }
  private static ready() { const w = PhysicsWorld.now; w.sync(); return w; }

  /** Is something in this direction? `hit` gets the first thing. */
  static Raycast(o: Vector3, d: Vector3, hit: Ref<RaycastHit> | null = null, maxDistance = Infinity, mask = USUAL, triggers = 0): boolean {
    const w = Physics.ready(), n = maxDistance > 0 ? core.ray(w.at, o.x, o.y, o.z, d.x, d.y, d.z, Math.min(maxDistance, FAR), mask, Physics.how(triggers, false)) : 0; if (hit) hit.v = readHit(w, n ? 0 : -1); return n > 0;
  }
  static RaycastRay(r: Ray, hit: Ref<RaycastHit> | null = null, maxDistance = Infinity, mask = USUAL, triggers = 0) { return Physics.Raycast(r.origin, r.direction, hit, maxDistance, mask, triggers); }
  /** Everything in this direction, the nearest first. */
  static RaycastAll(o: Vector3, d: Vector3, maxDistance = Infinity, mask = USUAL, triggers = 0): RaycastHit[] { const w = Physics.ready(); return sorted(w, core.ray(w.at, o.x, o.y, o.z, d.x, d.y, d.z, Math.min(maxDistance, FAR), mask, Physics.how(triggers, true))); }
  static RaycastAllRay(r: Ray, maxDistance = Infinity, mask = USUAL, triggers = 0) { return Physics.RaycastAll(r.origin, r.direction, maxDistance, mask, triggers); }
  static RaycastNonAlloc(o: Vector3, d: Vector3, results: RaycastHit[], maxDistance = Infinity, mask = USUAL, triggers = 0) { return fill(results, Physics.RaycastAll(o, d, maxDistance, mask, triggers)); }
  /** Is there anything between two points? */
  static Linecast(a: Vector3, b: Vector3, hit: Ref<RaycastHit> | null = null, mask = USUAL, triggers = 0) { const d = Vector3.op_Subtraction(b, a); return Physics.Raycast(a, d, hit, d.magnitude, mask, triggers); }

  /** Like a ray as thick as a ball. Things that the ball starts in don't count. */
  static SphereCast(o: Vector3, r: number, d: Vector3, hit: Ref<RaycastHit> | null = null, maxDistance = Infinity, mask = USUAL, triggers = 0) { return Physics.CapsuleCast(o, o, r, d, hit, maxDistance, mask, triggers); }
  static SphereCastRay(ray: Ray, r: number, hit: Ref<RaycastHit> | null = null, maxDistance = Infinity, mask = USUAL, triggers = 0) { return Physics.SphereCast(ray.origin, r, ray.direction, hit, maxDistance, mask, triggers); }
  static SphereCastAll(o: Vector3, r: number, d: Vector3, maxDistance = Infinity, mask = USUAL, triggers = 0): RaycastHit[] { const w = Physics.ready(); return sorted(w, core.cast(w.at, o.x, o.y, o.z, o.x, o.y, o.z, r, d.x, d.y, d.z, Math.min(maxDistance, 1e4), mask, Physics.how(triggers, true))); }
  static CapsuleCast(a: Vector3, b: Vector3, r: number, d: Vector3, hit: Ref<RaycastHit> | null = null, maxDistance = Infinity, mask = USUAL, triggers = 0): boolean {
    const w = Physics.ready(), n = core.cast(w.at, a.x, a.y, a.z, b.x, b.y, b.z, r, d.x, d.y, d.z, Math.min(maxDistance, 1e4), mask, Physics.how(triggers, false)); if (hit) hit.v = readHit(w, n ? 0 : -1); return n > 0;
  }

  /** Every collider that touches a ball. */
  static OverlapSphere(p: Vector3, r: number, mask = -1, triggers = 0, kind: Kind<Collider> | null = null) { const w = Physics.ready(); return list(kind, w, core.overlap(w.at, 0, r, 0, 0, p.x, p.y, p.z, 0, 0, 0, 1, mask, Physics.how(triggers, false))); }
  static OverlapSphereNonAlloc(p: Vector3, r: number, results: Collider[], mask = -1, triggers = 0) { return fill(results, Physics.OverlapSphere(p, r, mask, triggers)); }
  static OverlapBox(p: Vector3, half: Vector3, q: Quaternion = Quaternion.identity, mask = -1, triggers = 0, kind: Kind<Collider> | null = null) { const w = Physics.ready(); return list(kind, w, core.overlap(w.at, 2, half.x, half.y, half.z, p.x, p.y, p.z, q.x, q.y, q.z, q.w, mask, Physics.how(triggers, false))); }
  static OverlapCapsule(a: Vector3, b: Vector3, r: number, mask = -1, triggers = 0, kind: Kind<Collider> | null = null) {
    const w = Physics.ready(), d = Vector3.op_Subtraction(b, a), q = Quaternion.FromToRotation(Vector3.up, d); return list(kind, w, core.overlap(w.at, 1, r, d.magnitude / 2, 0, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, q.x, q.y, q.z, q.w, mask, Physics.how(triggers, false)));
  }
  static CheckSphere(p: Vector3, r: number, mask = USUAL, triggers = 0) { return Physics.OverlapSphere(p, r, mask, triggers).length > 0; }
  static CheckBox(p: Vector3, half: Vector3, q: Quaternion = Quaternion.identity, mask = USUAL, triggers = 0) { return Physics.OverlapBox(p, half, q, mask, triggers).length > 0; }
  static CheckCapsule(a: Vector3, b: Vector3, r: number, mask = USUAL, triggers = 0) { return Physics.OverlapCapsule(a, b, r, mask, triggers).length > 0; }

  private static readonly masks = new WeakMap<PhysicsWorld, Int32Array>();
  private static mask(w: PhysicsWorld) { let m = Physics.masks.get(w); if (!m) Physics.masks.set(w, m = new Int32Array(32).fill(-1)); return m; }
  static IgnoreLayerCollision(a: number, b: number, ignore = true) { const w = PhysicsWorld.now, m = Physics.mask(w); for (const [x, y] of [[a & 31, b & 31], [b & 31, a & 31]]) { m[x] = ignore ? m[x] & ~(1 << y) : m[x] | 1 << y; core.layers(w.at, x, m[x]); } }
  static GetIgnoreLayerCollision(a: number, b: number) { return !(Physics.mask(PhysicsWorld.now)[a & 31] >> (b & 31) & 1); }
  /** Two colliders go through each other from now on. */
  static IgnoreCollision(a: Collider, b: Collider, ignore = true) { const w = Physics.ready(); if (a._shape >= 0 && b._shape >= 0) core.ignore(w.at, a._shape, b._shape, ignore ? 1 : 0); }
  static SyncTransforms() { Physics.ready(); }
}
function fill<T>(into: T[], from: T[]) { const n = Math.min(into.length, from.length); for (let i = 0; i < n; i++) into[i] = from[i]; return n; }
