// Pulling at the frame of something on the screen: the side across from the hand stays where it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gripAt, pulled, type Placed } from '../src/editor/screen-frame';

const AREA = { width: 1280, height: 720 };
/** The same as the engine does it: left, top, width and height from the top left of the screen. */
const rect = (p: Placed) => { const w = p.size.x > 0 ? p.size.x : AREA.width + p.size.x, h = p.size.y > 0 ? p.size.y : AREA.height + p.size.y; return { x: (AREA.width - w) * (p.anchor % 3) / 2 + p.position.x, y: (AREA.height - h) * Math.floor(p.anchor / 3) / 2 - p.position.y, width: w, height: h }; };
const at = (anchor: number, x = 10, y = -20, w = 200, h = 40): Placed => ({ anchor, position: { x, y }, size: { x: w, y: h } });

test('each side can be pulled, for every anchor', () => {
  for (let a = 0; a < 9; a++) {
    const was = at(a), r = rect(was), right = r.x + r.width, low = r.y + r.height, go = (grip: Parameters<typeof pulled>[2], dx: number, dy: number) => rect({ anchor: a, ...pulled(was, r, grip, dx, dy) });
    assert.deepEqual(go('e', 30, 99), { ...r, width: 230 }); assert.deepEqual(go('s', 99, 12), { ...r, height: 52 }); const w = go('w', 30, 0); assert.equal(w.width, 170); assert.equal(w.x + w.width, right); const n = go('n', 0, -10); assert.equal(n.height, 50); assert.equal(n.y + n.height, low);
    const c = go('nw', -8, -6); assert.deepEqual([c.width, c.height, c.x + c.width, c.y + c.height], [208, 46, right, low]); assert.deepEqual(go('all', 5, 7), { ...r, x: r.x + 5, y: r.y + 7 });
  }
});
test('it can’t be pulled inside out, and moves by whole steps', () => {
  const was = at(4), r = rect(was), p = pulled(was, r, 'e', -900, 0); assert.equal(p.size.x, 1); const q = pulled(was, r, 'all', 13.4, 6, 10); assert.deepEqual([q.position.x, q.position.y], [20, -30]); assert.equal(pulled(was, r, 'se', 13, 0, 10).size.x, 210);
});
test('what fills the screen still does so afterwards', () => {
  const was: Placed = { anchor: 4, position: { x: 0, y: 0 }, size: { x: -40, y: 60 } }, r = rect(was), p = pulled(was, r, 'e', -20, 0); assert.equal(p.size.x, -60); const n = rect({ anchor: 4, ...p }); assert.equal(n.x, r.x); assert.equal(n.width, r.width - 20); assert.equal(pulled(was, r, 'e', 500, 0).size.x, 0);
});
test('the place under the mouse', () => {
  const r = { x: 100, y: 50, width: 200, height: 40 }; assert.equal(gripAt(r, 101, 51), 'nw'); assert.equal(gripAt(r, 299, 91), 'se'); assert.equal(gripAt(r, 200, 49), 'n'); assert.equal(gripAt(r, 200, 70), 'all'); assert.equal(gripAt(r, 98, 70), 'w'); assert.equal(gripAt(r, 80, 70), null); assert.equal(gripAt({ ...r, width: 8, height: 8 }, 104, 54), 'all');
});
