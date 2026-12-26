// The letters of Slopcraft Z: drawn here with dots, saved as a real font file (TrueType) that any program can use.
import { Picture } from './png';

/** Five dots wide or less, seven high, two more rows for what hangs below the line. */
const ART = `
A .###. #...# #...# ##### #...# #...# #...#
B ####. #...# #...# ####. #...# #...# ####.
C .###. #...# #.... #.... #.... #...# .###.
D ####. #...# #...# #...# #...# #...# ####.
E ##### #.... #.... ####. #.... #.... #####
F ##### #.... #.... ####. #.... #.... #....
G .###. #...# #.... #.### #...# #...# .###.
H #...# #...# #...# ##### #...# #...# #...#
I ### .#. .#. .#. .#. .#. ###
J ..### ...#. ...#. ...#. ...#. #..#. .##..
K #...# #..#. #.#.. ##... #.#.. #..#. #...#
L #.... #.... #.... #.... #.... #.... #####
M #...# ##.## #.#.# #.#.# #...# #...# #...#
N #...# ##..# #.#.# #..## #...# #...# #...#
O .###. #...# #...# #...# #...# #...# .###.
P ####. #...# #...# ####. #.... #.... #....
Q .###. #...# #...# #...# #.#.# #..#. .##.#
R ####. #...# #...# ####. #.#.. #..#. #...#
S .#### #.... #.... .###. ....# ....# ####.
T ##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..
U #...# #...# #...# #...# #...# #...# .###.
V #...# #...# #...# #...# #...# .#.#. ..#..
W #...# #...# #...# #.#.# #.#.# ##.## #...#
X #...# #...# .#.#. ..#.. .#.#. #...# #...#
Y #...# #...# .#.#. ..#.. ..#.. ..#.. ..#..
Z ##### ....# ...#. ..#.. .#... #.... #####
a ..... ..... .###. ....# .#### #...# .####
b #.... #.... #.##. ##..# #...# #...# ####.
c ..... ..... .###. #.... #.... #...# .###.
d ....# ....# .##.# #..## #...# #...# .####
e ..... ..... .###. #...# ##### #.... .###.
f ..## .#.. .#.. ###. .#.. .#.. .#..
g ..... ..... .#### #...# #...# .#### ....# ....# .###.
h #.... #.... #.##. ##..# #...# #...# #...#
i # . # # # # #
j ..# ... ..# ..# ..# ..# ..# #.# .#.
k #... #... #..# #.#. ##.. #.#. #..#
l ## .# .# .# .# .# .#
m ..... ..... ##.#. #.#.# #.#.# #.#.# #.#.#
n ..... ..... #.##. ##..# #...# #...# #...#
o ..... ..... .###. #...# #...# #...# .###.
p ..... ..... ####. #...# #...# ####. #.... #.... #....
q ..... ..... .#### #...# #...# .#### ....# ....# ....#
r .... .... #.## ##.. #... #... #...
s ..... ..... .#### #.... .###. ....# ####.
t .#.. .#.. ###. .#.. .#.. .#.. ..##
u ..... ..... #...# #...# #...# #..## .##.#
v ..... ..... #...# #...# #...# .#.#. ..#..
w ..... ..... #...# #...# #.#.# #.#.# .#.#.
x ..... ..... #...# .#.#. ..#.. .#.#. #...#
y ..... ..... #...# #...# #...# .#### ....# ....# .###.
z ..... ..... ##### ...#. ..#.. .#... #####
0 .###. #...# #..## #.#.# ##..# #...# .###.
1 ..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.
2 .###. #...# ....# ..##. .#... #.... #####
3 .###. #...# ....# ..##. ....# #...# .###.
4 ...#. ..##. .#.#. #..#. ##### ...#. ...#.
5 ##### #.... ####. ....# ....# #...# .###.
6 ..##. .#... #.... ####. #...# #...# .###.
7 ##### ....# ...#. ..#.. .#... .#... .#...
8 .###. #...# #...# .###. #...# #...# .###.
9 .###. #...# #...# .#### ....# ...#. .##..
. . . . . . # #
, .. .. .. .. .. .# .# #.
: . . # . . # .
; .. .. .# .. .. .# .# #.
! # # # # # . #
? .###. #...# ....# ..##. ..#.. ..... ..#..
' # # . . . . .
" #.# #.# ... ... ... ... ...
( ..# .#. #.. #.. #.. .#. ..#
) #.. .#. ..# ..# ..# .#. #..
[ ## #. #. #. #. #. ##
] ## .# .# .# .# .# ##
{ ..# .#. .#. #.. .#. .#. ..#
} #.. .#. .#. ..# .#. .#. #..
+ ..... ..#.. ..#.. ##### ..#.. ..#.. .....
- .... .... .... #### .... .... ....
= .... .... #### .... #### .... ....
* ..... #.#.# .###. ##### .###. #.#.# .....
/ ....# ....# ...#. ..#.. .#... #.... #....
\\ #.... #.... .#... ..#.. ...#. ....# ....#
% ##..# ##..# ...#. ..#.. .#... #..## #..##
< ...# ..#. .#.. #... .#.. ..#. ...#
> #... .#.. ..#. ...# ..#. .#.. #...
_ ..... ..... ..... ..... ..... ..... ..... #####
# .#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.
& .##.. #..#. #..#. .##.. #.#.# #..#. .##.#
@ .###. #...# #.### #.#.# #.### #.... .####
$ ..#.. .#### #.#.. .###. ..#.# ####. ..#..
^ ..#.. .#.#. #...# ..... ..... ..... .....
\` #. .# .. .. .. .. ..
| # # # # # # # #
~ ..... ..... .#..# #.#.# #..#. ..... .....
× ..... ..... #...# .#.#. ..#.. .#.#. #...#
· . . . # . . .
– ..... ..... ..... ##### ..... ..... .....
… ..... ..... ..... ..... ..... ..... #.#.#
’ .# .# #. .. .. .. ..
“ #.# #.# ... ... ... ... ...
” #.# #.# ... ... ... ... ...
• ... ... ### ### ### ... ...
→ ..... ..#.. ...#. ##### ...#. ..#.. .....
♥ ..... .#.#. ##### ##### .###. ..#.. .....
`;
const GLYPHS = new Map(ART.trim().split('\n').map(l => { const [c, ...rows] = l.split(' '); return [c, rows.map(r => [...r].map(d => d === '#'))] as const; }));
const ABOVE = 7, BELOW = 2, WIDE = (c: string) => c === ' ' ? 3 : GLYPHS.get(c)?.[0].length ?? 5;

/** A line of text as a picture, one pixel per dot. */
export function letters(text: string): Picture {
  const p = new Picture([...text].reduce((w, c) => w + WIDE(c) + 1, -1), ABOVE); let x = 0;
  for (const c of text) { GLYPHS.get(c)?.slice(0, ABOVE).forEach((row, y) => row.forEach((on, i) => { if (on) p.set(x + i, y, [255, 255, 255, 255]); })); x += WIDE(c) + 1; } return p;
}

/** One dot is this large in the font's own units; a text of size 8 has dots of one pixel. */
const DOT = 128, SIZE = DOT * 8;
/** Every glyph is a set of rectangles, one for each row of dots that touch. */
function outline(rows: boolean[][]): Uint8Array {
  const boxes: number[][] = []; rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x]) { let e = x; while (row[e + 1]) e++; boxes.push([x * DOT, (ABOVE - y - 1) * DOT, (e + 1) * DOT, (ABOVE - y) * DOT]); x = e; } });
  if (!boxes.length) return new Uint8Array(0); const n = boxes.length, b = Buffer.alloc(10 + n * 2 + 2 + n * 4 + n * 16), xs = boxes.flatMap(b => [b[0], b[0], b[2], b[2]]), ys = boxes.flatMap(b => [b[1], b[3], b[3], b[1]]);
  b.writeInt16BE(n, 0); [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].forEach((v, i) => b.writeInt16BE(v, 2 + i * 2)); boxes.forEach((_, i) => b.writeUInt16BE(i * 4 + 3, 10 + i * 2)); let at = 10 + n * 2; b.writeUInt16BE(0, at); at += 2;
  for (let i = 0; i < n * 4; i++) b[at++] = 1; for (const list of [xs, ys]) list.forEach((v, i) => { b.writeInt16BE(v - (i ? list[i - 1] : 0), at); at += 2; }); return new Uint8Array(b);
}
export function font(name: string): Uint8Array {
  const chars = [' ', ...GLYPHS.keys()].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!), box = [[true, true, true, true], ...Array.from({ length: 5 }, () => [true, false, false, true]), [true, true, true, true]], shapes = [box, ...chars.map(c => GLYPHS.get(c) ?? [])], outlines = shapes.map(outline), advance = [5, ...chars.map(c => WIDE(c) + 1)].map(w => w * DOT);
  const pad = (b: Uint8Array) => { const p = new Uint8Array(b.length + 3 & ~3); p.set(b); return p; }, words = (...v: number[]) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; }, wide = (...v: number[]) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
  const loca: number[] = [0]; for (const o of outlines) loca.push(loca[loca.length - 1] + pad(o).length); const codes = chars.map(c => c.codePointAt(0)!), segments = codes.map((c, i) => [c, i + 1 - c]), n = segments.length + 1, log = Math.floor(Math.log2(n)), found = 2 ** (log + 1);
  const map = Buffer.concat([words(4, 16 + n * 8, 0, n * 2, found, log, n * 2 - found), words(...codes, 0xffff), words(0), words(...codes, 0xffff), words(...segments.map(s => s[1]), 1), words(...new Array<number>(n).fill(0))]);
  const texts = [[1, name], [2, 'Regular'], [3, `${name} Regular`], [4, name], [5, 'Version 1.0'], [6, name.replace(/\W/g, '')]] as [number, string][]; let at = 0; const strings = texts.map(([, t]) => Buffer.from(t, 'utf16le').swap16());
  const tables: Record<string, Uint8Array> = {
    'OS/2': Buffer.concat([words(3, 600, 400, 5, 0, SIZE / 2, SIZE / 2, 0, SIZE / 8, SIZE / 2, SIZE / 2, 0, SIZE / 3, DOT, DOT * 3, 0), Buffer.alloc(10), wide(1, 0, 0, 0), Buffer.from('SLOP'), words(0x40, Math.min(...codes), Math.max(...codes), ABOVE * DOT, -BELOW * DOT, 0, ABOVE * DOT, BELOW * DOT), wide(1, 0), words(5 * DOT, 7 * DOT, 0, 32, 1)]),
    cmap: Buffer.concat([words(0, 1, 3, 1), wide(12), map]), glyf: Buffer.concat(outlines.map(pad)),
    head: Buffer.concat([wide(0x10000, 0x10000, 0, 0x5f0f3cf5), words(3, SIZE), Buffer.alloc(16), words(0, -BELOW * DOT, 5 * DOT, ABOVE * DOT, 0, 8, 2, 1, 0)]),
    hhea: Buffer.concat([wide(0x10000), words((ABOVE + 1) * DOT, -BELOW * DOT, 0, 6 * DOT, 0, 0, 5 * DOT, 1, 0, 0, 0, 0, 0, 0, 0, shapes.length)]), hmtx: words(...advance.flatMap(a => [a, 0])),
    loca: wide(...loca), maxp: Buffer.concat([wide(0x10000), words(shapes.length, 80, 20, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]), name: Buffer.concat([words(0, texts.length, 6 + texts.length * 12), ...texts.map(([id], i) => { const w = words(3, 1, 0x409, id, strings[i].length, at); at += strings[i].length; return w; }), ...strings]), post: Buffer.concat([wide(0x30000, 0), words(-DOT, DOT), wide(0, 0, 0, 0, 0)]),
  };
  const sum = (b: Uint8Array) => { const p = Buffer.from(pad(b)); let s = 0; for (let i = 0; i < p.length; i += 4) s = s + p.readUInt32BE(i) >>> 0; return s; }, names = Object.keys(tables).sort(), l2 = Math.floor(Math.log2(names.length)), head = 12 + names.length * 16; let place = head;
  const list = names.map(k => { const t = tables[k], e = Buffer.concat([Buffer.from(k.padEnd(4)), wide(sum(t), place, t.length)]); place += pad(t).length; return e; }), file = Buffer.concat([wide(0x10000), words(names.length, 2 ** l2 * 16, l2, names.length * 16 - 2 ** l2 * 16), ...list, ...names.map(k => pad(tables[k]))]);
  const where = file.readUInt32BE(12 + names.indexOf('head') * 16 + 8); file.writeUInt32BE(0xb1b0afba - sum(file) >>> 0, where + 8); return new Uint8Array(file);
}
