import { Vector2, Vector3 } from './vector';
import { Quaternion } from './quaternion';
import { Color } from './color';

/** Small fast random generator (sfc32). Same seed, same numbers. */
export class Rng {
  private a = 0; private b = 0; private c = 0; private d = 1;
  constructor(seed: number) {
    this.a = seed | 0; this.b = 0x9e3779b9 | 0; this.c = (seed ^ 0x5bd1e995) | 0;
    for (let i = 0; i < 16; i++) this.next();
  }
  /** Next number, 0 ≤ n < 1. */
  next() {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }
}

/** The random numbers scripts use (`Random.value`, `Random.Range`…). */
export class Random {
  private static rng = new Rng((Date.now() * 7919) | 0);
  static InitState(seed: number) { Random.rng = new Rng(seed | 0); }
  static get value() { return Random.rng.next(); }
  /** For decimals: from min to max. */
  static Range(min: number, max: number) { return min + (max - min) * Random.rng.next(); }
  /** For whole numbers: max itself never comes up. */
  static RangeInt(min: number, max: number) { return max <= min ? min : min + Math.floor(Random.rng.next() * (max - min)); }
  static get onUnitSphere() {
    const z = Random.Range(-1, 1), a = Random.Range(0, 2 * Math.PI), r = Math.sqrt(1 - z * z);
    return new Vector3(r * Math.cos(a), r * Math.sin(a), z);
  }
  static get insideUnitSphere() { return Vector3.op_Multiply(Random.onUnitSphere, Math.cbrt(Random.value)) as Vector3; }
  static get insideUnitCircle() {
    const a = Random.Range(0, 2 * Math.PI), r = Math.sqrt(Random.value);
    return new Vector2(r * Math.cos(a), r * Math.sin(a));
  }
  static get rotation() { return Quaternion.FromToRotation(Vector3.up, Random.onUnitSphere); }
  static ColorHSV(hMin = 0, hMax = 1, sMin = 0, sMax = 1, vMin = 0, vMax = 1) {
    return Color.HSVToRGB(Random.Range(hMin, hMax), Random.Range(sMin, sMax), Random.Range(vMin, vMax));
  }
}
