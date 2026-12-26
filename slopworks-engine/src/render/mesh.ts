// Shapes made of triangles. A triangle's front is the side from which its corners go round clockwise.
import { fail, ArgumentException } from '../csharp/lib/exceptions';
import { iter } from '../csharp/runtime';
import { Bounds, Color, Vector2, Vector3 } from '../math/index';
import { EngineObject } from '../core/index';

let parts = 0;
/** A run of triangles that is drawn with one material. */
export interface MeshPart { start: number; count: number; /** Tells it apart from every other part there is. */ id: number }
export interface MeshHit { distance: number; normal: Vector3; triangle: number; u: number; v: number }
type Many<T> = Iterable<T> | null;

export class Mesh extends EngineObject {
  _pos = new Float32Array(0); _normal = new Float32Array(0); _uv = new Float32Array(0); _color: Float32Array | null = null; _index = new Uint32Array(0);
  _parts: MeshPart[] = [{ start: 0, count: 0, id: ++parts }];
  private box = new Bounds();
  /** Goes up with every change, so that the graphics card's copy can be renewed. */
  _version = 1;
  /** What painter.ts keeps for it on the graphics card. */
  _gpu: { free(): void } | null = null;

  static _from(pos: number[] | Float32Array, normal: number[] | Float32Array, uv: number[] | Float32Array, index: number[] | Uint32Array, parts?: [number, number][]): Mesh {
    const m = new Mesh(); m._pos = new Float32Array(pos); m._normal = new Float32Array(normal); m._uv = new Float32Array(uv); m._index = new Uint32Array(index);
    m.split(parts ?? [[0, m._index.length]]); m.RecalculateBounds(); return m;
  }
  private split(p: [number, number][]) { this._parts = p.map(([start, count]) => ({ start, count, id: ++parts })); this._version++; }

  get vertexCount() { return this._pos.length / 3; }
  get vertices(): Vector3[] { return vectors(this._pos); }
  set vertices(v: Many<Vector3>) { this._pos = flat3(v); if (this._normal.length !== this._pos.length) this._normal = new Float32Array(0); if (this._color && this._color.length / 4 !== this.vertexCount) this._color = null; this.RecalculateBounds(); }
  get normals(): Vector3[] { return vectors(this._normal); }
  set normals(v: Many<Vector3>) { this._normal = this.fits(flat3(v), 3, 'normals'); this._version++; }
  get uv(): Vector2[] { const a = this._uv, out: Vector2[] = []; for (let i = 0; i < a.length; i += 2) out.push(new Vector2(a[i], a[i + 1])); return out; }
  set uv(v: Many<Vector2>) { const out: number[] = []; if (v) for (const p of iter(v)) out.push(p.x, p.y); this._uv = this.fits(new Float32Array(out), 2, 'uv'); this._version++; }
  get colors(): Color[] { const a = this._color, out: Color[] = []; if (a) for (let i = 0; i < a.length; i += 4) out.push(new Color(a[i], a[i + 1], a[i + 2], a[i + 3])); return out; }
  set colors(v: Many<Color>) { const out: number[] = []; if (v) for (const c of iter(v)) out.push(c.r, c.g, c.b, c.a); this._color = out.length ? this.fits(new Float32Array(out), 4, 'colors') : null; this._version++; }
  private fits(a: Float32Array<ArrayBuffer>, size: number, what: string) { return a.length && a.length / size !== this.vertexCount ? fail(ArgumentException, `The mesh has ${this.vertexCount} vertices, so it needs as many ${what}, not ${a.length / size}. Set the vertices first.`) as never : a; }

  get triangles(): Int32Array { return new Int32Array(this._index); }
  set triangles(t: Many<number>) { this._index = this.checked(t); this.split([[0, this._index.length]]); }
  private checked(t: Many<number>): Uint32Array<ArrayBuffer> {
    const a = t ? Uint32Array.from(iter(t) as Iterable<number>) : new Uint32Array(0), n = this.vertexCount; if (a.length % 3) fail(ArgumentException, `Triangles need three corners each, and ${a.length} can't be divided by 3.`);
    for (const i of a) if (i >= n) fail(ArgumentException, `A triangle uses vertex number ${i | 0}, but the mesh only has ${n} (counted from 0). Set the vertices first.`); return a;
  }
  get subMeshCount() { return this._parts.length; }
  set subMeshCount(n: number) { const old = this._parts.map(p => [p.start, p.count] as [number, number]); while (old.length < n) old.push([this._index.length, 0]); this.split(old.slice(0, n)); }
  GetTriangles(part: number): Int32Array { const p = this._parts[part]; return p ? new Int32Array(this._index.slice(p.start, p.start + p.count)) : new Int32Array(0); }
  SetTriangles(t: Many<number>, part: number) {
    const mine = this.checked(t), all = this._parts.map((_, i) => i === part ? mine : new Uint32Array(this.GetTriangles(i))); if (part >= all.length) fail(ArgumentException, `The mesh has ${all.length} sub-meshes. Set subMeshCount first.`);
    const whole = new Uint32Array(all.reduce((s, a) => s + a.length, 0)), split: [number, number][] = []; let at = 0; for (const a of all) { whole.set(a, at); split.push([at, a.length]); at += a.length; } this._index = whole; this.split(split);
  }
  SetVertices(v: Many<Vector3>) { this.vertices = v as Vector3[]; } SetNormals(v: Many<Vector3>) { this.normals = v as Vector3[]; } SetUVs(_: number, v: Many<Vector2>) { this.uv = v as Vector2[]; } SetColors(v: Many<Color>) { this.colors = v as Color[]; }
  Clear() { this._pos = new Float32Array(0); this._normal = new Float32Array(0); this._uv = new Float32Array(0); this._color = null; this._index = new Uint32Array(0); this.split([[0, 0]]); this.box = new Bounds(); }

  get bounds(): Bounds { return this.box.$clone(); }
  set bounds(b: Bounds) { this.box = b.$clone(); this._version++; }
  /** The same, without making a copy. Don't change it. */
  get _box(): Bounds { return this.box; }
  RecalculateBounds() {
    const p = this._pos, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
    this.box = new Bounds(); if (p.length) this.box.SetMinMax(new Vector3(lo[0], lo[1], lo[2]), new Vector3(hi[0], hi[1], hi[2])); this._version++;
  }
  /** Smooth: a corner used by several triangles points the average way. */
  RecalculateNormals() {
    const p = this._pos, n = new Float32Array(p.length), t = this._index;
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
    }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]); if (l > 0) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } else n[i + 1] = 1; }
    this._normal = n; this._version++;
  }

  /** The nearest front that a ray hits. `distance` counts in lengths of `d`. */
  _raycast(o: Vector3, d: Vector3, farthest = Infinity): MeshHit | null {
    const p = this._pos, t = this._index; let best = farthest, hit = -1, hu = 0, hv = 0;
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
      const qx = d.y * vz - d.z * vy, qy = d.z * vx - d.x * vz, qz = d.x * vy - d.y * vx, det = ux * qx + uy * qy + uz * qz; if (det <= 1e-12) continue; // seen from behind, or from the side
      const sx = o.x - ax, sy = o.y - ay, sz = o.z - az, u = (sx * qx + sy * qy + sz * qz) / det; if (u < 0 || u > 1) continue;
      const rx = sy * uz - sz * uy, ry = sz * ux - sx * uz, rz = sx * uy - sy * ux, v = (d.x * rx + d.y * ry + d.z * rz) / det; if (v < 0 || u + v > 1) continue;
      const at = (vx * rx + vy * ry + vz * rz) / det; if (at >= 0 && at < best) { best = at; hit = i; hu = u; hv = v; }
    }
    if (hit < 0) return null;
    const [a, b, c] = [t[hit], t[hit + 1], t[hit + 2]].map(i => new Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
    return { distance: best, normal: Vector3.Cross(Vector3.op_Subtraction(b, a), Vector3.op_Subtraction(c, a)).normalized, triangle: hit / 3, u: hu, v: hv };
  }
  override _copy() { const m = Mesh._from(this._pos, this._normal, this._uv, this._index, this._parts.map(p => [p.start, p.count])); m._color = this._color && this._color.slice(); return m; }
  override _dispose() { this._gpu?.free(); this._gpu = null; }
}
function vectors(a: Float32Array): Vector3[] { const out: Vector3[] = []; for (let i = 0; i < a.length; i += 3) out.push(new Vector3(a[i], a[i + 1], a[i + 2])); return out; }
function flat3(v: Many<Vector3>): Float32Array<ArrayBuffer> { const out: number[] = []; if (v) for (const p of iter(v)) out.push(p.x, p.y, p.z); return new Float32Array(out); }
