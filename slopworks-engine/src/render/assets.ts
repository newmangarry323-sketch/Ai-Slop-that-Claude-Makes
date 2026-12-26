// How files become pictures, materials and models, and what every project has from the start.
import { Color } from '../math/index';
import { type AssetRecord, assetKind, builtin, type GameObject, type Json, plainName, readFields, state } from '../core/index';
import { Material } from './material';
import type { Mesh } from './mesh';
import { buildModel, importGlb, importObj, type Model } from './models';
import { primitive, PRIMITIVES } from './primitives';
import { Texture2D } from './texture';

for (const p of PRIMITIVES) builtin(p, () => primitive(p), true);
builtin('Default material', () => { const m = new Material(); m._name = 'Default material'; m.color = new Color(0.85, 0.85, 0.85, 1); return m; });

assetKind({ type: 'Material', ends: ['.mat'], load(r, _, known) { const m = new Material(); known(m); try { readFields(m, JSON.parse(r.text || '{}') as Record<string, Json>); } catch { state.engine.warn(`'${r.path}' is damaged and can't be read.`); } } });

// Pictures. They are unpacked before anything is loaded, because browsers don't do that while you wait.
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const images = new WeakMap<AssetRecord, { bytes: Uint8Array; image: ImageBitmap }>();
/** Upside down, the way the graphics card counts rows. */
const unpack = (bytes: Uint8Array, type: string) => createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
assetKind({
  type: 'Texture2D', ends: Object.keys(TYPES).map(t => '.' + t),
  async prepare(r) { if (!r.bytes || images.get(r)?.bytes === r.bytes || typeof createImageBitmap === 'undefined') return; try { images.set(r, { bytes: r.bytes, image: await unpack(r.bytes, TYPES[r.path.split('.').pop()!.toLowerCase()]) }); } catch { state.engine.warn(`'${r.path}' can't be read as a picture.`); } },
  load(r, _, known) {
    const i = images.get(r)?.image, t = i ? Texture2D._fromImage(i) : new Texture2D(1, 1), m = r.meta ?? {}; known(t);
    t.filterMode = typeof m.filter === 'number' ? m.filter : Math.max(t.width, t.height) <= 64 ? 0 : 2; t.wrapMode = typeof m.wrap === 'number' ? m.wrap : 0; t._data = m.data === true || m.data === undefined && /normal|_n\.|bump/i.test(r.path); // tiny pictures are meant to look like pixels
  },
});
/** Import settings of a picture. */
export const TEXTURE_META = { filter: ['Pixels', 'Smooth', 'Smooth, also far away'], wrap: ['Repeat', 'Stop at the edge', 'Repeat mirrored'] };

assetKind({ type: 'Mesh', ends: ['.obj'], load(r, _, known) { try { known(importObj(r.text ?? new TextDecoder().decode(r.bytes))); } catch (e) { state.engine.warn(`'${r.path}' can't be read: ${(e as Error).message}.`); } } });
const pictures = new WeakMap<AssetRecord, { bytes: Uint8Array; all: (ImageBitmap | null)[] }>();
assetKind({
  type: 'GameObject', ends: ['.glb'],
  async prepare(r) { if (!r.bytes || pictures.get(r)?.bytes === r.bytes || typeof createImageBitmap === 'undefined') return; try { pictures.set(r, { bytes: r.bytes, all: await Promise.all(importGlb(r.bytes).images.map(i => i.type ? unpack(i.bytes, i.type).catch(() => null) : null)) }); } catch { /* reported when it is loaded */ } },
  load(r, p, known) {
    let m: Model; try { m = importGlb(r.bytes ?? new Uint8Array(0), pictures.get(r)?.all); } catch (e) { state.engine.warn(`'${r.path}' can't be used: ${(e as Error).message}.`); return; }
    const part = (kind: string, all: (Mesh | Material | Texture2D | null)[]) => all.forEach((x, i) => { if (x) p.addPart(r.id, `${kind}${i}`, x); }); part('mesh', m.meshes); part('material', m.materials); part('texture', m.textures);
    known(buildModel(m, plainName(r.path), p.get('builtin:Default material') as Material) as GameObject);
  },
});
