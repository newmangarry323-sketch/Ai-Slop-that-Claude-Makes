// Pictures made of pixels, and PNG files.
import { deflateSync, inflateSync } from 'node:zlib';

/** Red, green, blue, and how solid it is: 0 to 255. */
export type Pixel = [number, number, number, number];

export class Picture {
  readonly data: Uint8Array;
  constructor(readonly width: number, readonly height: number) { this.data = new Uint8Array(width * height * 4); }
  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }
  /** Row 0 is at the top. */
  get(x: number, y: number): Pixel { const i = (y * this.width + x) * 4; return [...this.data.subarray(i, i + 4)] as Pixel; }
  set(x: number, y: number, p: Pixel) { if (this.inside(x, y)) this.data.set(p, (y * this.width + x) * 4); }
  /** Colours every pixel. Null leaves it as it is. */
  paint(f: (x: number, y: number, was: Pixel) => Pixel | null): this { for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) { const p = f(x, y, this.get(x, y)); if (p) this.set(x, y, p); } return this; }
  /** Puts another picture on top. */
  draw(o: Picture, left = 0, top = 0): this { o.paint((x, y, p) => { if (p[3] && this.inside(left + x, top + y)) { const a = p[3] / 255, w = this.get(left + x, top + y); this.set(left + x, top + y, [0, 1, 2].map(i => Math.round(p[i] * a + w[i] * (1 - a))).concat(Math.max(p[3], w[3])) as Pixel); } return null; }); return this; }
  copy(): Picture { const c = new Picture(this.width, this.height); c.data.set(this.data); return c; }
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
const MAGIC = [137, 80, 78, 71, 13, 10, 26, 10];

export function toPng(p: Picture): Uint8Array {
  const part = (type: string, data: Uint8Array) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); b.set(data, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(p.width, 0); head.writeUInt32BE(p.height, 4); head.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc(p.height * (p.width * 4 + 1)); for (let y = 0; y < p.height; y++) rows.set(p.data.subarray(y * p.width * 4, (y + 1) * p.width * 4), y * (p.width * 4 + 1) + 1);
  return new Uint8Array(Buffer.concat([Buffer.from(MAGIC), part('IHDR', head), part('IDAT', deflateSync(rows, { level: 9 })), part('IEND', new Uint8Array(0))]));
}
/** Reads the files that toPng writes. It can't read others. */
export function fromPng(file: Uint8Array): Picture {
  const b = Buffer.from(file); if (MAGIC.some((m, i) => b[i] !== m) || b[24] !== 8 || b[25] !== 6) throw new Error('This PNG file was not made by these tools.');
  const p = new Picture(b.readUInt32BE(16), b.readUInt32BE(20)), data: Buffer[] = []; for (let at = 8; at < b.length;) { const n = b.readUInt32BE(at); if (b.toString('latin1', at + 4, at + 8) === 'IDAT') data.push(b.subarray(at + 8, at + 8 + n)); at += 12 + n; }
  const rows = inflateSync(Buffer.concat(data)), w = p.width * 4; for (let y = 0; y < p.height; y++) { if (rows[y * (w + 1)]) throw new Error('This PNG file was not made by these tools.'); p.data.set(rows.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)), y * w); } return p;
}
