// Small block worlds for the drawing test. Each function draws one and gives back what it needs to be checked.
import { Color, Noise, Quaternion, Vector3 } from '../../src/math/index';
import { Engine, GameObject, Project } from '../../src/core/index';
import { Camera, Light, MeshRenderer, Painter, quality, QualitySettings, setScreenSize, Texture2D } from '../../src/render/index';
import '../../src/physics/index';
import { BlockSet, BlockType, type VoxelChunk, VoxelGenerator, VoxelWorld } from '../../src/voxel/index';
import { ready } from '../../src/wasm';

const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240; document.body.append(canvas);
const painter = new Painter(canvas);
let engine: Engine, cam: Camera, sun: Light, world: VoxelWorld;
type Pixel = [number, number, number];
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A picture of n × n pixels. `f` gives red, green, blue and alpha from 0 to 1; y goes up. */
function picture(n: number, f: (x: number, y: number) => number[]) { const t = new Texture2D(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [r, g, b, a = 1] = f(x, y); t.SetPixel(x, y, new Color(r, g, b, a)); } t.Apply(); return t; }
const plain = (r: number, g: number, b: number, a = 1) => picture(16, () => [r, g, b, a]), rnd = (x: number, y: number, k: number) => Noise.Hash(x, y, k);
const type = (name: string, set: Partial<BlockType>) => Object.assign(new BlockType(), { name }, set);
const STONE = 1, SIDES = 2, LEAVES = 3, WATER = 4, LAMP = 5, FLOWER = 6, TORCH = 7, GRASS = 8, SAND = 9, LOG = 10, GLASS = 11, WHITE = 12, EMBER = 13;
/** Four corners in four colours: red bottom left, green bottom right, blue top left, white top right. */
const corners = () => picture(16, (x, y) => x < 8 ? y < 8 ? [1, 0, 0] : [0, 0, 1] : y < 8 ? [0, 1, 0] : [1, 1, 1]);
function set() {
  const s = new BlockSet(), speck = (r: number, g: number, b: number, by: number, k: number) => picture(16, (x, y) => { const n = 1 + (rnd(x, y, k) - 0.5) * by; return [r * n, g * n, b * n]; }), dirt = speck(0.45, 0.31, 0.2, 0.4, 3), top = speck(0.36, 0.58, 0.22, 0.35, 4);
  s.blocks = [type('Air', {}), type('Stone', { top: speck(0.5, 0.5, 0.52, 0.3, 1) }), type('Sides', { top: plain(1, 0, 0), side: corners(), bottom: plain(0, 0, 1) }), type('Leaves', { top: picture(16, (x, y) => { const n = rnd(x, y, 5); return [0.16 + n * 0.12, 0.38 + n * 0.2, 0.1, n < 0.3 ? 0 : 1]; }), render: 1, lightLoss: 1 }),
    type('Water', { top: picture(16, (x, y) => [0.1, 0.3 + rnd(x, y, 6) * 0.05, 0.75, 0.6]), render: 2, solid: false, liquid: true, hideInside: true, lightLoss: 1 }), type('Lamp', { top: plain(1, 0.85, 0.5), light: 14 }),
    type('Flower', { top: picture(16, (x, y) => (x === 7 || x === 8) && y < 8 ? [0.2, 0.6, 0.15] : Math.hypot(x - 7.5, y - 9.5) < 3 ? [0.95, 0.25, 0.25] : [0.2, 0.6, 0.15, 0]), shape: 1, render: 1, solid: false }),
    type('Torch', { top: picture(16, (x, y) => (x === 7 || x === 8) && y < 10 ? y > 7 ? [1, 0.9, 0.4] : [0.5, 0.35, 0.2] : [0, 0, 0, 0]), shape: 2, render: 1, solid: false, light: 13 }), type('Grass', { top, side: picture(16, (x, y) => { const n = y > 12 - rnd(x, 1, 9) * 3; const p = (n ? top : dirt).GetPixel(x, y); return [p.r, p.g, p.b]; }), bottom: dirt, turnTop: true }),
    type('Sand', { top: speck(0.86, 0.8, 0.58, 0.16, 7) }), type('Log', { top: speck(0.6, 0.48, 0.3, 0.3, 8), side: picture(16, (x, y) => { const n = 1 - rnd(x, y >> 2, 11) * 0.4; return [0.4 * n, 0.3 * n, 0.19 * n]; }) }), type('Glass', { top: picture(16, (x, y) => x % 15 === 0 || y % 15 === 0 ? [0.85, 0.95, 1] : [1, 1, 1, 0]), render: 1, hideInside: true }), type('White', { top: plain(0.8, 0.8, 0.8) }), type('Ember', { top: plain(0.9, 0.38, 0.08), light: 15 })];
  return s;
}
function reset(fill: (c: VoxelChunk) => void = () => { }, distance = 1, sky = false) {
  setScreenSize(canvas.width, canvas.height); engine = new Engine(new Project()); const s = engine.scene.settings; s.sky = sky ? 0 : 2; s.ambientIntensity = 0.5; s.bloom = 0; s.clouds = 0; engine.play();
  cam = new GameObject('cam').AddComponent(Camera)!; cam.backgroundColor = new Color(0, 0, 0, 1); cam.clearFlags = sky ? 1 : 2; sun = new GameObject('sun').AddComponent(Light)!; sun.type = 1; sun.transform.rotation = Quaternion.Euler(50, -60, 0); sun.shadows = 0;
  class Test extends VoxelGenerator { override Generate(c: VoxelChunk) { fill(c); } } const g = new GameObject('world'); world = g.AddComponent(VoxelWorld)!; world.blocks = set(); world.viewDistance = distance; world.fadeAtEdge = false; world.loadTime = 1000; g.AddComponent(Test); world.LoadNow(Vector3.zero, distance + 1);
}
const see = (from: Vector3, to: Vector3) => { cam.transform.position = from; cam.transform.LookAt(to); };
/** The first frame makes all faces, because `loadTime` is so long. */
function draw() { for (let i = 0; i < 2; i++) painter.draw(engine.scene, { time: 1 }); }
function at(p: Vector3, r = 1): Pixel { const s = cam.WorldToScreenPoint(p); return read(s.x, s.y, r); }
function read(x: number, y: number, r = 1): Pixel { const gl = painter.gpu.gl, n = 2 * r + 1, d = new Uint8Array(n * n * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(Math.round(x) - r, Math.round(y) - r, n, n, gl.RGBA, gl.UNSIGNED_BYTE, d); const sum: Pixel = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (const k of [0, 1, 2]) sum[k] += d[i + k] / (n * n); return sum; }
const floor = (block: number, h = 10) => (c: VoxelChunk) => c.Fill(0, 0, 0, 16, h, 16, block);

/** Hills, a lake, trees and lamps. */
function land(distance: number) {
  const n = new Noise(4), high = (x: number, z: number) => Math.floor(22 + n.Fractal2(x * 0.012, z * 0.012, 4) * 16), grow = (x: number, z: number) => Noise.Hash(x, 0, z) < 0.012 && high(x, z) > 19;
  reset(c => {
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) { const X = c.worldX + x, Z = c.worldZ + z, h = high(X, Z), beach = h < 19; for (let y = 0; y < h; y++) c.SetBlock(x, y, z, y < h - 4 ? STONE : beach ? SAND : y === h - 1 ? GRASS : GRASS); for (let y = h; y < 17; y++) c.SetBlock(x, y, z, WATER); if (!beach && Noise.Hash(X, 5, Z) < 0.02) c.SetBlock(x, h, z, FLOWER); }
    for (let x = -3; x < 19; x++) for (let z = -3; z < 19; z++) { const X = c.worldX + x, Z = c.worldZ + z; if (!grow(X, Z)) continue; const h = high(X, Z); for (let y = 3; y < 7; y++) for (let i = -2; i < 3; i++) for (let k = -2; k < 3; k++) if (Math.abs(i) + Math.abs(k) + Math.max(0, y - 4) < 4) c.SetBlock(x + i, h + y, z + k, LEAVES); for (let y = 0; y < 5; y++) c.SetBlock(x, h + y, z, LOG); }
  }, distance, true); const s = engine.scene.settings; s.blockySky = true; s.clouds = 0.5; s.stars = 1; world.fadeAtEdge = true; sun.shadows = 2; return high;
}

const tests = {
  sides() { reset(); world.SetBlock(0, 10, 0, SIDES); const mid = v(0.5, 10.5, 0.5), out: Record<string, Pixel[]> = {}; engine.scene.settings.ambientIntensity = 1.5; for (const [name, dx, dz] of [['front', 0, -1], ['back', 0, 1], ['right', 1, 0], ['left', -1, 0]] as const) { see(v(0.5 + dx * 3, 10.5, 0.5 + dz * 3), mid); draw(); const right = cam.transform.right; out[name] = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => at(v(0.5 + dx * 0.5 + right.x * x * 0.25, 10.5 + y * 0.25, 0.5 + dz * 0.5 + right.z * x * 0.25))); } see(v(0.6, 13, 0.4), mid); draw(); out.top = [at(v(0.5, 11, 0.5))]; see(v(0.6, 8, 0.4), mid); draw(); out.bottom = [at(v(0.5, 10, 0.5))]; return out; },
  holes() { reset(floor(WHITE)); world.SetBlock(0, 10, 3, STONE); world.SetBlock(0, 10, 0, GLASS); see(v(0.5, 10.5, -2), v(0.5, 10.5, 1)); draw(); const through = at(v(0.5, 10.5, 0)), frame = at(v(0.5, 10.97, 0), 0); world.SetBlock(0, 10, 0, 0); draw(); return { through, frame, open: at(v(0.5, 10.5, 0)) }; },
  water() { reset(c => { c.Fill(0, 0, 0, 16, 8, 16, SAND); c.Fill(0, 8, 0, 16, 10, 16, WATER); }); see(v(4.5, 14, -1), v(4.5, 10, 4)); draw(); const wet = at(v(4.5, 9.9, 4), 3); world.blocks!.blocks[WATER].top = null; const high = world.Raycast(v(4.5, 14, 4.5), v(0, -1, 0), null, 50, true); return { wet, high }; },
  lamp() { reset(floor(WHITE)); sun.gameObject.SetActive(false); const s = engine.scene.settings; s.ambientIntensity = 0.02; for (let x = -16; x < 24; x++) for (let z = -16; z < 24; z++) world.SetBlock(x, 16, z, STONE); world.SetBlock(0, 10, 4, LAMP); const g = GameObject.CreatePrimitive(3); g.transform.position = v(2.5, 10.5, 4.5); g.GetComponent(MeshRenderer)!.material!.color = new Color(0.8, 0.8, 0.8); see(v(4, 15, -4), v(4, 10, 4)); draw(); const near = at(v(1.5, 10, 4.5)), thing = at(v(2.5, 11, 4.5)), far = [3.5, 6.5, 9.5].map(x => at(v(x, 10, 5.5))), self = at(v(0.5, 11, 4.5)); world.SetBlock(0, 10, 4, 0); draw(); return { near, thing, far, self, off: at(v(1.5, 10, 4.5)) }; },
  shade() { reset(floor(WHITE)); sun.shadows = 2; for (let y = 12; y < 14; y++) world.SetBlock(2, y, 2, STONE); const g = GameObject.CreatePrimitive(3); g.transform.position = v(-2.5, 13, 2.5); see(v(0.5, 20, -8), v(0.5, 10, 3)); draw(); const d = sun.transform.forward, under = (x: number, y: number, z: number) => v(x + d.x / -d.y * (y - 10), 10, z + d.z / -d.y * (y - 10)); return { block: at(under(2.5, 13, 2.5)), thing: at(under(-2.5, 13, 2.5)), lit: at(v(0.5, 10, 0.5)), hole: at(under(0.5, 13, 2.5)) }; },
  /** Something orange that glows, by day and by night. */
  ember() { reset(floor(STONE)); for (let x = -3; x < 4; x++) for (let z = -3; z < 4; z++) world.SetBlock(x, 10, z, EMBER); see(v(0.5, 16, -4), v(0.5, 11, 0.5)); draw(); const day = at(v(0.5, 11, 0.5), 3); sun.gameObject.SetActive(false); engine.scene.settings.ambientIntensity = 0.02; draw(); return { day, night: at(v(0.5, 11, 0.5), 3) }; },
  change() { reset(floor(STONE)); see(v(0.5, 12, -3), v(0.5, 10, 1)); draw(); const before = at(v(0.5, 10, 1.5), 3); world.SetBlock(0, 10, 1, LAMP); painter.draw(engine.scene, { time: 1 }); const after = at(v(0.5, 11, 1.5), 3); world.SetBlock(0, 10, 1, 0); painter.draw(engine.scene, { time: 1 }); return { before, after, back: at(v(0.5, 10, 1.5), 3) }; },
  edge() { reset(floor(STONE), 3, true); world.fadeAtEdge = true; see(v(8, 14, 8), v(8, 12, 60)); draw(); const p = v(8, 10, 8 + 47.5), end = at(p, 0), mid = at(v(8, 10, 8 + 14), 1); world.enabled = false; draw(); return { end, mid, sky: at(p, 0) }; },
  far() { const shot = (x: number) => { reset(floor(STONE), 1); world.LoadNow(v(x, 0, 0), 2); world.SetBlock(x, 10, 2, LOG); see(v(x + 0.3, 12.2, -3), v(x + 0.5, 10.5, 2)); draw(); const gl = painter.gpu.gl, d = new Uint8Array(320 * 240 * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 320, 240, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; }, a = shot(1600), b = shot(160000); let many = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 60) many++; return { many, bright: a.reduce((m, x) => Math.max(m, x), 0) }; },
  async lost() { reset(floor(WHITE)); see(v(0.5, 13, -3), v(0.5, 10, 1)); draw(); const before = at(v(0.5, 10, 1.5), 3), gl = painter.gpu.gl, x = gl.getExtension('WEBGL_lose_context')!; x.loseContext(); await new Promise(r => setTimeout(r, 50)); painter.draw(engine.scene); x.restoreContext(); await new Promise(r => setTimeout(r, 100)); draw(); return { before, after: at(v(0.5, 10, 1.5), 3) }; },
  /** Something to look at. */
  show(hour = 45, low = false) {
    canvas.width = 1200; canvas.height = 700; QualitySettings.SetQualityLevel(low ? 0 : 2); const high = land(6), s = engine.scene.settings; const night = hour > 90; sun.transform.rotation = Quaternion.Euler(night ? 200 : hour, 150, 0); sun.intensity = night ? 0 : 1.1; sun.color = new Color(1, 0.95, 0.85); s.ambientIntensity = night ? 1.6 : 1;
    let x = 0, z = 0; for (let i = 0; i < 4000; i++) { const a = i * 0.13, r = Math.sqrt(i) * 0.9, X = Math.round(Math.cos(a) * r), Z = Math.round(Math.sin(a) * r); if (high(X, Z) === 20 && high(X - 12, Z + 12) < 16) { x = X; z = Z; break; } } world.LoadNow(v(x, 0, z), 7); const h = high(x, z); see(v(x + 0.5, h + 5, z + 0.5), v(x - 12, h, z + 12));
    for (const [i, k] of [[-3, 3], [-2, 7], [-8, 5]]) { const y = world.GetHeight(x + i, z + k); world.SetBlock(x + i, y, z + k, TORCH); } for (let y = 0; y < 3; y++) for (let i = 0; i < 4; i++) world.SetBlock(x - 6 + i, world.GetHeight(x - 6 + i, z + 9), z + 9, y === 1 && i % 3 ? GLASS : LOG); const g = GameObject.CreatePrimitive(3); g.transform.position = v(x - 4.2, h + 0.6, z + 4.4); g.transform.rotation = Quaternion.Euler(0, 25, 0);
    const t = performance.now(); draw(); return { ...painter.stats, columns: world._loaded, ms: performance.now() - t, level: quality.name };
  },
  dusk() { return tests.show(6); }, night() { return tests.show(180); },
  under() { tests.show(50); let best = v(0, 0, 0), deep = 99; for (let x = -60; x < 60; x += 3) for (let z = -60; z < 60; z += 3) { const y = world.GetHeight(x, z); if (y && y < deep) { deep = y; best = v(x + 0.5, y + 1.4, z + 0.5); } } see(best, v(best.x + 6, best.y + 1.5, best.z + 9)); draw(); return { deep }; },
};
Object.assign(window, { run: async (name: keyof typeof tests) => { await ready; const result = await (tests[name] as () => unknown)(); return { result, error: painter.gpu.gl.getError() }; }, tests: Object.keys(tests) });
