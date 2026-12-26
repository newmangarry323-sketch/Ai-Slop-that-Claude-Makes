// 2D and 3D vectors. Scripts use these through C#, where they are structs: the
// C# compiler calls $clone() wherever C# would copy, and op_* for operators.

/** A variable passed by reference (C# `ref` and `out`). */
export interface Ref<T> { v: T }

/** Time since the last frame, for the SmoothDamp functions. Written by core/time. */
export const clock = { deltaTime: 1 / 60 };

const EPS = 1e-5;
const fixed = (n: number, digits: number) => { const s = n.toFixed(digits); return Number(s) === 0 ? (0).toFixed(digits) : s; };
const digitsOf = (format: string | null) => { const m = /^[Ff](\d+)$/.exec(format ?? ''); return m ? Number(m[1]) : 2; };

/** One whole number for several numbers, for dictionaries and sets. */
export function hashOf(...numbers: number[]): number { let h = 17; for (const n of numbers) h = Math.imul(h, 31) + Math.imul(n * 8191 | 0, 0x9e3779b1) | 0; return h ^ h >>> 15; }

export class Vector3 {
  x: number; y: number; z: number;
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }

  static get zero() { return new Vector3(0, 0, 0); }
  static get one() { return new Vector3(1, 1, 1); }
  static get up() { return new Vector3(0, 1, 0); }
  static get down() { return new Vector3(0, -1, 0); }
  static get left() { return new Vector3(-1, 0, 0); }
  static get right() { return new Vector3(1, 0, 0); }
  static get forward() { return new Vector3(0, 0, 1); }
  static get back() { return new Vector3(0, 0, -1); }
  static get positiveInfinity() { return new Vector3(Infinity, Infinity, Infinity); }
  static get negativeInfinity() { return new Vector3(-Infinity, -Infinity, -Infinity); }

  get magnitude() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  get sqrMagnitude() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  get normalized() { const v = this.$clone(); v.Normalize(); return v; }

  Set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; }
  Normalize() {
    const m = this.magnitude;
    if (m > EPS) { this.x /= m; this.y /= m; this.z /= m; } else this.Set(0, 0, 0);
  }
  Scale(s: Vector3) { this.x *= s.x; this.y *= s.y; this.z *= s.z; }
  get_Item(i: number) { return i === 0 ? this.x : i === 1 ? this.y : i === 2 ? this.z : badIndex(i); }
  set_Item(i: number, value: number) { if (i === 0) this.x = value; else if (i === 1) this.y = value; else if (i === 2) this.z = value; else badIndex(i); }
  Equals(o: unknown) { return o instanceof Vector3 && o.x === this.x && o.y === this.y && o.z === this.z; }
  GetHashCode() { return hashOf(this.x, this.y, this.z); }
  ToString(format: string | null = null) { const d = digitsOf(format); return `(${fixed(this.x, d)}, ${fixed(this.y, d)}, ${fixed(this.z, d)})`; }
  $clone() { return new Vector3(this.x, this.y, this.z); }

  static Normalize(v: Vector3) { return v.normalized; }
  static Magnitude(v: Vector3) { return v.magnitude; }
  static Dot(a: Vector3, b: Vector3) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  static Cross(a: Vector3, b: Vector3) { return new Vector3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  static Distance(a: Vector3, b: Vector3) { const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return Math.sqrt(x * x + y * y + z * z); }
  static Lerp(a: Vector3, b: Vector3, t: number) { return Vector3.LerpUnclamped(a, b, t < 0 ? 0 : t > 1 ? 1 : t); }
  static LerpUnclamped(a: Vector3, b: Vector3, t: number) { return new Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
  static Slerp(a: Vector3, b: Vector3, t: number) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const la = a.magnitude, lb = b.magnitude;
    if (la < EPS || lb < EPS) return Vector3.LerpUnclamped(a, b, t);
    const dot = Math.max(-1, Math.min(1, Vector3.Dot(a, b) / (la * lb)));
    const theta = Math.acos(dot), s = Math.sin(theta);
    if (s < 1e-4) return Vector3.LerpUnclamped(a, b, t);
    const ka = Math.sin((1 - t) * theta) / s / la, kb = Math.sin(t * theta) / s / lb, len = la + (lb - la) * t;
    return new Vector3((a.x * ka + b.x * kb) * len, (a.y * ka + b.y * kb) * len, (a.z * ka + b.z * kb) * len);
  }
  /** Turns a direction towards another one, by at most this angle (in radians), and changes its length by at most `maxStep`. */
  static RotateTowards(from: Vector3, to: Vector3, maxRadians: number, maxStep: number) {
    const a = from.magnitude, b = to.magnitude; if (a < 1e-12 || b < 1e-12) return Vector3.MoveTowards(from, to, maxStep);
    const angle = Vector3.Angle(from, to) * Math.PI / 180, d = Vector3.Slerp(Vector3.op_Division(from, a), Vector3.op_Division(to, b), angle <= maxRadians ? 1 : maxRadians / angle), k = (a + Math.max(-maxStep, Math.min(maxStep, b - a))) / (d.magnitude || 1);
    return new Vector3(d.x * k, d.y * k, d.z * k);
  }
  static MoveTowards(from: Vector3, to: Vector3, maxStep: number) {
    const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, d = Math.sqrt(x * x + y * y + z * z);
    if (d <= maxStep || d < 1e-12) return to.$clone();
    const k = maxStep / d;
    return new Vector3(from.x + x * k, from.y + y * k, from.z + z * k);
  }
  static Angle(a: Vector3, b: Vector3) {
    const d = Math.sqrt(a.sqrMagnitude * b.sqrMagnitude);
    return d < 1e-15 ? 0 : Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(a, b) / d))) * 180 / Math.PI;
  }
  static SignedAngle(a: Vector3, b: Vector3, axis: Vector3) {
    const angle = Vector3.Angle(a, b);
    return Vector3.Dot(axis, Vector3.Cross(a, b)) < 0 ? -angle : angle;
  }
  static Project(v: Vector3, onto: Vector3) {
    const d = onto.sqrMagnitude;
    return d < 1e-15 ? Vector3.zero : Vector3.op_Multiply(onto, Vector3.Dot(v, onto) / d);
  }
  static ProjectOnPlane(v: Vector3, normal: Vector3) { return Vector3.op_Subtraction(v, Vector3.Project(v, normal)); }
  static Reflect(v: Vector3, n: Vector3) { const k = 2 * Vector3.Dot(v, n); return new Vector3(v.x - k * n.x, v.y - k * n.y, v.z - k * n.z); }
  static Scale(a: Vector3, b: Vector3) { return new Vector3(a.x * b.x, a.y * b.y, a.z * b.z); }
  static Min(a: Vector3, b: Vector3) { return new Vector3(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)); }
  static Max(a: Vector3, b: Vector3) { return new Vector3(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)); }
  static ClampMagnitude(v: Vector3, max: number) { const m = v.magnitude; return m > max ? Vector3.op_Multiply(v, max / m) : v.$clone(); }
  static SmoothDamp(from: Vector3, to: Vector3, velocity: Ref<Vector3>, smoothTime: number, maxSpeed = Infinity, dt = clock.deltaTime) {
    const out = new Vector3(), vel = new Vector3();
    for (const k of ['x', 'y', 'z'] as const) {
      const r = { v: velocity.v[k] };
      out[k] = smoothDamp(from[k], to[k], r, smoothTime, maxSpeed, dt);
      vel[k] = r.v;
    }
    velocity.v = vel;
    return out;
  }

  static op_Addition(a: Vector3, b: Vector3) { return new Vector3(a.x + b.x, a.y + b.y, a.z + b.z); }
  static op_Subtraction(a: Vector3, b: Vector3) { return new Vector3(a.x - b.x, a.y - b.y, a.z - b.z); }
  static op_UnaryNegation(a: Vector3) { return new Vector3(-a.x, -a.y, -a.z); }
  static op_Multiply(a: Vector3 | number, b: Vector3 | number) {
    if (typeof a === 'number') { const v = b as Vector3; return new Vector3(v.x * a, v.y * a, v.z * a); }
    const k = b as number;
    return new Vector3(a.x * k, a.y * k, a.z * k);
  }
  static op_Division(a: Vector3, k: number) { return new Vector3(a.x / k, a.y / k, a.z / k); }
  static op_Equality(a: Vector3, b: Vector3) { const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return x * x + y * y + z * z < 9.99999944e-11; }
  static op_Inequality(a: Vector3, b: Vector3) { return !Vector3.op_Equality(a, b); }
}

export class Vector2 {
  x: number; y: number;
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }

  static get zero() { return new Vector2(0, 0); }
  static get one() { return new Vector2(1, 1); }
  static get up() { return new Vector2(0, 1); }
  static get down() { return new Vector2(0, -1); }
  static get left() { return new Vector2(-1, 0); }
  static get right() { return new Vector2(1, 0); }

  get magnitude() { return Math.hypot(this.x, this.y); }
  get sqrMagnitude() { return this.x * this.x + this.y * this.y; }
  get normalized() { const v = this.$clone(); v.Normalize(); return v; }

  Set(x: number, y: number) { this.x = x; this.y = y; }
  Normalize() { const m = this.magnitude; if (m > EPS) { this.x /= m; this.y /= m; } else this.Set(0, 0); }
  Scale(s: Vector2) { this.x *= s.x; this.y *= s.y; }
  get_Item(i: number) { return i === 0 ? this.x : i === 1 ? this.y : badIndex(i); }
  set_Item(i: number, value: number) { if (i === 0) this.x = value; else if (i === 1) this.y = value; else badIndex(i); }
  Equals(o: unknown) { return o instanceof Vector2 && o.x === this.x && o.y === this.y; }
  GetHashCode() { return hashOf(this.x, this.y); }
  ToString(format: string | null = null) { const d = digitsOf(format); return `(${fixed(this.x, d)}, ${fixed(this.y, d)})`; }
  $clone() { return new Vector2(this.x, this.y); }

  static Dot(a: Vector2, b: Vector2) { return a.x * b.x + a.y * b.y; }
  static Distance(a: Vector2, b: Vector2) { return Math.hypot(a.x - b.x, a.y - b.y); }
  static Lerp(a: Vector2, b: Vector2, t: number) { t = t < 0 ? 0 : t > 1 ? 1 : t; return new Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); }
  static LerpUnclamped(a: Vector2, b: Vector2, t: number) { return new Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); }
  static MoveTowards(from: Vector2, to: Vector2, maxStep: number) {
    const x = to.x - from.x, y = to.y - from.y, d = Math.hypot(x, y);
    return d <= maxStep || d < 1e-12 ? to.$clone() : new Vector2(from.x + x * maxStep / d, from.y + y * maxStep / d);
  }
  static Angle(a: Vector2, b: Vector2) { return Math.abs(Vector2.SignedAngle(a, b)); }
  static SignedAngle(a: Vector2, b: Vector2) {
    return Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y) * 180 / Math.PI;
  }
  static Perpendicular(v: Vector2) { return new Vector2(-v.y, v.x); }
  static Scale(a: Vector2, b: Vector2) { return new Vector2(a.x * b.x, a.y * b.y); }
  static Min(a: Vector2, b: Vector2) { return new Vector2(Math.min(a.x, b.x), Math.min(a.y, b.y)); }
  static Max(a: Vector2, b: Vector2) { return new Vector2(Math.max(a.x, b.x), Math.max(a.y, b.y)); }
  static ClampMagnitude(v: Vector2, max: number) { const m = v.magnitude; return m > max ? new Vector2(v.x * max / m, v.y * max / m) : v.$clone(); }

  static op_Addition(a: Vector2, b: Vector2) { return new Vector2(a.x + b.x, a.y + b.y); }
  static op_Subtraction(a: Vector2, b: Vector2) { return new Vector2(a.x - b.x, a.y - b.y); }
  static op_UnaryNegation(a: Vector2) { return new Vector2(-a.x, -a.y); }
  static op_Multiply(a: Vector2 | number, b: Vector2 | number) {
    if (typeof a === 'number') { const v = b as Vector2; return new Vector2(v.x * a, v.y * a); }
    if (typeof b === 'number') return new Vector2(a.x * b, a.y * b);
    return new Vector2(a.x * b.x, a.y * b.y);
  }
  static op_Division(a: Vector2, k: number) { return new Vector2(a.x / k, a.y / k); }
  static op_Equality(a: Vector2, b: Vector2) { const x = a.x - b.x, y = a.y - b.y; return x * x + y * y < 9.99999944e-11; }
  static op_Inequality(a: Vector2, b: Vector2) { return !Vector2.op_Equality(a, b); }
  static op_Implicit_Vector3(v: Vector2) { return new Vector3(v.x, v.y, 0); }
  static op_Implicit_Vector2(v: Vector3) { return new Vector2(v.x, v.y); }
}

export class Vector3Int {
  x: number; y: number; z: number;
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  static get zero() { return new Vector3Int(0, 0, 0); }
  static get one() { return new Vector3Int(1, 1, 1); }
  static get up() { return new Vector3Int(0, 1, 0); }
  static get down() { return new Vector3Int(0, -1, 0); }
  static get left() { return new Vector3Int(-1, 0, 0); }
  static get right() { return new Vector3Int(1, 0, 0); }
  static get forward() { return new Vector3Int(0, 0, 1); }
  static get back() { return new Vector3Int(0, 0, -1); }
  get magnitude() { return Math.sqrt(this.sqrMagnitude); }
  get sqrMagnitude() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  Set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; }
  Equals(o: unknown) { return o instanceof Vector3Int && o.x === this.x && o.y === this.y && o.z === this.z; }
  GetHashCode() { return hashOf(this.x, this.y, this.z); }
  ToString() { return `(${this.x}, ${this.y}, ${this.z})`; }
  $clone() { return new Vector3Int(this.x, this.y, this.z); }
  static FloorToInt(v: Vector3) { return new Vector3Int(Math.floor(v.x), Math.floor(v.y), Math.floor(v.z)); }
  static RoundToInt(v: Vector3) { return new Vector3Int(Math.round(v.x), Math.round(v.y), Math.round(v.z)); }
  static CeilToInt(v: Vector3) { return new Vector3Int(Math.ceil(v.x), Math.ceil(v.y), Math.ceil(v.z)); }
  static Distance(a: Vector3Int, b: Vector3Int) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
  static op_Addition(a: Vector3Int, b: Vector3Int) { return new Vector3Int(a.x + b.x, a.y + b.y, a.z + b.z); }
  static op_Subtraction(a: Vector3Int, b: Vector3Int) { return new Vector3Int(a.x - b.x, a.y - b.y, a.z - b.z); }
  static op_UnaryNegation(a: Vector3Int) { return new Vector3Int(-a.x, -a.y, -a.z); }
  static op_Multiply(a: Vector3Int | number, b: Vector3Int | number) {
    if (typeof a === 'number') { const v = b as Vector3Int; return new Vector3Int(v.x * a, v.y * a, v.z * a); }
    const k = b as number;
    return new Vector3Int(a.x * k, a.y * k, a.z * k);
  }
  static op_Equality(a: Vector3Int, b: Vector3Int) { return a.x === b.x && a.y === b.y && a.z === b.z; }
  static op_Inequality(a: Vector3Int, b: Vector3Int) { return !Vector3Int.op_Equality(a, b); }
  static op_Implicit_Vector3(v: Vector3Int) { return new Vector3(v.x, v.y, v.z); }
}

export class Vector2Int {
  x: number; y: number;
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  static get zero() { return new Vector2Int(0, 0); }
  static get one() { return new Vector2Int(1, 1); }
  static get up() { return new Vector2Int(0, 1); }
  static get down() { return new Vector2Int(0, -1); }
  static get left() { return new Vector2Int(-1, 0); }
  static get right() { return new Vector2Int(1, 0); }
  get magnitude() { return Math.hypot(this.x, this.y); }
  get sqrMagnitude() { return this.x * this.x + this.y * this.y; }
  Equals(o: unknown) { return o instanceof Vector2Int && o.x === this.x && o.y === this.y; }
  GetHashCode() { return hashOf(this.x, this.y); }
  ToString() { return `(${this.x}, ${this.y})`; }
  $clone() { return new Vector2Int(this.x, this.y); }
  static FloorToInt(v: Vector2) { return new Vector2Int(Math.floor(v.x), Math.floor(v.y)); }
  static RoundToInt(v: Vector2) { return new Vector2Int(Math.round(v.x), Math.round(v.y)); }
  static Distance(a: Vector2Int, b: Vector2Int) { return Math.hypot(a.x - b.x, a.y - b.y); }
  static op_Addition(a: Vector2Int, b: Vector2Int) { return new Vector2Int(a.x + b.x, a.y + b.y); }
  static op_Subtraction(a: Vector2Int, b: Vector2Int) { return new Vector2Int(a.x - b.x, a.y - b.y); }
  static op_UnaryNegation(a: Vector2Int) { return new Vector2Int(-a.x, -a.y); }
  static op_Multiply(a: Vector2Int, k: number) { return new Vector2Int(a.x * k, a.y * k); }
  static op_Equality(a: Vector2Int, b: Vector2Int) { return a.x === b.x && a.y === b.y; }
  static op_Inequality(a: Vector2Int, b: Vector2Int) { return !Vector2Int.op_Equality(a, b); }
  static op_Implicit_Vector2(v: Vector2Int) { return new Vector2(v.x, v.y); }
}

function badIndex(i: number): never { throw new RangeError(`Invalid vector index ${i}`); }

/** Critically damped spring, the usual approximation of e^-x used in games. */
export function smoothDamp(from: number, to: number, velocity: Ref<number>, smoothTime: number, maxSpeed = Infinity, dt = clock.deltaTime) {
  if (dt <= 0) return from;
  smoothTime = Math.max(1e-4, smoothTime);
  const omega = 2 / smoothTime, x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const limit = maxSpeed * smoothTime;
  const change = Math.max(-limit, Math.min(limit, from - to));
  const target = from - change;
  const temp = (velocity.v + omega * change) * dt;
  velocity.v = (velocity.v - omega * temp) * exp;
  let out = target + (change + temp) * exp;
  if ((to - from > 0) === (out > to)) { out = to; velocity.v = 0; }
  return out;
}
