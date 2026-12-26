// Small pictures of what is in the project: materials on a ball, prefabs and models as they look, sounds as waves.
import { AudioClip, BlockSet, copyObject, Font, GameObject, Light, Material, Mesh, MeshFilter, MeshRenderer, makeView, type Painter, Scene, VoxelWorld } from '../engine';
import { Bounds, Color, Quaternion, Rect, Vector3 } from '../math/index';
import type { Editor } from './editor';
import { fileIcon, icon } from './icons';
import { boundsOf } from './pick';

const SIZE = 128, PICTURE = /\.(png|jpe?g|webp)$/i, HAS = /\.(png|jpe?g|webp|mat|prefab|glb|obj|sound|wav|mp3|ogg|m4a|flac|ttf|otf|woff2?|blocks)$/i;
type Draw = (x: CanvasRenderingContext2D) => boolean | Promise<boolean>;

export class Pictures {
  private readonly done = new Map<string, { key: string; image: HTMLCanvasElement | null }>(); private readonly shown = new Map<string, Set<HTMLCanvasElement>>(); private readonly waiting = new Set<string>();
  private readonly versions = new WeakMap<Uint8Array, number>(); private count = 0; private stale = false; private scene: Scene | null = null;
  constructor(private readonly ed: Editor) { ed.on('files', () => { this.stale = true; }); ed.on('play', () => { this.stale = true; }); }

  /** The picture of an asset. It is empty at first if it isn't ready yet, and fills itself. Null: such things have none. */
  get(id: string): HTMLCanvasElement | null {
    const path = this.path(id); if (!path && !/^builtin:/.test(id) || path && !HAS.test(path)) return null; const have = this.done.get(id); if (have && !have.image && !this.stale) return null;
    const c = document.createElement('canvas'); c.width = c.height = SIZE; c.className = 'pic'; c.setAttribute('aria-hidden', 'true'); let all = this.shown.get(id); if (!all) this.shown.set(id, all = new Set()); all.add(c); if (have?.image) c.getContext('2d')!.drawImage(have.image, 0, 0); if (!have) this.waiting.add(id); return c;
  }
  private path(id: string) { return this.ed.project.record(id.split('#')[0])?.path ?? ''; }
  /** Changes when the file changes, or anything that it uses. */
  private key(id: string, seen: Map<string, string>): string {
    const was = seen.get(id); if (was !== undefined) return was; seen.set(id, ''); const r = this.ed.project.record(id.split('#')[0]); if (!r) return id; let out = r.path + JSON.stringify(r.meta ?? 0) + (r.text ?? ''); if (r.bytes) { let v = this.versions.get(r.bytes); if (!v) this.versions.set(r.bytes, v = ++this.count); out += v; }
    if (r.text && !r.path.endsWith('.cs')) for (const m of r.text.matchAll(/"(?:\$asset|prefab)":\s*"([^"]+)"/g)) out += this.key(m[1], seen); seen.set(id, out); return out;
  }

  /** Makes a few of those that are missing. For every new picture of the page. */
  work(painter: Painter) {
    if (this.ed.playing) return; if (this.stale) { this.stale = false; const seen = new Map<string, string>(); for (const [id, d] of this.done) if (d.key !== this.key(id, seen)) this.waiting.add(id); }
    let n = 0; const end = performance.now() + 12; for (const id of [...this.waiting]) { this.waiting.delete(id); const all = this.shown.get(id); for (const c of all ?? []) if (!c.isConnected && this.done.has(id)) all!.delete(c); if (!all?.size) { this.done.delete(id); continue; } this.make(id, painter); if (++n > 3 || performance.now() > end) break; }
  }
  /** All pictures are there. */
  get ready() { return !this.waiting.size && !this.stale; }

  private make(id: string, painter: Painter) {
    const key = this.key(id, new Map()), c = document.createElement('canvas'); c.width = c.height = SIZE; const x = c.getContext('2d')!; let ok: boolean | Promise<boolean> = false; try { ok = this.how(id, painter)(x); } catch (e) { console.warn(e); }
    const show = (good: boolean) => {
      this.done.set(id, { key, image: good ? c : null }); const all = this.shown.get(id); if (!all) return; for (const s of all) if (good) { const y = s.getContext('2d')!; y.clearRect(0, 0, SIZE, SIZE); y.drawImage(c, 0, 0); } else { s.replaceWith(icon(fileIcon(this.path(id)))); all.delete(s); }
    }; if (typeof ok === 'boolean') show(ok); else void ok.then(show, () => show(false));
  }
  private how(id: string, painter: Painter): Draw {
    const { project } = this.ed, r = project.record(id), path = r?.path ?? ''; if (r?.bytes && PICTURE.test(path)) return async x => { const b = await createImageBitmap(new Blob([r.bytes!.slice()])), k = Math.min(SIZE / b.width, SIZE / b.height), w = b.width * k, h = b.height * k; x.imageSmoothingEnabled = b.width > 64; x.imageSmoothingQuality = 'high'; x.drawImage(b, (SIZE - w) / 2, (SIZE - h) / 2, w, h); return true; };
    const o = project.get(id); if (o instanceof AudioClip) return x => { waves(x, o, SIZE, SIZE, '#7fb4ef'); return true; };
    if (o instanceof Font) return async x => { try { await document.fonts.load(`64px ${o._family}`); } catch { return false; } x.font = `64px ${o._family}`; x.fillStyle = '#d4d8de'; x.textAlign = 'center'; x.fillText('Aa', SIZE / 2, SIZE * 0.66); return true; };
    if (o instanceof BlockSet) return x => { const b = o.blocks.filter(b => b.solid && b.side).slice(0, 9); if (!b.length) return false; const n = Math.ceil(Math.sqrt(b.length)), s = Math.floor(SIZE / n); x.imageSmoothingEnabled = false; b.forEach((b, i) => { const t = b._picture('side')!, p = t._read(), d = new ImageData(t.width, t.height); for (let y = 0; y < t.height; y++) d.data.set(p.subarray(y * t.width * 4, (y + 1) * t.width * 4), (t.height - 1 - y) * t.width * 4); const c = new OffscreenCanvas(t.width, t.height); c.getContext('2d')!.putImageData(d, 0, 0); x.drawImage(c, i % n * s, Math.floor(i / n) * s, s, s); }); return true; };
    return x => { const g = this.model(id, o); if (!g) return false; try { return this.shoot(g, painter, x, o instanceof Material); } finally { this.ed.engine.life.destroy(g); } };
  }
  /** Something that can be put in front of the camera. */
  private model(id: string, o: unknown): GameObject | null {
    const { engine, project } = this.ed, scene = this.scene ??= this.studio(), enter = (g: GameObject) => { scene._root(g); engine.life.update(g); return g; };
    if (this.path(id).endsWith('.prefab')) { const g = engine.place(id, scene); g.transform.localPosition = Vector3.zero; return g; } if (o instanceof GameObject) return enter(copyObject(o).top); if (!(o instanceof Material || o instanceof Mesh)) return null;
    const g = GameObject._loose('Sample'); g._attachNew(MeshFilter).sharedMesh = o instanceof Mesh ? o : project.get('builtin:Sphere') as Mesh; g._attachNew(MeshRenderer).sharedMaterials = [o instanceof Material ? o : project.get('builtin:Default material') as Material]; return enter(g);
  }
  private studio(): Scene { const s = new Scene(this.ed.engine), g = GameObject._loose('Light'), l = g._attachNew(Light); l.type = 1; l.intensity = 1.1; g.transform.localEulerAngles = new Vector3(42, -20, 0); s._root(g); this.ed.engine.life.update(g); s.settings.sky = 2; s.settings.ambientIntensity = 0.8; s.settings.bloom = 0; s.settings.shadowDistance = 0; return s; }
  private shoot(g: GameObject, painter: Painter, x: CanvasRenderingContext2D, ball: boolean): boolean {
    let any = false; for (const k of g._tree()) for (const c of k._components) { if (c instanceof VoxelWorld) return false; if (c instanceof MeshRenderer && c._on && c._measure()) any = true; } if (!any) return false;
    const { canvas } = painter.gpu, W = canvas.width, H = canvas.height, n = Math.min(SIZE, W, H), b = boundsOf([g]) ?? new Bounds(Vector3.zero, Vector3.one), turn = Quaternion.Euler(ball ? 12 : 24, ball ? 0 : 214, 0), far = Math.max(0.01, b.extents.magnitude * (ball ? 0.62 : 1)) / Math.sin(15 * Math.PI / 180) * 1.02, way = Quaternion._rotate(turn, Vector3.forward);
    const view = makeView(new Vector3(b.center.x - way.x * far, b.center.y - way.y * far, b.center.z - way.z * far), turn, 1, { fov: 30, near: far / 50, far: far * 4, clear: 2, background: new Color(0.122, 0.133, 0.149), rect: new Rect(0, 0, n / W, n / H) }); painter.draw(this.scene!, { views: [view], time: 0 }); x.drawImage(canvas, 0, H - n, n, n, 0, 0, SIZE, SIZE); return true;
  }
}

/** How loud a sound is over time. */
export function waves(x: CanvasRenderingContext2D, clip: AudioClip, w: number, h: number, color: string) {
  const d = clip._samples()[0], n = Math.floor(w / 3); x.clearRect(0, 0, w, h); x.fillStyle = color; for (let i = 0; i < n; i++) { let top = 0; const a = Math.floor(i / n * d.length), b = Math.max(a + 1, Math.floor((i + 1) / n * d.length)), step = Math.max(1, Math.floor((b - a) / 200)); for (let k = a; k < b; k += step) top = Math.max(top, Math.abs(d[k])); const t = Math.max(1, Math.min(1, top) * h * 0.9); x.fillRect(i * 3, (h - t) / 2, 2, t); }
}
