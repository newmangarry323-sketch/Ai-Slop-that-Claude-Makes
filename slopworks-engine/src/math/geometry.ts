import { hashOf, Vector2, Vector3, type Ref } from './vector';

export class Ray {
  origin: Vector3; direction: Vector3;
  constructor(origin = Vector3.zero, direction = Vector3.forward) { this.origin = origin.$clone(); this.direction = direction.normalized; }
  GetPoint(distance: number) { return Vector3.op_Addition(this.origin, Vector3.op_Multiply(this.direction, distance)); }
  ToString() { return `Origin: ${this.origin.ToString()}, Dir: ${this.direction.ToString()}`; }
  $clone() { return new Ray(this.origin, this.direction); }
}

export class Plane {
  normal: Vector3; distance: number;
  constructor(normal = Vector3.up, point: Vector3 | number = 0) {
    this.normal = normal.normalized;
    this.distance = typeof point === 'number' ? point : -Vector3.Dot(this.normal, point);
  }
  GetDistanceToPoint(p: Vector3) { return Vector3.Dot(this.normal, p) + this.distance; }
  GetSide(p: Vector3) { return this.GetDistanceToPoint(p) > 0; }
  Raycast(ray: Ray, enter: Ref<number>) {
    const along = Vector3.Dot(ray.direction, this.normal);
    enter.v = Math.abs(along) < 1e-9 ? 0 : -this.GetDistanceToPoint(ray.origin) / along;
    return enter.v > 0;
  }
  $clone() { return new Plane(this.normal, this.distance); }
}

/** Box lined up with the world axes. */
export class Bounds {
  center: Vector3; extents: Vector3;
  constructor(center = Vector3.zero, size = Vector3.zero) { this.center = center.$clone(); this.extents = Vector3.op_Multiply(size, 0.5) as Vector3; }
  get size() { return Vector3.op_Multiply(this.extents, 2) as Vector3; }
  set size(s: Vector3) { this.extents = Vector3.op_Multiply(s, 0.5) as Vector3; }
  get min() { return Vector3.op_Subtraction(this.center, this.extents); }
  get max() { return Vector3.op_Addition(this.center, this.extents); }
  SetMinMax(min: Vector3, max: Vector3) {
    this.center = Vector3.Lerp(min, max, 0.5);
    this.extents = Vector3.op_Multiply(Vector3.op_Subtraction(max, min), 0.5) as Vector3;
  }
  Encapsulate(what: Vector3 | Bounds) {
    const lo = what instanceof Bounds ? what.min : what, hi = what instanceof Bounds ? what.max : what;
    this.SetMinMax(Vector3.Min(this.min, lo), Vector3.Max(this.max, hi));
  }
  Expand(amount: number) { this.extents = Vector3.op_Addition(this.extents, new Vector3(amount / 2, amount / 2, amount / 2)); }
  Contains(p: Vector3) {
    const c = this.center, e = this.extents;
    return Math.abs(p.x - c.x) <= e.x && Math.abs(p.y - c.y) <= e.y && Math.abs(p.z - c.z) <= e.z;
  }
  Intersects(o: Bounds) {
    const a = this.center, b = o.center, e = this.extents, f = o.extents;
    return Math.abs(a.x - b.x) <= e.x + f.x && Math.abs(a.y - b.y) <= e.y + f.y && Math.abs(a.z - b.z) <= e.z + f.z;
  }
  ClosestPoint(p: Vector3) { return Vector3.Max(this.min, Vector3.Min(this.max, p)); }
  IntersectRay(ray: Ray, distance: Ref<number> | null = null) {
    const lo = this.min, hi = this.max;
    let near = -Infinity, far = Infinity;
    for (const k of ['x', 'y', 'z'] as const) {
      const d = ray.direction[k], o = ray.origin[k];
      if (Math.abs(d) < 1e-12) { if (o < lo[k] || o > hi[k]) return false; continue; }
      const t1 = (lo[k] - o) / d, t2 = (hi[k] - o) / d;
      near = Math.max(near, Math.min(t1, t2)); far = Math.min(far, Math.max(t1, t2));
    }
    if (far < Math.max(0, near)) return false;
    if (distance) distance.v = Math.max(0, near);
    return true;
  }
  $clone() { return new Bounds(this.center, this.size); }
}

/** 2D rectangle. For on-screen UI, y goes down from the top. */
export class Rect {
  x: number; y: number; width: number; height: number;
  constructor(x = 0, y = 0, width = 0, height = 0) { this.x = x; this.y = y; this.width = width; this.height = height; }
  get xMin() { return this.x; } set xMin(v: number) { this.width += this.x - v; this.x = v; }
  get yMin() { return this.y; } set yMin(v: number) { this.height += this.y - v; this.y = v; }
  get xMax() { return this.x + this.width; } set xMax(v: number) { this.width = v - this.x; }
  get yMax() { return this.y + this.height; } set yMax(v: number) { this.height = v - this.y; }
  get center() { return new Vector2(this.x + this.width / 2, this.y + this.height / 2); } set center(c: Vector2) { this.x = c.x - this.width / 2; this.y = c.y - this.height / 2; }
  get position() { return new Vector2(this.x, this.y); } set position(p: Vector2) { this.x = p.x; this.y = p.y; }
  get size() { return new Vector2(this.width, this.height); } set size(s: Vector2) { this.width = s.x; this.height = s.y; }
  get min() { return this.position; } set min(p: Vector2) { this.xMin = p.x; this.yMin = p.y; }
  get max() { return new Vector2(this.xMax, this.yMax); } set max(p: Vector2) { this.xMax = p.x; this.yMax = p.y; }
  Set(x: number, y: number, width: number, height: number) { this.x = x; this.y = y; this.width = width; this.height = height; }
  static get zero() { return new Rect(); }
  static $FromParts(position: Vector2, size: Vector2) { return new Rect(position.x, position.y, size.x, size.y); }
  static MinMaxRect(xMin: number, yMin: number, xMax: number, yMax: number) { return new Rect(xMin, yMin, xMax - xMin, yMax - yMin); }
  Equals(o: unknown) { return o instanceof Rect && o.x === this.x && o.y === this.y && o.width === this.width && o.height === this.height; }
  GetHashCode() { return hashOf(this.x, this.y, this.width, this.height); }
  static op_Equality(a: Rect, b: Rect) { return a.Equals(b); }
  static op_Inequality(a: Rect, b: Rect) { return !a.Equals(b); }
  Contains(p: { x: number; y: number }) { return p.x >= this.x && p.x < this.x + this.width && p.y >= this.y && p.y < this.y + this.height; }
  Overlaps(o: Rect) { return o.xMax > this.x && o.x < this.xMax && o.yMax > this.y && o.y < this.yMax; }
  ToString() { return `(x:${this.x.toFixed(2)}, y:${this.y.toFixed(2)}, width:${this.width.toFixed(2)}, height:${this.height.toFixed(2)})`; }
  $clone() { return new Rect(this.x, this.y, this.width, this.height); }
}
