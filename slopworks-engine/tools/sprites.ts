// Draws the pictures of everything that can be held in Slopcraft Z, and those of its menus.
// Tools are shapes on a stick that leans to the right; guns and small things are drawn with letters.
import { Picture, type Pixel } from './png';
import { dice, hex, pick, type Ramp, ramp, shade, sprite } from './textures';

const HANDLE = ramp('#4a3018', '#6d4a28', '#8d6539', '#a87f4e');
const METALS: Record<string, Ramp> = { Wooden: ramp('#5a3d1d', '#83602f', '#a98148', '#caa468'), Stone: ramp('#43464f', '#686c77', '#8c919c', '#b3b8c2'), Iron: ramp('#4f5a66', '#8895a2', '#bcc8d2', '#f2f7fa'), Crystal: ramp('#125563', '#24a0a8', '#5bdcd2', '#dcfff6') };

/** Fills a shape. Its edge is dark, and the side that faces the light in the top left is bright. */
function shape(p: Picture, inside: (u: number, v: number) => boolean, r: Ramp, outline = true) {
  const at = (x: number, y: number) => { const a = x + 0.5 - 1.6, b = 14.4 - (y + 0.5); return inside((a + b) / Math.SQRT2, (a - b) / Math.SQRT2); };
  return p.paint((x, y) => { if (!at(x, y)) return null; const lit = !at(x - 1, y) || !at(x, y - 1), dark = !at(x + 1, y) || !at(x, y + 1); return outline ? dark ? r[0] : lit ? r[3] : (x + y) % 3 ? r[2] : r[1] : dark ? r[0] : lit ? r[2] : r[1]; });
}
/** `u` runs along the stick from the hand (0) to the tip (about 17), `v` across it. */
const TOOLS: Record<string, (p: Picture, r: Ramp) => Picture> = {
  pickaxe: (p, r) => shape(shape(p, (u, v) => Math.abs(v) < 0.95 && u > 0 && u < 13, HANDLE, false), (u, v) => Math.abs(v) < 7.4 && Math.abs(u - (14.2 - v * v * 0.095)) < 1.75 - Math.abs(v) * 0.1, r),
  axe: (p, r) => shape(shape(p, (u, v) => Math.abs(v) < 0.95 && u > 0 && u < 15.5, HANDLE, false), (u, v) => v > -1.6 && v < 5.2 - (u - 12) ** 2 * 0.05 && Math.abs(u - 12) < 1.7 + Math.max(0, v) * 0.5, r),
  shovel: (p, r) => shape(shape(p, (u, v) => Math.abs(v) < 0.95 && u > 0 && u < 12, HANDLE, false), (u, v) => u > 10.6 && u < 17 && Math.abs(v) < 2.9 - Math.max(0, u - 14) ** 2 * 0.42, r),
  machete: (p, r) => shape(shape(shape(p, (u, v) => Math.abs(v) < 0.95 && u > 0 && u < 4.6, HANDLE, false), (u, v) => u > 5.4 && u < 17 && v > -1.7 && v < 1.75 - Math.max(0, u - 12.5) ** 2 * 0.2, r), (u, v) => Math.abs(u - 4.9) < 0.85 && Math.abs(v) < 2.6, ramp('#2f2417', '#5b4527', '#80643a', '#a2834f')),
};

const GUN = { k: '#17181d', d: '#2b2d35', m: '#454854', s: '#6b7080', h: '#9aa1b2', w: '#6d4726', v: '#935f34', o: '#4a2f18', r: '#c4392b', g: '#f0c23c', c: '#54e6dc', C: '#c9fffa', W: '#d9e0e8', G: '#aeb8c4' };
const THINGS: Record<string, [string, Record<string, string>]> = {
  Pistol: ['................\n................\n................\n................\n..kkkkkkkkkkkk..\n.khhhhhhhhhhhhk.\n.ksssssskkssssk.\n.kmmmmmmmmmmmmk.\n.kdkkkkkkkkkkk..\n.kddkmk.k.......\n..kddkk.k.......\n..kdddkk........\n..kddk..........\n.kdddk..........\n.kkkkk..........\n................', GUN],
  Shotgun: ['................\n................\n................\n................\n......kkkkkkkkkk\n....kkhhhhhhhhhk\nkkkkssssssssskkk\nkvvvkmmmkkkkkk..\nkvwwwkkkkvvvvk..\nkwwwwkmk.kwwwwk.\nkwwokkkk.kkkkk..\nkook............\nkkk.............\n................\n................\n................', GUN],
  Rifle: ['................\n................\n...........k....\n....kkkkk..k....\n....ksssk.kkk...\nkkkkkkkkkkkssk..\nkmmmkhhhhhsssskk\nkmmmksssssmmmkhk\nkdmkkmmmmmkkkkkk\nkddk.kmkkmk.....\nkkk..kdkkmmk....\n....kddk.kmmk...\n....kdk...kmmk..\n....kkk...kkkk..\n................\n................', GUN],
  'Long rifle': ['................\n................\n....kkkkkkk.....\n...kcdddddck....\n....kkkkkkk.....\n......kk.k......\n.kkkkkkkkkkkkkkk\nkvvvkssssssssshk\nkvwwwkmmmmkkkkkk\nkwwwwwwwwwwwk...\nkwwkkkokkkkk....\nkok.kok.........\nkk..kkk.........\n................\n................\n................', GUN],
  Beamer: ['................\n................\n................\n.....kkkkkkk....\n....kWWWWWWWk...\nkkkkWGGGGGGGWkk.\nkWWGGkkkkkkkGWWk\nkWGGkcCcCcCckGCk\nkGGkGkkkkkkkGWWk\nkGk.kGGGGGGGkkk.\nkk..kGkkkckk....\n....kGk.kck.....\n....kGk.kk......\n....kkk.........\n................\n................', GUN],
  Bullets: ['................\n................\n................\n...k....k....k..\n..krk..krk..krk.\n..krk..krk..krk.\n..krk..krk..krk.\n..kgk..kgk..kgk.\n..kgk..kgk..kgk.\n..kgk..kgk..kgk.\n..kgk..kgk..kgk.\n..kdk..kdk..kdk.\n..kkk..kkk..kkk.\n................\n................\n................', { k: '#3a2a12', r: '#d58248', g: '#f0c545', d: '#b2801f' }],
  Shells: ['................\n................\n................\n..kkkk....kkkk..\n.krrrrk..krrrrk.\n.krssrk..krssrk.\n.krrrrk..krrrrk.\n.krrrrk..krrrrk.\n.krrrrk..krrrrk.\n.krrrrk..krrrrk.\n.kggggk..kggggk.\n.kgGGgk..kgGGgk.\n.kddddk..kddddk.\n..kkkk....kkkk..\n................\n................', { k: '#3a1411', r: '#c4392b', s: '#ea6e5a', g: '#e4b63c', G: '#ffe48a', d: '#a87a1e' }],
  'Power cell': ['................\n................\n.....kkkkkk.....\n.....kWWWWk.....\n...kkkkkkkkkk...\n...kWWWWWWWGk...\n...kGkkkkkkGk...\n...kGkcCCckGk...\n...kGkcCckkGk...\n...kGkkCCckGk...\n...kGkcCcckGk...\n...kGkkkkkkGk...\n...kGGGGGGGGk...\n...kkkkkkkkkk...\n................\n................', { k: '#1b2a30', W: '#e6edf3', G: '#a9b4c0', c: '#2fb8b6', C: '#c9fffa' }],
  Stick: ['................\n................\n...........kk...\n..........kbak..\n.........kbak...\n.........kak....\n........kbak....\n.......kbak.....\n......kbak......\n.....kbak.......\n.....kak........\n....kbak........\n...kbak.........\n...kak..........\n....k...........\n................', { k: '#4a3018', a: '#7a5530', b: '#a87f4e' }],
  Coal: ['................\n................\n................\n......kkkk......\n....kkbcbbkk....\n...kbcdbbbabk...\n..kbcdcbbaabbk..\n..kbbcbbabbaak..\n..kabbbabccbak..\n..kaababcdcbak..\n...kaabbbcbak...\n....kkaabbakk...\n......kkkkk.....\n................\n................\n................', { k: '#0c0d10', a: '#1d1f26', b: '#30333c', c: '#4b505d', d: '#7c8394' }],
  Iron: ['................\n................\n................\n................\n......kkkkkkkk..\n.....kdddddddck.\n....kdccccccckk.\n...kdccccccckbk.\n..kdddddddckbbk.\n..kcccccccckbk..\n..kbbbbbbbbkk...\n..kbbbbbbbbk....\n...kkkkkkkk.....\n................\n................\n................', { k: '#3a434d', b: '#8a97a4', c: '#bac6d0', d: '#f3f8fb' }],
  Gold: ['................\n................\n................\n................\n......kkkkkkkk..\n.....kdddddddck.\n....kdccccccckk.\n...kdccccccckbk.\n..kdddddddckbbk.\n..kcccccccckbk..\n..kbbbbbbbbkk...\n..kbbbbbbbbk....\n...kkkkkkkk.....\n................\n................\n................', { k: '#6b4308', b: '#cf921d', c: '#f3c63f', d: '#fff2a8' }],
  Crystal: ['................\n........kk......\n.......kdck.....\n......kddcbk....\n......kdccbk....\n..kk..kdccbk....\n.kdck.kdccbk.k..\n.kdcbkkdccbkkdk.\n.kdcbkkdccbkdcbk\n..kdcbkdccbkdcbk\n..kdcbkdccbkcbk.\n...kcbkdccbkcbk.\n...kkbbkccbkbk..\n.....kkkkbbkk...\n........kkk.....\n................', { k: '#0e4550', b: '#1f8f98', c: '#4fd3cb', d: '#d3fff6' }],
  Rag: ['................\n................\n................\n..kkkk..kkkk....\n.kcccckkcccck...\n.kcdccccccdcck..\n.kccccbccccccck.\n..kccbbbccccbck.\n..kcccbccccbbck.\n.kcccccccccccck.\n.kccdccccbcccck.\n.kbcccccbbbccbk.\n..kbbccccbbcbk..\n...kkbbcckkkk...\n.....kkkk.......\n................', { k: '#4d4534', b: '#98896a', c: '#bfb08d', d: '#ded2b2' }],
  Bandage: ['................\n................\n................\n................\n....kkkkkkkkk...\n...kddddddddckk.\n..kdcccccccckbck\n..kdccrrcccckbck\n..kdcrrrrccckkck\n..kdcrrrrccckbck\n..kdccrrcccckbck\n..kdcccccccckbck\n...kcbbbbbbbkkk.\n....kkkkkkkkk...\n................\n................', { k: '#6b6455', b: '#c9c2b0', c: '#ece7da', d: '#ffffff', r: '#d43a34' }],
  'Blast powder': ['................\n................\n................\n.......kk.......\n......kook......\n.....kokkok.....\n......kook......\n.....kddddk.....\n....kdcccccbk...\n...kdccrccccbk..\n...kccrrrcccbk..\n...kccrrcrccbk..\n...kcccrrrcbbk..\n....kbccccbbk...\n.....kkkkkkk....\n................', { k: '#3a2616', o: '#c79b52', b: '#7d5a35', c: '#a67c4d', d: '#cba06b', r: '#ff6a1f' }],
  Grenade: ['................\n................\n......kkkkk.....\n.....kgggggk....\n......kggkkgk...\n.....kkkkkkgk...\n....kdcccbkgk...\n...kdcckccbkk...\n...kccckcccbk...\n...kkkkkkkkkk...\n...kccckcccbk...\n...kccckccbbk...\n....kcckcbbk....\n.....kkkkkk.....\n................\n................', { k: '#16200f', b: '#3b5a26', c: '#547d36', d: '#8db263', g: '#d8b24a' }],
};
const BARE = ramp('#7d5a45', '#a67a5f', '#c99878', '#e2b697');

export function items(): Record<string, Picture> {
  const out: Record<string, Picture> = {};
  for (const [metal, r] of Object.entries(METALS)) for (const [tool, draw] of Object.entries(TOOLS)) out[`${metal} ${tool}`] = draw(new Picture(16, 16), r);
  for (const [name, [art, colours]] of Object.entries(THINGS)) out[name] = sprite(art, colours);
  return out;
}

// --- menus ----------------------------------------------------------------------------------------------------------------

/** A plate with a light upper left and a dark lower right edge. `deep`: the other way round, like a hole. */
function plate(size: number, fill: string, light: string, dark: string, deep = false, line = '#0b0c10') {
  const [l, d] = deep ? [hex(dark), hex(light)] : [hex(light), hex(dark)];
  return new Picture(size, size).paint((x, y) => { const e = size - 1; return x === 0 || y === 0 || x === e || y === e ? hex(line) : x === 1 || y === 1 ? x === e - 1 || y === e - 1 ? hex(fill) : l : x === e - 1 || y === e - 1 ? d : hex(fill); });
}
const HEART = '.kk.kk.\nkrrkrrk\nkrwrrdk\nkrrrrdk\n.krrdk.\n..kdk..\n...k...', HALF = '.kk.kk.\nkrrkbbk\nkrwrbbk\nkrrrbbk\n.krrbk.\n..kbk..\n...k...', NONE = '.kk.kk.\nkbbkbbk\nkbbbbbk\nkbbbbbk\n.kbbbk.\n..kbk..\n...k...', LIFE = { k: '#1a0a0c', r: '#e0303c', w: '#ffb3b0', d: '#a3182a', b: '#3b2226' };

/** `letters`: draws a text with the game's own font. */
export function menus(letters: (text: string) => Picture): Record<string, Picture> {
  const out: Record<string, Picture> = {
    Slot: plate(20, '#2a2d36cc', '#4a4f5ddd', '#15161bdd', true, '#0b0c10aa'), SlotHover: plate(20, '#4b5264dd', '#8791aadd', '#2a2d36dd', true, '#0b0c10cc'), Panel: plate(16, '#1d2029ee', '#3b4152ee', '#121419ee'),
    SlotChosen: new Picture(24, 24).paint((x, y) => { const d = Math.min(x, y, 23 - x, 23 - y); return d === 0 || d === 3 ? hex('#0b0c10') : d === 1 ? hex('#ffffff') : d === 2 ? hex('#c9d2e2') : null; }),
    Button: plate(16, '#3c4354', '#6b7690', '#252a36'), ButtonHover: plate(16, '#4d6a8e', '#8cb6e0', '#2e4159'), ButtonPressed: plate(16, '#2b3040', '#474f63', '#1b1f29', true), Heart: sprite(HEART, LIFE), HeartHalf: sprite(HALF, LIFE), HeartEmpty: sprite(NONE, LIFE),
    Bubble: sprite('..kkk..\n.kcccck\nkcwcccb\nkccccbb\nkcccbbk\n.kbbbk.\n..kkk..', { k: '#12304e', c: '#7cc4f4', w: '#ffffff', b: '#4a8fd0' }), Crosshair: sprite('...kwk...\n...kwk...\n...kwk...\nkkk...kkk\nwww...www\nkkk...kkk\n...kwk...\n...kwk...\n...kwk...', { k: '#00000066', w: '#ffffffe0' }),
    HitMark: sprite('w.....w\n.w...w.\n.......\n.......\n.......\n.w...w.\nw.....w', { w: '#ffffffff' }), Dot: new Picture(1, 1).paint(() => [255, 255, 255, 255]), Arrow: sprite('....w....\n...www...\n..wwwww..\n.wwwwwww.\nwwwwwwwww', { w: '#ffffff' }),
    Outline: new Picture(64, 64).paint((x, y) => Math.min(x, y, 63 - x, 63 - y) < 1 ? [10, 10, 14, 255] : [0, 0, 0, 0]),
    // The edge of the picture turns red when the player is hurt.
    Hurt: new Picture(32, 32).paint((x, y) => { const d = Math.hypot((x - 15.5) / 15.5, (y - 15.5) / 15.5); return [190, 16, 16, Math.round(Math.max(0, Math.min(1, (d - 0.55) * 1.25)) * 235)]; }),
    Shade: new Picture(1, 32).paint((_, y) => [6, 8, 12, Math.round(40 + 170 * (y / 31) ** 1.5)]),
    // An arm is about four times as long as it is wide, so four pixels next to each other have the same colour.
    Hand: (() => { const r = dice('hand'), n = Array.from({ length: 64 }, r); return new Picture(16, 16).paint((x, y) => { const k = n[(x >> 2) * 16 + y]; return y < 5 ? shade(hex('#3f6f9e'), 0.88 + k * 0.16) : pick(BARE, 0.42 + k * 0.26); }); })(),
  };
  // The name of the game, as if it were built from blocks: grass on top, earth below.
  const word = letters('SLOPCRAFT'), z = letters('Z'), k = 4, logo = new Picture((word.width + z.width + 3) * k + 4, word.height * k + 8), r = dice('logo');
  const build = (l: Picture, x0: number, top: Ramp, side: Ramp, edge: Pixel) => { for (let deep = 4; deep >= 0; deep--) l.paint((x, y, p) => { if (p[3]) for (let i = 0; i < k * k; i++) { const px = i % k, py = Math.floor(i / k), first = !(y && l.get(x, y - 1)[3]), v = r(); logo.set(x0 + x * k + px + 2, y * k + py + deep + 1, deep ? edge : first && py < 2 ? pick(top, 0.2 + v * 0.8) : pick(side, (py === 0 || px === 0 ? 0.35 : 0.05) + v * 0.6)); } return null; }); };
  build(word, 0, ramp('#5aa03c', '#72b94c', '#93d565'), ramp('#7b5639', '#8d6646', '#a57c58', '#b88f69'), hex('#1d130c')); build(z, (word.width + 2) * k, ramp('#8ce07a', '#b5f29c', '#d8ffc4'), ramp('#2f7d3c', '#3f9a4b', '#55b85f', '#74d17a'), hex('#0c1f10'));
  out.Logo = logo; return out;
}
