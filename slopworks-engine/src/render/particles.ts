// Many small things that fly about: smoke, sparks, bits of a broken block, rain.
import { builtin, component, Engine, F, state, type System } from '../core/index';
import { Color, mat4, Quaternion, Rng, Vector3 } from '../math/index';
import { type Gpu, LIGHTING, sources, unitOf } from './gpu';
import { Material, toLinear } from './material';
import { Painter } from './painter';
import { CustomRenderer } from './renderers';
import FRAG from './shaders/particle.frag';
import VERT from './shaders/particle.vert';
import { Texture2D } from './texture';

sources.particle = { vert: LIGHTING + VERT, frag: FRAG, with: LIGHTING };
/** A round spot with a soft edge. */
builtin('Default particle', () => { const n = 64, d = new Uint8Array(n * n * 4).fill(255); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2), a = Math.max(0, 1 - r); d[(y * n + x) * 4 + 3] = Math.round(255 * Math.min(1, a * a * (3 - 2 * a) * 1.15)); } const t = Texture2D._fromPixels(n, n, d); t.wrapMode = 1; return t; }, true);
builtin('Default particle material', () => { const m = new Material(); m._name = 'Default particle material'; m.mode = 2; m.unlit = true; m.mainTexture = state.engine.project.get('builtin:Default particle') as Texture2D; return m; });

/** Set by the physics: where a path ends, and which way that surface faces. */
export const surroundings: { gravity: () => readonly number[]; hit: ((x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number) => { d: number; x: number; y: number; z: number } | null) } = { gravity: () => state.engine.project.settings.gravity, hit: () => null };
/** For each particle: place, speed, age, how old it gets, size, turned, turning, a random number. */
const S = 12, MOST = 20000, VALUES = 16;
const rng = new Rng((Math.random() * 1e9) | 0), rnd = () => rng.next(), spread = (x: number, by: number) => x * (1 + (rnd() * 2 - 1) * by);

export class ParticleSystem extends CustomRenderer {
  duration = 5; looping = true; playOnAwake = true;
  /** 0 nothing, 1 switch the object off, 2 destroy it. */
  stopAction = 0;
  maxParticles = 1000;
  startLifetime = 2; startSpeed = 2; startSize = 0.3;
  /** How different they are: 0 all the same, 1 from nothing to twice as much. */
  lifetimeSpread = 0.3; speedSpread = 0.3; sizeSpread = 0.3; colorSpread = 0;
  startColor = new Color(1, 1, 1, 1);
  /** At the end of its life, a particle's colour is multiplied by this, and its size too. */
  endColor = new Color(1, 1, 1, 0); endSize = 1;
  /** Starts turned in any direction; turns by up to this many degrees per second. */
  randomRotation = false; rotationSpeed = 0;
  gravityModifier = 0; drag = 0; turbulence = 0;
  /** 0: they move with the object. 1: they stay where they are in the world. */
  simulationSpace = 0;
  rateOverTime = 10;
  /** So many at once, whenever it starts. */
  burstCount = 0;
  /** 0 from one point in all directions, 1 a cone, 2 out of a ball, 3 out of a box, forwards. */
  shape = 1;
  radius = 0.3; angle = 20; boxSize = new Vector3(1, 1, 1);
  collision = false; bounce = 0.4;
  /** Longer the faster they are: for sparks and rain. */
  stretch = 0;
  /** The picture has so many parts side by side. Each particle shows one of them, or all in turn. */
  pieces = 1; animate = false;

  private p = new Float64Array(S * 64); private count = 0;
  private playing = false; private emitting = false; private paused = false; private fresh = true; private t = 0; private owed = 0; private burst = false; private clock = 0;
  private get world() { return this.simulationSpace === 1 || this.collision; }
  constructor() { super(); this.shadowCastingMode = 0; this.sharedMaterials = [state.engine?.project.get('builtin:Default particle material') as Material ?? null]; }

  // --- for scripts -------------------------------------------------------------------------------

  Play() { this.fresh = false; this.paused = false; if (this.emitting) return; this.playing = this.emitting = this.burst = true; this.t = this.owed = 0; }
  /** No new ones. Those that are there live on. */
  Stop() { this.fresh = false; this.emitting = false; if (!this.count) this.playing = false; }
  Pause() { this.settle(); this.paused = true; }
  Clear() { this.count = 0; }
  Emit(n: number) { this.settle(); for (let i = 0; i < n; i++) this.add(0); }
  IsAlive() { return this.count > 0 || this.isPlaying; }
  get isPlaying() { this.settle(); return this.playing && !this.paused; }
  get isEmitting() { this.settle(); return this.emitting && !this.paused; }
  get isPaused() { return this.paused; }
  get isStopped() { return !this.isPlaying && !this.paused; }
  get particleCount() { return this.count; }
  /** So that a script can still change everything after adding it. */
  private settle() { if (!this.fresh || !this._on || !state.engine.playing) return; this.fresh = false; if (this.playOnAwake) this.Play(); }
  override _attach() { this.fresh = true; }
  override _detach() { this.count = 0; this.playing = this.emitting = this.paused = false; }

  // --- moving -----------------------------------------------------------------------------------------

  /** A new one that is `age` seconds old already. */
  private add(age: number) {
    if (this.count >= Math.min(MOST, this.maxParticles)) return; if ((this.count + 1) * S > this.p.length) { const n = new Float64Array(this.p.length * 2); n.set(this.p); this.p = n; }
    let x = 0, y = 0, z = 0, dx = 0, dy = 0, dz = 1; const speed = spread(this.startSpeed, this.speedSpread);
    if (this.shape === 1) { const u = Math.sqrt(rnd()), a = rnd() * 2 * Math.PI, tilt = u * Math.max(0, Math.min(90, this.angle)) * Math.PI / 180, s = Math.sin(tilt); x = Math.cos(a) * u * this.radius; y = Math.sin(a) * u * this.radius; dx = Math.cos(a) * s; dy = Math.sin(a) * s; dz = Math.cos(tilt); }
    else if (this.shape === 3) { x = (rnd() - 0.5) * this.boxSize.x; y = (rnd() - 0.5) * this.boxSize.y; z = (rnd() - 0.5) * this.boxSize.z; }
    else { dz = rnd() * 2 - 1; const a = rnd() * 2 * Math.PI, s = Math.sqrt(1 - dz * dz); dx = Math.cos(a) * s; dy = Math.sin(a) * s; if (this.shape === 2) { const r = Math.cbrt(rnd()) * this.radius; x = dx * r; y = dy * r; z = dz * r; } }
    if (this.world) { const m = this._go._t._matrix, d = Quaternion.op_Multiply(this._go._t.rotation, new Vector3(dx, dy, dz)) as Vector3, X = x, Y = y, Z = z; x = m[0] * X + m[4] * Y + m[8] * Z + m[12]; y = m[1] * X + m[5] * Y + m[9] * Z + m[13]; z = m[2] * X + m[6] * Y + m[10] * Z + m[14]; dx = d.x; dy = d.y; dz = d.z; }
    const p = this.p, i = this.count++ * S; p[i] = x + dx * speed * age; p[i + 1] = y + dy * speed * age; p[i + 2] = z + dz * speed * age; p[i + 3] = dx * speed; p[i + 4] = dy * speed; p[i + 5] = dz * speed; p[i + 6] = age; p[i + 7] = Math.max(0.01, spread(this.startLifetime, this.lifetimeSpread)); p[i + 8] = Math.max(0, spread(this.startSize, this.sizeSpread));
    p[i + 9] = this.randomRotation ? rnd() * 2 * Math.PI : 0; p[i + 10] = (rnd() * 2 - 1) * this.rotationSpeed * Math.PI / 180; p[i + 11] = rnd();
  }
  _step(dt: number) {
    this.settle(); if (this.paused || !this.playing && !this.count || dt <= 0) return; this.clock += dt; this.move(dt);
    if (this.emitting) {
      if (this.burst) { this.burst = false; for (let i = 0; i < Math.min(MOST, this.burstCount); i++) this.add(0); }
      const left = this.looping ? dt : Math.min(dt, this.duration - this.t); this.owed = Math.min(MOST, this.owed + Math.max(0, this.rateOverTime) * left); while (this.owed >= 1) { this.owed--; this.add(rnd() * dt); }
      this.t += dt; if (this.t >= this.duration - 1e-9) if (this.looping) { this.t %= Math.max(0.01, this.duration); this.burst = true; } else this.emitting = false;
    }
    if (this.playing && !this.emitting && !this.count) { this.playing = false; if (this.stopAction === 1) this._go.SetActive(false); else if (this.stopAction === 2) state.engine.life.doom(this._go); }
  }
  private move(dt: number) {
    const { p, world, collision } = this, slow = Math.exp(-Math.max(0, this.drag) * dt), wild = this.turbulence * dt, time = this.clock; let [gx, gy, gz] = surroundings.gravity(); const k = this.gravityModifier * dt; gx *= k; gy *= k; gz *= k;
    if (!world && k) { const g = Quaternion.op_Multiply(Quaternion.Inverse(this._go._t.rotation), new Vector3(gx, gy, gz)) as Vector3; gx = g.x; gy = g.y; gz = g.z; }
    for (let i = 0; i < this.count * S; i += S) {
      p[i + 6] += dt; if (p[i + 6] >= p[i + 7]) { this.count--; p.copyWithin(i, this.count * S, this.count * S + S); i -= S; continue; }
      let vx = (p[i + 3] + gx) * slow, vy = (p[i + 4] + gy) * slow, vz = (p[i + 5] + gz) * slow; const x = p[i], y = p[i + 1], z = p[i + 2];
      if (wild) { const q = p[i + 11] * 40; vx += Math.sin(y * 1.9 + time * 1.7 + q) * wild; vy += Math.sin(z * 1.7 + time * 1.3 + q * 1.3) * wild; vz += Math.sin(x * 1.8 + time * 1.5 + q * 0.7) * wild; }
      p[i + 9] += p[i + 10] * dt; let mx = vx * dt, my = vy * dt, mz = vz * dt;
      if (collision) {
        const far = Math.hypot(mx, my, mz), h = far > 1e-6 ? surroundings.hit(x, y, z, mx / far, my / far, mz / far, far + 0.01) : null;
        if (h) { const into = vx * h.x + vy * h.y + vz * h.z, s = Math.max(0, h.d - 0.01) / far; mx *= s; my *= s; mz *= s; vx = (vx - h.x * into) * 0.75 - h.x * into * this.bounce; vy = (vy - h.y * into) * 0.75 - h.y * into * this.bounce; vz = (vz - h.z * into) * 0.75 - h.z * into * this.bounce; p[i + 10] *= 0.6; }
      }
      p[i] = x + mx; p[i + 1] = y + my; p[i + 2] = z + mz; p[i + 3] = vx; p[i + 4] = vy; p[i + 5] = vz;
    }
  }

  // --- what they look like right now ----------------------------------------------------------------------

  _position(i: number) { const p = this.p, a = new Vector3(p[i * S], p[i * S + 1], p[i * S + 2]); return this.world ? a : mat4.transformPoint(this._go._t._matrix, a); }
  private part(i: number) { return this.p[i * S + 6] / this.p[i * S + 7]; }
  _size(i: number) { return this.p[i * S + 8] * (1 + (this.endSize - 1) * this.part(i)); }
  _color(i: number) { const t = this.part(i), a = this.startColor, b = this.endColor, light = this.colorSpread ? 1 + (this.p[i * S + 11] * 2 - 1) * this.colorSpread : 1, f = (x: number, y: number) => x * (1 + (y - 1) * t); return new Color(f(a.r, b.r) * light, f(a.g, b.g) * light, f(a.b, b.b) * light, f(a.a, b.a)); }
  override _measure(): boolean {
    const n = this.count, b = this._box; if (!n) return super._measure(); let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, size = 0; const { p, world } = this, m = this._go._t._matrix;
    for (let i = 0; i < n * S; i += S) { let x = p[i], y = p[i + 1], z = p[i + 2]; if (!world) { const X = x, Y = y, Z = z; x = m[0] * X + m[4] * Y + m[8] * Z + m[12]; y = m[1] * X + m[5] * Y + m[9] * Z + m[13]; z = m[2] * X + m[6] * Y + m[10] * Z + m[14]; } if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; size = Math.max(size, p[i + 8]); }
    const e = size * Math.max(1, this.endSize) * 0.71 * this.grown + (this.stretch ? this.startSpeed * 2 * this.stretch : 0); b[0] = (x0 + x1) / 2; b[1] = (y0 + y1) / 2; b[2] = (z0 + z1) / 2; b[3] = (x1 - x0) / 2 + e; b[4] = (y1 - y0) / 2 + e; b[5] = (z1 - z0) / 2 + e; return true;
  }
  /** Objects that are larger have larger particles. */
  private get grown() { if (this.world) return 1; const m = this._go._t._matrix; return Math.cbrt(Math.abs(m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]))); }

  // --- drawing -----------------------------------------------------------------------------------------------

  private get look() { const m = this.sharedMaterials[0]; return m && !m._dead ? m : null; }
  override _prepare() { if (this._measure()) Painter.probe?.(this._box, this); }
  override _drawSolid(p: Painter) { const m = this.look; if (m && m.mode < 2) this.paint(p, m); }
  override _drawClear(p: Painter, late: boolean) { const m = this.look; if (late && m && m.mode > 1) this.paint(p, m); }
  private paint(painter: Painter, m: Material) {
    const n = this.count; if (!n || !painter.sees(this._box)) return; this._seen = painter.stamp;
    const { gpu, view } = painter, { gl } = gpu, { p, world } = this, eye = view.eye, t = this._go._t._matrix, own = buffers(gpu), grown = this.grown, d = own.data.length < n * VALUES ? own.data = new Float32Array(n * VALUES * 2) : own.data, order = new Float64Array(n), cut = m.mode === 1, clear = m.mode > 1;
    // The furthest first, if one can be seen through another.
    for (let i = 0; i < n; i++) { if (m.mode !== 2) { order[i] = i; continue; } const a = i * S; let x = p[a], y = p[a + 1], z = p[a + 2]; if (!world) { const X = x, Y = y, Z = z; x = t[0] * X + t[4] * Y + t[8] * Z + t[12]; y = t[1] * X + t[5] * Y + t[9] * Z + t[13]; z = t[2] * X + t[6] * Y + t[10] * Z + t[14]; } order[i] = -Math.min(1e8, Math.floor(Math.hypot(x - eye.x, y - eye.y, z - eye.z) * 256)) * 32768 - i; } if (m.mode === 2) order.sort();
    const c0 = this.startColor, c1 = this.endColor, tint = m.color, all = this.pieces > 1 ? Math.floor(this.pieces) : 1, each = 1 / all, sx = m.mainTextureScale.x, sy = m.mainTextureScale.y;
    for (let k = 0, at = 0; k < n; k++, at += VALUES) {
      const i = m.mode === 2 ? -order[k] % 32768 : k, a = i * S, age = p[a + 6] / p[a + 7], r = p[a + 11], light = this.colorSpread ? 1 + (r * 2 - 1) * this.colorSpread : 1; let x = p[a], y = p[a + 1], z = p[a + 2], vx = p[a + 3], vy = p[a + 4], vz = p[a + 5];
      if (!world) { const X = x, Y = y, Z = z; x = t[0] * X + t[4] * Y + t[8] * Z + t[12]; y = t[1] * X + t[5] * Y + t[9] * Z + t[13]; z = t[2] * X + t[6] * Y + t[10] * Z + t[14]; if (this.stretch) { const A = vx, B = vy, C = vz; vx = t[0] * A + t[4] * B + t[8] * C; vy = t[1] * A + t[5] * B + t[9] * C; vz = t[2] * A + t[6] * B + t[10] * C; } }
      d[at] = x - eye.x; d[at + 1] = y - eye.y; d[at + 2] = z - eye.z; d[at + 3] = p[a + 8] * (1 + (this.endSize - 1) * age) * grown;
      d[at + 4] = toLinear(Math.min(1, c0.r * (1 + (c1.r - 1) * age) * light * tint.r)); d[at + 5] = toLinear(Math.min(1, c0.g * (1 + (c1.g - 1) * age) * light * tint.g)); d[at + 6] = toLinear(Math.min(1, c0.b * (1 + (c1.b - 1) * age) * light * tint.b)); d[at + 7] = c0.a * (1 + (c1.a - 1) * age) * tint.a;
      const v = this.stretch ? Math.hypot(vx, vy, vz) : 0; if (v > 1e-4) { d[at + 8] = vx / v; d[at + 9] = vy / v; d[at + 10] = vz / v; d[at + 11] = v * this.stretch + 1e-5; } else { d[at + 8] = p[a + 9]; d[at + 9] = d[at + 10] = d[at + 11] = 0; }
      const piece = all > 1 ? this.animate ? Math.min(all * all - 1, Math.floor(age * all * all)) : Math.floor(r * 7919 % 1 * all * all) : 0, col = piece % all, row = all - 1 - Math.floor(piece / all); d[at + 12] = col * each * sx + m.mainTextureOffset.x; d[at + 13] = row * each * sy + m.mainTextureOffset.y; d[at + 14] = each * sx; d[at + 15] = each * sy;
    }
    gl.bindVertexArray(own.array); gl.bindBuffer(gl.ARRAY_BUFFER, own.buffer); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, n * VALUES), gl.STREAM_DRAW);
    const g = gpu.program('particle', `${m.unlit ? 'UNLIT ' : ''}${cut ? 'CUTOUT ' : ''}${clear ? `CLEAR=${m.mode === 3 ? 2 : 1} ` : ''}`).use(), e = m.emission, shine = m.emissionIntensity; gpu.texture(unitOf('uPicture'), m.mainTexture); if (cut) gl.uniform1f(g.at('uCutoff'), m.cutoff); if (!m.unlit) gl.uniform4f(g.at('uLight'), this._sky, this._lamp, 0, 0); gl.uniform4f(g.at('uShine'), toLinear(e.r) * shine, toLinear(e.g) * shine, toLinear(e.b) * shine, 0);
    gl.disable(gl.CULL_FACE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); painter.count(1, n * 2);
  }
}
interface Own { generation: number; array: WebGLVertexArrayObject; buffer: WebGLBuffer; data: Float32Array<ArrayBuffer> }
const made = new WeakMap<Gpu, Own>();
/** The place on the graphics card that all particles take turns to use. */
function buffers(gpu: Gpu): Own {
  let o = made.get(gpu); if (o?.generation === gpu.generation) return o; const { gl } = gpu; o = { generation: gpu.generation, array: gl.createVertexArray()!, buffer: gl.createBuffer()!, data: o?.data ?? new Float32Array(VALUES * 256) }; made.set(gpu, o);
  gl.bindVertexArray(o.array); gl.bindBuffer(gl.ARRAY_BUFFER, o.buffer); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, VALUES * 4, i * 16); gl.vertexAttribDivisor(i, 1); } return o;
}

/** Moves the particles of the scene. */
export class ParticleWorld implements System { constructor(private readonly engine: Engine) { } update(dt: number) { for (const p of [...this.engine.scene.all(ParticleSystem)]) p._step(dt); } }
Engine.parts.push(ParticleWorld);
const part = { range: [0, 1] as [number, number] };
component(ParticleSystem, {
  name: 'ParticleSystem', menu: 'Effects/Particle System', doc: 'Smoke, sparks, rain: many small things that fly about.', fields: [
    F.array('sharedMaterials', { k: 'ref', name: 'Material' }), F.bool('playOnAwake', { tooltip: 'Starts by itself.' }), F.bool('looping'), F.float('duration', { min: 0.05 }), F.enum('stopAction', 'ParticleSystemStopAction', ['None', 'Disable', 'Destroy'], { tooltip: 'What happens to the object when it is over.' }), F.int('maxParticles', { range: [1, MOST] }),
    F.float('rateOverTime', { header: 'New ones', min: 0, tooltip: 'So many per second.' }), F.int('burstCount', { min: 0, tooltip: 'So many at once, whenever it starts.' }), F.enum('shape', 'ParticleShape', ['Point', 'Cone', 'Sphere', 'Box'], { tooltip: 'Where they come from. A point sends them in all directions, a cone and a box forwards.' }), F.float('radius', { min: 0 }), F.float('angle', { range: [0, 90] }), F.vector3('boxSize'),
    F.float('startLifetime', { header: 'At the start', min: 0.01, tooltip: 'In seconds.' }), F.float('lifetimeSpread', { ...part, tooltip: 'How different they are.' }), F.float('startSpeed'), F.float('speedSpread', part), F.float('startSize', { min: 0 }), F.float('sizeSpread', part), F.color('startColor'), F.float('colorSpread', part), F.bool('randomRotation'),
    F.color('endColor', { header: 'Over their life', tooltip: 'At the end, their colour is multiplied by this. Alpha 0 fades them out.' }), F.float('endSize', { min: 0, tooltip: 'How large they are at the end, compared to the start.' }), F.float('rotationSpeed', { min: 0, tooltip: 'In degrees per second.' }), F.float('gravityModifier', { tooltip: '1 falls like everything else, below 0 rises.' }), F.float('drag', { min: 0, tooltip: 'Slows them down.' }), F.float('turbulence', { min: 0, tooltip: 'Whirls them around.' }),
    F.enum('simulationSpace', 'ParticleSystemSimulationSpace', ['Local', 'World'], { header: 'More', tooltip: 'Local: they move with the object. World: they stay behind.' }), F.bool('collision', { tooltip: 'They bump into things.' }), F.float('bounce', part), F.float('stretch', { min: 0, tooltip: 'Longer the faster they are, for sparks and rain.' }), F.int('pieces', { range: [1, 16], tooltip: 'The picture has this many parts across and down. Each particle shows one of them.' }), F.bool('animate', { tooltip: 'Shows the parts one after the other.' }), F.int('sortingOrder'),
  ],
});
