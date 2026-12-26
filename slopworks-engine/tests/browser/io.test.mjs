// A game on a page: real keys, a real mouse, sound, and the UI in front of the picture.
import { after, afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { close, open } from './harness.mjs';
import { until } from './person.mjs';

let t; const opened = [];
const fresh = async (o = {}) => { t = await open('/page/io', { width: 800, height: 450, ...o }); opened.push(t); await run('start'); await frames(); return t; };
// Playwright's own `evaluate` counts as a click for the browser. These don't, so its rules for sound and mouse capture are the real ones.
const ask = async code => { if (t.frame) return t.frame.evaluate(code); t.wire ??= await t.context.newCDPSession(t.page); const r = await t.wire.send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: false }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
const run = (name, ...a) => ask(`window.run(${JSON.stringify(name)}, ...${JSON.stringify(a)})`), frames = (n = 3) => ask(`new Promise(r => { let n = ${n}; const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); })`), state = async () => { await frames(); return run('state'); };
beforeEach(() => fresh()); afterEach(async () => { const bad = opened.flatMap(o => o.problems); for (const o of opened.splice(0)) await o.context.close(); assert.deepEqual(bad, []); }); after(close);
const about = (a, b, by = 1.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);

test('keys and mouse buttons reach the game', async () => {
  const { page } = t; await page.keyboard.down('w'); let s = await state(); assert.deepEqual([s.held, s.down], [['W'], ['W']]); await page.keyboard.down('Shift'); await page.keyboard.up('w'); s = await state(); assert.deepEqual([s.held, s.up], [['LeftShift'], ['W']]); await page.keyboard.up('Shift');
  await page.mouse.move(300, 100); await page.mouse.down({ button: 'right' }); s = await state(); assert.deepEqual(s.held, ['Mouse1']); await page.mouse.up({ button: 'right' }); await page.mouse.click(300, 100); s = await state(); assert.deepEqual(s.at, [300, 350]); await page.mouse.wheel(0, -300); s = await state(); assert.ok(s.scrolled > 0.9 && s.scrolled < 4, String(s.scrolled));
});
test('nobody holds a key down when the window loses the focus', async () => { await t.page.keyboard.down('w'); await t.page.mouse.move(400, 300); await t.page.mouse.down(); assert.deepEqual((await state()).held, ['W', 'Mouse0']); await run('blur'); const s = await state(); assert.deepEqual(s.held, []); assert.deepEqual(s.up, ['W', 'Mouse0']); });
test('a button that a script draws says yes once per click', async () => {
  const { mouse } = t.page; await mouse.click(80, 40); assert.equal((await state()).clicks, 1); await mouse.click(80, 40, { delay: 60 }); assert.equal((await state()).clicks, 2); await mouse.move(80, 40); await mouse.down(); await mouse.move(300, 300); await mouse.up(); assert.equal((await state()).clicks, 2); await mouse.click(80, 40, { clickCount: 2 }); await frames(5); assert.equal((await state()).clicks, 4);
});
test('typing into a text field, with capitals and pasted text', async () => {
  const { page } = t; await page.mouse.click(100, 95); await frames(); await page.keyboard.type('Hi there!', { delay: 5 }); assert.equal((await state()).text, 'Hi there!'); await page.keyboard.press('Backspace'); await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', ' <3\nü'); window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d })); }); assert.equal((await state()).text, 'Hi there <3 ü');
});
test('things on screen stay in their corner when the window changes', async () => {
  await run('corners'); await frames(); const check = c => { assert.deepEqual(c.right, [255, 0, 0, 255]); assert.deepEqual(c.left, [0, 255, 0, 255]); assert.equal(c.edge[3], 0); }; check(await run('corner')); await t.page.setViewportSize({ width: 500, height: 600 }); await frames(5); const c = await run('corner'); check(c); assert.deepEqual(c.canvas, [500, 600, 500, 600]); assert.deepEqual((await state()).size, [500, 600]); await t.page.setViewportSize({ width: 1200, height: 300 }); await frames(5); check(await run('corner'));
});
test('sharp on screens with small pixels, and the mouse still fits', async () => { const context = await t.context.browser().newContext({ viewport: { width: 600, height: 400 }, deviceScaleFactor: 2 }); await fresh({ context }); await run('corners'); await frames(); const c = await run('corner'); assert.deepEqual(c.canvas, [1200, 800, 1200, 800]); assert.deepEqual(c.right, [255, 0, 0, 255]); await t.page.mouse.click(200, 100); assert.deepEqual((await state()).at, [200, 300]); });

test('the mouse can be captured, and Escape gives it back', async () => {
  const { page } = t; await page.mouse.move(400, 200); await run('capture'); let s = await state(); assert.equal(s.lock, 1); if (!s.locked) { assert.match(s.hint, /Click/); await page.mouse.click(400, 200); await frames(5); s = await state(); assert.ok(!s.down.includes('Mouse0'), 'that click only captures the mouse'); }
  assert.deepEqual([s.locked, s.cursor, s.hint, s.refused], [true, 'none', '', false]); const before = s.looked; await page.mouse.move(440, 180, { steps: 4 }); await until('the movement arrives', async () => Math.abs((s = await state()).looked[0] - before[0]) > 1.7, 3000).catch(async e => { throw new Error(`${e.message}\n${(await run('heard')).join('\n')}\n${JSON.stringify(s)}`); }); about(s.looked[0] - before[0], 2, 0.3); about(s.looked[1] - before[1], 1, 0.3); await page.mouse.click(440, 180); s = await state(); assert.deepEqual(s.at, [400, 225], 'it counts as being in the middle');
  await run('lose'); await frames(5); s = await state(); assert.deepEqual([s.locked, s.lock, s.cursor], [false, 0, '']); assert.ok(s.down.includes('Escape'));
});
test('a slow browser may take its time with the mouse', async () => {
  const { page } = t; await ask('{ const real = Element.prototype.requestPointerLock; Element.prototype.requestPointerLock = function () { setTimeout(() => real.call(this)?.catch?.(() => { }), 1300); }; 0 }'); await page.mouse.move(400, 200); await run('capture'); await new Promise(r => setTimeout(r, 1500));
  await page.mouse.click(400, 200); await page.waitForFunction(() => document.pointerLockElement); const s = await state(); assert.deepEqual([s.locked, s.refused, s.hint], [true, false, '']);
});
test('a button can start the game and capture the mouse with the same click', async () => { await run('button'); await frames(); await t.page.mouse.click(400, 225, { delay: 40 }); await frames(5); const s = await state(); assert.deepEqual([s.buttons, s.locked, s.refused], [1, true, false]); await run('letGo'); await frames(5); const e = await state(); assert.equal(e.locked, false); assert.ok(!e.down.includes('Escape'), 'the script did it, not the player'); });
test('where the mouse can’t be captured, looking around still works', async () => {
  const outer = t.page; await outer.setContent(`<body style="margin:0"><iframe sandbox="allow-scripts" src="${outer.url()}" style="border:0;width:800px;height:450px">`); t.frame = outer.frames()[1]; await t.frame.waitForFunction(() => window.run); await run('start'); await frames(); await run('capture'); await outer.mouse.move(400, 200); await outer.mouse.click(400, 200); await new Promise(r => setTimeout(r, 1200)); let s = await state(); assert.deepEqual([s.refused, s.lock, s.locked, s.hint], [true, 1, false, '']);
  const before = s.looked[0]; await outer.mouse.move(460, 200, { steps: 3 }); s = await state(); about(s.looked[0] - before, 3, 0.3); await outer.mouse.click(460, 200); s = await state(); assert.ok(s.down.includes('Mouse0'), 'clicks count now'); await outer.mouse.move(795, 200); await frames(10); const a = (await state()).looked[0]; await frames(10); assert.ok((await state()).looked[0] > a + 0.5, 'at the edge it keeps turning'); assert.deepEqual(s.errors, []); t.problems.splice(0, 99, ...t.problems.filter(p => !/pointer lock/i.test(p)));
});

test('sound waits for the first click, without errors, and then joins in at the right place', async () => {
  const s = await run('sound'); assert.deepEqual(s, { context: false, playing: true }); await new Promise(r => setTimeout(r, 400)); assert.equal((await run('listen')).state, 'none'); await t.page.mouse.click(500, 300); await new Promise(r => setTimeout(r, 200)); const l = await run('listen'); assert.equal(l.state, 'running'); assert.ok(l.level > 0.1, JSON.stringify(l)); assert.ok(l.time > 0.5, JSON.stringify(l)); assert.deepEqual((await state()).errors, []);
});
test('particles can be seen', async () => { assert.deepEqual((await run('middle')).slice(0, 3), [0, 0, 0]); await run('particles'); await frames(5); const [r, g, b] = await run('middle'); assert.ok(r > 150 && g < r / 2 && b < r / 2, `${r} ${g} ${b}`); });
test('a picture to look at', async () => { await t.page.setViewportSize({ width: 1280, height: 720 }); await run('gallery'); await frames(5); await t.page.mouse.move(120, 330); await frames(); await t.shot('io'); assert.deepEqual((await state()).errors, []); });
