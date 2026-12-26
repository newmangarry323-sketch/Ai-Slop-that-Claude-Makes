// Draws the pictures of all blocks of Slopcraft Z. Nothing is copied from anywhere: every pixel comes out of
// the few lines below. Change a colour or a number, run `node tools/build.mjs textures`, and look at the result.
import { Picture, type Pixel } from './png';

// --- a small paint box -------------------------------------------------------------------------------------------

export const hex = (c: string): Pixel => { const n = parseInt(c.slice(1), 16); return c.length > 7 ? [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255] : [n >> 16, n >> 8 & 255, n & 255, 255]; };
/** Colours from dark to light. */
export type Ramp = Pixel[];
export const ramp = (...c: string[]): Ramp => c.map(hex);
/** Picks from a ramp: 0 is the darkest, 1 the lightest. */
export const pick = (r: Ramp, t: number): Pixel => r[Math.max(0, Math.min(r.length - 1, Math.floor(t * r.length)))];
export const mix = (a: Pixel, b: Pixel, t: number): Pixel => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Pixel;
export const shade = (p: Pixel, k: number): Pixel => [...p.slice(0, 3).map(v => Math.max(0, Math.min(255, Math.round(v * k)))), p[3]] as Pixel;

/** Random numbers that are the same every time. */
export function dice(seed: string) { let s = 2166136261; for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619); return () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** Soft spots of `cell` pixels that fit together at the edges. Values from 0 to 1. */
export function spots(seed: string, cell: number, wide = cell) {
  const r = dice(seed), nx = 16 / wide, ny = 16 / cell, v = Array.from({ length: nx * ny }, r), at = (x: number, y: number) => v[(y % ny + ny) % ny * nx + (x % nx + nx) % nx];
  return (x: number, y: number) => { const fx = x / wide, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy; return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty; };
}
const tile = () => new Picture(16, 16);
/** The base of most blocks: a ramp, mixed from coarse and fine spots. */
function rough(name: string, r: Ramp, fine = 0.6, wide = 4) { const a = spots(name, 1), b = spots(name + '+', 4, wide); return tile().paint((x, y) => pick(r, a(x, y) * fine + b(x, y) * (1 - fine))); }
/** Puts lumps with light from the top left into a picture: ore, pebbles, crystals. */
function lumps(p: Picture, places: [number, number, string][], r: Ramp) { for (const [x0, y0, form] of places) form.split('/').forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') p.set((x0 + x) % 16, (y0 + y) % 16, r[+c]); })); return p; }

// --- colours -------------------------------------------------------------------------------------------------------

const DIRT = ramp('#5c3f28', '#6d4c31', '#7d593b', '#8c6646', '#9a7352'), GRASS = ramp('#4a8a34', '#569a3b', '#63aa43', '#72b94c', '#86c95a'), STONE = ramp('#5f6470', '#6b707c', '#777c88', '#838894', '#9095a0');
const SAND = ramp('#cdb478', '#d8c087', '#e1ca92', '#e9d49e', '#f0ddab'), SNOW = ramp('#cfdfee', '#dde9f4', '#e8f1f9', '#f3f8fc', '#ffffff'), BARK = ramp('#3f2c1c', '#4d3723', '#5c432b', '#6b5034', '#7a5d3e'), WOOD = ramp('#9a7143', '#a87e4d', '#b58a57', '#c19762', '#cca36d');
const LEAF = ramp('#2f6d2a', '#3b7e31', '#488f39', '#57a043', '#6cb350'), PINE = ramp('#1f4b41', '#27594b', '#316856', '#3d7862', '#4c8a70'), ASH = ramp('#2c2629', '#373034', '#433a3d', '#504547', '#5e5152'), BASALT = ramp('#1d1b22', '#26232b', '#302c35', '#3a3640', '#46414c');
const CACTUS = ramp('#2c6b3a', '#387c43', '#468e4c', '#579f57', '#74b567'), IRON = ramp('#8e99a5', '#a3aeb9', '#b7c1cb', '#cad3db', '#dfe6ec'), LAVA = ramp('#a3200a', '#cf3d0c', '#ec6413', '#fb9427', '#ffc953'), WATER = ramp('#2a62b8', '#3069c0', '#3671c8', '#3d7ad0', '#4986d9');

const COAL = ramp('#15161b', '#25272f', '#3a3d47', '#565a66'), RUST = ramp('#7a4327', '#a3603a', '#cb8558', '#ecb48c'), GOLD = ramp('#8d5c10', '#c98d1b', '#f2c33b', '#fff0a0'), CRYSTAL = ramp('#17697a', '#26a5ad', '#5fdcd4', '#d6fff5');
const CLUSTERS: [number, number, string][] = [[2, 2, '.12/123/012/.00'], [9, 1, '12./231/010'], [6, 7, '.23./1232/0121/.000'], [12, 9, '12/21/00'], [1, 11, '122/011/.00'], [9, 13, '23/10']];
const SHARDS: [number, number, string][] = [[2, 1, '..3/.32/.21/121/010'], [9, 2, '3../23./121/.10'], [6, 8, '.3../.23./1221/.110'], [12, 9, '.3/32/21/10'], [1, 11, '.3/22/10']];

// --- blocks -----------------------------------------------------------------------------------------------------------

/** Grass or snow that hangs over the edge of the earth below. */
function edge(name: string, top: Ramp) { const p = rough('dirt', DIRT), r = dice(name), deep = Array.from({ length: 16 }, () => 2 + Math.floor(r() * 3)), c = spots(name, 1); return p.paint((x, y, was) => y < deep[x] ? pick(top, c(x, y) * 0.8 + (y ? 0 : 0.2)) : y === deep[x] ? shade(was, 0.78) : null); }
function boards(name: string, r: Ramp) { const a = spots(name, 1, 8), g = dice(name), seam = Array.from({ length: 4 }, () => Math.floor(g() * 16)); return tile().paint((x, y) => { const row = y >> 2; if (y % 4 === 3) return shade(r[0], 0.72); if (x === seam[row]) return shade(r[0], 0.8); const nail = y % 4 === 1 && (x === (seam[row] + 2) % 16 || x === (seam[row] + 14) % 16); return nail ? shade(r[0], 0.62) : pick(r, a(x, y + row * 5) * 0.7 + (y % 4 === 0 ? 0.3 : 0.1)); }); }
/** Stones in rows, each with a light upper and a dark lower edge. */
function bricks(name: string, r: Ramp, gap: Pixel, h = 8, w = 8) { const a = spots(name, 1), g = dice(name), tone = Array.from({ length: 64 }, () => g() * 0.35); return tile().paint((x, y) => { const row = Math.floor(y / h), sx = (x + row * w / 2) % 16, col = Math.floor(sx / w), u = sx % w, v = y % h; return u === w - 1 || v === h - 1 ? gap : pick(r, 0.2 + tone[row * 8 + col] + a(x, y) * 0.3 + (v === 0 || u === 0 ? 0.22 : v === h - 2 ? -0.2 : 0)); }); }
function leaves(name: string, r: Ramp) { const a = spots(name, 1), b = spots(name + 'b', 4), hole = spots(name + 'h', 2); return tile().paint((x, y) => { const t = a(x, y) * 0.5 + b(x, y) * 0.5; return hole(x, y) * 0.55 + a(y, x) * 0.45 < 0.27 ? [0, 0, 0, 0] : pick(r, (t - 0.18) * 1.5); }); }
/** A picture from letters. Everything that isn't in the list stays see-through. */
export function sprite(art: string, colours: Record<string, string | Pixel>): Picture { const rows = art.trim().split('\n').map(r => r.trim()), p = new Picture(Math.max(...rows.map(r => r.length)), rows.length); rows.forEach((r, y) => [...r].forEach((c, x) => { const k = colours[c]; if (k) p.set(x, y, typeof k === 'string' ? hex(k) : k); })); return p; }

export const BLOCKS: Record<string, () => Picture> = {
  GrassTop: () => rough('grass', GRASS, 0.7), GrassSide: () => edge('grass', GRASS), Dirt: () => lumps(rough('dirt', DIRT), [[3, 10, '34/12'], [11, 5, '43/21'], [7, 1, '3/1']], DIRT),
  SnowTop: () => rough('snow', SNOW, 0.35), SnowSide: () => edge('snow', SNOW),
  Stone: () => { const p = rough('stone', STONE, 0.4, 8), r = dice('cracks'); for (let i = 0; i < 5; i++) { let x = Math.floor(r() * 16), y = Math.floor(r() * 16); for (let n = 0; n < 4 + r() * 4; n++) { p.set((x + 16) % 16, (y + 16) % 16, STONE[0]); p.set((x + 16) % 16, (y + 17) % 16, STONE[4]); x++; if (r() < 0.35) y += r() < 0.5 ? 1 : -1; } } return p; },
  Bedrock: () => rough('bedrock', ramp('#17171c', '#26262d', '#393a43', '#50525d', '#6b6e7a'), 0.45),
  Sand: () => { const a = spots('sand', 1), b = spots('sandy', 4, 8); return tile().paint((x, y) => pick(SAND, a(x, y) * 0.45 + b(x, y) * 0.3 + (Math.sin((y + b(x, y) * 5) * Math.PI / 4) + 1) * 0.14)); },
  SandstoneTop: () => rough('sandstone', SAND.slice(0, 4), 0.4), Sandstone: () => { const a = spots('sandstone', 1, 4), band = [0.5, 0.8, 0.7, 0.55, 0.2, 0.6, 0.85, 0.75, 0.6, 0.1, 0.45, 0.7, 0.9, 0.65, 0.5, 0.05]; return tile().paint((x, y) => shade(pick(SAND, band[y] * 0.75 + a(x, y) * 0.25), 0.94)); },
  Log: () => { const a = spots('log', 8, 1), b = spots('bark', 1); return tile().paint((x, y) => pick(BARK, a(x, y) * 0.75 + b(x, y) * 0.25)); },
  LogTop: () => { const a = spots('rings', 1); return tile().paint((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? pick(BARK, a(x, y)) : pick(WOOD, (Math.floor(d) % 2 ? 0.25 : 0.7) + a(x, y) * 0.28); }); },
  Leaves: () => leaves('leaves', LEAF), PineLeaves: () => leaves('pine', PINE), Planks: () => boards('planks', WOOD),
  Cactus: () => { const a = spots('cactus', 1); return tile().paint((x, y) => { const rib = x % 4; return rib === 3 && y % 4 === 1 ? hex('#e8edbf') : pick(CACTUS, [0.15, 0.75, 0.55, 0.3][rib] + a(x, y) * 0.22); }); },
  CactusTop: () => { const a = spots('cactustop', 1); return tile().paint((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return pick(CACTUS, d > 7 ? 0.1 : (x + y) % 5 === 0 ? 0.85 : 0.5 + a(x, y) * 0.3); }); },
  Ice: () => { const a = spots('ice', 4, 8), p = tile().paint((x, y) => [...mix(hex('#8fc3ef'), hex('#c5e6fb'), a(x, y)).slice(0, 3), 205] as Pixel); for (const [x, y, n] of [[2, 3, 5], [9, 8, 6], [4, 12, 3]]) for (let i = 0; i < n; i++) p.set(x + i, y + (i >> 1), [240, 250, 255, 225]); return p; },
  Ash: () => lumps(rough('ash', ASH, 0.7), [[4, 6, '1'], [12, 11, '1'], [9, 2, '0']], ramp('#a8380f', '#e0691c')), Basalt: () => { const a = spots('basalt', 8, 2), b = spots('basalt2', 1); return tile().paint((x, y) => pick(BASALT, a(x, y) * 0.7 + b(x, y) * 0.3)); },
  Water: () => { const a = spots('water', 2, 4), b = spots('water2', 4, 8); return tile().paint((x, y) => [...pick(WATER, a(x, y) * 0.5 + b(x, y) * 0.5).slice(0, 3), 170] as Pixel); },
  Lava: () => { const a = spots('lava', 4), b = spots('lava2', 2, 4); return tile().paint((x, y) => pick(LAVA, a(x, y) * 0.65 + b(x, y) * 0.4)); },
  CoalOre: () => lumps(BLOCKS.Stone(), CLUSTERS, COAL), IronOre: () => lumps(BLOCKS.Stone(), CLUSTERS, RUST), GoldOre: () => lumps(BLOCKS.Stone(), CLUSTERS, GOLD), CrystalOre: () => lumps(BLOCKS.Stone(), SHARDS, CRYSTAL),
  Glass: () => tile().paint((x, y) => x === 0 || y === 0 || x === 15 || y === 15 ? hex('#d5eef5') : x === 1 || y === 1 ? hex('#a9ccd6') : x + y === 9 || x + y === 10 && x < 7 || x + y === 22 ? hex('#f4fdff') : null),
  StoneBricks: () => bricks('stonebricks', STONE, hex('#4b4f59')), Steel: () => { const a = spots('steel', 1, 8); return tile().paint((x, y) => { const u = x % 8, v = y % 8; return u === 7 || v === 7 ? hex('#5d6772') : u === 0 || v === 0 ? IRON[4] : (u === 2 || u === 5) && (v === 2 || v === 5) ? hex('#6c7681') : pick(IRON, 0.25 + a(x, y) * 0.35); }); },
  Crate: () => { const w = boards('crate', WOOD), dark = hex('#4c3318'); return w.paint((x, y, was) => { const d = Math.min(x, y, 15 - x, 15 - y); return d === 0 ? shade(WOOD[1], 0.62) : d === 1 ? WOOD[3] : d === 2 ? dark : Math.abs(x - y) < 1 || Math.abs(x + y - 15) < 1 ? WOOD[2] : shade(was, 0.86); }).paint((x, y) => (x < 3 || x > 12) && (y < 3 || y > 12) ? (x === 1 || x === 14) && (y === 1 || y === 14) ? hex('#f1d27a') : hex('#c08a2b') : null); },
  Charge: () => { const a = spots('charge', 1); return tile().paint((x, y) => { const edge = y < 2 || y > 13; if (edge) return pick(ramp('#2a2b31', '#383a42', '#484a54'), a(x, y)); if (y === 2 || y === 13) return hex('#1b1c20'); return shade((x + y) % 8 < 4 ? hex('#efb52a') : hex('#26272c'), 0.9 + a(x, y) * 0.16); }).draw(sprite('.rrrr.\nrrwwrr\nrwrrwr\nrrrwrr\n.rrrr.', { r: '#c2281c', w: '#ffffff' }), 5, 5); },
  ChargeTop: () => { const a = spots('chargetop', 1); return tile().paint((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 1.6 ? hex('#f4e6b0') : d < 3.2 ? hex('#c2281c') : pick(ramp('#2a2b31', '#383a42', '#484a54'), a(x, y)); }); },
  Lamp: () => tile().paint((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? hex('#8a5a14') : d > 6 ? hex('#e0a52e') : x % 5 === 0 && y % 5 === 0 ? hex('#ffffff') : mix(hex('#fffbe0'), hex('#ffd36b'), Math.max(0, d / 7)); }),
  Torch: () => sprite(`${'................\n'.repeat(6)}.......yo.......\n.......ro.......\n.......kk.......\n${'.......ab.......\n'.repeat(7)}`, { y: '#fff3b0', o: '#ffb930', r: '#ff7a1a', k: '#38261a', a: '#8a623a', b: '#6b4a2a' }),
  TallGrass: () => { const p = tile(), r = dice('tallgrass'); for (let i = 0; i < 9; i++) { let x = 1 + i * 1.6 + r(); const h = 6 + r() * 8, lean = (r() - 0.5) * 0.5; for (let y = 0; y < h; y++, x += lean * y / h) p.set(Math.round(x), 15 - y, pick(GRASS, 0.1 + y / h * 0.75 + r() * 0.2)); } return p; },
  RedFlower: () => sprite(`${'................\n'.repeat(4)}......rrr.......\n.....rrsrr......\n.....rsysr......\n.....rrsrr......\n......rrr.......\n.......g........\n.......g..g.....\n....g..g.gg.....\n....gg.ggg......\n.....gggg.......\n......gg........\n.......g........`, { r: '#d8323c', s: '#f2686a', y: '#ffd65c', g: '#3e8a36' }),
  BlueFlower: () => sprite(`${'................\n'.repeat(3)}.......b........\n......bcb.......\n.....bcycb......\n......bcb.b.....\n.......b.bcb....\n.......g..b.....\n.......g.gg.....\n...g...ggg......\n...gg..gg.......\n....gg.g........\n.....ggg........\n......gg........\n.......g........`, { b: '#4a6fe0', c: '#8fb0ff', y: '#fff2a6', g: '#3e8a36' }),
  DeadBush: () => sprite(`${'................\n'.repeat(4)}...b.....b......\n....b...b...b...\n.b..b...b..b....\n..b..b.b..bb....\n...b.b.b.b......\n....bbabb..b....\n......ab..b.....\n..bb..aa.b......\n....b.ab........\n.....baa........\n......aa........\n......ab........`, { a: '#6b4a2a', b: '#8a6238' }),
  GlowCap: () => sprite(`${'................\n'.repeat(6)}......cccc......\n.....cwccwc.....\n....ccccccccc...\n....dcwcccwcd...\n.....dddddd.....\n.......ss.......\n.......st.......\n.......ss.......\n.......ts.......\n......sssst.....`, { c: '#4fe0c0', w: '#d8fff4', d: '#1f8f86', s: '#e3dcc4', t: '#b7ae92' }),
};
/** Squares of one metre and of half a metre, to see how large things are. For the first-person template. */
export const grid = () => new Picture(64, 64).paint((x, y) => { const edge = Math.min(x, y, 63 - x, 63 - y), half = Math.min(Math.abs(x - 31.5), Math.abs(y - 31.5)), v = edge < 1 ? 188 : half < 1 ? 214 : x < 32 === y < 32 ? 236 : 226; return [v, v, v, 255]; });
/** Cracks that grow while a block is being broken, from 0 to 7. */
export const cracks = (): Picture[] => { const r = dice('cracked'), lines = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2 + r() * 0.6; let x = 7.5 + (r() - 0.5) * 2, y = 7.5 + (r() - 0.5) * 2; return Array.from({ length: 11 }, () => { x += Math.cos(a) * 0.85 + (r() - 0.5) * 1.1; y += Math.sin(a) * 0.85 + (r() - 0.5) * 1.1; return [Math.round(x), Math.round(y)]; }); }); return Array.from({ length: 8 }, (_, n) => { const p = tile(); lines.forEach((l, i) => l.slice(0, Math.max(0, Math.round((n + 1) * 1.4 - i * 0.35))).forEach(([x, y]) => p.set(x, y, [12, 10, 14, 190]))); return p; }); };

// --- fire and smoke --------------------------------------------------------------------------------------------------

/** Round, but made of pixels: a puff of smoke or a flame, and the fire at the barrel of a gun. */
export const effects = (): Record<string, Picture> => ({
  Blob: new Picture(8, 8).paint((x, y) => Math.hypot(x - 3.5, y - 3.5) < 4 ? [255, 255, 255, 255] : null),
  Flash: new Picture(16, 16).paint((x, y) => { const a = Math.abs(x - 7.5), b = Math.abs(y - 7.5), d = Math.hypot(a, b), ray = Math.min(a, b) < 1 ? 7.6 : Math.abs(a - b) < 1.5 ? 7 : 4.6; return d > ray ? null : d < 2.6 ? hex('#ffffff') : d < 4.4 ? hex('#ffeeb0') : hex('#ffc24a'); }),
});
