// A thin layer over WebGL 2: programs, textures and picture buffers, and what this graphics card can do.
import BLOOM from './shaders/bloom.frag';
import DEPTH from './shaders/depth.frag';
import FINAL from './shaders/final.frag';
import FRAME from './shaders/frame.glsl';
import GRID_F from './shaders/grid.frag';
import GRID_V from './shaders/grid.vert';
import LIGHT from './shaders/light.glsl';
import LINE_F from './shaders/line.frag';
import LINE_V from './shaders/line.vert';
import OUTLINE from './shaders/outline.frag';
import SCREEN from './shaders/screen.vert';
import SKY_F from './shaders/sky.frag';
import SKY from './shaders/sky.glsl';
import STANDARD_F from './shaders/standard.frag';
import STANDARD_V from './shaders/standard.vert';
import type { Texture2D } from './texture';

type GL = WebGL2RenderingContext;
const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DArray;\nprecision highp sampler2DArrayShadow;\n';
/** Each program: vertex shader, fragment shader, and what goes in front of the fragment shader. */
export interface Source { vert: string; frag: string; with?: string }
export const sources: Record<string, Source> = {
  standard: { vert: STANDARD_V, frag: STANDARD_F, with: SKY + LIGHT }, depth: { vert: STANDARD_V, frag: DEPTH }, mask: { vert: STANDARD_V, frag: 'layout(location = 0) out vec4 oColor; void main() { oColor = vec4(1.0); }' },
  sky: { vert: SCREEN, frag: SKY_F, with: SKY }, bloom: { vert: SCREEN, frag: BLOOM }, final: { vert: SCREEN, frag: FINAL }, outline: { vert: SCREEN, frag: OUTLINE }, line: { vert: LINE_V, frag: LINE_F }, grid: { vert: GRID_V, frag: GRID_F },
};
/** Lighting code, for programs that other parts of the engine add. */
export const LIGHTING = SKY + LIGHT;
export { SCREEN };

export class Program {
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  private checked = false;
  constructor(private readonly gl: GL, readonly handle: WebGLProgram, private readonly shaders: WebGLShader[], private readonly name: string) { }
  /** The first use waits until the graphics driver is done, and reports mistakes. */
  use() {
    const { gl } = this; gl.useProgram(this.handle); if (this.checked) return this; this.checked = true;
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${this.name}: ${this.shaders.map(s => gl.getShaderInfoLog(s)).filter(x => x).join('\n') || gl.getProgramInfoLog(this.handle)}`);
    for (const s of this.shaders) gl.deleteShader(s); const f = gl.getUniformBlockIndex(this.handle, 'Frame'); if (f !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.handle, f, 0);
    UNITS.forEach((n, i) => { const at = this.at(n); if (at) gl.uniform1i(at, i); }); return this;
  }
  at(name: string) { let p = this.places.get(name); if (p === undefined) this.places.set(name, p = this.gl.getUniformLocation(this.handle, name)); return p; }
}
/** Which texture goes where, the same for all programs. */
const UNITS = ['uPicture', 'uBumps', 'uGlowPicture', 'uShadowMap', 'uBlocks', 'uFrom', 'uGlow', 'uMask'];
export const unitOf = (name: string) => UNITS.indexOf(name);

/** A picture to draw into. */
export interface Target { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number }

export class NoWebGL extends Error { constructor() { super('This needs WebGL 2, which this browser or graphics driver doesn’t offer. Try an up-to-date Chrome, Edge or Firefox, and check that hardware acceleration is switched on in its settings.'); } }

let generations = 0;
export class Gpu {
  readonly gl: GL;
  /** Everything on the graphics card is gone when the driver restarts, and nothing of it can be used by another canvas. Things made for another generation have to be made again. */
  generation = ++generations;
  /** Kind of number for bright colours, and how many samples smooth edges can have with it. */
  hdr = 0; samples = 0;
  private aniso = 0; private anisoName = 0;
  private programs = new Map<string, Program>();
  private white: WebGLTexture | null = null;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }) as GL | null; if (!gl) throw new NoWebGL(); this.gl = gl;
    canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => { this.generation = ++generations; this.programs.clear(); this.white = null; this.setup(); });
    this.setup();
  }
  private setup() {
    const { gl } = this, float = gl.getExtension('EXT_color_buffer_float'), half = gl.getExtension('EXT_color_buffer_half_float'), a = gl.getExtension('EXT_texture_filter_anisotropic'); gl.getExtension('KHR_parallel_shader_compile');
    this.hdr = float ? gl.R11F_G11F_B10F : half ? gl.RGBA16F : gl.RGBA8; const s = gl.getInternalformatParameter(gl.RENDERBUFFER, this.hdr, gl.SAMPLES) as Int32Array | null; this.samples = s?.length ? s[0] : 0;
    if (a) { this.aniso = gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT); this.anisoName = a.TEXTURE_MAX_ANISOTROPY_EXT; }
    gl.frontFace(gl.CW); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }
  get lost() { return this.gl.isContextLost(); }

  /** A program with some of its switches on. It is compiled in the background until it is used. */
  program(name: string, switches = ''): Program {
    const key = name + '|' + switches; let p = this.programs.get(key); if (p) return p;
    const { gl } = this, s = sources[name], top = HEAD + switches.split(' ').filter(x => x).map(x => `#define ${x.replace('=', ' ')}\n`).join('') + FRAME, h = gl.createProgram()!, make = (type: number, text: string) => { const x = gl.createShader(type)!; gl.shaderSource(x, text); gl.compileShader(x); gl.attachShader(h, x); return x; };
    const both = [make(gl.VERTEX_SHADER, top + s.vert), make(gl.FRAGMENT_SHADER, top + (s.with ?? '') + s.frag)]; gl.linkProgram(h); this.programs.set(key, p = new Program(gl, h, both, key)); return p;
  }

  bind(unit: number, texture: WebGLTexture, kind: number = this.gl.TEXTURE_2D) { this.gl.activeTexture(this.gl.TEXTURE0 + unit); this.gl.bindTexture(kind, texture); }
  /** Puts a texture of the project on a unit, and copies it to the graphics card first if need be. White if there is none. */
  texture(unit: number, t: Texture2D | null) {
    const { gl } = this; if (!t || t._dead) { gl.activeTexture(gl.TEXTURE0 + unit); this.bind(unit, this.white ??= this.plain()); return; }
    let g = t._gpu as OnGpu | null; if (g && g.version === t._version && g.generation === this.generation && g.how === t.filterMode * 4 + t.wrapMode) { this.bind(unit, g.texture); return; }
    if (g?.generation !== this.generation) { const h = gl.createTexture()!; g = { texture: h, version: -1, generation: this.generation, how: -1, free: () => gl.deleteTexture(h) }; t._gpu = g; }
    this.bind(unit, g.texture); const inside = t._data ? gl.RGBA8 : gl.SRGB8_ALPHA8, size = Math.max(gl.getParameter(gl.MAX_TEXTURE_SIZE), 1);
    if (g.version !== t._version) {
      if (t._image && t.width <= size && t.height <= size) gl.texImage2D(gl.TEXTURE_2D, 0, inside, gl.RGBA, gl.UNSIGNED_BYTE, t._image); else if (t._pixels) gl.texImage2D(gl.TEXTURE_2D, 0, inside, t.width, t.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, t._pixels);
      if (t._mips) gl.generateMipmap(gl.TEXTURE_2D);
    }
    this.sampling(gl.TEXTURE_2D, t.filterMode, t.wrapMode, t._mips, t.anisoLevel); g.version = t._version; g.how = t.filterMode * 4 + t.wrapMode;
  }
  sampling(kind: number, filter: number, wrap: number, mips: boolean, aniso = 1) {
    const { gl } = this, way = [gl.REPEAT, gl.CLAMP_TO_EDGE, gl.MIRRORED_REPEAT][wrap] ?? gl.REPEAT;
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, filter ? gl.LINEAR : gl.NEAREST); gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, !mips ? filter ? gl.LINEAR : gl.NEAREST : filter === 1 ? gl.LINEAR_MIPMAP_NEAREST : filter ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, way); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, way); if (this.aniso) gl.texParameterf(kind, this.anisoName, mips && filter ? Math.max(1, Math.min(aniso, this.aniso)) : 1); // with hard pixels, some drivers would blur them
  }
  /** One white pixel. It is made on the unit that is active, so that nothing else gets replaced. */
  private plain() { const { gl } = this, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); return t; }

  target(width: number, height: number, inside: number): Target {
    const { gl } = this, texture = gl.createTexture()!, buffer = gl.createFramebuffer()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texture); gl.texStorage2D(gl.TEXTURE_2D, 1, inside, width, height); this.sampling(gl.TEXTURE_2D, 1, 1, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0); return { texture, buffer, width, height };
  }
  release(t: Target | null) { if (t) { this.gl.deleteTexture(t.texture); this.gl.deleteFramebuffer(t.buffer); } }
}
interface OnGpu { texture: WebGLTexture; version: number; generation: number; how: number; free(): void }
