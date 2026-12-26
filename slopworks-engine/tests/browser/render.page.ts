// Small scenes for the renderer test. Each function draws one and gives back what it needs to be checked.
import { Color, Quaternion, Rect, Vector3 } from '../../src/math/index';
import { Engine, GameObject, Project } from '../../src/core/index';
import { Camera, Light, makeView, Material, MeshRenderer, Painter, setScreenSize, Texture2D } from '../../src/render/index';

const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240; document.body.append(canvas);
const painter = new Painter(canvas);
let engine: Engine, cam: Camera, sun: Light;
type Pixel = [number, number, number];

function reset(sky = false) {
  setScreenSize(canvas.width, canvas.height);
  engine = new Engine(new Project()); const s = engine.scene.settings; s.sky = sky ? 0 : 2; s.ambientIntensity = 0.3; s.bloom = 0; s.clouds = 0;
  cam = new GameObject('cam').AddComponent(Camera)!; cam.transform.position = new Vector3(0, 3, -6); cam.transform.LookAt(Vector3.zero); cam.backgroundColor = new Color(0, 0, 0, 1); cam.clearFlags = sky ? 1 : 2;
  sun = new GameObject('sun').AddComponent(Light)!; sun.type = 1; sun.transform.rotation = Quaternion.Euler(50, -60, 0); sun.shadows = 2;
}
const thing = (kind: number, at: Vector3, color = Color.white, size = 1) => { const g = GameObject.CreatePrimitive(kind); g.transform.position = at; g.transform.localScale = new Vector3(size, size, size); g.GetComponent(MeshRenderer)!.material!.color = color; return g; };
const CUBE = 3, PLANE = 4, SPHERE = 0;
function draw() { painter.draw(engine.scene); }
/** The colour at a point of the world, averaged over a few pixels. */
function at(p: Vector3): Pixel { const s = cam.WorldToScreenPoint(p); return read(s.x, s.y); }
function read(x: number, y: number, r = 2): Pixel {
  const gl = painter.gpu.gl, n = 2 * r + 1, d = new Uint8Array(n * n * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(Math.round(x) - r, Math.round(y) - r, n, n, gl.RGBA, gl.UNSIGNED_BYTE, d);
  const sum: Pixel = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (const k of [0, 1, 2]) sum[k] += d[i + k] / (n * n); return sum;
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

const tests = {
  sunlight() { reset(); thing(CUBE, v(0, 0, 0), Color.white, 2); sun.shadows = 0; draw(); return { top: at(v(0, 1, 0)), front: at(v(0, 0.2, -1)), background: read(5, 5) }; },
  shadow() { reset(); thing(PLANE, v(0, 0, 0)); thing(CUBE, v(0, 1.5, 0)); draw(); const d = sun.transform.forward, under = v(d.x / -d.y * 1.5, 0, d.z / -d.y * 1.5), result = { shade: at(under), lit: at(v(-under.x, 0, -under.z)), beside: at(v(-2.5, 0, -1)) }; sun.shadows = 0; draw(); return { ...result, without: at(under) }; },
  lamps() { reset(); engine.scene.settings.ambientIntensity = 0.02; sun.gameObject.SetActive(false); thing(PLANE, v(0, 0, 0)); const red = new GameObject('red').AddComponent(Light)!; red.type = 2; red.color = Color.red; red.range = 3; red.intensity = 2; red.transform.position = v(-2, 1, 0); const blue = new GameObject('blue').AddComponent(Light)!; blue.type = 0; blue.color = Color.blue; blue.range = 10; blue.spotAngle = 40; blue.intensity = 3; blue.transform.position = v(2, 3, 0); blue.transform.rotation = Quaternion.Euler(90, 0, 0); draw(); return { red: at(v(-2, 0, 0)), blue: at(v(2, 0, 0)), outside: at(v(2, 0, -2)), far: at(v(0.6, 0, -2.5)) }; },
  fog() { reset(true); const s = engine.scene.settings; thing(CUBE, v(0, 0, 4), new Color(0.2, 0, 0), 2); thing(CUBE, v(0, 8, 300), new Color(0.2, 0, 0), 60); cam.transform.position = v(0, 1, -4); cam.transform.rotation = Quaternion.identity; draw(); const near = at(v(0, 0.3, 3)), far = at(v(0, 20, 270)); s.fog = true; s.fogDensity = 0.02; draw(); const result = { near, far, nearFog: at(v(0, 0.3, 3)), farFog: at(v(0, 20, 270)) }; engine.scene.roots[3].SetActive(false); draw(); return { ...result, sky: at(v(0, 20, 270)) }; },
  glass() { reset(); sun.shadows = 0; const back = thing(CUBE, v(0, 0, 2), Color.red, 3), pane = thing(CUBE, v(0, 0, -1), new Color(0, 0, 1, 0.5), 1); back.GetComponent(MeshRenderer)!.material!.unlit = true; const m = pane.GetComponent(MeshRenderer)!.material!; m.unlit = true; m.mode = 2; draw(); const both = at(v(0, 0.2, -1.5)); pane.SetActive(false); draw(); const red = at(v(0, 0.2, -1.5)); back.SetActive(false); pane.SetActive(true); draw(); return { both, red, blue: at(v(0, 0.2, -1.5)) }; },
  exact() { reset(); const g = thing(CUBE, v(0, 0, 0), new Color(0.2, 0.4, 0.6), 2); g.GetComponent(MeshRenderer)!.material!.unlit = true; draw(); return at(v(0, 0.2, -1)); },
  texture() { reset(); const t = new Texture2D(2, 2); t.filterMode = 0; t.SetPixel(0, 0, Color.red); t.SetPixel(1, 0, Color.green); t.SetPixel(0, 1, Color.blue); t.SetPixel(1, 1, new Color(1, 1, 1, 0)); t.Apply(); const g = thing(5, v(0, 0, 0), Color.white, 4), m = g.GetComponent(MeshRenderer)!.material!; m.unlit = true; m.mainTexture = t; m.mode = 1; cam.transform.position = v(0, 0, -6); cam.transform.rotation = Quaternion.identity; draw(); return { leftBottom: at(v(-1, -1, 0)), rightBottom: at(v(1, -1, 0)), leftTop: at(v(-1, 1, 0)), rightTop: at(v(1, 1, 0)) }; },
  far() { const picture = (x: number) => { reset(); cam.transform.position = v(x, 3, -6); const c = thing(CUBE, v(x, 0, 0), Color.white, 1.5); c.transform.rotation = Quaternion.Euler(0, 30, 0); cam.transform.LookAt(v(x, 0, 0)); draw(); const gl = painter.gpu.gl, d = new Uint8Array(320 * 240 * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 320, 240, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; }; const a = picture(0), b = picture(1000000); let worst = 0, many = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); worst = Math.max(worst, d); if (d > 8) many++; } return { worst, many, bright: a.reduce((s, x) => Math.max(s, x), 0) }; },
  many() { reset(); const m = new Material(); m.color = Color.green; for (let x = -10; x < 10; x++) for (let z = 0; z < 20; z++) { const g = GameObject.CreatePrimitive(CUBE); g.transform.position = v(x, 0, z); g.GetComponent(MeshRenderer)!.sharedMaterial = m; } draw(); return { calls: painter.stats.calls, objects: painter.stats.objects, color: at(v(0, 0.5, 0)) }; },
  mirrored() { reset(); sun.shadows = 0; const g = thing(CUBE, v(0, 0, 0), Color.white, 2); draw(); const a = at(v(0, 1, 0)); g.transform.localScale = v(-2, 2, 2); draw(); return { a, b: at(v(0, 1, 0)) }; },
  layers() { reset(); const hand = thing(CUBE, v(0, 0, 3), Color.green, 3); hand.layer = 8; hand.GetComponent(MeshRenderer)!.material!.unlit = true; const wall = thing(CUBE, v(0, 0, 0), Color.red, 2); wall.GetComponent(MeshRenderer)!.material!.unlit = true; cam.cullingMask = ~(1 << 8); draw(); const hidden = at(v(0, 0.2, -1)); const second = new GameObject('second').AddComponent(Camera)!; second.transform.position = cam.transform.position; second.transform.rotation = cam.transform.rotation; second.depth = 1; second.clearFlags = 3; second.cullingMask = 1 << 8; draw(); return { hidden, over: at(v(0, 0.2, -1)) }; },
  glow() { reset(); const g = thing(CUBE, v(0, 0, 0), Color.black, 1), m = g.GetComponent(MeshRenderer)!.material!; m.emission = Color.white; m.emissionIntensity = 8; draw(); const off = at(v(1.2, 0, -0.5)); engine.scene.settings.bloom = 1; draw(); return { off, on: at(v(1.2, 0, -0.5)), self: at(v(0, 0, -0.5)) }; },
  outline() { reset(); const g = thing(CUBE, v(0, 0, 0), Color.black, 2); draw(); const edge = cam.WorldToScreenPoint(v(-1, 1, -1)), before = read(edge.x - 2, edge.y, 1); painter.draw(engine.scene, { outline: [g] }); return { before, after: read(edge.x - 2, edge.y, 1), middle: at(v(0, 0, -1)) }; },
  viewports() { reset(); cam.rect.width = 0.5; const other = new GameObject('other').AddComponent(Camera)!; other.clearFlags = 2; other.backgroundColor = Color.blue; other.rect.x = 0.5; other.rect.width = 0.5; cam.backgroundColor = Color.red; draw(); return { left: read(40, 120), right: read(280, 120) }; },
  /** A second picture inside the first one, like that of a camera in the Scene window: once with everything the editor adds, and once without. */
  plain() {
    const both = (plain: boolean) => {
      reset(); const g = thing(CUBE, v(0, 0, 0), Color.black, 2), lines = [{ a: v(-3, 1.5, -1.2), b: v(3, 1.5, -1.2), color: Color.yellow }], w = canvas.width / 2, h = canvas.height; painter.draw(engine.scene, { views: [cam._view(), { ...cam._view(0.5), rect: new Rect(0.5, 0, 0.5, 1), plain }], outline: [g], lines });
      const count = (from: number) => { let orange = 0, yellow = 0; for (let y = 4; y < h - 4; y++) for (let x = 6; x < w - 6; x += 3) { const [r, gr, b] = read(from + x, y, 0); if (r > 200 && gr > 90 && gr < 190 && b < 110) orange++; if (r > 150 && gr > 150 && b < 90) yellow++; } return { orange, yellow }; }; return [count(0), count(w)];
    }; return { all: both(false), plain: both(true) };
  },
  grid() {
    reset(); const eye = v(7, 6, -9), view = makeView(eye, Quaternion.LookRotation(v(-7, -6, 9)), canvas.width / canvas.height), look = (x: number, z: number) => { const p = cam.WorldToScreenPoint(v(x, 0, z)); let best = [0, 0, 0, 0]; for (let y = -2; y <= 2; y++) for (let i = -2; i <= 2; i++) { const c = read(p.x + i, p.y + y, 0); if (Math.max(c[0], c[1], c[2]) > Math.max(best[0], best[1], best[2])) best = c; } return best; };
    cam.transform.position = eye; cam.transform.rotation = Quaternion.LookRotation(v(-7, -6, 9)); painter.draw(engine.scene, { views: [view], grid: true }); return { along: look(3.5, 0), up: look(0, 3.5), one: look(2, -1.5), between: look(2.5, -1.5) };
  },
  /** The same shape and the same picture, drawn onto two canvases in turn. The editor does that when another project is opened. */
  windows() {
    reset(); const pic = new Texture2D(1, 1); pic.SetPixel(0, 0, Color.red); pic.Apply(); const g = thing(CUBE, v(0, 0, 0), Color.white, 2), m = g.GetComponent(MeshRenderer)!.material!; m.unlit = true; m.mainTexture = pic; draw(); const c = document.createElement('canvas'); c.width = 64; c.height = 64; const other = new Painter(c), middle = () => { const p = new Uint8Array(4), { gl } = other.gpu; gl.readPixels(32, 32, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return [...p]; };
    other.draw(engine.scene); const second = middle(), error = other.gpu.gl.getError(); draw(); return { first: at(v(0, 0, -1)), second, error };
  },
  lines() { reset(); painter.draw(engine.scene, { lines: [{ a: v(-3, 0, 0), b: v(3, 0, 0), color: Color.yellow }] }); const s = cam.WorldToScreenPoint(v(0, 0, 0)); let best = 0; for (let y = -3; y <= 3; y++) best = Math.max(best, read(s.x, s.y + y, 0)[0]); return best; },
  sky() { reset(true); sun.transform.rotation = Quaternion.Euler(60, 0, 0); cam.transform.position = v(0, 1, 0); cam.transform.rotation = Quaternion.Euler(-20, 0, 0); draw(); const day = read(160, 200); sun.transform.rotation = Quaternion.Euler(-60, 0, 0); draw(); const night = read(160, 200); sun.intensity = 0; draw(); return { day, night, off: read(160, 200) }; },
  /** Skies to look at: morning, noon, dusk, night; soft and blocky. */
  skies() {
    canvas.width = 1200; canvas.height = 600; reset(true); const s = engine.scene.settings; s.clouds = 0.5; s.stars = 1; s.fog = true; s.fogDensity = 0.004;
    const floor = thing(PLANE, v(0, 0, 0), new Color(0.35, 0.5, 0.3)); floor.transform.localScale = v(40, 1, 40); for (let i = 0; i < 12; i++) thing(CUBE, v(Math.sin(i * 2.4) * 9, 1, 14 + Math.cos(i * 1.7) * 6), new Color(0.6, 0.5, 0.4), 2);
    const shots = [[8, 0], [50, 0], [-1, 0], [-60, 0], [8, 1], [50, 1], [1, 1], [200, 1]]; const out = document.createElement('canvas'); out.width = 1200; out.height = 600; const g = out.getContext('2d')!;
    shots.forEach(([h, blocky], i) => { s.blockySky = !!blocky; sun.transform.rotation = Quaternion.Euler(h, 170, 0); sun.intensity = Math.max(0, Math.min(1, h > 90 ? 0 : h / 20)); cam.transform.position = v(0, 2, 0); cam.transform.rotation = Quaternion.Euler(-14, -8, 0); draw(); g.drawImage(canvas, (i % 4) * 300, (i >> 2) * 300, 300, 300); });
    document.body.append(out); out.style.cssText = 'position:fixed;left:0;top:0'; return null;
  },
  /** Something to look at. */
  show() {
    canvas.width = 960; canvas.height = 600; reset(true); const s = engine.scene.settings; s.ambientIntensity = 1; s.clouds = 0.4; s.bloom = 0.3; s.fog = true; s.fogDensity = 0.012; sun.transform.rotation = Quaternion.Euler(35, -50, 0); sun.color = new Color(1, 0.93, 0.8); sun.intensity = 1.2; cam.transform.position = v(0, 3.2, -9); cam.transform.LookAt(v(0, 1, 0));
    const floor = thing(PLANE, v(0, 0, 0), new Color(0.35, 0.5, 0.3)); floor.transform.localScale = v(20, 1, 20);
    for (let i = 0; i < 5; i++) { const b = thing(SPHERE, v(-4 + i * 2, 0.8, 0), new Color(0.9, 0.3, 0.2), 1.6), m = b.GetComponent(MeshRenderer)!.material!; m.smoothness = i / 4; const g = thing(SPHERE, v(-4 + i * 2, 0.8, 3), new Color(1, 0.8, 0.4), 1.6).GetComponent(MeshRenderer)!.material!; g.metallic = 1; g.smoothness = i / 4; }
    [CUBE, 1, 2].forEach((k, i) => { const g = thing(k, v(-5.5 + i * 5.5, 1.2, 7), new Color(0.3, 0.5, 0.9), 1.2); g.transform.rotation = Quaternion.Euler(0, 30, 0); }); const glass = thing(CUBE, v(0, 0.7, -3), new Color(0.5, 0.9, 1, 0.35), 1.4).GetComponent(MeshRenderer)!.material!; glass.mode = 2; glass.smoothness = 0.95;
    const lamp = thing(SPHERE, v(3.5, 0.5, -3), Color.black, 0.5).GetComponent(MeshRenderer)!.material!; lamp.emission = new Color(1, 0.5, 0.1); lamp.emissionIntensity = 6; const l = new GameObject('l').AddComponent(Light)!; l.type = 2; l.color = new Color(1, 0.5, 0.1); l.range = 5; l.intensity = 2; l.transform.position = v(3.5, 0.8, -3); draw(); return painter.stats;
  },
};
Object.assign(window, { run: (name: keyof typeof tests) => ({ result: tests[name](), error: painter.gpu.gl.getError() }) });
