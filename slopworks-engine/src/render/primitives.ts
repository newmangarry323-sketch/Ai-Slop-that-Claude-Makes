// The basic shapes. Sizes are the same as in Unity: a cube of 1, a sphere 1 across, a capsule 2 high, a plane of 10.
import { Vector3 } from '../math/index';
import { Mesh } from './mesh';

/** In the order of Unity's PrimitiveType. */
export const PRIMITIVES = ['Sphere', 'Capsule', 'Cylinder', 'Cube', 'Plane', 'Quad'];
const cache = new Map<string, Mesh>();
export function primitive(name: string): Mesh { let m = cache.get(name); if (!m || m._dead) { cache.set(name, m = MAKE[name]()); m._name = name; } return m; }

class Builder {
  pos: number[] = []; normal: number[] = []; uv: number[] = []; index: number[] = [];
  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) { this.pos.push(x, y, z); this.normal.push(nx, ny, nz); this.uv.push(u, v); return this.pos.length / 3 - 1; }
  /** Corners clockwise: bottom left, top left, top right, bottom right. */
  quad(a: number, b: number, c: number, d: number) { this.index.push(a, b, c, a, c, d); }
  /** A flat square facing `n`, with `up` at the top. */
  face(n: Vector3, up: Vector3, at: number, half: number) {
    const r = Vector3.Cross(up, new Vector3(-n.x, -n.y, -n.z)), p = (a: number, b: number) => this.point(n.x * at + (r.x * a + up.x * b) * half, n.y * at + (r.y * a + up.y * b) * half, n.z * at + (r.z * a + up.z * b) * half, n.x, n.y, n.z, a / 2 + 0.5, b / 2 + 0.5);
    this.quad(p(-1, -1), p(-1, 1), p(1, 1), p(1, -1));
  }
  /** A round body: rings from top to bottom, each `[radius, height, slope outwards, slope upwards, v]`. */
  round(rings: number[][], sides: number) {
    const first = this.pos.length / 3, row = sides + 1;
    for (const [r, y, out, up, v] of rings) for (let j = 0; j <= sides; j++) { const a = j / sides * 2 * Math.PI, s = j === sides ? 0 : Math.sin(a), c = j === sides ? 1 : Math.cos(a); this.point(r * s, y, r * c, out * s, up, out * c, 1 - j / sides, v); }
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < sides; j++) { const t = first + i * row + j, b = t + row; if (rings[i][0] > 0) this.index.push(b + 1, t + 1, t); if (rings[i + 1][0] > 0) this.index.push(b + 1, t, b); }
  }
  disc(y: number, up: number, sides: number) {
    const mid = this.point(0, y, 0, 0, up, 0, 0.5, 0.5), rim: number[] = []; for (let j = 0; j < sides; j++) { const a = j / sides * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a); rim.push(this.point(s / 2, y, c / 2, 0, up, 0, s / 2 + 0.5, c / 2 + 0.5)); }
    for (let j = 0; j < sides; j++) { const a = rim[j], b = rim[(j + 1) % sides]; if (up > 0) this.index.push(mid, a, b); else this.index.push(mid, b, a); }
  }
  mesh() { return Mesh._from(this.pos, this.normal, this.uv, this.index); }
}

/** Half circles from the top down, split at the middle by `gap`. */
function ball(steps: number, gap: number): number[][] {
  const rings: number[][] = [], total = Math.PI / 2 + gap;
  for (let i = 0; i <= steps; i++) {
    const a = i / steps * Math.PI, r = i === 0 || i === steps ? 0 : Math.sin(a), y = Math.cos(a), ring = (shift: number) => { const h = y / 2 + shift; rings.push([r / 2, h, r, y, (Math.asin(y) / 2 + shift) / total + 0.5]); };
    if (gap && i === steps / 2) { ring(gap / 2); ring(-gap / 2); } else ring(i < steps / 2 ? gap / 2 : i > steps / 2 ? -gap / 2 : 0);
  }
  return rings;
}
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const MAKE: Record<string, () => Mesh> = {
  Cube() { const b = new Builder(); for (const [n, up] of [[V(0, 0, -1), V(0, 1, 0)], [V(0, 0, 1), V(0, 1, 0)], [V(-1, 0, 0), V(0, 1, 0)], [V(1, 0, 0), V(0, 1, 0)], [V(0, 1, 0), V(0, 0, 1)], [V(0, -1, 0), V(0, 0, 1)]]) b.face(n, up, 0.5, 0.5); return b.mesh(); },
  Quad() { const b = new Builder(); b.face(V(0, 0, -1), V(0, 1, 0), 0, 0.5); return b.mesh(); },
  Sphere() { const b = new Builder(); b.round(ball(20, 0), 32); return b.mesh(); },
  Capsule() { const b = new Builder(); b.round(ball(16, 1), 24); return b.mesh(); },
  Cylinder() { const b = new Builder(); b.round([[0.5, 1, 1, 0, 1], [0.5, -1, 1, 0, 0]], 32); b.disc(1, 1, 32); b.disc(-1, -1, 32); return b.mesh(); },
  Plane() { const b = new Builder(), n = 10; for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) b.point(x - 5, 0, z - 5, 0, 1, 0, x / n, z / n); for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const a = z * (n + 1) + x; b.quad(a, a + n + 1, a + n + 2, a + 1); } return b.mesh(); },
};
