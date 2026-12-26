// Builds the creatures of Slopcraft Z out of boxes, as GLB files, and paints their skins.
import { Picture, type Pixel } from './png';
import { dice, hex, mix, pick, type Ramp, ramp, shade } from './textures';

/** A box. All numbers are pixels of the skin; 16 of them are one metre. */
interface Part {
  name: string; /** Width, height, depth. */ size: [number, number, number]; /** Where its unfolded skin starts in the picture. */ skin: [number, number];
  /** The point it turns around, seen from that of the part it hangs on. */ joint: [number, number, number]; /** Its lowest corner, seen from its joint. */ from: [number, number, number]; parts?: Part[];
}
const both = (p: Part): Part[] => [{ ...p, name: p.name + ' right' }, mirror({ ...p, name: p.name + ' left' })];
const mirror = (p: Part): Part => ({ ...p, joint: [-p.joint[0], p.joint[1], p.joint[2]], from: [-p.from[0] - p.size[0], p.from[1], p.from[2]], ...p.parts ? { parts: p.parts.map(mirror) } : {} });

export const ZOMBIE: Part[] = [
  { name: 'Body', size: [10, 11, 5], skin: [32, 0], joint: [0, 10, 0], from: [-5, 0, -2.5], parts: [
    { name: 'Head', size: [8, 8, 8], skin: [0, 0], joint: [0, 11, 0], from: [-4, 0, -3.5] }, ...both({ name: 'Arm', size: [3, 11, 3], skin: [0, 16], joint: [6.5, 9.5, 0], from: [-1.5, -10, -1.5] })] },
  ...both({ name: 'Leg', size: [4, 10, 4], skin: [16, 16], joint: [2.5, 10, 0], from: [-2, -10, -2] }),
];
export const DRAGON: Part[] = [{ name: 'Body', size: [12, 10, 22], skin: [0, 0], joint: [0, 0, 0], from: [-6, -5, -11], parts: [
  { name: 'Neck', size: [6, 6, 8], skin: [70, 0], joint: [0, 2, 10], from: [-3, -3, 0], parts: [{ name: 'Neck 2', size: [6, 6, 8], skin: [70, 0], joint: [0, 0, 7.5], from: [-3, -3, 0], parts: [
    { name: 'Head', size: [8, 7, 10], skin: [70, 16], joint: [0, 0, 7.5], from: [-4, -3, 0], parts: [{ name: 'Jaw', size: [7, 2, 9], skin: [70, 34], joint: [0, -3, 1], from: [-3.5, -2, 0] }, ...both({ name: 'Horn', size: [2, 2, 7], skin: [104, 34], joint: [2.5, 4, 1], from: [-1, -1, -7] })] }] }] },
  { name: 'Tail', size: [7, 7, 9], skin: [0, 34], joint: [0, 1, -10], from: [-3.5, -3.5, -9], parts: [{ name: 'Tail 2', size: [5, 5, 9], skin: [34, 34], joint: [0, 0, -8.5], from: [-2.5, -2.5, -9], parts: [{ name: 'Tail 3', size: [3, 3, 10], skin: [0, 52], joint: [0, 0, -8.5], from: [-1.5, -1.5, -10], parts: [{ name: 'Fin', size: [9, 1, 7], skin: [28, 52], joint: [0, 0, -9], from: [-4.5, -0.5, -7] }] }] }] },
  ...both({ name: 'Wing', size: [18, 2, 15], skin: [0, 66], joint: [6, 4, 7], from: [0, -1, -15], parts: [{ name: 'Wing tip', size: [18, 1, 13], skin: [0, 84], joint: [18, 0, 0], from: [0, -0.5, -13] }] }),
  ...both({ name: 'Leg', size: [4, 7, 5], skin: [62, 52], joint: [4.5, -4, 6], from: [-2, -7, -2.5] }), ...both({ name: 'Hind leg', size: [4, 7, 5], skin: [62, 52], joint: [4.5, -4, -7], from: [-2, -7, -2.5] })] }];

// --- boxes as a model file -------------------------------------------------------------------------------------------

/** The six sides: name, direction, which way the picture runs to the right and up, and where it is in the unfolded skin. */
const SIDES: [string, number[], number[], number[], (w: number, h: number, d: number) => [number, number, number, number]][] = [
  ['front', [0, 0, 1], [-1, 0, 0], [0, 1, 0], (w, h, d) => [d, d, w, h]], ['back', [0, 0, -1], [1, 0, 0], [0, 1, 0], (w, h, d) => [d + w + d, d, w, h]], ['right', [1, 0, 0], [0, 0, 1], [0, 1, 0], (_, h, d) => [0, d, d, h]],
  ['left', [-1, 0, 0], [0, 0, -1], [0, 1, 0], (w, h, d) => [d + w, d, d, h]], ['top', [0, 1, 0], [-1, 0, 0], [0, 0, -1], (w, _, d) => [d, 0, w, d]], ['bottom', [0, -1, 0], [-1, 0, 0], [0, 0, 1], (w, _, d) => [d + w, 0, w, d]],
];
/** Corners stay this far inside their part of the skin, in pixels. Otherwise the neighbouring colour shows as a thin line. */
const EDGE = 0.03;
export function glb(parts: Part[], skin: { width: number; height: number }): Uint8Array {
  const bytes: Uint8Array[] = []; let at = 0; const nodes: object[] = [], meshes: object[] = [], views: object[] = [], accessors: object[] = [];
  const store = (a: Float32Array | Uint16Array, type: string, more: object = {}) => { views.push({ buffer: 0, byteOffset: at, byteLength: a.byteLength }); accessors.push({ bufferView: views.length - 1, componentType: a instanceof Float32Array ? 5126 : 5123, count: a.length / { SCALAR: 1, VEC2: 2, VEC3: 3 }[type]!, type, ...more }); const b = new Uint8Array(a.byteLength + 3 & ~3); b.set(new Uint8Array(a.buffer)); bytes.push(b); at += b.length; return accessors.length - 1; };
  const add = (p: Part): number => {
    const pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], mid = p.from.map((f, i) => f + p.size[i] / 2);
    for (const [, n, right, up, place] of SIDES) {
      const [x, y, w, h] = place(...p.size), first = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { [0, 1, 2].forEach(i => { const v = (mid[i] + (n[i] + right[i] * a + up[i] * b) * p.size[i] / 2) / 16; pos.push(i ? v : -v); normal.push(i ? n[i] : -n[i]); }); uv.push((p.skin[0] + x + (a + 1) / 2 * w - a * EDGE) / skin.width, (p.skin[1] + y + (1 - b) / 2 * h + b * EDGE) / skin.height); }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const xs = [0, 1, 2].map(i => pos.filter((_, j) => j % 3 === i)), mesh = meshes.push({ name: p.name, primitives: [{ attributes: { POSITION: store(new Float32Array(pos), 'VEC3', { min: xs.map(l => Math.min(...l)), max: xs.map(l => Math.max(...l)) }), NORMAL: store(new Float32Array(normal), 'VEC3'), TEXCOORD_0: store(new Float32Array(uv), 'VEC2') }, indices: store(new Uint16Array(index), 'SCALAR') }] }) - 1;
    const node: { name: string; mesh: number; translation: number[]; children?: number[] } = { name: p.name, mesh, translation: p.joint.map((v, i) => (i ? v : -v) / 16) }, me = nodes.push(node) - 1; if (p.parts?.length) node.children = p.parts.map(add); return me;
  };
  const roots = parts.map(add), json = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'slopworks-engine/tools/models.ts' }, scene: 0, scenes: [{ nodes: roots }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: at }] })), text = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4, 'latin1'); return new Uint8Array(Buffer.concat([head, text, mid, ...bytes]));
}

// --- skins -----------------------------------------------------------------------------------------------------------------

type Brush = (side: string, x: number, y: number, w: number, h: number) => Pixel | null;
function find(parts: Part[], name: string): Part { for (const p of parts) { if (p.name === name || p.name === name + ' right') return p; const f = p.parts && find(p.parts, name); if (f) return f; } return undefined as unknown as Part; }
/** Paints one box: the brush is asked for every pixel of every side, counted from its upper left corner as seen from outside. */
function paint(p: Picture, parts: Part[], name: string, brush: Brush) { const b = find(parts, name); for (const [side, , , , place] of SIDES) { const [x0, y0, w, h] = place(...b.size); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = brush(side, x, y, w, h); if (c) p.set(b.skin[0] + x0 + x, b.skin[1] + y0 + y, c); } } }

interface Look { skin: Ramp; hair: Ramp; shirt: Ramp; trousers: Ramp; eye: string; /** Where the shirt is torn, from 0 to 1. */ torn: number }
function zombie(name: string, l: Look): Picture {
  const p = new Picture(64, 32), r = dice(name), stain = hex('#5a1f1c'), some = (c: Ramp, up = 0) => pick(c, r() * 0.75 + up);
  paint(p, ZOMBIE, 'Head', (s, x, y) => {
    if (s === 'top' || s !== 'front' && s !== 'bottom' && y < (s === 'back' ? 5 : 3 + (x + y) % 2) || s === 'front' && y < 1 + (x * 3 % 4 === 0 ? 1 : 0)) return some(l.hair); if (s !== 'front') return some(l.skin, s === 'bottom' ? -0.2 : 0);
    if (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) return shade(l.skin[0], 0.62); if (y === 4) { if (x === 1 || x === 6) return hex(l.eye); if (x === 2 || x === 5) return shade(l.skin[0], 0.35); } if (y === 5 && (x === 3 || x === 4)) return shade(l.skin[0], 0.8);
    if (y === 6 && x > 0 && x < 7) return x % 2 ? hex('#26110f') : hex('#d9d2b4'); if (y === 7 && x > 1 && x < 6) return hex('#26110f'); return some(l.skin, y < 4 ? 0.2 : 0);
  });
  const holes = Array.from({ length: 5 }, () => [r() * 10, r() * 11, 1 + r() * 1.6]);
  paint(p, ZOMBIE, 'Body', (s, x, y, w, h) => { if (s === 'top') return some(l.shirt, 0.2); if (s === 'bottom') return some(l.trousers); const hole = holes.slice(0, Math.round(l.torn * 5)).some(([a, b, c]) => Math.hypot(x - a, y - b) < c); if (hole) return s === 'front' ? r() < 0.35 ? stain : some(l.skin) : some(l.skin); if (y > h - 2 - (x * 5 % 3 === 0 ? 1 : 0)) return some(l.trousers); return s === 'front' && (x === w / 2 - 1 || x === w / 2) && y < 3 ? some(l.skin) : some(l.shirt, y < 2 ? 0.2 : 0); });
  paint(p, ZOMBIE, 'Arm', (s, x, y) => s === 'top' ? some(l.shirt, 0.2) : s !== 'bottom' && y < 4 + (x % 2) ? some(l.shirt) : s !== 'bottom' && y > 8 && r() < 0.3 ? stain : some(l.skin));
  paint(p, ZOMBIE, 'Leg', (s, x, y) => s === 'top' ? some(l.trousers) : s === 'bottom' || y > 7 ? some(ramp('#1d1a1c', '#2b272a', '#3a3538')) : s === 'front' && y === 5 && x > 0 && x < 3 ? some(l.skin) : some(l.trousers, y < 2 ? 0.15 : 0));
  return p;
}
function dragon(): Picture {
  const p = new Picture(128, 128), r = dice('dragon'), back = ramp('#3a0f22', '#521430', '#6e1c3c', '#8c2946'), belly = ramp('#8d5a3a', '#a96f45', '#c48955', '#daa56c'), skin = ramp('#5c1a24', '#7a2628', '#9b3a2c', '#b95432'), bone = ramp('#c8b88e', '#dccfa8', '#efe6c8');
  const scale = (x: number, y: number) => pick(back, ((x + (y >> 1) % 2 * 1.5) % 3 < 1 ? 0.05 : 0.45) + (y % 2 ? 0.1 : 0.25) * r() + r() * 0.2), under = (y: number) => y % 3 === 2 ? belly[0] : pick(belly, 0.35 + r() * 0.6);
  for (const n of ['Body', 'Neck', 'Tail', 'Tail 2', 'Tail 3']) paint(p, DRAGON, n, (s, x, y, w, h) => s === 'bottom' ? under(y) : s === 'top' && Math.abs(x - (w - 1) / 2) < 1 ? pick(bone, y % 3 / 3) : s !== 'top' && s !== 'front' && s !== 'back' && y > h * 0.72 ? under(x) : scale(x, y));
  paint(p, DRAGON, 'Head', (s, x, y, w, h) => {
    if (s === 'bottom') return hex('#3b0d12'); if (s === 'front') return y === h - 1 ? x % 2 ? bone[2] : hex('#2a0a10') : (x === 2 || x === w - 3) && y === 3 ? hex('#1a0508') : scale(x, y);
    if (s === 'right' || s === 'left') { const f = s === 'right' ? w - 1 - x : x; /* from the nose */ if (y === h - 1) return f % 2 ? bone[2] : scale(x, y); if (y === 2 && (f === 6 || f === 7)) return hex(f === 6 ? '#fff3a0' : '#ff9d1e'); if (y === 1 && f > 4 && f < 9) return hex('#1d060d'); } return scale(x, y);
  });
  paint(p, DRAGON, 'Jaw', (s, x, y) => s === 'top' ? hex('#7a1f28') : s === 'bottom' ? under(y) : y === 0 && x % 2 ? bone[2] : scale(x, y)); paint(p, DRAGON, 'Horn', (_, x, y) => pick(bone, r() * 0.7 + (x + y) % 3 * 0.15)); paint(p, DRAGON, 'Fin', (_, x, y) => pick(skin, (x + y) % 3 * 0.25 + r() * 0.3));
  for (const n of ['Wing', 'Wing tip']) paint(p, DRAGON, n, (s, x, y, w, h) => s === 'top' || s === 'bottom' ? y > h - 3 && s === 'bottom' || y < 2 && s === 'top' ? scale(x, y) : x % 6 === 0 ? back[1] : mix(pick(skin, r() * 0.5 + (x % 6) * 0.09), hex('#e07a3c'), s === 'bottom' ? 0.12 : 0) : scale(x, y));
  paint(p, DRAGON, 'Leg', (s, x, y, _, h) => s === 'bottom' || y > h - 2 ? x % 2 ? bone[1] : back[0] : scale(x, y)); return p;
}
const cloth = (a: string, b: string, c: string) => ramp(a, b, c);
export const skins = (): Record<string, Picture> => ({
  Zombie: zombie('zombie', { skin: ramp('#5f7a4e', '#6f8c5a', '#7f9d67', '#92b077'), hair: cloth('#2b2620', '#3a332a', '#494034'), shirt: cloth('#3d5568', '#4a667c', '#5a7990'), trousers: cloth('#3a3142', '#473c50', '#55485f'), eye: '#ffe35a', torn: 0.6 }),
  Runner: zombie('runner', { skin: ramp('#a39a86', '#b5ab95', '#c7bda6', '#d8cfba'), hair: cloth('#5b1f1b', '#742822', '#8d332a'), shirt: cloth('#7e2a24', '#97352c', '#b04438'), trousers: cloth('#2a2d35', '#363a44', '#434854'), eye: '#ff4030', torn: 0.4 }),
  Brute: zombie('brute', { skin: ramp('#544a63', '#655a76', '#766989', '#887b9c'), hair: cloth('#1d1b22', '#2a2730', '#38343f'), shirt: cloth('#4f565f', '#646c76', '#7b848f'), trousers: cloth('#2b2320', '#3a302b', '#493d36'), eye: '#7cf4ff', torn: 0.2 }),
  Dragon: dragon(),
});
export const models = (): Record<string, Uint8Array> => ({ Zombie: glb(ZOMBIE, { width: 64, height: 32 }), Dragon: glb(DRAGON, { width: 128, height: 128 }) });
