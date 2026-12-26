// The renderer in a real browser: each test draws a small scene and looks at some pixels.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { close, open } from './harness.mjs';

let t; before(async () => { t = await open('/page/render', { width: 960, height: 600 }); }); after(close);
const run = async name => { const { result, error } = await t.page.evaluate(n => window.run(n), name); assert.equal(error, 0, 'WebGL error ' + error); assert.deepEqual(t.problems, []); return result; };
const light = p => (p[0] + p[1] + p[2]) / 3, close3 = (a, b, by) => assert.ok(a.every((x, i) => Math.abs(x - b[i]) <= by), `${a} is not ${b}`);

test('the side that faces the sun is brighter', async () => { const r = await run('sunlight'); assert.ok(light(r.top) > light(r.front) + 30, JSON.stringify(r)); assert.ok(light(r.front) > 20); assert.ok(light(r.background) < 3); });
test('things throw shadows on the ground', async () => { const r = await run('shadow'); assert.ok(light(r.shade) < light(r.lit) * 0.75, JSON.stringify(r)); close3(r.lit, r.beside, 4); close3(r.without, r.lit, 4); });
test('point lights and spot lights colour what is near', async () => { const r = await run('lamps'); assert.ok(r.red[0] > r.red[2] + 50, JSON.stringify(r)); assert.ok(r.blue[2] > r.blue[0] + 50); assert.ok(r.outside[2] < r.blue[2] / 2); assert.ok(r.far[0] < r.red[0] / 2); });
test('fog fades things into the sky behind them', async () => { const r = await run('fog'); close3(r.farFog, r.sky, 6); assert.ok(Math.abs(light(r.near) - light(r.nearFog)) < Math.abs(light(r.near) - light(r.sky)) / 2, JSON.stringify(r)); assert.ok(Math.abs(light(r.far) - light(r.sky)) > 20); });
test('see-through things mix with what is behind', async () => { const r = await run('glass'); assert.ok(r.both[0] > 100 && r.both[0] < r.red[0] - 20 && r.both[2] > 100, JSON.stringify(r)); assert.ok(r.blue[0] < 5); });
test('an unlit colour comes out exactly', async () => { close3(await run('exact'), [51, 102, 153], 2); });
test('textures: the right way up, sharp, with holes', async () => { const r = await run('texture'); close3(r.leftBottom, [255, 0, 0], 12); close3(r.rightBottom, [0, 255, 0], 12); close3(r.leftTop, [0, 0, 255], 12); close3(r.rightTop, [0, 0, 0], 3); });
test('a thousand kilometres from the middle it looks the same', async () => { const r = await run('far'); assert.ok(r.bright > 150); assert.ok(r.many < 60, JSON.stringify(r)); });
test('equal things are drawn together', async () => { const r = await run('many'); assert.equal(r.objects >= 300, true, JSON.stringify(r)); assert.ok(r.calls < 15, JSON.stringify(r)); assert.ok(r.color[1] > r.color[0] + 50); });
test('mirrored things keep their outside', async () => { const r = await run('mirrored'); close3(r.a, r.b, 2); });
test('a second camera draws over the first, with its own layers', async () => { const r = await run('layers'); assert.ok(r.hidden[0] > 200 && r.hidden[1] < 5, JSON.stringify(r)); assert.ok(r.over[1] > 200 && r.over[0] < 5); });
test('bright things glow', async () => { const r = await run('glow'); assert.ok(light(r.off) < 5, JSON.stringify(r)); assert.ok(light(r.on) > light(r.off) + 10); assert.ok(light(r.self) > 230); });
test('selected things get an outline', async () => { const r = await run('outline'); assert.ok(light(r.after) > light(r.before) + 40, JSON.stringify(r)); assert.ok(light(r.middle) < 40); });
test('two cameras side by side', async () => { const r = await run('viewports'); assert.ok(r.left[0] > 200 && r.left[2] < 5 && r.right[2] > 200 && r.right[0] < 5, JSON.stringify(r)); });
test('a picture inside the picture can be without what only the editor shows', async () => {
  const { all, plain } = await run('plain'), text = JSON.stringify({ all, plain }); assert.ok(all[0].yellow > 3 && all[1].yellow > 3 && all[1].orange > 3, text); assert.ok(plain[0].orange > 5 && plain[0].yellow > 3, text); assert.deepEqual(plain[1], { orange: 0, yellow: 0 }, text);
});
test('the grid on the floor, with a red line along X and a blue one along Z', async () => { const r = await run('grid'), text = JSON.stringify(r); assert.ok(r.along[0] > r.along[2] + 60, text); assert.ok(r.up[2] > r.up[0] + 60, text); assert.ok(light(r.one) > light(r.between) + 8, text); });
test('two windows draw the same things', async () => { const r = await run('windows'); assert.equal(r.error, 0); assert.ok(r.first[0] > 200 && r.first[1] < 5 && r.second[0] > 200 && r.second[1] < 5, JSON.stringify(r)); });
test('lines for debugging', async () => { assert.ok(await run('lines') > 150); });
test('the sky is bright by day and dark by night', async () => { const r = await run('sky'); assert.ok(light(r.day) > 120 && r.day[2] > r.day[0], JSON.stringify(r)); assert.ok(light(r.night) < 40); close3(r.off, r.night, 4); });
test('a picture to look at', async () => { const s = await run('show'); assert.ok(s.objects > 10); await t.shot('render'); });
