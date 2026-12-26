// The block world in a real browser: each test draws a small one and looks at some pixels.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { close, open } from './harness.mjs';

let t; before(async () => { t = await open('/page/voxel', { width: 1200, height: 700 }); }); after(close);
const run = async name => { const { result, error } = await t.page.evaluate(n => window.run(n), name); assert.equal(error, 0, 'WebGL error ' + error); assert.deepEqual(t.problems, []); return result; };
const light = p => (p[0] + p[1] + p[2]) / 3, close3 = (a, b, by) => assert.ok(a.every((x, i) => Math.abs(x - b[i]) <= by), `${a} is not ${b}`);
const most = p => p.map(x => x > Math.max(...p) * 0.6 ? 1 : 0).join('');

test('pictures are the right way up on all sides', async () => { const r = await run('sides'); for (const side of ['front', 'back', 'left', 'right']) assert.deepEqual(r[side].map(most), ['100', '010', '001', '111'], `${side} ${JSON.stringify(r[side])}`); assert.equal(most(r.top[0]), '100'); assert.equal(most(r.bottom[0]), '001'); });
test('one can look through holes', async () => { const r = await run('holes'); close3(r.through, r.open, 3); assert.ok(light(r.frame) > light(r.open) + 25, JSON.stringify(r)); });
test('water: one sees the ground through it', async () => { const { wet, high } = await run('water'); assert.ok(wet[2] > wet[0] && wet[0] > 25, String(wet)); assert.equal(high, true); });
test('lamps light up blocks and things alike, less the further away', async () => { const r = await run('lamp'); assert.ok(light(r.near) > 90, JSON.stringify(r)); close3(r.near, r.thing, 40); assert.ok(light(r.far[0]) > light(r.far[1]) + 10 && light(r.far[1]) > light(r.far[2]) + 5, JSON.stringify(r.far)); assert.ok(light(r.self) > 150); assert.ok(light(r.off) < light(r.near) / 3); });
test('what glows keeps its colour, also in the sun', async () => { const { day, night } = await run('ember'); for (const c of [day, night]) assert.ok(c[0] > 220 && c[1] > 80 && c[1] < 160 && c[2] < 95, JSON.stringify({ day, night })); });
test('blocks throw shadows on blocks, and things do as well', async () => { const r = await run('shade'); close3(r.lit, r.hole, 6); assert.ok(light(r.block) < light(r.lit) * 0.8, JSON.stringify(r)); assert.ok(light(r.thing) < light(r.lit) * 0.8); });
test('a changed block can be seen in the next picture', async () => { const r = await run('change'); assert.ok(light(r.after) > light(r.before) + 40, JSON.stringify(r)); close3(r.back, r.before, 2); });
test('the world fades into the sky where it ends', async () => { const r = await run('edge'); close3(r.end, r.sky, 8); assert.ok(Math.abs(light(r.mid) - light(r.sky)) > 20, JSON.stringify(r)); });
test('far away from the middle it looks the same', async () => { const r = await run('far'); assert.ok(r.bright > 100); assert.ok(r.many < 200, JSON.stringify(r)); });
test('it comes back when the graphics card was away', async () => { const r = await run('lost'); assert.ok(light(r.before) > 50); close3(r.after, r.before, 2); });
test('a landscape to look at', async () => { const r = await run('show'); assert.ok(r.columns >= 200, JSON.stringify(r)); await t.shot('voxel'); });
