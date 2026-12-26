import { hashOf, Vector3, type Ref } from './vector';

const RAD = Math.PI / 180, DEG = 180 / Math.PI;

/** A rotation. Euler angles are in degrees and apply z first, then x, then y. */
export class Quaternion {
  x: number; y: number; z: number; w: number;
  constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; }

  static get identity() { return new Quaternion(0, 0, 0, 1); }

  static Euler(x: number | Vector3, y = 0, z = 0) {
    if (typeof x !== 'number') { y = x.y; z = x.z; x = x.x; }
    const hx = x * RAD / 2, hy = y * RAD / 2, hz = z * RAD / 2;
    const cx = Math.cos(hx), sx = Math.sin(hx), cy = Math.cos(hy), sy = Math.sin(hy), cz = Math.cos(hz), sz = Math.sin(hz);
    return new Quaternion(
      cy * sx * cz + sy * cx * sz,
      sy * cx * cz - cy * sx * sz,
      cy * cx * sz - sy * sx * cz,
      cy * cx * cz + sy * sx * sz);
  }

  get eulerAngles(): Vector3 {
    const { x, y, z, w } = this.normalized;
    const m12 = 2 * (y * z - w * x);
    let ex: number, ey: number, ez: number;
    if (Math.abs(m12) < 0.999999) {
      ex = Math.asin(-m12);
      ey = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
      ez = Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z));
    } else {
      // Looking straight up or down: y and z turn around the same line, so put it all in y.
      ex = -Math.sign(m12) * Math.PI / 2;
      ey = Math.atan2(-2 * (x * z - w * y), 1 - 2 * (y * y + z * z));
      ez = 0;
    }
    const wrap = (a: number) => { a = a * DEG; a = a < 0 ? a + 360 : a; return a > 359.99999 || Math.abs(a) < 1e-6 ? 0 : a; };
    return new Vector3(wrap(ex), wrap(ey), wrap(ez));
  }
  set eulerAngles(v: Vector3) { const q = Quaternion.Euler(v.x, v.y, v.z); this.Set(q.x, q.y, q.z, q.w); }

  get normalized() {
    const m = Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
    return m < 1e-12 ? Quaternion.identity : new Quaternion(this.x / m, this.y / m, this.z / m, this.w / m);
  }
  Normalize() { const n = this.normalized; this.Set(n.x, n.y, n.z, n.w); }
  Set(x: number, y: number, z: number, w: number) { this.x = x; this.y = y; this.z = z; this.w = w; }
  ToAngleAxis(angle: Ref<number>, axis: Ref<Vector3>) {
    const q = this.normalized, s = Math.sqrt(1 - q.w * q.w);
    angle.v = 2 * Math.acos(Math.max(-1, Math.min(1, q.w))) * DEG;
    axis.v = s < 1e-6 ? Vector3.right : new Vector3(q.x / s, q.y / s, q.z / s);
  }
  Equals(o: unknown) { return o instanceof Quaternion && o.x === this.x && o.y === this.y && o.z === this.z && o.w === this.w; }
  GetHashCode() { return hashOf(this.x, this.y, this.z, this.w); }
  ToString() { return `(${this.x.toFixed(5)}, ${this.y.toFixed(5)}, ${this.z.toFixed(5)}, ${this.w.toFixed(5)})`; }
  $clone() { return new Quaternion(this.x, this.y, this.z, this.w); }

  static AngleAxis(angle: number, axis: Vector3) {
    const a = axis.normalized, h = angle * RAD / 2, s = Math.sin(h);
    return new Quaternion(a.x * s, a.y * s, a.z * s, Math.cos(h));
  }

  static LookRotation(forward: Vector3, up: Vector3 = Vector3.up) {
    const f = forward.normalized;
    if (f.sqrMagnitude === 0) return Quaternion.identity;
    let r = Vector3.Cross(up, f);
    if (r.sqrMagnitude < 1e-10) r = Vector3.Cross(Math.abs(f.z) < 0.9 ? Vector3.back : Vector3.right, f);
    r.Normalize();
    return Quaternion._fromAxes(r, Vector3.Cross(f, r), f);
  }

  /** Rotation whose local x, y, z axes are the given perpendicular unit vectors. */
  static _fromAxes(r: Vector3, u: Vector3, f: Vector3) {
    const trace = r.x + u.y + f.z;
    if (trace > 0) {
      const s = Math.sqrt(trace + 1) * 2;
      return new Quaternion((u.z - f.y) / s, (f.x - r.z) / s, (r.y - u.x) / s, s / 4);
    }
    if (r.x > u.y && r.x > f.z) {
      const s = Math.sqrt(1 + r.x - u.y - f.z) * 2;
      return new Quaternion(s / 4, (r.y + u.x) / s, (f.x + r.z) / s, (u.z - f.y) / s);
    }
    if (u.y > f.z) {
      const s = Math.sqrt(1 + u.y - r.x - f.z) * 2;
      return new Quaternion((r.y + u.x) / s, s / 4, (u.z + f.y) / s, (f.x - r.z) / s);
    }
    const s = Math.sqrt(1 + f.z - r.x - u.y) * 2;
    return new Quaternion((f.x + r.z) / s, (u.z + f.y) / s, s / 4, (r.y - u.x) / s);
  }

  static FromToRotation(from: Vector3, to: Vector3) {
    const a = from.normalized, b = to.normalized, d = Vector3.Dot(a, b);
    if (d < -0.999999) {
      let axis = Vector3.Cross(Vector3.right, a);
      if (axis.sqrMagnitude < 1e-6) axis = Vector3.Cross(Vector3.up, a);
      return Quaternion.AngleAxis(180, axis);
    }
    const c = Vector3.Cross(a, b);
    return new Quaternion(c.x, c.y, c.z, 1 + d).normalized;
  }

  static Dot(a: Quaternion, b: Quaternion) { return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; }
  static Angle(a: Quaternion, b: Quaternion) {
    const d = Math.min(1, Math.abs(Quaternion.Dot(a, b)));
    return d > 0.99999999 ? 0 : 2 * Math.acos(d) * DEG;
  }
  static Inverse(q: Quaternion) {
    const n = Quaternion.Dot(q, q);
    return n < 1e-12 ? Quaternion.identity : new Quaternion(-q.x / n, -q.y / n, -q.z / n, q.w / n);
  }
  static Lerp(a: Quaternion, b: Quaternion, t: number) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const s = Quaternion.Dot(a, b) < 0 ? -t : t, k = 1 - t;
    return new Quaternion(a.x * k + b.x * s, a.y * k + b.y * s, a.z * k + b.z * s, a.w * k + b.w * s).normalized;
  }
  static Slerp(a: Quaternion, b: Quaternion, t: number) { return Quaternion.SlerpUnclamped(a, b, t < 0 ? 0 : t > 1 ? 1 : t); }
  static SlerpUnclamped(a: Quaternion, b: Quaternion, t: number) {
    let d = Quaternion.Dot(a, b), sign = 1;
    if (d < 0) { d = -d; sign = -1; }
    let ka = 1 - t, kb = t;
    if (d < 0.99995) {
      const th = Math.acos(d), s = Math.sin(th);
      ka = Math.sin((1 - t) * th) / s; kb = Math.sin(t * th) / s;
    }
    kb *= sign;
    return new Quaternion(a.x * ka + b.x * kb, a.y * ka + b.y * kb, a.z * ka + b.z * kb, a.w * ka + b.w * kb).normalized;
  }
  static RotateTowards(from: Quaternion, to: Quaternion, maxDegrees: number) {
    const angle = Quaternion.Angle(from, to);
    return angle < 1e-6 ? to.$clone() : Quaternion.SlerpUnclamped(from, to, Math.min(1, maxDegrees / angle));
  }

  static op_Multiply(a: Quaternion, b: Quaternion | Vector3): Quaternion | Vector3 {
    return b instanceof Quaternion ? Quaternion._mul(a, b) : Quaternion._rotate(a, b);
  }
  static _mul(a: Quaternion, b: Quaternion) {
    return new Quaternion(
      a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
      a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
      a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
      a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
  }
  static _rotate(q: Quaternion, v: Vector3) {
    const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
    return new Vector3(
      v.x + q.w * tx + q.y * tz - q.z * ty,
      v.y + q.w * ty + q.z * tx - q.x * tz,
      v.z + q.w * tz + q.x * ty - q.y * tx);
  }
  static op_Equality(a: Quaternion, b: Quaternion) { return Quaternion.Dot(a, b) > 0.999999; }
  static op_Inequality(a: Quaternion, b: Quaternion) { return !Quaternion.op_Equality(a, b); }
}
