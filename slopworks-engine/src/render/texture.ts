// Pictures on the graphics card.
import { fail, ArgumentException } from '../csharp/lib/exceptions';
import { iter } from '../csharp/runtime';
import { Color } from '../math/index';
import { EngineObject } from '../core/index';

export class Texture extends EngineObject {
  width = 1; height = 1;
  /** 0: hard pixels. 1: smooth. 2: smooth, also from far to near. */
  filterMode = 2;
  /** 0: repeat. 1: stop at the edge. 2: repeat mirrored. */
  wrapMode = 0;
  anisoLevel = 8;
  /** True for pictures that aren't colours, such as normal maps. */
  _data = false;
  _mips = true;
  /** Goes up when the graphics card needs a new copy. */
  _version = 1;
  _gpu: { free(): void } | null = null;
  /** Rows from the bottom up, four bytes each. Null: only as an image. */
  _pixels: Uint8Array<ArrayBuffer> | null = null;
  _image: ImageBitmap | null = null;
  override _dispose() { this._gpu?.free(); this._gpu = null; }
}

const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
export class Texture2D extends Texture {
  constructor(width = 1, height = 1, _format?: unknown, mips: unknown = true) {
    super(); if (!(width >= 1 && height >= 1 && width <= 8192 && height <= 8192)) fail(ArgumentException, `A texture can be 1 to 8192 pixels wide and high, not ${width} × ${height}.`);
    this.width = width; this.height = height; this._mips = mips !== false; this._pixels = new Uint8Array(width * height * 4).fill(255);
  }
  static _fromImage(image: ImageBitmap): Texture2D { const t = new Texture2D(1, 1); t._pixels = null; t._image = image; t.width = image.width; t.height = image.height; return t; }
  static _fromPixels(width: number, height: number, pixels: Uint8Array<ArrayBuffer>): Texture2D { const t = new Texture2D(1, 1); t.width = width; t.height = height; t._pixels = pixels; return t; }

  /** The pixels, unpacked from the image if need be. */
  _read(): Uint8Array<ArrayBuffer> {
    if (this._pixels) return this._pixels;
    const c = new OffscreenCanvas(this.width, this.height), x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(this._image!, 0, 0); // the image is already upside down, the way the graphics card wants it
    return this._pixels = new Uint8Array(x.getImageData(0, 0, this.width, this.height).data.buffer);
  }
  private at(x: number, y: number) { const wrap = (v: number, n: number) => this.wrapMode === 1 ? Math.max(0, Math.min(n - 1, v)) : ((v % n) + n) % n; return (wrap(Math.floor(y), this.height) * this.width + wrap(Math.floor(x), this.width)) * 4; }
  SetPixel(x: number, y: number, c: Color) { const p = this._read(), i = this.at(x, y); p[i] = byte(c.r); p[i + 1] = byte(c.g); p[i + 2] = byte(c.b); p[i + 3] = byte(c.a); }
  GetPixel(x: number, y: number) { const p = this._read(), i = this.at(x, y); return new Color(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255, p[i + 3] / 255); }
  /** `u` and `v` from 0 to 1. */
  GetPixelBilinear(u: number, v: number) { const x = u * this.width - 0.5, y = v * this.height - 0.5, a = Math.floor(x), b = Math.floor(y); return Color.Lerp(Color.Lerp(this.GetPixel(a, b), this.GetPixel(a + 1, b), x - a), Color.Lerp(this.GetPixel(a, b + 1), this.GetPixel(a + 1, b + 1), x - a), y - b); }
  SetPixels(all: Iterable<Color>) { const p = this._read(), list = [...iter(all)] as Color[]; if (list.length !== this.width * this.height) fail(ArgumentException, `The texture has ${this.width * this.height} pixels, not ${list.length}.`); list.forEach((c, i) => { p[i * 4] = byte(c.r); p[i * 4 + 1] = byte(c.g); p[i * 4 + 2] = byte(c.b); p[i * 4 + 3] = byte(c.a); }); }
  GetPixels(): Color[] { const p = this._read(), out: Color[] = []; for (let i = 0; i < p.length; i += 4) out.push(new Color(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255, p[i + 3] / 255)); return out; }
  /** Shows what SetPixel changed. */
  Apply() { this._image = null; this._version++; }
  override _copy() { const t = Texture2D._fromPixels(this.width, this.height, this._read().slice()); t.filterMode = this.filterMode; t.wrapMode = this.wrapMode; t._data = this._data; return t; }
  static get whiteTexture() { return white ??= new Texture2D(1, 1); }
}
let white: Texture2D | null = null;
