import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from '../src/math/index';
import { Engine, EngineObject, GameObject, type LogEntry, MonoBehaviour, Project, serializeScene, Time } from '../src/core/index';
import { MeshFilter, primitive } from '../src/render/index';
import { BoxCollider, CapsuleCollider, CharacterController, type Collider, type Collision, type ControllerColliderHit, MeshCollider, Physics, PhysicsMaterial, RaycastHit, Rigidbody, SphereCollider } from '../src/physics/index';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z), near = (a: Vector3, x: number, y: number, z: number, eps = 1e-3) => assert.ok(Math.abs(a.x - x) < eps && Math.abs(a.y - y) < eps && Math.abs(a.z - z) < eps, `${[a.x, a.y, a.z]} is not ${[x, y, z]}`);
const about = (a: number, b: number, eps: number, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not about ${b}`);
const Shape = { Sphere: 0, Capsule: 1, Cylinder: 2, Cube: 3, Plane: 4, Quad: 5 };
let engine: Engine, logs: LogEntry[] = [], said: string[] = [];
beforeEach(() => { engine = new Engine(new Project()); engine.on('log', l => logs.push(l)); logs = []; said = []; engine.play(); Physics.gravity = v(0, -9.81, 0); });
/** Lets time pass, one physics step per frame. */
const run = (seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / 0.02); i++) { engine.frame(0.02); each?.(); } };
const slick = (friction: number, bounce = 0, mix = 3) => { const m = new PhysicsMaterial(); m.dynamicFriction = m.staticFriction = friction; m.bounciness = bounce; m.frictionCombine = 0; m.bounceCombine = mix; return m; };
const thing = (kind: number, at: Vector3, size = v(1, 1, 1), body = true) => { const g = GameObject.CreatePrimitive(kind); g.transform.position = at; g.transform.localScale = size; if (body) g.AddComponent(Rigidbody); return g; };
const ground = (top = 0) => thing(Shape.Cube, v(0, top - 0.5, 0), v(100, 1, 100), false);
const rb = (g: GameObject) => g.GetComponent(Rigidbody)!, col = (g: GameObject) => g.GetComponent(kindOf(g))!;
const kindOf = (g: GameObject) => [BoxCollider, SphereCollider, CapsuleCollider, MeshCollider].find(k => g.GetComponent(k as typeof BoxCollider)) as typeof BoxCollider;

// --- falling and resting --------------------------------------------------------------

test('things fall as fast as they should', () => {
  const g = thing(Shape.Sphere, v(0, 100, 0)); rb(g).linearDamping = 0; run(2); about(100 - g.transform.position.y, 0.5 * 9.81 * 4, 0.02 * 19.62 + 0.01); about(rb(g).linearVelocity.y, -19.62, 0.02);
});
test('a box lands on the ground, stays there and falls asleep', () => {
  ground(); const g = thing(Shape.Cube, v(0, 3, 0)); run(3); about(g.transform.position.y, 0.5, 0.01); assert.ok(rb(g).IsSleeping()); near(rb(g).linearVelocity, 0, 0, 0);
});
test('a stack of eight boxes stands for ten seconds, asleep', () => {
  ground(); const all = Array.from({ length: 8 }, (_, i) => thing(Shape.Cube, v(0, 0.5 + i * 1.001, 0))); run(10); all.forEach((g, i) => { near(g.transform.position, 0, 0.5 + i, 0, 0.05); assert.ok(rb(g).IsSleeping(), `box ${i} is awake`); });
});
test('a pyramid of boxes stands', () => {
  ground(); const all: [GameObject, number, number][] = []; for (let row = 0; row < 6; row++) for (let i = 0; i < 6 - row; i++) { const x = (i - (5 - row) / 2) * 1.05, y = 0.5 + row * 1.001; all.push([thing(Shape.Cube, v(x, y, 0)), x, y]); }
  run(6); for (const [g, x, y] of all) near(g.transform.position, x, y, 0, 0.06);
});
test('balls and capsules rest as well', () => {
  ground(); const ball = thing(Shape.Sphere, v(0, 2, 0)), lying = thing(Shape.Capsule, v(3, 2, 0)); lying.transform.rotation = Quaternion.Euler(0, 0, 90); run(4); about(ball.transform.position.y, 0.5, 0.01); about(lying.transform.position.y, 0.5, 0.01); about(Math.abs(lying.transform.up.y), 0, 0.02);
});
test('a perfectly bouncy ball comes back to at least 90 % of its height', () => {
  ground(); const g = thing(Shape.Sphere, v(0, 5.5, 0)); col(g).sharedMaterial = slick(0.6, 1); let low = false, top = 0; run(3, () => { const y = g.transform.position.y; if (y < 0.7) low = true; if (low) top = Math.max(top, y); }); assert.ok(low); assert.ok(top - 0.5 > 4.5 && top - 0.5 < 5.1, `it came back to ${top - 0.5} of 5`);
});
test('friction holds a box on a gentle slope, and not on a steep one', () => {
  for (const [angle, holds] of [[20, true], [50, false]] as const) {
    const slope = thing(Shape.Cube, v(0, 0, 0), v(40, 1, 40), false); slope.transform.rotation = Quaternion.Euler(0, 0, -angle); const up = slope.transform.up, g = thing(Shape.Cube, v(up.x * 1.01, up.y * 1.01, 0)); g.transform.rotation = slope.transform.rotation; const from = g.transform.position; run(2);
    const way = Vector3.Distance(from, g.transform.position); assert.ok(holds ? way < 0.05 : way > 3, `${angle}°: ${way} m`); EngineObject.DestroyImmediate(slope); EngineObject.DestroyImmediate(g);
  }
});
test('ice is slippery', () => {
  ground(); const a = thing(Shape.Cube, v(0, 0.5, 0)), b = thing(Shape.Cube, v(0, 0.5, 5)); col(a).sharedMaterial = slick(0); col(a).sharedMaterial!.frictionCombine = 2; rb(a).linearVelocity = v(5, 0, 0); rb(b).linearVelocity = v(5, 0, 0); run(1.5); assert.ok(a.transform.position.x > 7); assert.ok(b.transform.position.x < 3.5);
});
test('fast things don’t go through walls', () => {
  thing(Shape.Cube, v(10, 5, 0), v(0.5, 10, 10), false); Physics.gravity = v(0, 0, 0);
  for (const kind of [Shape.Cube, Shape.Sphere, Shape.Capsule]) for (const speed of [40, 200]) { const g = thing(kind, v(0, 5, 0), v(0.2, 0.2, 0.2)); g.transform.rotation = Quaternion.Euler(20, 30, 40); rb(g).linearVelocity = v(speed, 0, 0); run(1); assert.ok(g.transform.position.x < 9.8, `${kind} at ${speed} m/s got to ${g.transform.position.x}`); assert.ok(g.transform.position.x > -20); EngineObject.DestroyImmediate(g); }
});
test('fast things fly past what they don’t touch', () => {
  thing(Shape.Cube, v(10, 0, 0), v(1, 10, 10), false); Physics.gravity = v(0, 0, 0); for (const kind of [Shape.Cube, Shape.Sphere, Shape.Capsule]) { const g = thing(kind, v(0, 6.2, 0)); rb(g).linearVelocity = v(45, 0, 0); run(1); near(rb(g).position, 45, 6.2, 0, 0.01); EngineObject.DestroyImmediate(g); }
});

// --- a body in scripts ------------------------------------------------------------------------

test('forces, in all four ways', () => {
  Physics.gravity = v(0, 0, 0); const push = (mode: number, times: number) => { const g = thing(Shape.Cube, v(0, 0, 0)); rb(g).mass = 2; rb(g).linearDamping = 0; for (let i = 0; i < times; i++) { rb(g).AddForce(v(10, 0, 0), mode); engine.frame(0.02); } const s = rb(g).linearVelocity.x; EngineObject.DestroyImmediate(g); return s; };
  about(push(0, 50), 5, 1e-6, 'Force'); about(push(5, 50), 10, 1e-6, 'Acceleration'); about(push(1, 1), 5, 1e-6, 'Impulse'); about(push(2, 1), 10, 1e-6, 'VelocityChange');
});
test('a push off the middle turns a body, and an explosion throws it away', () => {
  Physics.gravity = v(0, 0, 0); const g = thing(Shape.Cube, v(0, 0, 0)); rb(g).AddForceAtPosition(v(0, 0, 5), v(0.5, 0, 0), 1); run(0.02); assert.ok(rb(g).angularVelocity.y < -5); about(rb(g).linearVelocity.z, 5, 0.01);
  const h = thing(Shape.Cube, v(3, 0, 0)); rb(h).AddExplosionForce(10, v(0, 0, 0), 6, 0, 1); run(0.02); const s = rb(h).linearVelocity; assert.ok(s.x > 3 && s.x < 7 && Math.abs(s.z) < 0.01); rb(h).AddExplosionForce(10, v(50, 0, 0), 6, 0, 1); run(0.02); about(rb(h).linearVelocity.x, s.x, 0.01);
});
test('drag slows down, frozen directions stay, no gravity means floating', () => {
  const a = thing(Shape.Cube, v(0, 50, 0)), b = thing(Shape.Cube, v(5, 50, 0)), c = thing(Shape.Cube, v(10, 50, 0)); rb(a).useGravity = false; rb(b).constraints = 4 | 112; rb(b).AddTorque(v(0, 0, 50), 1); rb(b).AddForce(v(1, 0, 0), 1); rb(c).linearDamping = 2; run(2);
  near(a.transform.position, 0, 50, 0); about(b.transform.position.y, 50, 1e-6); near(b.transform.eulerAngles, 0, 0, 0); about(b.transform.position.x, 7, 0.05); assert.ok(rb(c).linearVelocity.y > -5.1);
});
test('a kinematic body goes where it is told and pushes what is in the way', () => {
  ground(); const lift = thing(Shape.Cube, v(0, 0.1, 0), v(3, 0.2, 3)), box = thing(Shape.Cube, v(0, 0.71, 0)); rb(lift).isKinematic = true; run(1); about(lift.transform.position.y, 0.1, 1e-6); assert.ok(rb(box).IsSleeping());
  let y = 0.1; class Mover extends MonoBehaviour { FixedUpdate() { y += 0.02; rb(lift).MovePosition(v(0, y, 0)); } } lift.AddComponent(Mover); run(2); about(rb(lift).position.y, 2.1, 1e-6); about(rb(box).position.y, 2.7, 0.03);
});
test('moving an object by its transform moves its body, and wakes what lay on it', () => {
  const floor = ground(), g = thing(Shape.Cube, v(0, 0.5, 0)); run(1); assert.ok(rb(g).IsSleeping()); floor.transform.position = v(0, -10.5, 0); run(0.1); assert.ok(!rb(g).IsSleeping()); assert.ok(g.transform.position.y < 0.5);
  g.transform.position = v(0, 20, 0); run(0.02); about(g.transform.position.y, 20, 0.1); run(0.5); EngineObject.Destroy(floor); g.transform.position = v(3, -9, 0); rb(g).linearVelocity = v(0, 0, 0); run(1); assert.ok(g.transform.position.y < -12);
});
test('colliders of children belong to the body of their parent', () => {
  ground(); const g = new GameObject('table'), leg = (x: number, z: number) => { const l = thing(Shape.Cube, v(x, 0.5, z), v(0.1, 1, 0.1), false); l.transform.SetParent(g.transform); return l; }; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => leg(x, z)); const top = thing(Shape.Cube, v(0, 1.05, 0), v(2.2, 0.1, 2.2), false); top.transform.SetParent(g.transform);
  const r = g.AddComponent(Rigidbody)!; assert.equal(col(top).attachedRigidbody, r); g.transform.position = v(0, 1, 0); run(3); near(g.transform.position, 0, 0, 0, 0.02); near(top.transform.position, 0, 1.05, 0, 0.02); assert.ok(Quaternion.Angle(g.transform.rotation, Quaternion.identity) < 0.5); assert.ok(r.worldCenterOfMass.y > 0.9);
  top.transform.SetParent(null); EngineObject.Destroy(r); run(0.1); assert.equal(col(top).attachedRigidbody, null);
});
test('between two steps things are drawn in between, and scripts see the real place in FixedUpdate', () => {
  Physics.gravity = v(0, 0, 0); const g = thing(Shape.Sphere, v(0, 0, 0)); rb(g).linearDamping = 0; rb(g).interpolation = 1; rb(g).linearVelocity = v(1, 0, 0); const seen: number[] = []; class Look extends MonoBehaviour { FixedUpdate() { seen.push(this.transform.position.x); } } g.AddComponent(Look);
  let last = 0; for (let i = 0; i < 60; i++) { engine.frame(1 / 144); const x = g.transform.position.x; if (i > 5) about(x - last, 1 / 144, 1e-4); last = x; } seen.forEach((x, i) => about(x, i * 0.02, 1e-6)); rb(g).interpolation = 0; run(0.1); about(g.transform.position.x, rb(g).position.x, 1e-9);
});

// --- telling scripts ----------------------------------------------------------------------------

class Ears extends MonoBehaviour {
  last: Collision | null = null;
  hear(what: string, o: { name: string }) { said.push(`${this.name} ${what} ${o.name}`); }
  OnCollisionEnter(c: Collision) { this.last = c; this.hear('enter', c.gameObject); } OnCollisionStay(c: Collision) { this.hear('stay', c.gameObject); } OnCollisionExit(c: Collision) { this.hear('exit', c.gameObject); }
  OnTriggerEnter(c: Collider) { this.hear('in', c); } OnTriggerStay(c: Collider) { this.hear('inside', c); } OnTriggerExit(c: Collider) { this.hear('out', c); }
}
/** What one object heard, without repetitions. */
const heard = (who: string) => said.filter(s => s.startsWith(who)).filter((s, i, all) => s !== all[i - 1]);
test('collisions are reported when they start, go on and end, on both sides', () => {
  const floor = ground(); floor.name = 'floor'; const g = thing(Shape.Cube, v(0, 1.5, 0)); g.name = 'box'; g.AddComponent(Ears); floor.AddComponent(Ears); run(0.6);
  assert.deepEqual(heard('box'), ['box enter floor', 'box stay floor']); assert.ok(said.includes('floor enter box'));
  const c = g.GetComponent(Ears)!.last!; near(c.contacts[0].normal, 0, 1, 0); about(c.contacts[0].point.y, 0, 0.05); assert.equal(c.collider, col(floor)); assert.equal(c.contacts[0].thisCollider, col(g)); assert.equal(c.rigidbody, null); about(c.relativeVelocity.y, 4.4, 0.3); assert.ok(c.impulse.y > 3.5 && c.impulse.y < 5.5, `impulse ${c.impulse.y}`); assert.equal(c.contactCount, 4); near(floor.GetComponent(Ears)!.last!.contacts[0].normal, 0, -1, 0);
  said = []; rb(g).linearVelocity = v(0, 5, 0); run(0.2); assert.equal(heard('box').at(-1), 'box exit floor');
});
test('triggers notice what goes through them and don’t hold it up', () => {
  const t = thing(Shape.Cube, v(0, 0, 0), v(2, 2, 2), false), ball = thing(Shape.Sphere, v(0, 3, 0)); t.name = 'zone'; ball.name = 'ball'; col(t).isTrigger = true; t.AddComponent(Ears); ball.AddComponent(Ears); run(1.5);
  assert.deepEqual(heard('zone'), ['zone in ball', 'zone inside ball', 'zone out ball']); assert.deepEqual(heard('ball'), ['ball in zone', 'ball inside zone', 'ball out zone']); about(ball.transform.position.y, 3 - 0.5 * 9.81 * 2.25, 0.3);
});
test('a script on the body hears about the colliders of its children', () => {
  ground().name = 'floor'; const g = new GameObject('car'), wheel = thing(Shape.Sphere, v(0, 2, 0), v(1, 1, 1), false); wheel.name = 'wheel'; wheel.transform.SetParent(g.transform); g.AddComponent(Rigidbody); g.AddComponent(Ears); wheel.AddComponent(Ears); run(1); assert.ok(said.includes('car enter floor')); assert.ok(said.includes('wheel enter floor')); assert.equal(g.GetComponent(Ears)!.last!.contacts[0].thisCollider, col(wheel));
});
test('scripts may destroy things while they are told about them', () => {
  ground(); class Bomb extends MonoBehaviour { OnCollisionEnter() { EngineObject.DestroyImmediate(this.gameObject); } } const all = Array.from({ length: 5 }, (_, i) => { const g = thing(Shape.Cube, v(i * 1.0, 1, 0)); g.AddComponent(Bomb); return g; }); run(1); assert.ok(all.every(g => g._dead)); assert.deepEqual(logs, []);
});

// --- questions ----------------------------------------------------------------------------------------

test('a ray hits the nearest thing, on the right side', () => {
  const a = thing(Shape.Cube, v(0, 0, 5), v(1, 1, 1), false), b = thing(Shape.Sphere, v(0, 0, 9), v(1, 1, 1), false), hit = { v: new RaycastHit() }; run(0.02);
  assert.ok(Physics.Raycast(Vector3.zero, Vector3.forward, hit)); assert.equal(hit.v.collider, col(a)); about(hit.v.distance, 4.5, 1e-9); near(hit.v.point, 0, 0, 4.5); near(hit.v.normal, 0, 0, -1); assert.equal(hit.v.transform, a.transform); assert.equal(hit.v.rigidbody, null);
  assert.ok(!Physics.Raycast(Vector3.zero, Vector3.forward, hit, 4)); assert.ok(!Physics.Raycast(Vector3.zero, Vector3.up, hit)); assert.ok(Physics.Raycast(v(0, 0, 5), Vector3.forward, hit)); assert.equal(hit.v.collider, col(b)); near(hit.v.normal, 0, 0, -1);
  const all = Physics.RaycastAll(Vector3.zero, Vector3.forward, 100); assert.deepEqual(all.map(h => h.collider).sort(), [col(a), col(b)].sort()); assert.equal(all.length, 2);
  a.layer = 8; assert.ok(Physics.Raycast(Vector3.zero, Vector3.forward, hit, 100, ~(1 << 8))); assert.equal(hit.v.collider, col(b)); a.layer = 0; col(a).isTrigger = true; assert.ok(Physics.Raycast(Vector3.zero, Vector3.forward, hit, 100, -1, 1)); assert.equal(hit.v.collider, col(b)); assert.ok(Physics.Raycast(Vector3.zero, Vector3.forward, hit, 100, -1, 2)); assert.equal(hit.v.collider, col(a));
});
test('rays and turned, stretched and moving shapes', () => {
  const hit = { v: new RaycastHit() }, g = thing(Shape.Cube, v(0, 0, 10), v(2, 2, 2), false); g.transform.rotation = Quaternion.Euler(0, 45, 0); assert.ok(Physics.Raycast(v(0.1, 0, 0), Vector3.forward, hit)); about(hit.v.distance, 10 - Math.SQRT2 + 0.1, 1e-6); about(hit.v.normal.z, -Math.SQRT1_2, 1e-6);
  g.transform.position = v(0, 0, 20); assert.ok(Physics.Raycast(v(0.1, 0, 0), Vector3.forward, hit)); about(hit.v.distance, 20 - Math.SQRT2 + 0.1, 1e-6); EngineObject.DestroyImmediate(g); assert.ok(!Physics.Raycast(v(0.1, 0, 0), Vector3.forward, hit));
  const c = thing(Shape.Capsule, v(0, 0, 5), v(1, 1, 1), false); assert.ok(Physics.Raycast(v(0, 0.9, 0), Vector3.forward, hit)); about(hit.v.distance, 5 - Math.sqrt(0.25 - 0.16), 1e-6); assert.ok(!Physics.Raycast(v(0.4, 0.95, 0), Vector3.forward, hit)); c.transform.rotation = Quaternion.Euler(0, 0, 90); assert.ok(Physics.Raycast(v(0.9, 0, 0), Vector3.forward, hit)); assert.ok(!Physics.Raycast(v(0, 0.9, 0), Vector3.forward, hit));
});
test('what is around a point, and whether anything is', () => {
  const a = thing(Shape.Cube, v(0, 0, 0), v(1, 1, 1), false), b = thing(Shape.Sphere, v(3, 0, 0), v(1, 1, 1), false); assert.deepEqual([...Physics.OverlapSphere(v(0, 0, 0), 1)], [col(a)]); assert.equal(Physics.OverlapSphere(v(1.5, 0, 0), 1.1).length, 2); assert.equal(Physics.OverlapSphere(v(1.5, 0, 0), 0.5).length, 0);
  assert.ok(Physics.CheckSphere(v(3, 0.9, 0), 0.5)); assert.ok(!Physics.CheckSphere(v(3, 1.1, 0), 0.5)); assert.deepEqual([...Physics.OverlapBox(v(3, 0, 0), v(0.1, 0.1, 0.1))], [col(b)]); assert.ok(Physics.CheckBox(v(0, 1, 0), v(0.1, 0.6, 0.1))); assert.ok(Physics.CheckCapsule(v(0, 2, 0), v(0, 1, 0), 0.6)); assert.ok(!Physics.CheckCapsule(v(0, 2, 0), v(0, 1, 0), 0.4));
  near(col(a).ClosestPoint(v(2, 0.2, 0)), 0.5, 0.2, 0); near(col(b).ClosestPoint(v(5, 0, 0)), 3.5, 0, 0); near(col(a).bounds.size, 1, 1, 1); const h = { v: new RaycastHit() }; assert.ok(col(a).Raycast({ origin: v(0, 5, 0), direction: v(0, -1, 0) } as never, h, 10)); about(h.v.distance, 4.5, 1e-9); assert.ok(Physics.Linecast(v(-3, 0, 0), v(3, 0, 0), h)); assert.ok(!Physics.Linecast(v(-3, 0, 0), v(-1, 0, 0), h));
});
test('a thrown ball: where would it hit?', () => {
  const a = thing(Shape.Cube, v(0, 0, 5), v(1, 1, 1), false), hit = { v: new RaycastHit() }; assert.ok(!Physics.Raycast(v(0.7, 0, 0), Vector3.forward, hit)); assert.ok(Physics.SphereCast(v(0.7, 0, 0), 0.5, Vector3.forward, hit, 100)); assert.equal(hit.v.collider, col(a)); about(hit.v.distance, 4.5 - Math.sqrt(0.25 - 0.04), 1e-3); near(hit.v.point, 0.5, 0, 4.5, 1e-3); assert.ok(!Physics.SphereCast(v(1.1, 0, 0), 0.5, Vector3.forward, hit, 100)); assert.equal(Physics.SphereCastAll(v(0, 0, 0), 0.5, Vector3.forward, 100).length, 1);
});
test('layers can ignore each other, and so can two colliders', () => {
  const floor = ground(), a = thing(Shape.Cube, v(0, 1, 0)), b = thing(Shape.Cube, v(3, 1, 0)); a.layer = 8; Physics.IgnoreLayerCollision(8, 0, true); run(1); assert.ok(a.transform.position.y < -2); about(b.transform.position.y, 0.5, 0.01); Physics.IgnoreLayerCollision(8, 0, false); assert.equal(Physics.GetIgnoreLayerCollision(0, 8), false);
  Physics.IgnoreCollision(col(b), col(floor)); rb(b).WakeUp(); run(1); assert.ok(b.transform.position.y < -2);
});

// --- meshes ------------------------------------------------------------------------------------------------

test('a ball rolls over a floor made of triangles without a bump, and a box lies still on it', () => {
  const floor = thing(Shape.Plane, v(0, 0, 0), v(4, 1, 4), false); assert.ok(floor.GetComponent(MeshCollider)); const ball = thing(Shape.Sphere, v(-10, 0.5, 0.3)), box = thing(Shape.Cube, v(5, 0.6, 5)); rb(ball).linearVelocity = v(8, 0, 0); let high = 0, low = 9; run(2, () => { high = Math.max(high, ball.transform.position.y); low = Math.min(low, ball.transform.position.y); }); assert.ok(high < 0.505 && low > 0.49, `${low} … ${high}`); assert.ok(ball.transform.position.x > 1.5); run(1); about(box.transform.position.y, 0.5, 0.01); assert.ok(rb(box).IsSleeping());
  const hit = { v: new RaycastHit() }; assert.ok(Physics.Raycast(v(1, 5, 1), v(0, -1, 0), hit)); about(hit.v.distance, 5, 1e-6); near(hit.v.normal, 0, 1, 0); assert.ok(hit.v.triangleIndex >= 0);
});
test('a mesh collider takes the shape of the object, and warns when it should fall', () => {
  const g = new GameObject('wedge'); g.AddComponent(MeshFilter)!.sharedMesh = primitive('Cylinder'); const c = g.AddComponent(MeshCollider)!; assert.equal(c.sharedMesh, primitive('Cylinder')); const hit = { v: new RaycastHit() }; assert.ok(Physics.Raycast(v(0.3, 5, 0.3), v(0, -1, 0), hit)); assert.ok(!Physics.Raycast(v(0.45, 5, 0.45), v(0, -1, 0), hit)); g.AddComponent(Rigidbody); run(0.02); assert.match(logs[0].text, /MeshCollider/);
});

// --- people --------------------------------------------------------------------------------------------------

const person = (at: Vector3) => { const g = new GameObject('player'); g.transform.position = at; const c = g.AddComponent(CharacterController)!; return c; };
const walk = (c: CharacterController, dx: number, dz: number, seconds: number) => { let fall = 0; run(seconds, () => { fall = c.isGrounded ? -1 : fall - 9.81 * 0.02; c.Move(v(dx * 0.02, fall * 0.02, dz * 0.02)); }); };
test('a person falls, stands and walks', () => {
  ground(); const c = person(v(0, 3, 0)); walk(c, 0, 0, 1.5); assert.ok(c.isGrounded); about(c.transform.position.y, 1, 0.02); walk(c, 3, 0, 1); about(c.transform.position.x, 3, 0.01); about(c.velocity.x, 3, 0.01); assert.equal(c.collisionFlags, 4);
});
test('a person climbs a low step and stops at a high one', () => {
  ground(); thing(Shape.Cube, v(5, 0.15, 0), v(4, 0.3, 10), false); thing(Shape.Cube, v(-5, 0.5, 0), v(4, 1, 10), false); const a = person(v(0, 1, 0)); walk(a, 3, 0, 1.6); assert.ok(a.transform.position.x > 4.6, `only got to ${a.transform.position.x}`); about(a.transform.position.y, 1.3, 0.03);
  const b = person(v(0, 1, 3)); walk(b, -3, 0, 1.6); about(b.transform.position.x, -2.5, 0.03); about(b.transform.position.y, 1, 0.03); assert.ok(b.collisionFlags & 1);
});
test('a person slides along walls, walks up a hill and not up a cliff', () => {
  ground(); thing(Shape.Cube, v(3, 1, 0), v(1, 4, 40), false); const c = person(v(0, 1, 0)); walk(c, 3, 3, 2); about(c.transform.position.x, 2, 0.03); about(c.transform.position.z, 6, 0.1);
  const hill = thing(Shape.Cube, v(-10, 4, 0), v(20, 1, 10), false); hill.transform.rotation = Quaternion.Euler(0, 0, -30); const p = person(v(-1, 1.2, 0)); walk(p, -3, 0, 2.5); assert.ok(p.transform.position.y > 3, `${p.transform.position.y}`); EngineObject.DestroyImmediate(p.gameObject); hill.transform.rotation = Quaternion.Euler(0, 0, -60); hill.transform.position = v(-6, 3, 0); const q = person(v(0, 1.2, 0)); walk(q, -3, 0, 3); assert.ok(q.transform.position.y < 1.8, `${q.transform.position.y}`);
});
test('a person bumps the head, and scripts hear what was touched', () => {
  ground(); const roof = thing(Shape.Cube, v(0, 3, 0), v(4, 1, 4), false), c = person(v(0, 1, 0)), seen: ControllerColliderHit[] = []; class Feel extends MonoBehaviour { OnControllerColliderHit(h: ControllerColliderHit) { seen.push(h); } } c.gameObject.AddComponent(Feel); c.Move(v(0, 5, 0)); assert.ok(c.collisionFlags & 2); about(c.transform.position.y, 1.5, 0.02); assert.equal(seen[0].collider, col(roof)); near(seen[0].normal, 0, -1, 0); near(seen[0].moveDirection, 0, 1, 0); assert.equal(seen[0].controller, c);
});
test('people walk into triggers, stop at boxes, and boxes land on people', () => {
  ground(); const zone = thing(Shape.Cube, v(3, 1, 0), v(1, 2, 2), false); zone.name = 'zone'; col(zone).isTrigger = true; zone.AddComponent(Ears); const c = person(v(0, 1, 0)); walk(c, 3, 0, 2); assert.deepEqual(heard('zone'), ['zone in player', 'zone inside player', 'zone out player']);
  const box = thing(Shape.Cube, v(6, 4, 0)); run(2); assert.ok(box.transform.position.y > 1 || Math.abs(box.transform.position.x - 6) > 0.8, 'the box fell through the player'); const hit = { v: new RaycastHit() }; assert.ok(Physics.Raycast(v(6, 1, -5), v(0, 0, 1), hit, 10)); assert.equal(hit.v.collider, c as unknown as Collider);
});
test('what is set on colliders and bodies is saved', () => {
  engine.stop(); engine.open(null); const g = GameObject.CreatePrimitive(3), r = g.AddComponent(Rigidbody)!; r.mass = 7; r.constraints = 112; g.GetComponent(BoxCollider)!.size = v(1, 2, 3); g.AddComponent(CharacterController)!.stepOffset = 0.5; const data = serializeScene(engine.scene); engine.open(data); const h = GameObject.Find('Cube')!; assert.equal(rb(h).mass, 7); assert.equal(rb(h).constraints, 112); near(h.GetComponent(BoxCollider)!.size, 1, 2, 3); assert.equal(h.GetComponent(CharacterController)!.stepOffset, 0.5); assert.equal(Time.fixedDeltaTime, 0.02);
});
