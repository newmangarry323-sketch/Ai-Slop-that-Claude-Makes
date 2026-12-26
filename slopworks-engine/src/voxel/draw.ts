// The part of the block world that lives on the graphics card: the pictures of the blocks, and the faces of each column.
import { type Gpu, LIGHTING, type Painter, quality, sources, type Texture2D, toLinear, unitOf } from '../render/index';
import DEPTH from '../render/shaders/blockdepth.frag';
import FRAG from '../render/shaders/blocks.frag';
import VERT from '../render/shaders/blocks.vert';
import { core, u32 } from '../wasm';
import { WIDE } from './chunk';

sources.blocks = { vert: VERT, frag: FRAG, with: LIGHTING }; sources.blockdepth = { vert: VERT, frag: DEPTH };

/** The faces of one column. */
interface Faces { x: number; z: number; array: WebGLVertexArrayObject; points: WebGLBuffer; /** Solid ones, ones with holes, see-through ones. */ counts: number[]; box: Float64Array; far: number }
export const keyOf = (x: number, z: number) => (x + 0x8000) * 0x10000 + z + 0x8000;

/** Smaller copies of a picture, for far away. Pictures with holes keep about as many holes. */
function smaller(from: Uint8Array, size: number, holes: boolean): Uint8Array {
  const n = size >> 1, out = new Uint8Array(n * n * 4), part = (d: Uint8Array) => { let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) k++; return k * 4 / d.length; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0, a = 0; const o = (y * n + x) * 4;
    for (let k = 0; k < 4; k++) { const i = ((y * 2 + (k >> 1)) * size + x * 2 + (k & 1)) * 4, w = from[i + 3] + 0.01; r += LINEAR[from[i]] * w; g += LINEAR[from[i + 1]] * w; b += LINEAR[from[i + 2]] * w; a += w; }
    out[o] = back(r / a); out[o + 1] = back(g / a); out[o + 2] = back(b / a); out[o + 3] = Math.min(255, Math.round(a / 4));
  }
  if (holes) { const want = part(from), all = [...Array(n * n).keys()].map(i => out[i * 4 + 3]).sort((a, b) => b - a), least = all[Math.min(all.length - 1, Math.max(0, Math.round(want * all.length) - 1))]; for (let i = 3; i < out.length; i += 4) out[i] = want > 0.25 / all.length && out[i] >= Math.max(1, least) ? Math.max(128, out[i]) : Math.min(127, out[i]); }
  return out;
}
const LINEAR = Float64Array.from({ length: 256 }, (_, i) => toLinear(i / 255)), back = (x: number) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));

export class BlockDrawer {
  readonly generation: number;
  readonly columns = new Map<number, Faces>();
  /** Every square of four corners is two triangles. This list says which corners, for all columns. */
  private order: WebGLBuffer | null = null; private room = 0;
  private pictures: WebGLTexture | null = null; private key = ''; private size = 16;

  constructor(readonly gpu: Gpu) { this.generation = gpu.generation; }
  free() { const { gl } = this.gpu; if (this.generation === this.gpu.generation) { for (const c of this.columns.values()) { gl.deleteVertexArray(c.array); gl.deleteBuffer(c.points); } gl.deleteBuffer(this.order); gl.deleteTexture(this.pictures); } this.columns.clear(); }
  drop(x: number, z: number) { const k = keyOf(x, z), c = this.columns.get(k); if (!c) return; if (this.generation === this.gpu.generation) { this.gpu.gl.deleteVertexArray(c.array); this.gpu.gl.deleteBuffer(c.points); } this.columns.delete(k); }

  /** Takes over the faces that the core has just made for a column. */
  take(voxels: number, x: number, z: number) {
    const { gl } = this.gpu, U = u32(), at = core.voxel_counts(voxels) / 4, counts = [U[at], U[at + 1], U[at + 2]], low = U[at + 3], high = U[at + 4], n = counts[0] + counts[1] + counts[2], k = keyOf(x, z); let c = this.columns.get(k);
    if (!n) { this.drop(x, z); return; }
    this.corners(n); if (!c) {
      c = { x, z, array: gl.createVertexArray()!, points: gl.createBuffer()!, counts, box: new Float64Array(6), far: 0 }; this.columns.set(k, c); gl.bindVertexArray(c.array); gl.bindBuffer(gl.ARRAY_BUFFER, c.points);
      gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 8, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.order); gl.bindVertexArray(null);
    } else gl.bindBuffer(gl.ARRAY_BUFFER, c.points);
    c.counts = counts; const from = core.voxel_faces(voxels) / 4; gl.bufferData(gl.ARRAY_BUFFER, U.subarray(from, from + n * 8), gl.STATIC_DRAW);
    c.box.set([(x + 0.5) * WIDE, (low + high) / 2, (z + 0.5) * WIDE, WIDE / 2, (high - low) / 2, WIDE / 2]);
  }
  private corners(n: number) {
    if (n <= this.room) return; const { gl } = this.gpu; this.room = Math.max(4096, n * 1.5 | 0); const a = new Uint32Array(this.room * 6); for (let i = 0, c = 0; i < a.length; i += 6, c += 4) { a[i] = c; a[i + 1] = c + 1; a[i + 2] = c + 2; a[i + 3] = c; a[i + 4] = c + 2; a[i + 5] = c + 3; }
    this.order ??= gl.createBuffer()!; gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.order); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }
  /** Puts all pictures of the block set into one texture with many layers. `holes`: the ones that blocks with holes use. */
  paint(list: (Texture2D | null)[], holes: ReadonlySet<number>) {
    const { gl } = this.gpu, unit = unitOf('uBlocks'), kind = gl.TEXTURE_2D_ARRAY, key = list.map(t => t ? `${t.GetInstanceID()}.${t._version}` : '-').join(); if (key === this.key) { this.gpu.bind(unit, this.pictures!, kind); return; }
    this.key = key; const most = Math.max(16, ...list.map(t => t ? Math.max(t.width, t.height) : 1)); this.size = 16; while (this.size < most && this.size < 256) this.size *= 2;
    const { size } = this, levels = Math.log2(size) + 1; gl.deleteTexture(this.pictures); this.pictures = gl.createTexture()!; this.gpu.bind(unit, this.pictures, kind); gl.texStorage3D(kind, levels, gl.SRGB8_ALPHA8, size, size, list.length);
    list.forEach((t, layer) => {
      let d = new Uint8Array(size * size * 4).fill(255); if (t) { const p = t._read(); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (Math.floor(y * t.height / size) * t.width + Math.floor(x * t.width / size)) * 4, o = (y * size + x) * 4; for (let k = 0; k < 4; k++) d[o + k] = p[i + k]; } }
      for (let l = 0, s = size; l < levels; l++, s >>= 1) { gl.texSubImage3D(kind, l, 0, 0, layer, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); if (s > 1) d = smaller(d, s, holes.has(layer)) as Uint8Array<ArrayBuffer>; }
    });
    this.gpu.sampling(kind, 2, 1, true, 8);
  }

  // --- drawing --------------------------------------------------------------------------------------------

  /** `what`: 0 solid blocks, 1 blocks with holes, 2 see-through ones. `reach`: up to where blocks can be seen, in metres. `map`: which shadow map, or -1. */
  draw(painter: Painter, what: number, reach: number, map: number) {
    const { gl } = this.gpu, eye = painter.view.eye, list: Faces[] = []; if (!this.pictures) return;
    for (const c of this.columns.values()) {
      if (!c.counts[what]) continue; const b = c.box, dx = Math.max(0, Math.abs(b[0] - eye.x) - WIDE / 2), dz = Math.max(0, Math.abs(b[2] - eye.z) - WIDE / 2); if (dx * dx + dz * dz > reach * reach || !painter.sees(b, map)) continue;
      c.far = (b[0] - eye.x) ** 2 + (b[2] - eye.z) ** 2; list.push(c);
    }
    if (!list.length) return; list.sort(what === 2 ? (a, b) => b.far - a.far : (a, b) => a.far - b.far);
    const cut = what === 1 ? 'CUTOUT ' : '', p = map < 0 ? this.gpu.program('blocks', `${cut}${what === 2 ? 'CLEAR ' : 'MATTE '}${quality.softShadows ? 'SOFT ' : ''}`).use() : this.gpu.program('blockdepth', 'DEPTH ' + cut).use();
    if (map < 0) { gl.uniform4f(p.at('uEdge'), reach * 0.82, reach, this.size, 0); this.gpu.bind(unitOf('uBlocks'), this.pictures, gl.TEXTURE_2D_ARRAY); } else { gl.uniformMatrix4fv(p.at('uMap'), false, new Float32Array(painter.shades[map].matrix)); if (cut) this.gpu.bind(unitOf('uBlocks'), this.pictures, gl.TEXTURE_2D_ARRAY); }
    if (what === 2) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); const at = p.at('uAt'); let faces = 0;
    for (const c of list) { const n = c.counts, first = what === 0 ? 0 : what === 1 ? n[0] : n[0] + n[1]; gl.uniform3f(at, c.x * WIDE - eye.x, -eye.y, c.z * WIDE - eye.z); gl.bindVertexArray(c.array); gl.drawElements(gl.TRIANGLES, n[what] * 6, gl.UNSIGNED_INT, first * 24); faces += n[what]; }
    gl.bindVertexArray(null); painter.count(list.length, faces * 2);
  }
}
