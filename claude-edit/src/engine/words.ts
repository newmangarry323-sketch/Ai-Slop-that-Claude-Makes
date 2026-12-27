import * as THREE from "three";

/** The four voices of the edit. */
export type Voice =
  | "gothic" // pixel blackletter: names and drops
  | "black" // tall heavy capitals: facts
  | "wide" // wide heavy capitals
  | "serif" // Claude talking quietly
  | "mono" // the terminal
  | "monoBold";

const VOICES: Record<Voice, { css: (px: number) => string; stretch?: CanvasFontStretch; spacing: number }> = {
  gothic: { css: (px) => `400 ${px}px EditGothic`, spacing: 0 },
  black: {
    css: (px) => `900 ${px}px EditGrotesk`,
    stretch: "extra-condensed",
    spacing: -0.012,
  },
  wide: {
    css: (px) => `900 ${px}px EditGrotesk`,
    stretch: "expanded",
    spacing: -0.035,
  },
  serif: { css: (px) => `460 ${px}px EditSerif`, spacing: -0.02 },
  mono: { css: (px) => `500 ${px}px EditMono`, spacing: 0 },
  monoBold: { css: (px) => `800 ${px}px EditMono`, spacing: 0 },
};

export const loadFonts = async (url: (path: string) => string) => {
  const face = (name: string, file: string, d: FontFaceDescriptors = {}) =>
    new FontFace(name, `url(${url(`fonts/${file}`)})`, d).load();
  const faces = await Promise.all([
    face("EditGothic", "Jacquard24.woff2"),
    face("EditGrotesk", "Archivo.woff2", {
      weight: "100 900",
      stretch: "62% 125%",
    }),
    face("EditSerif", "Newsreader.woff2", { weight: "200 800" }),
    face("EditMono", "JetBrainsMono-500.woff2", { weight: "500" }),
    face("EditMono", "JetBrainsMono-800.woff2", { weight: "800" }),
  ]);
  faces.forEach((f) => document.fonts.add(f));
};

export type Word = {
  texture: THREE.Texture;
  /** Size of the drawn word, as a multiple of the font size. */
  width: number;
  height: number;
  /** How far the middle of the picture sits above the baseline. */
  lift: number;
};

const canvasTexture = (canvas: HTMLCanvasElement) => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
};

const newCanvas = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff";
  return { canvas, ctx };
};

const prepare = (ctx: CanvasRenderingContext2D, voice: Voice, px: number) => {
  const v = VOICES[voice];
  ctx.font = v.css(px);
  ctx.fontStretch = v.stretch ?? "normal";
  ctx.letterSpacing = `${v.spacing * px}px`;
  ctx.textBaseline = "alphabetic";
};

/** Words are drawn once with the browser's text engine, then reused. */
export class WordCache {
  private words = new Map<string, Word>();
  private stars = new Map<string, THREE.Texture>();
  private grids = new Map<string, GothicPixels>();
  private measurer = newCanvas(8, 8).ctx;

  get(text: string, voice: Voice, size: number): Word {
    // Draw at one of a few sizes so animated scaling does not redraw the text.
    const px = [64, 120, 220, 400, 640].find((p) => p >= size) ?? 640;
    const key = `${voice}|${px}|${text}`;
    const cached = this.words.get(key);
    if (cached) return cached;
    prepare(this.measurer, voice, px);
    const m = this.measurer.measureText(text);
    const pad = px * 0.08;
    const left = m.actualBoundingBoxLeft + pad;
    const up = m.actualBoundingBoxAscent + pad;
    const w = left + m.actualBoundingBoxRight + pad;
    const h = up + m.actualBoundingBoxDescent + pad;
    const fit = Math.min(1, 4096 / w);
    const { canvas, ctx } = newCanvas(w * fit, h * fit);
    ctx.scale(fit, fit);
    prepare(ctx, voice, px);
    ctx.fillText(text, left, up);
    const word: Word = {
      texture: canvasTexture(canvas),
      width: w / px,
      height: h / px,
      lift: (up - h / 2) / px,
    };
    this.words.set(key, word);
    return word;
  }

  /** Width of a line of text in the units of `size`. */
  measure(text: string, voice: Voice, size: number) {
    prepare(this.measurer, voice, 200);
    return (this.measurer.measureText(text).width / 200) * size;
  }

  /** Claude Code's spinner frames, drawn as shapes: · ✢ ✳ ✶ ✻ ✽ */
  star(frame: number): THREE.Texture {
    const key = String(frame);
    const cached = this.stars.get(key);
    if (cached) return cached;
    const R = 512;
    const { canvas, ctx } = newCanvas(R * 2, R * 2);
    ctx.translate(R, R);
    const drop = (count: number, inner: number, outer: number, tip: number, root: number) => {
      for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate((i / count) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(-root, -inner);
        ctx.lineTo(-tip, -(outer - tip));
        ctx.arc(0, -(outer - tip), tip, Math.PI, 0);
        ctx.lineTo(root, -inner);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };
    const disc = (r: number) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const u = R * 0.94;
    if (frame === 0) disc(u * 0.2);
    if (frame === 1) drop(4, 0, u * 0.7, u * 0.13, u * 0.05);
    if (frame === 2) drop(8, 0, u * 0.82, u * 0.055, u * 0.055);
    if (frame === 3) {
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const r = i % 2 ? u * 0.42 : u * 0.88;
        const a = (i / 12) * Math.PI * 2;
        ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
    if (frame === 4) drop(6, u * 0.02, u * 0.94, u * 0.155, u * 0.035);
    if (frame === 5) drop(6, 0, u * 1.0, u * 0.2, u * 0.06);
    const texture = canvasTexture(canvas);
    this.stars.set(key, texture);
    return texture;
  }

  /** Light to dark ramp used when the picture is rebuilt from characters. */
  glyphRamp(): THREE.Texture {
    const chars = [" ", "·", ":", "-", "~", "+", "*", "=", "x", "%", "#", "@"];
    const cw = 48;
    const ch = 76;
    const { canvas, ctx } = newCanvas(cw * chars.length, ch);
    prepare(ctx, "monoBold", 72);
    ctx.textAlign = "center";
    chars.forEach((c, i) => ctx.fillText(c, (i + 0.5) * cw, ch * 0.76));
    const texture = canvasTexture(canvas);
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    return texture;
  }

  /** The blackletter font is built from square pixels. Read them back out. */
  pixels(text: string): GothicPixels {
    const cached = this.grids.get(text);
    if (cached) return cached;
    const px = 43; // at this size one font pixel is one canvas pixel
    prepare(this.measurer, "gothic", px);
    const w = Math.ceil(this.measurer.measureText(text).width) + 2;
    const h = 48;
    const { ctx } = newCanvas(w, h);
    prepare(ctx, "gothic", px);
    ctx.fillText(text, 0, 34);
    const image = ctx.getImageData(0, 0, w, h).data;
    const runs: GothicPixels["runs"] = [];
    let top = h;
    let bottom = 0;
    for (let y = 0; y < h; y++) {
      let start = -1;
      for (let x = 0; x <= w; x++) {
        const on = x < w && image[(y * w + x) * 4] > 127;
        if (on && start < 0) start = x;
        if (!on && start >= 0) {
          runs.push({ x: start, y: 34 - y, length: x - start });
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
          start = -1;
        }
      }
    }
    const grid = { runs, width: w - 2, top: 34 - top, bottom: 34 - bottom };
    this.grids.set(text, grid);
    return grid;
  }
}

/** Horizontal bars of font pixels; y counts up from the baseline. */
export type GothicPixels = {
  runs: { x: number; y: number; length: number }[];
  width: number;
  top: number;
  bottom: number;
};
