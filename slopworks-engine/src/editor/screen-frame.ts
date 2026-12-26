// The frame around something on the screen, such as a button of the game: pull its sides, its corners or all of it.
export type Grip = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se' | 'all';
interface Pair { x: number; y: number }
export interface Placed { /** Row by row: 0 is the top left, 4 the middle. */ anchor: number; /** y goes up. */ position: Pair; /** 0 or less: fills everything but this much. */ size: Pair }
export interface Box { x: number; y: number; width: number; height: number }

/** What it is like after its frame was pulled to the right and down. `is`: how large it was before. The side across stays where it is. */
export function pulled(was: Placed, is: { width: number; height: number }, grip: Grip, right: number, down: number, step = 1): { position: Pair; size: Pair } {
  const whole = (n: number) => Math.round(n / step) * step, { position: p, size: s } = was; if (grip === 'all') return { position: { x: whole(p.x + right), y: whole(p.y - down) }, size: { x: s.x, y: s.y } };
  // How much larger it gets along one direction. Something that fills the screen must not become something with a size of its own.
  const more = (old: number, size: number, by: number) => { const d = Math.max(1, whole(size + by)) - size; return old > 0 ? d : Math.min(-old, d); }, column = was.anchor % 3 / 2, row = Math.floor(was.anchor / 3) / 2;
  const w = more(s.x, is.width, grip.includes('e') ? right : grip.includes('w') ? -right : 0), h = more(s.y, is.height, grip.includes('s') ? down : grip.includes('n') ? -down : 0), wide = grip.includes('e') || grip.includes('w'), tall = grip.includes('n') || grip.includes('s');
  return { size: { x: wide ? s.x + w : s.x, y: tall ? s.y + h : s.y }, position: { x: !wide ? p.x : grip.includes('e') ? p.x + column * w : p.x - (1 - column) * w, y: !tall ? p.y : grip.includes('s') ? p.y - row * h : p.y + (1 - row) * h } };
}
/** The part of the frame under the mouse. Small things can only be moved as a whole. */
export function gripAt(r: Box, x: number, y: number, near = 6): Grip | null {
  if (x < r.x - near || x > r.x + r.width + near || y < r.y - near || y > r.y + r.height + near) return null; const small = r.width < near * 3 || r.height < near * 3, n = !small && y < r.y + near, s = !small && y > r.y + r.height - near, w = !small && x < r.x + near, e = !small && x > r.x + r.width - near;
  return ((n ? 'n' : s ? 's' : '') + (w ? 'w' : e ? 'e' : '') || 'all') as Grip;
}
export const CURSORS: Record<Grip, string> = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', all: 'move' };
