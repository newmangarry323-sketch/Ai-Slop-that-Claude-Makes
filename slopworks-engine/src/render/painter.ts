// Draws a scene: collects what is visible, puts equal things together, and runs the steps that make a picture.
//   shadows → solid things → sky → see-through things → glow → screen
import { Color, mat4, type Mat4, Quaternion, Vector3 } from '../math/index';
import { alive, type DebugLine, GameObject, type Scene } from '../core/index';
import { Camera, type View } from './camera';
import { Gpu, type Program, type Target, unitOf } from './gpu';
import { Light } from './light';
import { type Material, toLinear } from './material';
import type { Mesh } from './mesh';
import { quality } from './quality';
import { CustomRenderer, MeshRenderer, Renderer } from './renderers';
import { skyColors } from './sky';

type Line = Pick<DebugLine, 'a' | 'b' | 'color'>;
export interface DrawOptions {
  /** Where to draw from. Otherwise: every camera of the scene. */
  views?: View[];
  /** Objects with a line around them. */
  outline?: GameObject[];
  lines?: Line[];
  /** Lines on the floor, for the editor. */
  grid?: boolean;
  /** Seconds, for things that move by themselves. */
  time?: number;
}
/** Things that can be drawn in one go. */
interface Batch { mesh: Mesh; part: number; mat: Material; flip: boolean; items: MeshRenderer[]; first: number; count: number }
/** The light that throws shadows and its three shadow maps. */
interface Shade { matrix: Mat4; texel: number }

/** Where things are in the block of values that all shaders share: see frame.glsl. */
const SHADOW = 16 + 19 * 4, LAMP = SHADOW + 48, LAMPS = 16, FRAME = LAMP + 3 * LAMPS * 4, ITEM = 28;
const PLANE_COUNT = 6;

export class Painter {
  readonly gpu: Gpu;
  readonly stats = { calls: 0, objects: 0, triangles: 0 };
  /** Light of the block world at a place: from the sky and from lamps, 0 to 1. */
  static probe: ((at: Float64Array, out: Renderer) => void) | null = null;

  // The view that is being drawn (or the first one, while they get ready), for custom renderers.
  view!: View;
  /** Camera and screen in one matrix, for positions relative to the camera. */
  matrix!: Mat4;
  time = 0; stamp = 0;
  readonly planes = new Float64Array(PLANE_COUNT * 4);
  readonly shades: Shade[] = [];
  private readonly shadePlanes = [0, 1, 2].map(() => new Float64Array(PLANE_COUNT * 4));

  private readonly frame = new Float32Array(FRAME);
  private items = new Float32Array(ITEM * 1024); private used = 0;
  private generation = 0; private frameBuffer!: WebGLBuffer; private itemBuffer!: WebGLBuffer; private lineBuffer!: WebGLBuffer; private lineArray!: WebGLVertexArrayObject; private empty!: WebGLVertexArrayObject;
  private main: { width: number; height: number; samples: number; buffer: WebGLFramebuffer | null; color: WebGLRenderbuffer | null; depth: WebGLRenderbuffer; resolved: Target } | null = null;
  private glow: Target[] = []; private mask: Target | null = null;
  private shadow: { size: number; texture: WebGLTexture; buffers: WebGLFramebuffer[] } | null = null;
  private white!: WebGLTexture;

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) { this.gpu = new Gpu(canvas); }

  /** Compiles the usual programs ahead of time, so that the game doesn't stop for them later. */
  warmUp() { const soft = quality.softShadows ? 'SOFT ' : ''; for (const s of [soft, soft + 'CUTOUT ', 'UNLIT ', soft + 'CLEAR=1 ']) this.gpu.program('standard', s); for (const s of ['DEPTH ', 'DEPTH CUTOUT ']) this.gpu.program('depth', s); for (const n of ['sky', 'final', 'line']) this.gpu.program(n); this.gpu.program('bloom', 'FIRST'); this.gpu.program('bloom'); this.gpu.program('bloom', 'GROW'); }

  // --- one picture ---------------------------------------------------------------------------

  draw(scene: Scene, o: DrawOptions = {}) {
    const { gpu } = this, { gl } = gpu; if (gpu.lost) return;
    this.setup(); this.stamp++; this.time = o.time ?? performance.now() / 1000; Object.assign(this.stats, { calls: 0, objects: 0, triangles: 0 });
    const canvas = gpu.canvas, W = Math.max(1, Math.round(canvas.width * quality.scale)), H = Math.max(1, Math.round(canvas.height * quality.scale)); this.resize(W, H);
    const things: MeshRenderer[] = [], custom: CustomRenderer[] = [];
    for (const r of scene.all(Renderer)) if (r instanceof CustomRenderer) custom.push(r); else if (r instanceof MeshRenderer && r._measure()) { things.push(r); Painter.probe?.(r._box, r); }
    const views = o.views ?? Camera.allCameras.map(c => c._view()), lights = scene.all(Light); if (views[0]) this.view = views[0];
    for (const c of custom) c._prepare(this);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.main!.buffer); gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const v of views) this.drawView(scene, v, things, custom, lights, W, H, o);
    this.finish(scene, W, H, views, o);
  }

  private drawView(scene: Scene, view: View, things: MeshRenderer[], custom: CustomRenderer[], lights: readonly Light[], W: number, H: number, o: DrawOptions) {
    const { gl } = this.gpu, r = view.rect, x = Math.round(r.x * W), y = Math.round(r.y * H), w = Math.round((r.x + r.width) * W) - x, h = Math.round((r.y + r.height) * H) - y; if (w <= 0 || h <= 0) return;
    this.view = view; this.matrix = mat4.multiply(view.projection, mat4.trs(Vector3.zero, Quaternion.Inverse(view.turn), Vector3.one)); planesOf(this.matrix, this.planes); this.used = 0;
    const visible = things.filter(t => view.mask >> t._go.layer & 1), sun = this.setFrame(scene, view, lights, w / h);
    // What is seen, and what throws a shadow into what is seen.
    const solid = new Map<number, Batch>(), clear: { d: number; t: MeshRenderer; part: number; mat: Material }[] = [];
    for (const t of visible) {
      if (!inside(this.planes, t._box, view.eye)) continue; t._seen = this.stamp; if (t.shadowCastingMode === 3) continue; this.stats.objects++;
      this.each(t, (mat, part) => { if (mat.mode > 1) { const b = t._box, d = (b[0] - view.eye.x) ** 2 + (b[1] - view.eye.y) ** 2 + (b[2] - view.eye.z) ** 2; clear.push({ d, t, part, mat }); } else this.group(solid, t, part, mat); });
    }
    const maps = sun ? this.shades.map((_, i) => { const m = new Map<number, Batch>(); for (const t of visible) if (t.shadowCastingMode && inside(this.shadePlanes[i], t._box, view.eye)) this.each(t, (mat, part) => { if (mat.mode < 2) this.group(m, t, part, mat); }); return this.write(m.values()); }) : [];
    clear.sort((a, b) => a.t.sortingOrder - b.t.sortingOrder || b.d - a.d); const sheets: Batch[] = []; let last: Batch | null = null, key = -1;
    for (const c of clear) { const k = keyOf(c.t, c.part, c.mat); if (last && k === key) last.items.push(c.t); else sheets.push(last = { mesh: c.t._mesh!, part: c.part, mat: c.mat, flip: flipped(c.t), items: [c.t], first: 0, count: 0 }); key = k; }
    const solids = this.write(solid.values()), clears = this.write(sheets);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.itemBuffer); gl.bufferData(gl.ARRAY_BUFFER, this.items.subarray(0, this.used * ITEM), gl.STREAM_DRAW); gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer); gl.bufferData(gl.UNIFORM_BUFFER, this.frame, gl.STREAM_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.frameBuffer);

    if (sun) this.drawShadows(maps, custom);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.main!.buffer); gl.viewport(x, y, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    const none = scene.settings.sky === 2, c = view.background, flat = view.clear === 2 || view.clear === 1 && none;
    if (flat) gl.clearColor(toLinear(c.r), toLinear(c.g), toLinear(c.b), 1); if (view.clear < 4) gl.clear(gl.DEPTH_BUFFER_BIT | (flat ? gl.COLOR_BUFFER_BIT : 0));
    this.gpu.bind(unitOf('uShadowMap'), this.shadow!.texture, gl.TEXTURE_2D_ARRAY);
    for (const b of solids) this.drawBatch(b, 'standard', ''); for (const u of custom) if (view.mask >> u._go.layer & 1) u._drawSolid(this);
    if (view.clear === 1 && !none) { gl.disable(gl.CULL_FACE); gl.depthMask(false); this.screen(this.gpu.program('sky')); gl.depthMask(true); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (o.grid && !view.plain) this.drawGrid(view);
    for (const u of custom) if (view.mask >> u._go.layer & 1) u._drawClear(this, false);
    for (const b of clears) this.drawBatch(b, 'standard', `CLEAR=${b.mat.mode === 3 ? 2 : 1} `); for (const u of custom) if (view.mask >> u._go.layer & 1) u._drawClear(this, true);
    if (o.lines?.length && !view.plain) this.drawLines(o.lines, view.eye);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
  }

  // --- putting equal things together -----------------------------------------------------------

  private each(t: MeshRenderer, f: (m: Material, part: number) => void) { const mesh = t._mesh!, ms = t.sharedMaterials; for (let i = 0; i < mesh._parts.length; i++) { const m = ms[Math.min(i, ms.length - 1)]; if (alive(m) && mesh._parts[i].count) f(m!, i); } }
  private group(to: Map<number, Batch>, t: MeshRenderer, part: number, mat: Material) { const k = keyOf(t, part, mat), b = to.get(k); if (b) b.items.push(t); else to.set(k, { mesh: t._mesh!, part, mat, flip: flipped(t), items: [t], first: 0, count: 0 }); }
  /** Writes down the values of each thing, for the graphics card. */
  private write(batches: Iterable<Batch>): Batch[] {
    const out = [...batches], { x: ex, y: ey, z: ez } = this.view.eye;
    for (const b of out) {
      b.first = this.used; b.count = b.items.length; const need = (this.used + b.count) * ITEM; if (need > this.items.length) { const n = new Float32Array(need * 2); n.set(this.items); this.items = n; }
      const a = this.items; let at = this.used * ITEM;
      for (const t of b.items) {
        const m = t._go._t._matrix, own = t.sharedMaterials[Math.min(b.part, t.sharedMaterials.length - 1)]!._update(this.stamp);
        a[at] = m[0]; a[at + 1] = m[4]; a[at + 2] = m[8]; a[at + 3] = m[12] - ex; a[at + 4] = m[1]; a[at + 5] = m[5]; a[at + 6] = m[9]; a[at + 7] = m[13] - ey; a[at + 8] = m[2]; a[at + 9] = m[6]; a[at + 10] = m[10]; a[at + 11] = m[14] - ez;
        for (let i = 0; i < 12; i++) a[at + 12 + i] = own[i]; a[at + 24] = own[12]; a[at + 25] = t._sky; a[at + 26] = t._lamp; a[at + 27] = t.receiveShadows ? 1 : 0; at += ITEM;
      }
      this.used += b.count;
    }
    return out;
  }
  private drawBatch(b: Batch, program: string, switches: string) {
    const { gpu } = this, { gl } = gpu, m = b.mat, cut = m.mode === 1, part = b.mesh._parts[b.part]; this.bindMesh(b.mesh, b.first);
    if (program === 'standard') { if (m.unlit) switches += 'UNLIT '; else if (quality.softShadows) switches += 'SOFT '; if (m.normalMap && !m.unlit) switches += 'BUMPS '; } if (cut) switches += 'CUTOUT ';
    const p = gpu.program(program, switches).use(); if (program === 'standard' || cut) gpu.texture(unitOf('uPicture'), m.mainTexture); if (cut) gl.uniform1f(p.at('uCutoff'), m.cutoff);
    if (program === 'standard') { gpu.texture(unitOf('uGlowPicture'), m.emissionMap); if (m.normalMap && !m.unlit) { gpu.texture(unitOf('uBumps'), m.normalMap); gl.uniform1f(p.at('uBumpStrength'), m.normalStrength); } }
    if (m.doubleSided) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); if (b.flip) gl.frontFace(gl.CCW);
    gl.drawElementsInstanced(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, part.start * 4, b.count); if (b.flip) gl.frontFace(gl.CW); this.stats.calls++; this.stats.triangles += part.count / 3 * b.count;
  }
  /** Counts work that custom renderers do. */
  count(calls: number, triangles: number) { this.stats.calls += calls; this.stats.triangles += triangles; }

  /** Gets a mesh ready, with the values of the things to draw starting at number `first`. */
  private bindMesh(mesh: Mesh, first: number) {
    const { gl } = this.gpu; let g = mesh._gpu as MeshOnGpu | null;
    if (!g || g.version !== mesh._version || g.generation !== this.gpu.generation) {
      if (g && g.generation === this.gpu.generation) g.free(); const array = gl.createVertexArray()!, points = gl.createBuffer()!, index = gl.createBuffer()!, n = mesh.vertexCount, d = new Float32Array(n * 12), { _pos: p, _normal: k, _uv: u, _color: c } = mesh;
      for (let i = 0, a = 0; i < n; i++, a += 12) { d[a] = p[i * 3]; d[a + 1] = p[i * 3 + 1]; d[a + 2] = p[i * 3 + 2]; if (k.length) { d[a + 3] = k[i * 3]; d[a + 4] = k[i * 3 + 1]; d[a + 5] = k[i * 3 + 2]; } else d[a + 4] = 1; if (u.length) { d[a + 6] = u[i * 2]; d[a + 7] = u[i * 2 + 1]; } for (let j = 0; j < 4; j++) d[a + 8 + j] = c ? j < 3 ? toLinear(c[i * 4 + j]) : c[i * 4 + j] : 1; }
      gl.bindVertexArray(array); gl.bindBuffer(gl.ARRAY_BUFFER, points); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); [3, 3, 2, 4].forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 48, [0, 12, 24, 32][i]); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh._index, gl.STATIC_DRAW); for (let i = 0; i < 7; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribDivisor(4 + i, 1); }
      g = { array, version: mesh._version, generation: this.gpu.generation, free: () => { gl.deleteVertexArray(array); gl.deleteBuffer(points); gl.deleteBuffer(index); } }; mesh._gpu = g;
    } else gl.bindVertexArray(g.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.itemBuffer); for (let i = 0; i < 7; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, ITEM * 4, first * ITEM * 4 + i * 16);
  }

  // --- light ---------------------------------------------------------------------------------------

  /** Fills in what all shaders know. Gives back whether there are shadows to draw. */
  private setFrame(scene: Scene, v: View, lights: readonly Light[], aspect: number): boolean {
    const s = scene.settings, f = this.frame, q = v.turn, axis = (x: number, y: number, z: number) => Quaternion.op_Multiply(q, new Vector3(x, y, z)) as Vector3, wrap = (x: number) => x - Math.floor(x / 4096) * 4096;
    const four = (at: number, x: number, y: number, z: number, w: number) => { const i = 16 + at * 4; f[i] = x; f[i + 1] = y; f[i + 2] = z; f[i + 3] = w; }, dir = (at: number, d: Vector3, w: number) => four(at, d.x, d.y, d.z, w), color = (at: number, c: number[], w: number) => four(at, c[0], c[1], c[2], w); void aspect;
    const lin = (c: Color, k = 1) => [toLinear(c.r) * k, toLinear(c.g) * k, toLinear(c.b) * k];
    f.set(this.matrix); four(0, wrap(v.eye.x), v.eye.y, wrap(v.eye.z), this.time % 3600); dir(1, axis(1, 0, 0), v.halfX); dir(2, axis(0, 1, 0), v.halfY); dir(3, axis(0, 0, 1), v.flat ? 1 : 0);
    let sun: Light | null = null, main: Light | null = null; for (const l of lights) if (l.type === 1 && v.mask & l.cullingMask) { if (!main || strength(l) > strength(main)) main = l; if (main.intensity > 0) sun = main; } // a sun that has set may be switched off, and still be there in the sky
    const shines = sun ? (sun._go._t.forward) : null, casts = !!sun && sun.shadows > 0 && quality.shadows > 0 && s.shadowDistance > 0; dir(4, shines ? new Vector3(-shines.x, -shines.y, -shines.z) : new Vector3(0, 1, 0), casts ? sun!.shadowStrength : 0); color(5, sun ? lin(sun.color, sun.intensity) : [0, 0, 0], quality.shadows ? 1 / quality.shadows : 0);
    const k = skyColors(scene, main); color(6, k.top, 2.2); color(7, k.horizon, k.day); color(8, k.ground, s.sky === 0 ? s.clouds : 0); dir(9, k.sun, s.sky === 0 ? s.sunSize : 0); color(10, k.glow, s.sky === 0 ? s.stars : 0); color(11, k.cloud, s.blockySky ? 1 : 0);
    color(13, k.down, s.ambientIntensity * (s.sky === 2 ? 0.6 : 1)); color(14, lin(s.lampColor, 1.6), s.minimumLight * 0.05);
    dir(18, k.side, 0); four(15, s.fog ? s.fogMode + 1 : 0, s.fogDensity, s.fogStart, s.fogEnd); color(16, lin(s.fogColor), s.fogMatchesSky && s.sky !== 2 ? 1 : 0);
    // The lamps that matter most from here.
    const lamps = lights.filter(l => l !== sun && l.intensity > 0 && v.mask & l.cullingMask).map(l => { const m = l._go._t._matrix, d = Math.hypot(m[12] - v.eye.x, m[13] - v.eye.y, m[14] - v.eye.z); return { l, m, near: l.type === 1 ? -1 : d - l.range }; }).filter(a => a.near < 0 || inside(this.planes, new Float64Array([a.m[12], a.m[13], a.m[14], a.l.range, a.l.range, a.l.range]), v.eye)).sort((a, b) => a.near - b.near).slice(0, LAMPS);
    color(12, k.up, lamps.length); 
    lamps.forEach(({ l, m }, i) => {
      const c = lin(l.color, l.intensity), w = l._go._t.forward, half = l.spotAngle * Math.PI / 360, edge = Math.cos(half), soft = Math.max(0.01, Math.cos(Math.min(l.innerSpotAngle, l.spotAngle) * Math.PI / 360) - edge);
      f.set([m[12] - v.eye.x, m[13] - v.eye.y, m[14] - v.eye.z, 1 / Math.max(0.01, l.range)], LAMP + i * 4); f.set([c[0], c[1], c[2], soft], LAMP + (LAMPS + i) * 4); f.set([w.x, w.y, w.z, l.type === 1 ? 2 : l.type === 0 ? edge : -2], LAMP + (LAMPS * 2 + i) * 4);
    });
    this.shades.length = 0; if (!casts) return false;
    this.fitShadows(v, sun!, s.shadowDistance); this.shades.forEach((h, i) => { f[16 + 17 * 4 + i] = h.texel; const to = mat4.multiply(HALF, h.matrix); f.set(to, SHADOW + i * 16); }); return true;
  }

  /** Three shadow maps: sharp close by, coarse further away. Each covers a ball around a slice of what the camera sees. */
  private fitShadows(v: View, sun: Light, distance: number) {
    const far = Math.min(distance, v.far), ends = [v.near, Math.max(v.near * 2, far * 0.09), Math.max(v.near * 3, far * 0.32), far], q = sun._go._t.rotation, turn = (x: number, y: number, z: number) => Quaternion.op_Multiply(q, new Vector3(x, y, z)) as Vector3, r = turn(1, 0, 0), u = turn(0, 1, 0), w = turn(0, 0, 1), look = Quaternion.op_Multiply(v.turn, Vector3.forward) as Vector3;
    for (let i = 0; i < 3; i++) {
      const a = ends[i], b = ends[i + 1], k = v.flat ? 0 : v.halfX * v.halfX + v.halfY * v.halfY, mid = v.flat ? (a + b) / 2 : Math.min(b, (a + b) / 2 * (1 + k)), radius = v.flat ? Math.hypot((b - a) / 2, v.halfX, v.halfY) : Math.max(Math.sqrt((b - mid) ** 2 + b * b * k), Math.sqrt((mid - a) ** 2 + a * a * k)), size = Math.ceil(radius * 16) / 16, texel = size * 2 / quality.shadows;
      // Moves in whole pixels of the map, so that edges don't crawl when the camera moves.
      const c = Vector3.op_Multiply(look, mid) as Vector3, snap = (d: Vector3) => { const eye = Vector3.Dot(v.eye, d), at = eye + Vector3.Dot(c, d); return Math.floor(at / texel) * texel - eye; }, cx = snap(r), cy = snap(u), cz = Vector3.Dot(c, w), behind = size + 150, front = size + 10;
      const m = new Float64Array(16); m[0] = r.x / size; m[4] = r.y / size; m[8] = r.z / size; m[12] = -cx / size; m[1] = u.x / size; m[5] = u.y / size; m[9] = u.z / size; m[13] = -cy / size;
      const depth = (behind + front) / 2; m[2] = w.x / depth; m[6] = w.y / depth; m[10] = w.z / depth; m[14] = (-cz + (behind - front) / 2) / depth; m[15] = 1; this.shades.push({ matrix: m, texel }); planesOf(m, this.shadePlanes[i]);
    }
  }
  private drawShadows(maps: Batch[][], custom: CustomRenderer[]) {
    const { gl } = this.gpu, s = this.shadow!; gl.viewport(0, 0, s.size, s.size); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    maps.forEach((batches, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.buffers[i]); gl.clear(gl.DEPTH_BUFFER_BIT); const m = new Float32Array(this.shades[i].matrix);
      for (const on of ['DEPTH ', 'DEPTH CUTOUT ']) { const p = this.gpu.program('depth', on).use(); gl.uniformMatrix4fv(p.at('uMap'), false, m); } for (const b of batches) this.drawBatch(b, 'depth', 'DEPTH ');
      for (const c of custom) if (c.shadowCastingMode && this.view.mask >> c._go.layer & 1) c._drawShadow(this, i);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  /** Is a box (middle and half size, in the world) inside what is seen? Or, with a number, inside that shadow map? */
  sees(box: Float64Array, map = -1) { return inside(map < 0 ? this.planes : this.shadePlanes[map], box, this.view.eye); }

  // --- lines, grid, screen -----------------------------------------------------------------------------

  private drawLines(lines: Line[], eye: Vector3) {
    const { gl } = this.gpu, d = new Float32Array(lines.length * 14); lines.forEach((l, i) => { [l.a, l.b].forEach((p, j) => { d.set([p.x - eye.x, p.y - eye.y, p.z - eye.z, toLinear(l.color.r), toLinear(l.color.g), toLinear(l.color.b), l.color.a], (i * 2 + j) * 7); }); });
    gl.bindVertexArray(this.lineArray); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STREAM_DRAW); this.gpu.program('line').use(); gl.drawArrays(gl.LINES, 0, lines.length * 2); this.stats.calls++;
  }
  private drawGrid(v: View) { const { gl } = this.gpu, p = this.gpu.program('grid').use(), size = Math.min(v.far * 0.9, Math.max(60, Math.abs(v.eye.y) * 12)), ten = (x: number) => x - Math.floor(x / 10) * 10; gl.disable(gl.CULL_FACE); gl.uniform1f(p.at('uSize'), size); gl.uniform2f(p.at('uShift'), ten(v.eye.x), ten(v.eye.z)); gl.uniform2f(p.at('uMiddle'), -v.eye.x, -v.eye.z); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); this.stats.calls++; }
  /** Runs a program for every pixel. */
  private screen(p: Program) { const { gl } = this.gpu; p.use(); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); this.stats.calls++; }

  private finish(scene: Scene, W: number, H: number, views: View[], o: DrawOptions) {
    const { gpu } = this, { gl } = gpu, m = this.main!, s = scene.settings, bloom = quality.bloom && s.bloom > 0; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    if (m.buffer !== m.resolved.buffer) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, m.buffer); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, m.resolved.buffer); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
    if (bloom) {
      const g = this.glow, step = (p: Program, from: Target, to: Target) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to.buffer); gl.viewport(0, 0, to.width, to.height); p.use(); gpu.bind(unitOf('uFrom'), from.texture); gl.uniform2f(p.at('uPixel'), 1 / from.width, 1 / from.height); gl.uniform1f(p.at('uFloor'), s.bloomThreshold); this.screen(p); };
      step(gpu.program('bloom', 'FIRST'), m.resolved, g[0]); for (let i = 1; i < g.length; i++) step(gpu.program('bloom'), g[i - 1], g[i]);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = g.length - 1; i > 0; i--) step(gpu.program('bloom', 'GROW'), g[i], g[i - 1]); gl.disable(gl.BLEND);
    }
    const c = gpu.canvas; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, c.width, c.height); const p = gpu.program('final').use(); gpu.bind(unitOf('uPicture'), m.resolved.texture); gpu.bind(unitOf('uGlow'), bloom ? this.glow[0].texture : this.white);
    gl.uniform4f(p.at('uHow'), s.exposure, bloom ? s.bloom / this.glow.length * 1.6 : 0, s.vignette, (this.stamp % 64) * 0.137); this.screen(p);
    const picked = o.outline?.filter(alive) ?? [], view = views.filter(v => !v.plain).pop(); if (picked.length && view) this.drawOutline(picked, view, views.filter(v => v.plain));
  }
  /** `not`: views that have to stay as they are. */
  private drawOutline(picked: GameObject[], view: View, not: View[]) {
    const { gpu } = this, { gl } = gpu, w = gpu.canvas.width, h = gpu.canvas.height; if (this.mask?.width !== w || this.mask.height !== h) { gpu.release(this.mask); this.mask = gpu.target(w, h, gl.RGBA8); }
    const all = new Map<number, Batch>(); this.used = 0; for (const g of picked) for (const x of g._tree()) for (const c of x._components) if (c instanceof MeshRenderer && c._on && c._measure()) this.each(c, (mat, part) => this.group(all, c, part, mat));
    const list = this.write(all.values()); if (!list.length) return; this.view = view; gl.bindBuffer(gl.ARRAY_BUFFER, this.itemBuffer); gl.bufferData(gl.ARRAY_BUFFER, this.items.subarray(0, this.used * ITEM), gl.STREAM_DRAW);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mask.buffer); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); const part = ({ rect: r }: View): [number, number, number, number] => [Math.round(r.x * w), Math.round(r.y * h), Math.round(r.width * w), Math.round(r.height * h)]; gl.viewport(...part(view)); for (const b of list) this.drawBatch(b, 'mask', ''); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); for (const v of not) { gl.scissor(...part(v)); gl.clear(gl.COLOR_BUFFER_BIT); } gl.scissor(...part(view));
    gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const p = gpu.program('outline').use(), wide = Math.max(1.5, h / 420); gpu.bind(unitOf('uMask'), this.mask.texture); gl.uniform2f(p.at('uPixel'), wide / w, wide / h); gl.uniform4f(p.at('uColor'), 1, 0.55, 0.1, 1); this.screen(p); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
  }

  // --- buffers --------------------------------------------------------------------------------------------

  private setup() {
    const { gl } = this.gpu; if (this.generation !== this.gpu.generation) {
      this.generation = this.gpu.generation; this.main = null; this.shadow = null; this.glow = []; this.mask = null; this.frameBuffer = gl.createBuffer()!; this.itemBuffer = gl.createBuffer()!; this.lineBuffer = gl.createBuffer()!; this.empty = gl.createVertexArray()!; this.lineArray = gl.createVertexArray()!;
      gl.bindVertexArray(this.lineArray); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.bindVertexArray(null);
      this.white = gl.createTexture()!; this.gpu.bind(0, this.white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }
    const size = quality.shadows || 1; if (this.shadow?.size === size) return; if (this.shadow) { gl.deleteTexture(this.shadow.texture); this.shadow.buffers.forEach(b => gl.deleteFramebuffer(b)); }
    const texture = gl.createTexture()!, kind = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(kind, texture); gl.texStorage3D(kind, 1, gl.DEPTH_COMPONENT24, size, size, 3); for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(kind, n, v);
    const buffers = [0, 1, 2].map(i => { const b = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, texture, 0, i); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return b; }); this.shadow = { size, texture, buffers };
  }
  private resize(W: number, H: number) {
    const { gpu } = this, { gl } = gpu, samples = Math.min(quality.samples, gpu.samples), old = this.main; if (old && old.width === W && old.height === H && old.samples === samples) return;
    if (old) { gpu.release(old.resolved); gl.deleteRenderbuffer(old.depth); if (old.color) gl.deleteRenderbuffer(old.color); if (old.buffer !== old.resolved.buffer) gl.deleteFramebuffer(old.buffer); } this.glow.forEach(g => gpu.release(g)); this.glow = [];
    const resolved = gpu.target(W, H, gpu.hdr), depth = gl.createRenderbuffer()!; let buffer = resolved.buffer, color: WebGLRenderbuffer | null = null; gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H);
    if (samples > 1) { buffer = gl.createFramebuffer()!; color = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, color); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gpu.hdr, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); this.main = { width: W, height: H, samples, buffer, color, depth, resolved };
    let w = W, h = H; for (let i = 0; i < 6 && Math.min(w, h) > 8; i++) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); this.glow.push(gpu.target(w, h, gpu.hdr)); } if (!this.glow.length) this.glow.push(gpu.target(1, 1, gpu.hdr));
  }
}
interface MeshOnGpu { array: WebGLVertexArrayObject; version: number; generation: number; free(): void }

/** From -1…1 to 0…1. */
const HALF: Mat4 = new Float64Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]);
const strength = (l: Light) => l.intensity * (l.color.r + l.color.g + l.color.b);
const flipped = (t: MeshRenderer) => { const m = t._go._t._matrix; return m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0; };
const keyOf = (t: MeshRenderer, part: number, m: Material) => (m._batch() * 4194304 + t._mesh!._parts[part].id) * 2 + (flipped(t) ? 1 : 0);
/** The six sides of what a matrix shows. */
function planesOf(m: Mat4, out: Float64Array) { for (let i = 0; i < 6; i++) { const r = i >> 1, s = i & 1 ? -1 : 1; for (let k = 0; k < 4; k++) out[i * 4 + k] = m[k * 4 + 3] + s * m[k * 4 + r]; } }
function inside(p: Float64Array, b: Float64Array, eye: Vector3): boolean {
  const x = b[0] - eye.x, y = b[1] - eye.y, z = b[2] - eye.z; for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] + Math.abs(p[i]) * b[3] + Math.abs(p[i + 1]) * b[4] + Math.abs(p[i + 2]) * b[5] < 0) return false; return true;
}
