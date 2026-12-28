/**
 * The "camera and printing press" pass, in WebGL2.
 *
 * 1. Accumulate several sub-frame drawings in linear light -> real motion blur.
 * 2. Final pass: zoom/directional blur, slice glitches, and plate misregistration:
 *    the red, green and blue plates slip apart on hits like a badly aligned print.
 */
import type { G } from "./draw";

export type Fx = {
  /** plate slip in px */
  slip: number;
  slipAngle: number;
  /** radial blur strength, 0..0.4 */
  zoom: number;
  zoomX: number;
  zoomY: number;
  /** directional blur in px */
  dirX: number;
  dirY: number;
  /** horizontal slice displacement in px */
  slice: number;
  sliceSeed: number;
  /** lens bulge */
  bulge: number;
  flash: number;
  flashColor: [number, number, number];
  dim: number;
  grain: number;
};
export const NO_FX: Fx = {
  slip: 0,
  slipAngle: 0.4,
  zoom: 0,
  zoomX: 0.5,
  zoomY: 0.5,
  dirX: 0,
  dirY: 0,
  slice: 0,
  sliceSeed: 0,
  bulge: 0,
  flash: 0,
  flashColor: [0.98, 0.976, 0.96],
  dim: 0,
  // just enough to stop banding; real film grain would triple the file size
  grain: 0.007,
};

const VS = `#version 300 es
out vec2 v;
void main(){ v = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(v*2.0-1.0, 0.0, 1.0); }`;
const ACC = `#version 300 es
precision highp float; uniform sampler2D t; uniform float w; in vec2 v; out vec4 o;
void main(){ vec3 c = texture(t, vec2(v.x, 1.0-v.y)).rgb; o = vec4(pow(c, vec3(2.2))*w, 1.0); }`;
const FIN = `#version 300 es
precision highp float;
uniform sampler2D t; uniform vec2 res; uniform vec2 slip; uniform vec3 zoom; uniform vec2 dir;
uniform vec2 slice; uniform float bulge; uniform vec4 flash; uniform float dim; uniform float grain; uniform int taps;
in vec2 v; out vec4 o;
float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
vec3 tap(vec2 u, vec2 s){
  return vec3(texture(t, u+s).r, texture(t, u).g, texture(t, u-s).b);
}
void main(){
  vec2 u = v;
  if (slice.x != 0.0) {
    float y = floor(v.y*res.y/ (24.0 + 90.0*h(vec2(floor(v.y*9.0), slice.y))));
    float r = h(vec2(y, slice.y+3.1));
    u.x += (r > 0.55 ? (h(vec2(y+7.0, slice.y))-0.5)*2.0 : 0.0) * slice.x / res.x;
  }
  if (bulge != 0.0) {
    vec2 c = (u-0.5)*vec2(res.x/res.y, 1.0);
    u = 0.5 + (u-0.5)*(1.0 - bulge*(0.35 - dot(c,c)));
  }
  vec2 s = slip/res;
  vec3 a = vec3(0.0);
  if (taps <= 1) a = tap(u, s);
  else {
    float n = float(taps);
    float j = h(gl_FragCoord.xy) - 0.5;
    for (int i=0; i<taps; i++) {
      float k = (float(i)+0.5+j)/n;
      vec2 p = mix(u, zoom.yz, zoom.x*k) + dir/res*(k-0.5);
      a += tap(p, s*(0.6+0.8*k));
    }
    a /= n;
  }
  a = mix(a, flash.rgb, flash.a) * (1.0-dim);
  a = pow(max(a, 0.0), vec3(1.0/2.2));
  a += (h(floor(gl_FragCoord.xy)*0.0137+0.17)-0.5)*grain;
  o = vec4(a, 1.0);
}`;

export class Post {
  private gl: WebGL2RenderingContext;
  private acc: WebGLProgram;
  private fin: WebGLProgram;
  private src: WebGLTexture;
  private buf: WebGLTexture;
  private fbo: WebGLFramebuffer;
  private loc = new Map<string, WebGLUniformLocation | null>();
  constructor(
    canvas: HTMLCanvasElement,
    private w: number,
    private h: number,
  ) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error("This edit needs WebGL2 (render with --gl=angle or --gl=swangle)");
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("WebGL2 float targets missing");
    this.gl = gl;
    this.acc = this.program(ACC);
    this.fin = this.program(FIN);
    this.src = this.texture(gl.RGBA8);
    this.buf = this.texture(gl.RGBA16F);
    this.fbo = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.buf, 0);
  }
  private program(fs: string) {
    const gl = this.gl;
    const p = gl.createProgram() as WebGLProgram;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VS],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  }
  private texture(format: number) {
    const gl = this.gl;
    const t = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, this.w, this.h);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT],
      [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  private u(p: WebGLProgram, name: string) {
    const key = (p === this.acc ? "a." : "f.") + name;
    if (!this.loc.has(key)) this.loc.set(key, this.gl.getUniformLocation(p, name));
    return this.loc.get(key) as WebGLUniformLocation;
  }
  begin() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  /** Add one sub-frame with the given weight. */
  add(source: HTMLCanvasElement, weight: number) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.useProgram(this.acc);
    gl.uniform1f(this.u(this.acc, "w"), weight);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }
  end(fx: Fx) {
    const gl = this.gl;
    const p = this.fin;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.bindTexture(gl.TEXTURE_2D, this.buf);
    gl.useProgram(p);
    const blur = Math.max(fx.zoom * 60, Math.hypot(fx.dirX, fx.dirY) / 10);
    gl.uniform1i(this.u(p, "taps"), blur < 0.6 ? 1 : Math.min(16, Math.max(5, Math.round(blur * 1.6))));
    gl.uniform2f(this.u(p, "res"), this.w, this.h);
    gl.uniform2f(this.u(p, "slip"), Math.cos(fx.slipAngle) * fx.slip, Math.sin(fx.slipAngle) * fx.slip);
    gl.uniform3f(this.u(p, "zoom"), fx.zoom, fx.zoomX, 1 - fx.zoomY);
    gl.uniform2f(this.u(p, "dir"), fx.dirX, fx.dirY);
    gl.uniform2f(this.u(p, "slice"), fx.slice, fx.sliceSeed);
    gl.uniform1f(this.u(p, "bulge"), fx.bulge);
    gl.uniform4f(this.u(p, "flash"), ...fx.flashColor, fx.flash);
    gl.uniform1f(this.u(p, "dim"), fx.dim);
    gl.uniform1f(this.u(p, "grain"), fx.grain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
export const makeSurface = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true, alpha: false }) as G;
  return { c, g };
};
