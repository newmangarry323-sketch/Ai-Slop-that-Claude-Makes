// Breaks text into lines and pieces, and places them.
import { Color, Rect } from '../math/index';
import type { FontUse, Surface } from './surface';

export interface TextLook { font: FontUse; wrap: boolean; /** Understands tags such as <b> and <color=red>. */ rich: boolean; /** 0 to 8: rows from the top, in each left, middle, right. */ alignment: number }
interface Piece { text: string; font: FontUse; color: Color | null; x: number; width: number }
interface Line { pieces: Piece[]; width: number; up: number; down: number }
export interface Layout { lines: Line[]; width: number; height: number }

const NAMED: Record<string, string> = { aqua: '00ffff', black: '000000', blue: '0000ff', brown: 'a52a2a', cyan: '00ffff', darkblue: '0000a0', fuchsia: 'ff00ff', gray: '808080', green: '008000', grey: '808080', lightblue: 'add8e6', lime: '00ff00', magenta: 'ff00ff', maroon: '800000', navy: '000080', olive: '808000', orange: 'ffa500', purple: '800080', red: 'ff0000', silver: 'c0c0c0', teal: '008080', white: 'ffffff', yellow: 'ffff00' };
/** `#ff8800`, `#f80`, `#ff880080` or a name. Null if it isn't a colour. */
export function parseColor(s: string): Color | null {
  let h = NAMED[s.toLowerCase()] ?? (/^#[0-9a-f]+$/i.test(s) ? s.slice(1) : ''); if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join(''); if (h.length !== 6 && h.length !== 8) return null;
  const at = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255; return new Color(at(0), at(2), at(4), h.length === 8 ? at(6) : 1);
}

interface Run { text: string; font: FontUse; color: Color | null }
const TAG = /<(\/?)(b|i|size|color)(?:=("?)([^">]*)\3)?>/gi;
/** Cuts text into runs that look the same. */
function runs(text: string, base: FontUse, rich: boolean): Run[] {
  if (!rich || !text.includes('<')) return [{ text, font: base, color: null }];
  const out: Run[] = [], stack: { tag: string; font: FontUse; color: Color | null }[] = []; let font = base, color: Color | null = null, from = 0;
  const add = (to: number) => { if (to > from) out.push({ text: text.slice(from, to), font, color }); };
  for (const m of text.matchAll(TAG)) {
    const tag = m[2].toLowerCase(), value = m[4] ?? ''; let f: FontUse = font, c: Color | null = color;
    if (m[1]) { const i = stack.map(s => s.tag).lastIndexOf(tag); if (i < 0) continue; f = stack[i].font; c = stack[i].color; stack.length = i; }
    else { const size = Number(value), k = tag === 'color' ? parseColor(value) : null; if (tag === 'color' && !k || tag === 'size' && !(size > 0)) continue; stack.push({ tag, font, color }); if (tag === 'b') f = { ...font, bold: true }; else if (tag === 'i') f = { ...font, italic: true }; else if (tag === 'size') f = { ...font, size }; else c = k; }
    add(m.index); from = m.index + m[0].length; font = f; color = c;
  }
  add(text.length); return out;
}

/** `width`: where lines have to end. */
export function layout(s: Surface, text: string, look: TextLook, width: number): Layout {
  const lines: Line[] = []; let line: Piece[] = [], x = 0;
  const finish = () => { while (line.length > 1 && !line.at(-1)!.text.trim()) x -= line.pop()!.width; const fonts = line.length ? line.map(p => p.font) : [look.font]; lines.push({ pieces: line, width: x, up: Math.max(...fonts.map(f => s.up(f))), down: Math.max(...fonts.map(f => s.down(f))) }); line = []; x = 0; };
  const put = (r: Run, t: string) => { const w = s.width(t, r.font), last = line.at(-1); if (last && last.font === r.font && last.color === r.color) { last.text += t; last.width += w; } else line.push({ text: t, font: r.font, color: r.color, x, width: w }); x += w; };
  for (const r of runs(text, look.font, look.rich)) r.text.split('\n').forEach((row, i) => {
    if (i) finish(); if (!look.wrap || !(width > 0)) { if (row) put(r, row); return; }
    for (const word of row.match(/\s+|\S+/g) ?? []) {
      if (!word.trim()) { if (line.length || !lines.length || i) put(r, word); continue; }
      if (x + s.width(word, r.font) <= width + 0.01) { put(r, word); continue; }
      const before = line.at(-1); if (before) { const t = before.text.trimEnd(); if (t !== before.text) { const w = s.width(t, before.font); x -= before.width - w; before.text = t; before.width = w; if (!t) line.pop(); } } if (line.length) finish();
      let rest = word; while (s.width(rest, r.font) > width + 0.01 && rest.length > 1) { let n = rest.length - 1; while (n > 1 && s.width(rest.slice(0, n), r.font) > width + 0.01) n--; put(r, rest.slice(0, n)); finish(); rest = rest.slice(n); } put(r, rest);
    }
  });
  finish(); const gap = look.font.size * 1.2 - s.up(look.font) - s.down(look.font), heights = lines.reduce((h, l) => h + l.up + l.down, 0);
  return { lines, width: Math.max(...lines.map(l => l.width)), height: heights + Math.max(0, gap) * (lines.length - 1) };
}

export function drawText(s: Surface, l: Layout, look: TextLook, r: Rect, color: Color) {
  const across = look.alignment % 3 / 2, down = Math.floor(look.alignment / 3) / 2, gap = Math.max(0, look.font.size * 1.2 - s.up(look.font) - s.down(look.font)); let y = r.y + (r.height - l.height) * down;
  for (const line of l.lines) {
    const x = r.x + (r.width - line.width) * across; for (const p of line.pieces) s.write(p.text, x + p.x, y + line.up, p.font, p.color ? new Color(p.color.r, p.color.g, p.color.b, p.color.a * color.a) : color); y += line.up + line.down + gap;
  }
}
