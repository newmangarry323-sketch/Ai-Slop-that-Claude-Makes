import { smoothDamp, clock, type Ref } from './vector';

/** Rounds halves to the even neighbour, as C# does (0.5 → 0, 1.5 → 2, 2.5 → 2). */
export function roundEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

export class Mathf {
  static readonly PI = Math.PI;
  static readonly Infinity = Infinity;
  static readonly NegativeInfinity = -Infinity;
  static readonly Deg2Rad = Math.PI / 180;
  static readonly Rad2Deg = 180 / Math.PI;
  static readonly Epsilon = 1.401298e-45;

  static Sin(x: number) { return Math.sin(x); }
  static Cos(x: number) { return Math.cos(x); }
  static Tan(x: number) { return Math.tan(x); }
  static Asin(x: number) { return Math.asin(x); }
  static Acos(x: number) { return Math.acos(x); }
  static Atan(x: number) { return Math.atan(x); }
  static Atan2(y: number, x: number) { return Math.atan2(y, x); }
  static Sqrt(x: number) { return Math.sqrt(x); }
  static Abs(x: number) { return Math.abs(x); }
  static Pow(x: number, p: number) { return Math.pow(x, p); }
  static Exp(x: number) { return Math.exp(x); }
  static Log(x: number, base: number | undefined = undefined) { return base === undefined ? Math.log(x) : Math.log(x) / Math.log(base); }
  static Log10(x: number) { return Math.log10(x); }
  static Min(...v: number[]) { return v.length ? Math.min(...v) : 0; }
  static Max(...v: number[]) { return v.length ? Math.max(...v) : 0; }
  static Ceil(x: number) { return Math.ceil(x); }
  static Floor(x: number) { return Math.floor(x); }
  static Round(x: number) { return roundEven(x); }
  static CeilToInt(x: number) { return Math.ceil(x) | 0; }
  static FloorToInt(x: number) { return Math.floor(x) | 0; }
  static RoundToInt(x: number) { return roundEven(x) | 0; }
  static Sign(x: number) { return x >= 0 ? 1 : -1; }
  static Clamp(x: number, lo: number, hi: number) { return x < lo ? lo : x > hi ? hi : x; }
  static Clamp01(x: number) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  static Lerp(a: number, b: number, t: number) { return a + (b - a) * (t < 0 ? 0 : t > 1 ? 1 : t); }
  static LerpUnclamped(a: number, b: number, t: number) { return a + (b - a) * t; }
  static LerpAngle(a: number, b: number, t: number) { return a + Mathf.DeltaAngle(a, b) * (t < 0 ? 0 : t > 1 ? 1 : t); }
  static InverseLerp(a: number, b: number, x: number) { return a === b ? 0 : Mathf.Clamp01((x - a) / (b - a)); }
  static SmoothStep(a: number, b: number, t: number) { t = Mathf.Clamp01(t); return a + (b - a) * t * t * (3 - 2 * t); }
  static MoveTowards(from: number, to: number, step: number) { return Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step; }
  static MoveTowardsAngle(from: number, to: number, step: number) {
    const d = Mathf.DeltaAngle(from, to);
    return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
  }
  static Repeat(x: number, length: number) { return Mathf.Clamp(x - Math.floor(x / length) * length, 0, length); }
  static PingPong(x: number, length: number) { return length - Math.abs(Mathf.Repeat(x, length * 2) - length); }
  static DeltaAngle(a: number, b: number) { const d = Mathf.Repeat(b - a, 360); return d > 180 ? d - 360 : d; }
  static Approximately(a: number, b: number) { return Math.abs(b - a) < Math.max(1e-6 * Math.max(Math.abs(a), Math.abs(b)), 1e-7); }
  static SmoothDamp(from: number, to: number, velocity: Ref<number>, smoothTime: number, maxSpeed = Infinity, dt = clock.deltaTime) {
    return smoothDamp(from, to, velocity, smoothTime, maxSpeed, dt);
  }
  static SmoothDampAngle(from: number, to: number, velocity: Ref<number>, smoothTime: number, maxSpeed = Infinity, dt = clock.deltaTime) {
    return smoothDamp(from, from + Mathf.DeltaAngle(from, to), velocity, smoothTime, maxSpeed, dt);
  }
  /** Smooth random hills, about 0 to 1. The same place always gives the same number; whole numbers give 0.5. */
  static PerlinNoise(x: number, y: number) {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), a = fade(u), b = fade(v);
    /** How far the point is in the direction that belongs to this corner. */
    const corner = (dx: number, dy: number) => {
      let h = Math.imul(i + dx, 0x165667b1) ^ Math.imul(j + dy, 0x27d4eb2f); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h ^= h >>> 12; const p = u - dx, q = v - dy;
      switch (h & 7) { case 0: return p + q; case 1: return p - q; case 2: return q - p; case 3: return -p - q; case 4: return p * Math.SQRT2; case 5: return -p * Math.SQRT2; case 6: return q * Math.SQRT2; default: return -q * Math.SQRT2; }
    };
    const low = corner(0, 0) * (1 - a) + corner(1, 0) * a, high = corner(0, 1) * (1 - a) + corner(1, 1) * a; return (low * (1 - b) + high * b) / 2 + 0.5;
  }
  static IsPowerOfTwo(n: number) { return n > 0 && (n & (n - 1)) === 0; }
  static NextPowerOfTwo(n: number) { let p = 1; while (p < n) p *= 2; return p; }
}
