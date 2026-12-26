// Models made in other programs: OBJ and GLB files. Those programs see the world mirrored, so x changes its sign
// and the corners of each triangle go round the other way.
import { Color, Quaternion, Vector3 } from '../math/index';
import { GameObject } from '../core/index';
import { Material } from './material';
import { Mesh } from './mesh';
import { MeshFilter, MeshRenderer } from './renderers';
import { Texture2D } from './texture';

export function importObj(text: string): Mesh {
  const v: number[][] = [], vt: number[][] = [], vn: number[][] = [], pos: number[] = [], normal: number[] = [], uv: number[] = [], seen = new Map<string, number>(), groups = new Map<string, number[]>(); let now: number[] = [], bare = false; groups.set('', now);
  for (const raw of text.replace(/\\\r?\n/g, ' ').split('\n')) {
    const [what, ...a] = raw.replace(/#.*/, '').trim().split(/\s+/);
    if (what === 'v') v.push(a.map(Number)); else if (what === 'vt') vt.push(a.map(Number)); else if (what === 'vn') vn.push(a.map(Number));
    else if (what === 'usemtl') { const k = a.join(' '); if (!groups.has(k)) groups.set(k, []); now = groups.get(k)!; }
    else if (what === 'f') {
      const corners = a.map(c => {
        const have = seen.get(c); if (have !== undefined) return have; const [i, j, k] = c.split('/').map(Number), pick = (l: number[][], n: number) => n ? l[n > 0 ? n - 1 : l.length + n] : undefined, p = pick(v, i), n = pick(vn, k), t = pick(vt, j); if (!p) throw new Error(`the face "${raw.trim()}" uses a corner that isn't there`);
        pos.push(-p[0], p[1], p[2]); if (n) normal.push(-n[0], n[1], n[2]); else { normal.push(0, 0, 0); bare = true; } uv.push(t?.[0] ?? 0, t?.[1] ?? 0); if (!/-/.test(c)) seen.set(c, pos.length / 3 - 1); return pos.length / 3 - 1;
      });
      for (let i = 2; i < corners.length; i++) now.push(corners[0], corners[i], corners[i - 1]);
    }
  }
  const lists = [...groups.values()].filter(g => g.length), index = lists.flat(), parts: [number, number][] = []; let at = 0; for (const l of lists) { parts.push([at, l.length]); at += l.length; }
  const m = Mesh._from(pos, normal, uv, index, parts.length ? parts : undefined); if (bare) m.RecalculateNormals(); return m;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
export interface Model { nodes: { name: string; position: number[]; rotation: number[]; scale: number[]; mesh: number; children: number[] }[]; roots: number[]; meshes: Mesh[]; materials: Material[]; /** Which materials the parts of each mesh have. */ uses: number[][]; textures: (Texture2D | null)[]; images: { bytes: Uint8Array<ArrayBuffer>; type: string }[] }
const SIZES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function importGlb(file: Uint8Array, pictures: (ImageBitmap | null)[] = []): Model {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength); if (file.length < 20 || v.getUint32(0, true) !== 0x46546c67) throw new Error('this is not a GLB file'); let json: Any = null, bin = new Uint8Array(0);
  for (let at = 12; at + 8 <= file.length;) { const n = v.getUint32(at, true), kind = v.getUint32(at + 4, true), part = file.subarray(at + 8, at + 8 + n); if (kind === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(part)); else if (kind === 0x004e4942) bin = part as Uint8Array<ArrayBuffer>; at += 8 + n; }
  if (!json) throw new Error('the file has no description in it'); for (const x of json.extensionsRequired ?? []) if (/draco|meshopt|basisu/i.test(x)) throw new Error(`it is packed with ${x}, which isn't supported. Export it without compression`);
  const view = (i: number) => { const b = json.bufferViews[i]; return { bytes: bin.subarray(b.byteOffset ?? 0, (b.byteOffset ?? 0) + b.byteLength), stride: b.byteStride as number | undefined }; };
  const numbers = (i: number): number[] => {
    const a = json.accessors[i], n = SIZES[a.type], out = new Array<number>(a.count * n).fill(0); if (a.bufferView === undefined) return out; const { bytes, stride } = view(a.bufferView), d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), t = a.componentType, size = t === 5126 || t === 5125 ? 4 : t === 5122 || t === 5123 ? 2 : 1, step = stride ?? size * n, k = a.normalized ? t === 5121 ? 1 / 255 : t === 5123 ? 1 / 65535 : t === 5120 ? 1 / 127 : 1 / 32767 : 1;
    for (let r = 0; r < a.count; r++) for (let c = 0; c < n; c++) { const p = (a.byteOffset ?? 0) + r * step + c * size; out[r * n + c] = (t === 5126 ? d.getFloat32(p, true) : t === 5125 ? d.getUint32(p, true) : t === 5123 ? d.getUint16(p, true) : t === 5122 ? d.getInt16(p, true) : t === 5120 ? d.getInt8(p) : d.getUint8(p)) * k; } return out;
  };
  const images = (json.images ?? []).map((i: Any) => i.bufferView === undefined ? { bytes: new Uint8Array(0), type: '' } : { bytes: view(i.bufferView).bytes.slice(), type: i.mimeType ?? 'image/png' });
  const textures: (Texture2D | null)[] = (json.textures ?? []).map((t: Any) => { const p = pictures[t.source]; return p ? Texture2D._fromImage(p) : null; }), srgb = (x: number) => x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
  const materials: Material[] = (json.materials ?? []).map((m: Any, i: number) => {
    const o = new Material(), p = m.pbrMetallicRoughness ?? {}, c = p.baseColorFactor ?? [1, 1, 1, 1], e = m.emissiveFactor ?? [0, 0, 0], tex = (t: Any) => t ? textures[t.index] ?? null : null; o._name = m.name ?? `Material ${i + 1}`; o.color = new Color(srgb(c[0]), srgb(c[1]), srgb(c[2]), c[3]); o.metallic = p.metallicFactor ?? 1; o.smoothness = 1 - (p.roughnessFactor ?? 1); o.mainTexture = tex(p.baseColorTexture);
    if (p.metallicRoughnessTexture) { o.metallic = Math.min(o.metallic, 0.2); o.smoothness = Math.max(o.smoothness, 0.3); } o.normalMap = tex(m.normalTexture); if (o.normalMap) o.normalMap._data = true; o.emission = new Color(srgb(e[0]), srgb(e[1]), srgb(e[2]), 1); o.emissionMap = tex(m.emissiveTexture); o.mode = m.alphaMode === 'MASK' ? 1 : m.alphaMode === 'BLEND' ? 2 : 0; o.cutoff = m.alphaCutoff ?? 0.5; o.doubleSided = !!m.doubleSided; o.unlit = !!m.extensions?.KHR_materials_unlit; return o;
  });
  const uses: number[][] = [], meshes: Mesh[] = (json.meshes ?? []).map((m: Any, i: number) => {
    const pos: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [], parts: [number, number][] = [], mine: number[] = []; let bare = false, colored = false;
    for (const p of m.primitives) {
      if ((p.mode ?? 4) !== 4) continue; const first = pos.length / 3, a = numbers(p.attributes.POSITION), n = a.length / 3, k = p.attributes.NORMAL === undefined ? null : numbers(p.attributes.NORMAL), t = p.attributes.TEXCOORD_0 === undefined ? null : numbers(p.attributes.TEXCOORD_0), c = p.attributes.COLOR_0 === undefined ? null : numbers(p.attributes.COLOR_0), four = c ? c.length / n : 0, from = index.length;
      for (let j = 0; j < n; j++) { pos.push(-a[j * 3], a[j * 3 + 1], a[j * 3 + 2]); if (k) normal.push(-k[j * 3], k[j * 3 + 1], k[j * 3 + 2]); else { normal.push(0, 0, 0); bare = true; } uv.push(t ? t[j * 2] : 0, t ? 1 - t[j * 2 + 1] : 0); if (c) { colored = true; color.push(srgb(c[j * four]), srgb(c[j * four + 1]), srgb(c[j * four + 2]), four > 3 ? c[j * four + 3] : 1); } else color.push(1, 1, 1, 1); }
      const list = p.indices === undefined ? Array.from({ length: n }, (_, j) => j) : numbers(p.indices); for (let j = 0; j + 2 < list.length; j += 3) index.push(first + list[j], first + list[j + 2], first + list[j + 1]); parts.push([from, list.length]); mine.push(p.material ?? -1);
    }
    const mesh = Mesh._from(pos, normal, uv, index, parts); mesh._name = m.name ?? `Mesh ${i + 1}`; if (bare) mesh.RecalculateNormals(); if (colored) mesh._color = new Float32Array(color); uses.push(mine); return mesh;
  });
  const nodes = (json.nodes ?? []).map((n: Any, i: number) => {
    let p = n.translation ?? [0, 0, 0], q = n.rotation ?? [0, 0, 0, 1], s = n.scale ?? [1, 1, 1]; if (n.matrix) { const m = n.matrix, l = [0, 4, 8].map(c => Math.hypot(m[c], m[c + 1], m[c + 2]) || 1); p = [m[12], m[13], m[14]]; s = l; const t = Quaternion.LookRotation(new Vector3(m[8] / l[2], m[9] / l[2], m[10] / l[2]), new Vector3(m[4] / l[1], m[5] / l[1], m[6] / l[1])); q = [t.x, t.y, t.z, t.w]; }
    return { name: n.name ?? `Part ${i + 1}`, position: [-p[0], p[1], p[2]], rotation: [q[0], -q[1], -q[2], q[3]], scale: s, mesh: n.mesh ?? -1, children: n.children ?? [] };
  });
  const child = new Set(nodes.flatMap((n: Any) => n.children)); return { nodes, roots: json.scenes?.[json.scene ?? 0]?.nodes ?? nodes.map((_: Any, i: number) => i).filter((i: number) => !child.has(i)), meshes, materials, uses, textures, images };
}
/** Builds objects from a model. `plain` is for parts without a material. */
export function buildModel(m: Model, name: string, plain: Material): GameObject {
  const top = GameObject._loose(name), visit = (i: number, parent: GameObject) => {
    const n = m.nodes[i], g = GameObject._loose(n.name); g._t._parent = parent._t; parent._t._kids.push(g._t); g._t.localPosition = new Vector3(n.position[0], n.position[1], n.position[2]); g._t.localRotation = new Quaternion(n.rotation[0], n.rotation[1], n.rotation[2], n.rotation[3]); g._t.localScale = new Vector3(n.scale[0], n.scale[1], n.scale[2]);
    if (n.mesh >= 0) { (g._attachNew(MeshFilter) as MeshFilter).sharedMesh = m.meshes[n.mesh]; (g._attachNew(MeshRenderer) as MeshRenderer).sharedMaterials = m.uses[n.mesh].map(k => m.materials[k] ?? plain); } for (const k of n.children) visit(k, g);
  };
  for (const r of m.roots) visit(r, top); return top;
}
