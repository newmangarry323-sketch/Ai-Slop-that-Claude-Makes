// What the mouse points at in the Scene window.
import { AudioSource, Camera, Collider, type Engine, GameObject, Graphic, Light, ParticleSystem, placedIn, Renderer, MeshRenderer, type Scene, UiSystem, uiScale, type VoxelHit, VoxelWorld } from '../engine';
import { Bounds, type Ray, Vector2, Vector3 } from '../math/index';
import { type Lens, toScreen } from './handles';
import type { Icon } from './icons';

export interface Hit { object: GameObject; distance: number; point: Vector3; /** Away from the surface. */ normal: Vector3 }
const times = (a: Vector3, k: number) => new Vector3(a.x * k, a.y * k, a.z * k), plus = (a: Vector3, b: Vector3) => new Vector3(a.x + b.x, a.y + b.y, a.z + b.z);

/** Where a ray goes into a box, or Infinity. The box is its middle and half its size. */
function boxAt(b: ArrayLike<number>, { origin: o, direction: d }: Ray): number { let near = 0, far = Infinity; for (const [i, k] of (['x', 'y', 'z'] as const).entries()) { const a = (b[i] - b[i + 3] - o[k]) / d[k], c = (b[i] + b[i + 3] - o[k]) / d[k]; if (d[k] === 0) { if (Math.abs(o[k] - b[i]) > b[i + 3]) return Infinity; continue; } near = Math.max(near, Math.min(a, c)); far = Math.min(far, Math.max(a, c)); } return near <= far ? near : Infinity; }
/** The first thing that can be seen along a ray. */
export function hitBy(scene: Scene, ray: Ray, except?: ReadonlySet<GameObject>): Hit | null {
  let best: Hit | null = null, far = Infinity; const { origin: o, direction: d } = ray, long = d.magnitude;
  for (const r of scene.all(Renderer)) {
    if (except?.has(r._go)) continue;
    if (r instanceof MeshRenderer) { if (!r._measure() || boxAt(r._box, ray) >= far) continue; const t = r._go._t, h = r._mesh!._raycast(t.InverseTransformPoint(o), t.InverseTransformVector(d), far); if (h) { far = h.distance; const s = t.lossyScale; best = { object: r._go, distance: far * long, point: plus(o, times(d, far)), normal: t.TransformDirection(new Vector3(h.normal.x / s.x, h.normal.y / s.y, h.normal.z / s.z)).normalized }; } }
    else if (r instanceof VoxelWorld) { const hit = { v: null as unknown as VoxelHit }; if (r.Raycast(o, d.normalized, hit, Math.min(5000, far * long))) { const h = hit.v; far = h.distance / long; best = { object: r._go, distance: h.distance, point: h.point, normal: new Vector3(h.normal.x, h.normal.y, h.normal.z) }; } }
  } return best;
}
/** The first click on a placed prefab takes all of it. Once something in it is selected, a click takes the part itself. */
export function chosen(hit: GameObject, picked: GameObject[]): GameObject { const top = placedIn(hit); return !top || picked.some(g => placedIn(g) === top) ? hit : top; }

/** Objects without a shape are shown by an icon. */
export function iconOf(g: GameObject): Icon | null {
  let out: Icon | null = null; for (const c of g._components) { if (c instanceof MeshRenderer || c instanceof VoxelWorld) return null; out ??= c instanceof Light ? c.type === 1 ? 'sun' : 'light' : c instanceof Camera ? 'camera' : c instanceof AudioSource ? 'sound' : c instanceof ParticleSystem ? 'particles' : null; } return out;
}
/** Everything that is at least partly inside a frame on the page. Things that are all around it, like the ground, are left out. */
export function within(scene: Scene, l: Lens, x0: number, y0: number, x1: number, y1: number): GameObject[] {
  const [left, right] = x0 < x1 ? [x0, x1] : [x1, x0], [top, bottom] = y0 < y1 ? [y0, y1] : [y1, y0], out: GameObject[] = [];
  for (const g of scene.objects()) {
    if (!g._active) continue; if (iconOf(g)) { const p = toScreen(l, g._t.position); if (p.depth > 0 && p.x >= left && p.x <= right && p.y >= top && p.y <= bottom) out.push(g); continue; }
    const r = g._components.find(c => c instanceof MeshRenderer && c._on && c._measure()) as MeshRenderer | undefined; if (!r) continue; const b = r._box; let a = Infinity, c = Infinity, d = -Infinity, f = -Infinity, front = true;
    for (let i = 0; i < 8; i++) { const p = toScreen(l, new Vector3(b[0] + (i & 1 ? b[3] : -b[3]), b[1] + (i & 2 ? b[4] : -b[4]), b[2] + (i & 4 ? b[5] : -b[5]))); if (p.depth <= 0) front = false; a = Math.min(a, p.x); d = Math.max(d, p.x); c = Math.min(c, p.y); f = Math.max(f, p.y); }
    if (front && a <= right && d >= left && c <= bottom && f >= top && !(a < left && d > right && c < top && f > bottom)) out.push(g);
  } return out;
}

/** The front element on the screen at a place, counted in pixels of the page from the top left. */
export function elementAt(e: Engine, x: number, y: number): Graphic | null { const k = uiScale(), p = new Vector2(x / k, y / k); return e.part(UiSystem).elements().reverse().find(g => g._rect().Contains(p)) ?? null; }

/** The box around objects and everything inside of them. Things without a size count as a small box. */
export function boundsOf(objects: GameObject[]): Bounds | null {
  let out: Bounds | null = null; const add = (b: Bounds) => { if (out) out.Encapsulate(b); else out = new Bounds(b.center, b.size); };
  for (const g of objects) { let any = false; for (const x of g._tree()) for (const c of x._components) if (c instanceof MeshRenderer ? c._on && c._measure() : c instanceof Collider && c._on) { add((c as MeshRenderer | Collider).bounds); any = true; } if (!any) add(new Bounds(g._t.position, new Vector3(1, 1, 1))); } return out;
}
