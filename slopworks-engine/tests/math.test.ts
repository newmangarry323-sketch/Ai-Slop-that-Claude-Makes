import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Vector2, Vector3, Vector2Int, Vector3Int, Quaternion, Color, Rect, Bounds, Ray, Plane,
  Mathf, Random, Noise, mat4, Matrix4x4,
} from '../src/math';

const near = (a: number, b: number, eps = 1e-6, msg = '') =>
  assert.ok(Math.abs(a - b) <= eps, `${msg} expected ${b}, got ${a}`);
const nearV = (a: Vector3, x: number, y: number, z: number, eps = 1e-6) => {
  near(a.x, x, eps, 'x'); near(a.y, y, eps, 'y'); near(a.z, z, eps, 'z');
};

test('vector operators make new values and leave the operands alone', () => {
  const a = new Vector3(1, 2, 3), b = new Vector3(4, 5, 6);
  nearV(Vector3.op_Addition(a, b), 5, 7, 9);
  nearV(Vector3.op_Subtraction(a, b), -3, -3, -3);
  nearV(Vector3.op_Multiply(a, 2), 2, 4, 6);
  nearV(Vector3.op_Multiply(2, a), 2, 4, 6);
  nearV(Vector3.op_Division(b, 2), 2, 2.5, 3);
  nearV(a, 1, 2, 3);
  const c = a.$clone(); c.x = 99;
  assert.equal(a.x, 1);
});

test('vector helpers', () => {
  near(new Vector3(3, 4, 0).magnitude, 5);
  nearV(new Vector3(0, 0, 9).normalized, 0, 0, 1);
  nearV(new Vector3(0, 0, 0).normalized, 0, 0, 0);
  nearV(Vector3.Cross(Vector3.right, Vector3.up), 0, 0, 1);
  near(Vector3.Angle(Vector3.right, Vector3.up), 90, 1e-4);
  nearV(Vector3.MoveTowards(Vector3.zero, new Vector3(10, 0, 0), 3), 3, 0, 0);
  nearV(Vector3.MoveTowards(Vector3.zero, new Vector3(1, 0, 0), 3), 1, 0, 0);
  nearV(Vector3.Lerp(Vector3.zero, new Vector3(10, 0, 0), 2), 10, 0, 0);
  nearV(Vector3.ProjectOnPlane(new Vector3(1, 5, 2), Vector3.up), 1, 0, 2);
  nearV(Vector3.Reflect(new Vector3(1, -1, 0), Vector3.up), 1, 1, 0);
  assert.ok(Vector3.op_Equality(new Vector3(0.1, 0, 0), new Vector3(0.1 + 1e-7, 0, 0)));
  assert.equal(new Vector3(1, 2.5, -3).ToString(), '(1.00, 2.50, -3.00)');
  near(Vector2.SignedAngle(Vector2.right, Vector2.up), 90, 1e-4);
});

test('integer vectors work as dictionary keys', () => {
  assert.equal(new Vector3Int(1, -2, 3).GetHashCode(), new Vector3Int(1, -2, 3).GetHashCode());
  assert.notEqual(new Vector3Int(1, 23, 0).GetHashCode(), new Vector3Int(12, 3, 0).GetHashCode());
  assert.ok(Vector2Int.op_Equality(new Vector2Int(2, 3), new Vector2Int(2, 3)));
  assert.deepEqual({ ...Vector3Int.FloorToInt(new Vector3(-0.5, 1.9, 2)) }, { x: -1, y: 1, z: 2 });
});

test('Euler angles turn the same way as in Unity', () => {
  nearV(Quaternion.op_Multiply(Quaternion.Euler(0, 90, 0), Vector3.forward) as Vector3, 1, 0, 0);
  nearV(Quaternion.op_Multiply(Quaternion.Euler(90, 0, 0), Vector3.forward) as Vector3, 0, -1, 0);
  nearV(Quaternion.op_Multiply(Quaternion.Euler(0, 0, 90), Vector3.right) as Vector3, 0, 1, 0);
  // z first, then x, then y
  const q = Quaternion.Euler(30, 40, 50);
  const parts = Quaternion.op_Multiply(Quaternion.op_Multiply(
    Quaternion.AngleAxis(40, Vector3.up), Quaternion.AngleAxis(30, Vector3.right)) as Quaternion,
    Quaternion.AngleAxis(50, Vector3.forward)) as Quaternion;
  near(Math.abs(Quaternion.Dot(q, parts)), 1);
});

test('Euler angles survive a round trip, also looking straight up and down', () => {
  for (const [x, y, z] of [[30, 40, 50], [0, 0, 0], [350, 10, 5], [89, 200, 0], [271, 45, 0], [10, 359, 180]]) {
    const e = Quaternion.Euler(x, y, z).eulerAngles;
    near(Mathf.DeltaAngle(e.x, x), 0, 1e-3); near(Mathf.DeltaAngle(e.y, y), 0, 1e-3); near(Mathf.DeltaAngle(e.z, z), 0, 1e-3);
  }
  for (const x of [90, -90]) {
    const q = Quaternion.Euler(x, 30, 0);
    near(Math.abs(Quaternion.Dot(q, Quaternion.Euler(q.eulerAngles.x, q.eulerAngles.y, q.eulerAngles.z))), 1, 1e-5);
  }
});

test('LookRotation, Slerp, FromToRotation, Inverse, RotateTowards', () => {
  for (const f of [new Vector3(1, 2, 3), new Vector3(-1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, 1, 0)]) {
    const n = f.normalized;
    nearV(Quaternion.op_Multiply(Quaternion.LookRotation(f), Vector3.forward) as Vector3, n.x, n.y, n.z, 1e-5);
  }
  nearV(Quaternion.op_Multiply(Quaternion.FromToRotation(Vector3.up, Vector3.right), Vector3.up) as Vector3, 1, 0, 0, 1e-5);
  nearV(Quaternion.op_Multiply(Quaternion.FromToRotation(Vector3.up, Vector3.down), Vector3.up) as Vector3, 0, -1, 0, 1e-5);
  near(Quaternion.Angle(Quaternion.identity, Quaternion.Slerp(Quaternion.identity, Quaternion.Euler(0, 90, 0), 0.5)), 45, 1e-3);
  const q = Quaternion.Euler(10, 20, 30);
  near(Quaternion.Angle(Quaternion.op_Multiply(q, Quaternion.Inverse(q)) as Quaternion, Quaternion.identity), 0, 1e-3);
  near(Quaternion.Angle(Quaternion.identity, Quaternion.RotateTowards(Quaternion.identity, Quaternion.Euler(0, 90, 0), 10)), 10, 1e-3);
});

test('matrices: position, rotation and scale combine and invert', () => {
  const m = mat4.trs(new Vector3(1, 2, 3), Quaternion.Euler(20, 30, 40), new Vector3(2, 3, 4));
  const p = mat4.transformPoint(m, new Vector3(1, 1, 1));
  const back = mat4.transformPoint(mat4.invert(m), p);
  nearV(back, 1, 1, 1, 1e-9);
  const i = mat4.multiply(m, mat4.invert(m));
  for (let k = 0; k < 16; k++) near(i[k], k % 5 === 0 ? 1 : 0, 1e-9);
});

test('perspective: nearest distance maps to -1, farthest to +1, right stays right', () => {
  const p = mat4.perspective(60, 16 / 9, 0.1, 100);
  const at = (x: number, y: number, z: number) => mat4.project(p, new Vector3(x, y, z));
  near(at(0, 0, 0.1).z, -1, 1e-6); near(at(0, 0, 100).z, 1, 1e-6);
  assert.ok(at(1, 0, 5).x > 0); assert.ok(at(0, 1, 5).y > 0);
  near(at(0, Math.tan(30 * Math.PI / 180) * 5, 5).y, 1, 1e-6);
});

test('Mathf matches C# and Unity where they are surprising', () => {
  assert.equal(Mathf.Repeat(-1, 3), 2);
  assert.equal(Mathf.DeltaAngle(350, 10), 20);
  assert.equal(Mathf.PingPong(5, 3), 1);
  assert.equal(Mathf.RoundToInt(0.5), 0); assert.equal(Mathf.RoundToInt(1.5), 2); assert.equal(Mathf.RoundToInt(2.5), 2);
  assert.equal(Mathf.RoundToInt(-1.5), -2);
  assert.equal(Mathf.Sign(0), 1);
  assert.equal(Mathf.Clamp(5, 0, 3), 3);
  assert.equal(Mathf.FloorToInt(-0.1), -1);
  near(Mathf.LerpAngle(350, 10, 0.5), 360, 1e-6);
  near(Mathf.SmoothStep(0, 10, 0.5), 5);
  assert.equal(Mathf.Max(3, 9, 2), 9);
  assert.ok(Mathf.Approximately(0.1 + 0.2, 0.3));
  near(Mathf.InverseLerp(10, 20, 15), 0.5);
});

test('SmoothDamp reaches its target without overshooting', () => {
  const vel = { v: 0 }; let x = 0, highest = 0;
  for (let i = 0; i < 300; i++) { x = Mathf.SmoothDamp(x, 10, vel, 0.3, Infinity, 1 / 60); highest = Math.max(highest, x); }
  near(x, 10, 1e-3); assert.ok(highest <= 10 + 1e-6);
});

test('Random repeats with the same seed and stays in range', () => {
  Random.InitState(42); const a = [Random.value, Random.Range(0, 10), Random.RangeInt(0, 5)];
  Random.InitState(42); const b = [Random.value, Random.Range(0, 10), Random.RangeInt(0, 5)];
  assert.deepEqual(a, b);
  const seen = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const n = Random.RangeInt(-2, 3); assert.ok(Number.isInteger(n) && n >= -2 && n < 3); seen.add(n);
    assert.ok(Random.insideUnitSphere.magnitude <= 1);
    near(Random.onUnitSphere.magnitude, 1, 1e-9);
  }
  assert.equal(seen.size, 5);
});

test('Noise is repeatable, smooth, and between -1 and 1', () => {
  const n = new Noise(7), same = new Noise(7), other = new Noise(8);
  let lo = 9, hi = -9, differs = false;
  for (let i = 0; i < 4000; i++) {
    const x = i * 0.137 - 200, y = i * 0.071 + 13, z = i * 0.03;
    const v = n.Simplex2(x, y), w = n.Simplex3(x, y, z);
    assert.equal(v, same.Simplex2(x, y));
    if (v !== other.Simplex2(x, y)) differs = true;
    for (const s of [v, w, n.Fractal2(x, y, 4), n.Ridged2(x, y, 4)]) assert.ok(s >= -1 && s <= 1, String(s));
    lo = Math.min(lo, v, w); hi = Math.max(hi, v, w);
    assert.ok(Math.abs(n.Simplex2(x + 1e-4, y) - v) < 1e-2);
  }
  assert.ok(differs); assert.ok(lo < -0.7 && hi > 0.7, `${lo} ${hi}`);
  const h = Noise.Hash(3, -4, 5); assert.ok(h >= 0 && h < 1); assert.equal(h, Noise.Hash(3, -4, 5));
});

test('Color, Rect, Bounds, Ray, Plane', () => {
  assert.deepEqual({ ...Color.HSVToRGB(0, 1, 1) }, { r: 1, g: 0, b: 0, a: 1 });
  assert.equal(Color.FromHex('#ff8000').g.toFixed(3), '0.502');
  assert.equal(new Color(1, 0.5, 0, 1).ToHex(), '#ff8000');
  const r = new Rect(10, 20, 30, 40);
  assert.ok(r.Contains(new Vector2(10, 20))); assert.ok(!r.Contains(new Vector2(40, 20)));
  const b = new Bounds(new Vector3(0, 0, 0), new Vector3(2, 2, 2));
  const hit = { v: 0 };
  assert.ok(b.IntersectRay(new Ray(new Vector3(-5, 0, 0), Vector3.right), hit)); near(hit.v, 4);
  assert.ok(!b.IntersectRay(new Ray(new Vector3(-5, 3, 0), Vector3.right), hit));
  b.Encapsulate(new Vector3(5, 0, 0)); near(b.max.x, 5);
  const d = { v: 0 };
  assert.ok(new Plane(Vector3.up, Vector3.zero).Raycast(new Ray(new Vector3(0, 10, 0), Vector3.down), d)); near(d.v, 10);
});

test('a colour made from nothing is transparent, as in C#', () => { assert.equal(new Color().a, 0); assert.equal(new Color(1, 1, 1).a, 1); assert.equal(new Color(1, 1, 1, 0.5).a, 0.5); });

test('Matrix4x4: made of position, turn and size, and back again', () => {
  const q = Quaternion.Euler(20, 50, 10), m = Matrix4x4.TRS(new Vector3(1, 2, 3), q, new Vector3(2, 2, 2)), p = m.MultiplyPoint3x4(new Vector3(1, 0, 0)), r = Quaternion.op_Multiply(q, new Vector3(2, 0, 0)) as Vector3;
  assert.ok(Math.hypot(p.x - r.x - 1, p.y - r.y - 2, p.z - r.z - 3) < 1e-6); const back = m.inverse.MultiplyPoint(p); assert.ok(Math.hypot(back.x - 1, back.y, back.z) < 1e-6);
  const v = m.MultiplyVector(new Vector3(0, 1, 0)); assert.ok(Math.abs(v.magnitude - 2) < 1e-6); assert.equal(m.get_Item(0, 3), 1); m.set_Item(1, 3, 7); assert.equal(m.get_Item(1, 3), 7); const two = Matrix4x4.op_Multiply(Matrix4x4.Translate(new Vector3(5, 0, 0)), Matrix4x4.Scale(new Vector3(3, 1, 1))) as Matrix4x4; assert.equal(two.MultiplyPoint(new Vector3(1, 0, 0)).x, 8);
  const c = m.$clone(); c.set_Item(0, 0, 99); assert.notEqual(m.get_Item(0, 0), 99); assert.ok(Matrix4x4.identity.isIdentity && !m.isIdentity);
});
