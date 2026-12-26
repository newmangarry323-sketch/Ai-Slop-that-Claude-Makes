// VoxelWorld: a world of blocks that is made around the player, column by column, while the game runs.
import { fromBase64, state, toBase64 } from '../core/index';
import { loopClock } from '../csharp/index';
import { Obj } from '../csharp/runtime';
import { type Ref, Vector3, Vector3Int } from '../math/index';
import { PhysicsWorld } from '../physics/index';
import { Camera, CustomRenderer, Painter, type Texture2D } from '../render/index';
import { core, f64, u32 } from '../wasm';
import type { BlockSet } from './blocks';
import { HIGH, VoxelChunk, WIDE } from './chunk';
import { BlockCollider } from './collider';
import { BlockDrawer, keyOf } from './draw';
import { VoxelGenerator } from './generator';

/** What a ray found in a block world. */
export class VoxelHit extends Obj {
  /** Which block, and which way the side that was hit faces. */
  position = new Vector3Int(0, 0, 0); normal = new Vector3Int(0, 0, 0);
  block = 0; distance = 0; point = new Vector3(0, 0, 0);
  /** The place in front of that side: a new block goes there. */
  get adjacent() { const { position: p, normal: n } = this; return new Vector3Int(p.x + n.x, p.y + n.y, p.z + n.z); }
  $clone() { return this; }
}

/** The columns that have to be there to see this far, the nearest first. */
function around(distance: number): [number, number][] {
  let l = lists.get(distance); if (l) return l; l = []; const sees = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - 1), Math.max(0, Math.abs(z) - 1)) < distance;
  for (let x = -distance - 1; x <= distance + 1; x++) for (let z = -distance - 1; z <= distance + 1; z++) { let need = false; for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) need ||= sees(x + i, z + k); if (need) l.push([x, z]); } // one more all around, because light and faces depend on what is next to them
  l.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2); lists.set(distance, l); return l;
}
const lists = new Map<number, [number, number][]>();

export class VoxelWorld extends CustomRenderer {
  blocks: BlockSet | null = null;
  /** How far one can see, in columns of 16 blocks. */
  viewDistance = 8;
  seed = 0;
  /** Blocks fade into the sky where the world ends for now. */
  fadeAtEdge = true;
  /** So many milliseconds per frame go into new blocks. */
  loadTime = 4;
  previewInEditor = true;

  /** The world in the core, or 0. */
  _at = 0;
  /** Pictures by the numbers that the faces use. Number 0 is plain white. */
  _pictures: (Texture2D | null)[] = [null];
  private readonly holes = new Set<number>();
  private readonly columns = new Map<number, [number, number]>();
  private collider: BlockCollider | null = null;
  private drawer: BlockDrawer | null = null;
  private known: BlockSet | null = null; private knownVersion = 0;
  /** Which column is in the middle, for which distance, and how many of the list are there. */
  private cx = 0; private cz = 0; private planned = -1; private next = 0;
  private begun = false; private broken = false; private warned = false;
  private kept = '';

  get height() { return HIGH; }
  get _loaded() { return this.columns.size; }
  private get distance() { const d = Math.round(this.viewDistance) || 0; return Math.max(1, Math.min(32, state.engine.playing ? d : Math.min(d, 6))); }

  // --- blocks ------------------------------------------------------------------------------------------

  /** The number of the block at a place. 0 (air) where nothing is loaded. */
  GetBlock(x: number | Vector3Int, y = 0, z = 0): number { if (typeof x === 'object') ({ x, y, z } = x); return this._at ? core.voxel_get(this._at, x, y, z) : 0; }
  /** False if nothing changed: the block was there already, or this place isn't loaded. */
  SetBlock(x: number | Vector3Int, y: number, z = 0, block = 0): boolean {
    if (typeof x === 'object') { block = y; ({ x, y, z } = x); } this.blocks?._check(block); if (!this._at) return false; this.kinds();
    if (!core.voxel_set(this._at, x, y, z, block)) return false; core.wake(PhysicsWorld.now.at, x - 0.1, y - 0.1, z - 0.1, x + 1.1, y + 1.1, z + 1.1); return true;
  }
  /** The first free place above the ground, looking down from the sky. */
  GetHeight(x: number, z: number): number { return this._at ? core.voxel_height(this._at, x, z) : 0; }
  /** 15 under the open sky, 0 in a closed cave. */
  GetSkyLight(x: number | Vector3Int, y = 0, z = 0): number { if (typeof x === 'object') ({ x, y, z } = x); return this._at ? core.voxel_light(this._at, x, y, z) >> 4 : 15; }
  GetBlockLight(x: number | Vector3Int, y = 0, z = 0): number { if (typeof x === 'object') ({ x, y, z } = x); return this._at ? core.voxel_light(this._at, x, y, z) & 15 : 0; }
  /** The first block in this direction. Unlike Physics.Raycast it also finds plants. */
  Raycast(origin: Vector3, direction: Vector3, hit: Ref<VoxelHit> | null, maxDistance = 100, hitLiquids = false): boolean {
    const h = new VoxelHit(); if (hit) hit.v = h; if (!this._at || !core.voxel_ray(this._at, origin.x, origin.y, origin.z, direction.x, direction.y, direction.z, Math.min(1e4, maxDistance), hitLiquids ? 1 : 0)) return false;
    const F = f64(), a = core.voxel_found(this._at) / 8; h.distance = F[a]; h.point.Set(F[a + 1], F[a + 2], F[a + 3]); h.normal = new Vector3Int(F[a + 4], F[a + 5], F[a + 6]); h.position = new Vector3Int(F[a + 7], F[a + 8], F[a + 9]); h.block = F[a + 10]; return true;
  }

  // --- making it ---------------------------------------------------------------------------------------------

  /** Are the blocks at this place there, and those around it? */
  IsReady(at: Vector3): boolean { const x = Math.floor(at.x / WIDE), z = Math.floor(at.z / WIDE); for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) if (!this.columns.has(keyOf(x + i, z + k))) return false; return true; }
  /** How much of what should be there is there, from 0 to 1. */
  get progress() { const all = around(this.distance); return this.planned < 0 ? 0 : Math.min(1, this.next / all.length); }
  /** Makes everything around a place right now, `radius` columns in each direction. The game stands still until then. */
  LoadNow(at: Vector3, radius: number) {
    if (!this._at) return; const x = Math.floor(at.x / WIDE), z = Math.floor(at.z / WIDE), r = Math.max(0, Math.min(32, Math.round(radius))), all: [number, number][] = []; this.kinds(); this.go(x, z);
    for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) all.push([i, k]); all.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2); for (const [i, k] of all) this.make(x + i, z + k);
  }
  /** Forgets everything, also what the player changed, and starts again. */
  Regenerate(seed = this.seed) { this.seed = seed; if (this._at) core.voxel_clear(this._at, 1); this.kept = ''; this.empty(); }
  /** All changes as text, for PlayerPrefs. Save the seed as well. */
  SaveEdits(): string { if (!this._at) return this.kept; const n = core.voxel_save(this._at), a = core.voxel_bytes(this._at); return toBase64(new Uint8Array(core.memory.buffer, a, n).slice()); }
  /** Changes this world as another one was changed. False if the text is damaged. */
  LoadEdits(text: string): boolean {
    let b: Uint8Array; try { b = fromBase64(text ?? ''); } catch { return false; } if (!b.length) return false; if (!this._at) { this.kept = text; return true; }
    const a = core.take(b.length); new Uint8Array(core.memory.buffer, a, b.length).set(b); const ok = core.voxel_load(this._at, a, b.length) !== 0; core.give(a, b.length); if (ok) this.empty(); return ok;
  }
  private empty() { this.columns.clear(); this.drawer?.free(); this.drawer = null; this.begun = this.broken = false; this.planned = -1; this.next = 0; }

  /** Tells the core about the block set, if that changed. */
  private kinds() {
    const s = this.blocks; if (s === this.known && (s?._version ?? 0) === this.knownVersion) return; this.known = s; this.knownVersion = s?._version ?? 0; this._pictures = [null]; this.holes.clear(); const list = s?.blocks ?? [];
    core.voxel_count(this._at, list.length); list.forEach((b, i) => {
      if (!i) return; // air is air
      const look = (where: 'top' | 'side' | 'bottom') => { const t = b._picture(where); if (!t) return 0; let n = this._pictures.indexOf(t); if (n < 0) { if (this._pictures.length > 255) return 0; n = this._pictures.push(t) - 1; } if (b.render === 1) this.holes.add(n); return n; };
      core.voxel_kind(this._at, i, b.shape, b.render, (b.solid ? 1 : 0) + (b.liquid ? 2 : 0) + (b.hideInside ? 4 : 0) + (b.turnTop ? 8 : 0), b.lightLoss, b.light, look('top'), look('side'), look('bottom'));
    });
    if (this.columns.size) core.voxel_refresh(this._at);
  }
  /** Makes one column, if it isn't there. */
  private make(x: number, z: number) {
    const k = keyOf(x, z); if (this.columns.has(k)) return; const at = core.voxel_open(this._at, x, z); if (!at) return; this.columns.set(k, [x, z]);
    const g = this._go._components.find(c => c instanceof VoxelGenerator) as VoxelGenerator | undefined; loopClock.start = performance.now();
    if (g && !this.broken) try { if (!this.begun) { this.begun = true; g.Begin(this.seed); } g.Generate(new VoxelChunk(this, x, z, at)); } catch (e) { this.broken = true; state.engine.fail(e, g); } // the rest stays empty: the same mistake again and again helps nobody
    core.voxel_made(this._at, x, z);
  }
  /** Moves the middle. What is far away now goes. */
  private go(x: number, z: number) {
    const d = this.distance; if (x === this.cx && z === this.cz && d === this.planned) return; this.cx = x; this.cz = z; this.planned = d; this.next = 0;
    for (const [k, [cx, cz]] of this.columns) if (Math.max(Math.abs(cx - x), Math.abs(cz - z)) > d + 2) { this.columns.delete(k); core.voxel_close(this._at, cx, cz); this.drawer?.drop(cx, cz); }
  }
  /** So many milliseconds go into new columns now, and as many into their faces. Where a picture takes long anyway, a part of that time: otherwise the world would come too slowly on a slow computer. */
  private patience(ready: boolean): number { return Math.max(this.loadTime, ready ? 0 : 14, Math.min(state.engine.clock.realDelta, 1) * (ready ? 150 : 300)); } // nobody minds a stutter while there is no ground
  /** Goes on with what is missing, around a place or where it was. */
  _load(at: Vector3 | null) {
    if (!this._at) return; if (!this.blocks) { if (!this.warned && state.engine.playing) { this.warned = true; state.engine.warn(`'${this.name}' has no block set, so there is nothing to see. Create one in the Project window and drag it into the Blocks field of its VoxelWorld.`, this); } return; }
    this.kinds(); if (at) this.go(Math.floor(at.x / WIDE), Math.floor(at.z / WIDE)); else this.go(this.cx, this.cz); const all = around(this.distance), t = performance.now(), time = this.patience(this.IsReady(at ?? new Vector3(this.cx * WIDE, 0, this.cz * WIDE)));
    for (; this.next < all.length; this.next++) { const [x, z] = all[this.next]; if (this.columns.has(keyOf(this.cx + x, this.cz + z))) continue; if (performance.now() - t > time) break; this.make(this.cx + x, this.cz + z); }
  }

  override _attach() {
    this._at = core.voxel_new(); this.known = null; this.knownVersion = -1; this.empty(); this.warned = false; const c = this.collider = new BlockCollider(this._at); c._go = this._go; c._on = true; c._attach();
    if (this.kept) { const k = this.kept; this.kept = ''; this.LoadEdits(k); }
  }
  override _detach() { this.kept = this.SaveEdits(); if (this.kept.length < 12) this.kept = ''; const c = this.collider!; this.collider = null; c._detach(); c._on = false; this.empty(); core.voxel_drop(this._at); this._at = 0; }
  override _changed() { this.collider?._changed(); }

  // --- showing it -----------------------------------------------------------------------------------------------

  override _measure(): boolean { const r = (this.distance + 1) * WIDE; this._box.set([(this.cx + 0.5) * WIDE, HIGH / 2, (this.cz + 0.5) * WIDE, r, HIGH / 2, r]); return this.columns.size > 0; }
  private get reach() { return this.fadeAtEdge ? this.distance * WIDE : 1e6; }
  override _prepare(p: Painter) {
    if (!state.engine.playing && this.previewInEditor && p.view) this._load(p.view.eye); if (!this._at || !this.blocks) return; this.kinds();
    if (this.drawer?.gpu !== p.gpu || this.drawer.generation !== p.gpu.generation) { this.drawer?.free(); this.drawer = new BlockDrawer(p.gpu); for (const [x, z] of this.columns.values()) this.again.add(keyOf(x, z)); }
    const d = this.drawer; d.paint(this._pictures, this.holes);
    const n = core.voxel_dirty(this._at), at = core.voxel_list(this._at) / 4, U = u32(), list: { x: number; z: number; k: number; far: number }[] = [], seen = new Set<number>();
    const add = (x: number, z: number, changed: boolean) => { const k = keyOf(x, z), i = x - this.cx, j = z - this.cz; if (seen.has(k)) return; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (!this.columns.has(keyOf(x + a, z + b))) return; seen.add(k); list.push({ x, z, k, far: i * i + j * j - (changed && d.columns.has(k) ? 1e6 : 0) }); }; // what the player changed comes first
    for (let i = 0; i < n; i++) add(U[at + i * 3] | 0, U[at + i * 3 + 1] | 0, U[at + i * 3 + 2] === 2);
    if (this.again.size) for (const k of this.again) { const c = this.columns.get(k); if (c) add(c[0], c[1], false); else this.again.delete(k); }
    list.sort((a, b) => a.far - b.far); const t = performance.now(), time = this.patience(this.progress >= 0.3);
    for (let i = 0; i < list.length && (i < 1 || list[i].far < 0 && i < 9 || performance.now() - t < time); i++) { const { x, z, k } = list[i]; this.again.delete(k); if (core.voxel_build(this._at, x, z)) d.take(this._at, x, z); }
  }
  /** Columns that have to be put on the graphics card again although nothing changed. */
  private readonly again = new Set<number>();
  override _drawSolid(p: Painter) { this._seen = p.stamp; this.drawer?.draw(p, 0, this.reach, -1); this.drawer?.draw(p, 1, this.reach, -1); }
  override _drawShadow(p: Painter, map: number) { this.drawer?.draw(p, 0, this.reach, map); this.drawer?.draw(p, 1, this.reach, map); }
  /** Water comes before other see-through things, unless one looks out of it. */
  override _drawClear(p: Painter, late: boolean) { const e = p.view.eye, wet = this.blocks?.Get(this.GetBlock(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z)))?.liquid ?? false; if (late === wet) this.drawer?.draw(p, 2, this.reach, -1); }
}

/** The one that counts: things collide with the last one, and get their light from it. */
const current = (): VoxelWorld | null => { const all = state.engine.scene.all(VoxelWorld); return all[all.length - 1] ?? null; };
Painter.probe = (at, out) => {
  const w = current(); if (!w?._at) { out._sky = 1; out._lamp = 0; return; }
  core.voxel_probe(w._at, at[0], at[1], at[2]); const a = core.voxel_found(w._at) / 8, F = f64(); out._sky = F[a]; out._lamp = F[a + 1];
};
/** Where the world is made: around the main camera. */
export const middle = (): Vector3 | null => Camera.main?._go._t.position ?? null;
