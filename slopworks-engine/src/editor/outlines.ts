// Lines around what is selected, for things that can't be seen: colliders, how far a lamp reaches, what a camera sees.
import { AudioSource, BoxCollider, Camera, CapsuleCollider, CharacterController, type DebugLine, type GameObject, Light, MeshCollider, SphereCollider } from '../engine';
import { Color, Quaternion, Vector3 } from '../math/index';

const GREEN = new Color(0.55, 0.95, 0.5, 1), YELLOW = new Color(1, 0.87, 0.35, 1), WHITE = new Color(0.9, 0.92, 0.95, 1), BLUE = new Color(0.45, 0.7, 1, 1), ROUND = 40;
const v = (x: number, y: number, z: number) => new Vector3(x, y, z), plus = (a: Vector3, b: Vector3) => v(a.x + b.x, a.y + b.y, a.z + b.z);
type Put = (p: Vector3) => Vector3;

export function outlinesOf(objects: Iterable<GameObject>): DebugLine[] {
  const out: DebugLine[] = []; let color = GREEN; const line = (a: Vector3, b: Vector3) => { out.push({ a, b, color, until: 0 }); };
  /** Part of a circle. `x` and `y` point to where it begins and where it goes. */
  const arc = (put: Put, x: Vector3, y: Vector3, r: number, from = 0, to = 2 * Math.PI, mid = Vector3.zero) => { const n = Math.max(2, Math.round(ROUND * (to - from) / 2 / Math.PI)), at = (i: number) => { const a = from + (to - from) * i / n, c = Math.cos(a) * r, s = Math.sin(a) * r; return put(v(mid.x + x.x * c + y.x * s, mid.y + x.y * c + y.y * s, mid.z + x.z * c + y.z * s)); }; for (let i = 0; i < n; i++) line(at(i), at(i + 1)); };
  const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1), ball = (put: Put, r: number) => { arc(put, X, Y, r); arc(put, Y, Z, r); arc(put, Z, X, r); };
  const box = (put: Put, c: Vector3, s: Vector3) => { const at = (i: number) => put(v(c.x + s.x * ((i & 1) - 0.5), c.y + s.y * ((i >> 1 & 1) - 0.5), c.z + s.z * ((i >> 2) - 0.5))); for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) line(at(i), at(i | k)); };
  /** Stands along y. `half`: from the middle to where the round part begins. */
  const capsule = (put: Put, r: number, half: number) => { for (const s of [1, -1]) { const m = v(0, half * s, 0), up = v(0, s, 0); arc(put, X, Z, r, 0, 2 * Math.PI, m); arc(put, X, up, r, 0, Math.PI, m); arc(put, Z, up, r, 0, Math.PI, m); } for (const [x, z] of [[r, 0], [-r, 0], [0, r], [0, -r]]) line(put(v(x, half, z)), put(v(x, -half, z))); };
  for (const g of objects) for (const c of g._components) {
    const t = g._t, at = t.position, turn = t.rotation, s = t.lossyScale, ax = Math.abs(s.x), ay = Math.abs(s.y), az = Math.abs(s.z); const here = (mid: Vector3, q = turn): Put => { const m = t.TransformPoint(mid); return p => plus(m, Quaternion._rotate(q, p)); };
    if (c instanceof BoxCollider) { color = GREEN; box(here(c.center), Vector3.zero, v(c.size.x * ax, c.size.y * ay, c.size.z * az)); }
    else if (c instanceof SphereCollider) { color = GREEN; ball(here(c.center), c.radius * Math.max(ax, ay, az)); }
    else if (c instanceof CapsuleCollider) { color = GREEN; const [long, a, b] = c.direction === 0 ? [ax, ay, az] : c.direction === 2 ? [az, ax, ay] : [ay, ax, az], r = c.radius * Math.max(a, b), q = c.direction === 0 ? Quaternion.Euler(0, 0, 90) : c.direction === 2 ? Quaternion.Euler(90, 0, 0) : Quaternion.identity; capsule(here(c.center, Quaternion.op_Multiply(turn, q) as Quaternion), r, Math.max(0, c.height * long / 2 - r)); }
    else if (c instanceof CharacterController) { color = GREEN; const r = c.radius * Math.max(ax, az); capsule(here(c.center, Quaternion.identity), r, Math.max(0, c.height * ay / 2 - r)); }
    else if (c instanceof MeshCollider) { const m = c.sharedMesh; if (m && m._index.length < 6000) { color = GREEN; const i = m._index, p = m._pos, done = new Set<string>(), point = (n: number) => t.TransformPoint(v(p[n * 3], p[n * 3 + 1], p[n * 3 + 2])); for (let k = 0; k < i.length; k += 3) for (const [a, b] of [[i[k], i[k + 1]], [i[k + 1], i[k + 2]], [i[k + 2], i[k]]]) { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!done.has(key)) { done.add(key); line(point(a), point(b)); } } } }
    else if (c instanceof Light) {
      color = YELLOW; const put = here(Vector3.zero);
      if (c.type === 2) ball(put, c.range); else if (c.type === 1) { arc(put, X, Y, 0.5); for (let i = 0; i < 8; i++) { const a = i / 4 * Math.PI, x = Math.cos(a) * 0.5, y = Math.sin(a) * 0.5; line(put(v(x, y, 0)), put(v(x, y, 1.6))); } }
      else { const r = c.range * Math.tan(Math.min(179, c.spotAngle) * Math.PI / 360), m = v(0, 0, c.range); arc(put, X, Y, r, 0, 2 * Math.PI, m); for (const [x, y] of [[r, 0], [-r, 0], [0, r], [0, -r]]) line(at, put(v(x, y, c.range))); }
    }
    else if (c instanceof Camera) {
      color = WHITE; const w = c._view(), put = (p: Vector3) => plus(w.eye, Quaternion._rotate(w.turn, p)), at = (d: number, i: number) => { const k = w.flat ? 1 : d; return put(v((i === 1 || i === 2 ? 1 : -1) * w.halfX * k, (i > 1 ? 1 : -1) * w.halfY * k, d)); };
      for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; line(at(w.near, i), at(w.near, n)); line(at(w.far, i), at(w.far, n)); line(at(w.near, i), at(w.far, i)); }
    }
    else if (c instanceof AudioSource && c.spatialBlend > 0) { color = BLUE; const put = here(Vector3.zero, Quaternion.identity); ball(put, c.minDistance); ball(put, c.maxDistance); }
  } return out;
}
