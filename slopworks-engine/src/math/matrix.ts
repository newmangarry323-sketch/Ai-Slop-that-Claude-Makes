import { Vector3 } from './vector';
import type { Quaternion } from './quaternion';

/** 4×4 matrix, column by column, in double precision so far-away worlds don't jitter. */
export type Mat4 = Float64Array;

export const mat4 = {
  identity(): Mat4 { const m = new Float64Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },

  trs(p: Vector3, q: Quaternion, s: Vector3, out: Mat4 = new Float64Array(16)): Mat4 {
    const { x, y, z, w } = q;
    const xx = 2 * x * x, yy = 2 * y * y, zz = 2 * z * z, xy = 2 * x * y, xz = 2 * x * z, yz = 2 * y * z, wx = 2 * w * x, wy = 2 * w * y, wz = 2 * w * z;
    out[0] = (1 - yy - zz) * s.x; out[1] = (xy + wz) * s.x; out[2] = (xz - wy) * s.x; out[3] = 0;
    out[4] = (xy - wz) * s.y; out[5] = (1 - xx - zz) * s.y; out[6] = (yz + wx) * s.y; out[7] = 0;
    out[8] = (xz + wy) * s.z; out[9] = (yz - wx) * s.z; out[10] = (1 - xx - yy) * s.z; out[11] = 0;
    out[12] = p.x; out[13] = p.y; out[14] = p.z; out[15] = 1;
    return out;
  },

  multiply(a: Mat4, b: Mat4, out: Mat4 = new Float64Array(16)): Mat4 {
    for (let c = 0; c < 16; c += 4) {
      const b0 = b[c], b1 = b[c + 1], b2 = b[c + 2], b3 = b[c + 3];
      for (let r = 0; r < 4; r++) out[c + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
    }
    return out;
  },

  invert(m: Mat4, out: Mat4 = new Float64Array(16)): Mat4 {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    const d = det === 0 ? 0 : 1 / det;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
    return out;
  },

  transformPoint(m: Mat4, p: Vector3) {
    return new Vector3(
      m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12],
      m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13],
      m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14]);
  },
  transformVector(m: Mat4, v: Vector3) {
    return new Vector3(
      m[0] * v.x + m[4] * v.y + m[8] * v.z,
      m[1] * v.x + m[5] * v.y + m[9] * v.z,
      m[2] * v.x + m[6] * v.y + m[10] * v.z);
  },
  /** Transforms a point and divides by w: gives screen position (−1…1) and depth (−1 near…1 far). */
  project(m: Mat4, p: Vector3) {
    const w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15];
    const v = mat4.transformPoint(m, p);
    return new Vector3(v.x / w, v.y / w, v.z / w);
  },

  /** Perspective for a camera that looks along +Z (left-handed). `fov` is vertical, in degrees. */
  perspective(fov: number, aspect: number, near: number, far: number): Mat4 {
    const f = 1 / Math.tan(fov * Math.PI / 360), m = new Float64Array(16);
    m[0] = f / aspect; m[5] = f;
    m[10] = (far + near) / (far - near); m[11] = 1;
    m[14] = -2 * far * near / (far - near);
    return m;
  },
  orthographic(halfWidth: number, halfHeight: number, near: number, far: number): Mat4 {
    const m = new Float64Array(16);
    m[0] = 1 / halfWidth; m[5] = 1 / halfHeight; m[10] = 2 / (far - near);
    m[14] = -(far + near) / (far - near); m[15] = 1;
    return m;
  },
};

/** A matrix as scripts see it. */
export class Matrix4x4 {
  readonly m: Mat4;
  constructor(m: Mat4 = new Float64Array(16)) { this.m = m; }
  static get identity() { return new Matrix4x4(mat4.identity()); }
  static get zero() { return new Matrix4x4(); }
  static TRS(p: Vector3, q: Quaternion, s: Vector3) { return new Matrix4x4(mat4.trs(p, q, s)); }
  static Translate(p: Vector3) { const m = mat4.identity(); m[12] = p.x; m[13] = p.y; m[14] = p.z; return new Matrix4x4(m); }
  static Scale(s: Vector3) { const m = mat4.identity(); m[0] = s.x; m[5] = s.y; m[10] = s.z; return new Matrix4x4(m); }
  static Rotate(q: Quaternion) { return new Matrix4x4(mat4.trs(Vector3.zero, q, Vector3.one)); }
  static op_Multiply(a: Matrix4x4, b: Matrix4x4) { return new Matrix4x4(mat4.multiply(a.m, b.m)); }
  static op_Equality(a: Matrix4x4, b: Matrix4x4) { return a.m.every((x, i) => Math.abs(x - b.m[i]) < 1e-5); }
  static op_Inequality(a: Matrix4x4, b: Matrix4x4) { return !Matrix4x4.op_Equality(a, b); }
  /** `m[row, column]` */
  get_Item(row: number, column: number) { return this.m[column * 4 + row]; }
  set_Item(row: number, column: number, v: number) { this.m[column * 4 + row] = v; }
  get inverse() { return new Matrix4x4(mat4.invert(this.m)); }
  get isIdentity() { return Matrix4x4.op_Equality(this, Matrix4x4.identity); }
  MultiplyPoint(p: Vector3) { const { m } = this, w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15], r = mat4.transformPoint(m, p); return new Vector3(r.x / w, r.y / w, r.z / w); }
  MultiplyPoint3x4(p: Vector3) { return mat4.transformPoint(this.m, p); }
  MultiplyVector(v: Vector3) { return mat4.transformVector(this.m, v); }
  Equals(o: unknown) { return o instanceof Matrix4x4 && this.m.every((x, i) => x === o.m[i]); }
  GetHashCode() { return this.m.reduce((h, x) => (h * 31 + Math.round(x * 1024)) | 0, 17); }
  ToString() { return [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => this.get_Item(r, c).toFixed(5)).join('\t')).join('\n'); }
  $clone() { return new Matrix4x4(this.m.slice() as Mat4); }
}
