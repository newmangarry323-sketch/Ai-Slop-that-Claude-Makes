import { core } from '../wasm';
import { Rng } from './random';

const G2 = (3 - Math.sqrt(3)) / 6, F2 = (Math.sqrt(3) - 1) / 2;
// The 12 directions from the middle of a cube to its edges.
const GX = [1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0], GY = [1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1], GZ = [0, 0, 0, 0, 1, 1, -1, -1, 1, 1, -1, -1];

/** Where the core works on noise. */
let room = 0;

/** Smooth random hills: simplex noise with its own seed. Every method returns −1…1. */
export class Noise {
  private perm = new Uint8Array(512);
  constructor(seed = 0) {
    const rng = new Rng(seed), p = this.perm;
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  }

  Simplex2(x: number, y: number) {
    const p = this.perm, s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G2;
    const x0 = x - i + t, y0 = y - j + t, i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0, a = 0.5 - x0 * x0 - y0 * y0;
    if (a > 0) { const g = p[ii + p[jj]] % 12; a *= a; n += a * a * (GX[g] * x0 + GY[g] * y0); }
    a = 0.5 - x1 * x1 - y1 * y1;
    if (a > 0) { const g = p[ii + i1 + p[jj + j1]] % 12; a *= a; n += a * a * (GX[g] * x1 + GY[g] * y1); }
    a = 0.5 - x2 * x2 - y2 * y2;
    if (a > 0) { const g = p[ii + 1 + p[jj + 1]] % 12; a *= a; n += a * a * (GX[g] * x2 + GY[g] * y2); }
    return 70 * n;
  }

  Simplex3(x: number, y: number, z: number) {
    const p = this.perm, s = (x + y + z) / 3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) / 6;
    const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
    let i1 = 0, j1 = 0, k1 = 0, i2 = 1, j2 = 1, k2 = 1;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j2 = 0; } else { k1 = 1; j2 = 0; }
    } else if (y0 < z0) { k1 = 1; i2 = 0; } else if (x0 < z0) { j1 = 1; i2 = 0; } else { j1 = 1; k2 = 0; }
    const ii = i & 255, jj = j & 255, kk = k & 255;
    let n = 0;
    const corner = (cx: number, cy: number, cz: number, h: number) => {
      let a = 0.6 - cx * cx - cy * cy - cz * cz;
      if (a <= 0) return;
      const g = h % 12; a *= a;
      n += a * a * (GX[g] * cx + GY[g] * cy + GZ[g] * cz);
    };
    corner(x0, y0, z0, p[ii + p[jj + p[kk]]]);
    corner(x0 - i1 + 1 / 6, y0 - j1 + 1 / 6, z0 - k1 + 1 / 6, p[ii + i1 + p[jj + j1 + p[kk + k1]]]);
    corner(x0 - i2 + 1 / 3, y0 - j2 + 1 / 3, z0 - k2 + 1 / 3, p[ii + i2 + p[jj + j2 + p[kk + k2]]]);
    corner(x0 - 0.5, y0 - 0.5, z0 - 0.5, p[ii + 1 + p[jj + 1 + p[kk + 1]]]);
    return 32 * n;
  }

  /** Several layers of noise, each finer and weaker than the one before. */
  Fractal2(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5) {
    let sum = 0, amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) { sum += amp * this.Simplex2(x + o * 17.3, y - o * 9.1); total += amp; amp *= gain; x *= lacunarity; y *= lacunarity; }
    return sum / total;
  }
  Fractal3(x: number, y: number, z: number, octaves: number, lacunarity = 2, gain = 0.5) {
    let sum = 0, amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) { sum += amp * this.Simplex3(x + o * 17.3, y - o * 9.1, z + o * 5.7); total += amp; amp *= gain; x *= lacunarity; y *= lacunarity; z *= lacunarity; }
    return sum / total;
  }
  /** Sharp crests, good for mountains: 1 on a ridge, −1 far from one. */
  Ridged2(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5) {
    let sum = 0, amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) { sum += amp * (1 - 2 * Math.abs(this.Simplex2(x + o * 17.3, y - o * 9.1))); total += amp; amp *= gain; x *= lacunarity; y *= lacunarity; }
    return sum / total;
  }

  /**
   * Simplex3 for every block of a column at once, much faster than one by one: use `chunk.Index(x, y, z)` to look a value up.
   * It is worked out for every second block and mixed in between, so keep the scales below 0.1.
   */
  ForChunk(chunk: { x: number; z: number }, scale: number, verticalScale = scale, octaves = 1): Float32Array {
    room ||= core.noise_new(); new Uint8Array(core.memory.buffer, room, 512).set(this.perm); core.noise_fill(room, chunk.x * 16, chunk.z * 16, scale, verticalScale, octaves);
    return new Float32Array(core.memory.buffer, room + 512, 32768).slice();
  }

  /** A fixed random number (0 ≤ n < 1) for whole-number coordinates. */
  static Hash(x: number, y: number, z = 0) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 15), 2246822519 | 0);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
}
