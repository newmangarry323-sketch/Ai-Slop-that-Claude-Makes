// Plays the finished game like a person: with the mouse and the keyboard, in one long game from the title to "Go on".
// Where something would take long or depend on luck (finding a tree, waiting for the night), the test helps out.
// It needs dist/SlopcraftZ.html: node tools/build.mjs game slopcraft
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { close, nudge, open, patience } from './harness.mjs';

let t, page; before(async () => { t = await open('/SlopcraftZ.html', { width: 640, height: 360 }); page = t.page; page.setDefaultTimeout(30000 * patience); }); after(close);

/** Runs a function in the page. It gets `g`: the engine, `m`: the GameManager, `V`: Vector3, `kind`: any class of the game. */
const ask = (f, ...a) => page.evaluate(([f, a]) => { const g = window.game; if (!g?.scene?.roots.length || !g.kind('GameManager')) return null; const m = g.kind('GameManager').Instance; return (0, eval)(`(${f})`)({ g, m, V: g.scene.roots[0].transform.position.constructor, kind: n => g.kind(n) }, ...a); }, [f.toString(), a]);
/** Waits until something is true in the game. */
async function until(what, f, seconds = 30, ...a) { const end = Date.now() + seconds * 1000 * patience; for (; ;) { const r = await ask(f, ...a); if (r) return r; if (Date.now() > end) assert.fail(`This didn't happen in ${seconds} s: ${what}`); await page.waitForTimeout(60); } }
const click = async (x, y, button = 'left') => { await page.mouse.move(x, y); await page.waitForTimeout(120); await page.mouse.down({ button }); await page.waitForTimeout(80); await page.mouse.up({ button }); await page.waitForTimeout(120); };
const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
const place = () => ask(({ m }) => { const p = m.player.transform.position; return [p.x, p.y, p.z]; });
const count = name => ask(({ m, kind }, n) => m.bag.Count$Item(kind('Items').Find$string(n)), name);
/** Walks forward until something is in the bag. */
const fetch = async (name, n) => { await page.keyboard.down('w'); await until(`${n} ${name} in the bag`, ({ m, kind }, name, n) => m.bag.Count$Item(kind('Items').Find$string(name)) >= n, 8, name, n); await page.keyboard.up('w'); };
/** Stands there and looks that way. */
const stand = (x, y, z, yaw, pitch) => ask(({ m, V }, x, y, z, yaw, pitch) => { m.player.Teleport$Vector3(new V(x, y, z)); m.player.Look$float$float(yaw, pitch); }, x, y, z, yaw, pitch);
const playing = () => until('the world is there', ({ m, g }) => g.scene.name === 'World' && m?.view === 1, 90);
/** Clicks into the picture, so that the mouse looks around. */
const capture = async () => { await click(320, 180); await page.waitForFunction(() => document.pointerLockElement, null, { timeout: 5000 * patience }); };
/** Holds the left mouse button until the block is gone. */
async function dig(x, y, z, seconds = 15) { await page.mouse.down(); await until('the block breaks', ({ m }, x, y, z) => m.world.GetBlock(x, y, z) === 0, seconds, x, y, z); await page.mouse.up(); }

let built, start;

test('title: the options change what they say', async () => {
  await until('the title', ({ g }) => g.scene?.name === 'Title', 60); await page.waitForTimeout(700);
  const quality = () => ask(({ kind }) => kind('Settings').Quality); await click(271, 241); await click(343, 255); let q = await quality(); for (let i = 0; i < 3 || q; i++) { await click(343, 255); const now = await quality(); assert.equal(now, (q + 1) % 3); q = now; }
  const drag = async (y, from, to) => { await page.mouse.move(from, y); await page.waitForTimeout(100); await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.move(to, y, { steps: 4 }); await page.waitForTimeout(150); await page.mouse.up(); await page.waitForTimeout(100); };
  await drag(198, 377, 330); const v = await ask(({ kind }) => kind('Settings').Volume); assert.ok(v > 0.2 && v < 0.55, String(v));
  await drag(236, 332, 286); assert.equal(await ask(({ kind }) => kind('Settings').View), 3); await t.shot('slopcraft options'); await click(320, 299);        // near and simple, because this browser draws without a graphics card
});
test('a new world with a seed', async () => {
  await click(320, 157); await click(340, 178); await page.keyboard.type('5'); await t.shot('slopcraft new world'); await click(320, 201); await playing(); assert.equal(await ask(({ m }) => m.world.seed), 5); assert.equal(await ask(({ kind }) => kind('GameManager').mode), 0);
  await capture(); start = await place(); await ask(({ m }) => { m.spawner.enabled = false; });
});
test('walking, looking around, and jumping onto a block', async () => {
  // A flat place, high up, that goes on one block higher.
  await ask(({ m }) => { const w = m.world; for (let x = -6; x < 7; x++) for (let z = -6; z < 30; z++) { for (let y = 60; y < 66; y++) w.SetBlock(x, y, z, 0); w.SetBlock(x, z < 8 ? 59 : 60, z, w.blocks.Find('Stone')); } });
  await stand(0.5, 60, 0.5, 0, 0); await page.waitForTimeout(300); const a = await place(); await hold('w', 700); const b = await place(); assert.ok(b[2] - a[2] > 1.5, `walked ${b[2] - a[2]} m`);
  const yaw = await ask(({ m }) => m.player.yaw); await nudge(page, 80, 0); await until('it turns', ({ m }, yaw) => m.player.yaw !== yaw, 10, yaw); const turned = await ask(({ m }) => m.player.yaw) - yaw; assert.ok(turned > 8 && turned < 12, `turned by ${turned}`); await nudge(page, -80, 0);
  // The step stops whoever only walks. With the space bar one gets onto it.
  await stand(0.5, 60, 5.5, 0, 0); await hold('w', 1500); assert.ok((await place())[2] < 7.9, 'stopped by the step'); await page.keyboard.down('w'); await hold(' ', 250); await until('stands on the step', ({ m }) => m.player.transform.position.y > 60.9 && m.player.transform.position.z > 8.4, 10); await page.keyboard.up('w');
});
test('digging a block, picking it up, and putting it down again', async () => {
  await stand(0.5, 60, 0.5, 0, 0); await ask(({ m }) => { const w = m.world; w.SetBlock(0, 59, 2, w.blocks.Find('Dirt')); w.SetBlock(0, 58, 2, w.blocks.Find('Stone')); }); await ask(({ m }) => m.player.Look$float$float(0, 45)); await page.waitForTimeout(300);
  await dig(0, 59, 2); await fetch('Dirt', 1); assert.equal(await count('Dirt'), 1);
  // At the step.
  await page.keyboard.press('1'); await stand(2.5, 60, 5.8, 0, 32); await page.waitForTimeout(300); await click(320, 180, 'right'); built = await until('it is there', ({ m }) => { const w = m.world, d = w.blocks.Find('Dirt'); for (let y = 60; y < 63; y++) for (let z = 6; z < 9; z++) if (w.GetBlock(2, y, z) === d) return [2, y, z]; return null; }, 5); assert.equal(await count('Dirt'), 0);
});
test('a tree becomes planks, sticks and a pickaxe', async () => {
  await ask(({ m }) => { const w = m.world; for (let y = 60; y < 64; y++) w.SetBlock(-3, y, 3, w.blocks.Find('Log')); }); await stand(-2.5, 60, 1.5, 0, 0); await page.waitForTimeout(300); await dig(-3, 61, 3); await ask(({ m }) => m.player.Look$float$float(0, 35)); await dig(-3, 60, 3); await fetch('Log', 2);
  await page.keyboard.press('e'); await until('the bag is open', ({ m }) => m.view === 2); assert.equal(await page.evaluate(() => document.pointerLockElement), null); await click(400, 113); await click(400, 113); assert.equal(await count('Planks'), 8); await click(400, 137); assert.equal(await count('Stick'), 4); await click(400, 161); assert.equal(await count('Wooden pickaxe'), 1); await t.shot('slopcraft bag');
  await page.keyboard.press('e'); await until('the bag is closed', ({ m }) => m.view === 1); await capture();
});
test('at night a zombie comes and hurts, and a pistol stops it', async () => {
  await ask(({ m, V }) => { m.sky.time = 0.9; m.spawner.Create$string$Vector3('Zombie', new V(0.5, 60, -5)); }); await stand(0.5, 60, 2.5, 180, 0); const full = await ask(({ m }) => m.health.health); assert.equal(full, 20);
  await until('it hits', ({ m }) => m.health.health < 20, 30); await t.shot('slopcraft zombie');
  await ask(({ m, kind }) => { const s = m.bag.slots.findIndex(s => !s.item); m.bag.slots[s].Set$Item$int$int$int(kind('Items').Find$string('Pistol'), 1, 0, 12); m.hands.Choose$int(s); m.health.Restore(); });
  const near = `({ m, kind }) => [...kind('Creature').All].filter(c => c.transform.position.y > 55 && Math.hypot(c.transform.position.x - m.player.transform.position.x, c.transform.position.z - m.player.transform.position.z) < 30)`, all = () => ask(`(x) => (${near})(x).length`); // not one that waits in some cave since the first moment
  for (let i = 0; i < 40 && await all(); i++) { await ask(`(x) => { const { m } = x, [c] = (${near})(x); if (!c) return; const a = m.player.transform.position, b = c.transform.position, dx = b.x - a.x, dz = b.z - a.z; m.player.Look$float$float(Math.atan2(dx, dz) * 180 / Math.PI, Math.atan2(a.y + 1.6 - b.y - 1.4, Math.hypot(dx, dz)) * 180 / Math.PI); }`); await page.waitForTimeout(60); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(120); }
  assert.equal(await all(), 0, 'it is still there'); assert.ok(await ask(({ m }) => m.hands.Slot.loaded) < 12);
});
test('falling from high up is the end, and then it goes on at the start', async () => {
  await stand(0.5, 100, 2.5, 0, 0); await until('dead', ({ m }) => m.view === 4, 20); await t.shot('slopcraft death'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await until('alive', ({ m }) => m.view === 1 && m.health.health === 20); const p = await place(); assert.ok(Math.hypot(p[0] - start[0], p[2] - start[2]) < 1.5, `at ${p} instead of ${start}`); assert.equal(await count('Wooden pickaxe'), 1);
});
test('saved, closed, opened again: everything is as it was', async () => {
  await capture(); await page.keyboard.press('p'); await until('pause', ({ m }) => m.view === 3); await t.shot('slopcraft pause'); await click(320, 201); await until('the title', ({ g }) => g.scene?.name === 'Title', 30); await page.reload(); await until('the title again', ({ g }) => g.scene.name === 'Title', 60); await page.waitForTimeout(700);
  await click(320, 157); await t.shot('slopcraft go on'); await click(320, 179); await playing(); assert.equal(await ask(({ m }) => m.world.seed), 5); await ask(({ m, V }) => m.world.LoadNow(new V(2, 60, 6), 1)); assert.equal(await ask(({ m }, [x, y, z]) => m.world.blocks.Get(m.world.GetBlock(x, y, z)).name, built), 'Dirt'); assert.equal(await count('Wooden pickaxe'), 1); assert.equal(await count('Pistol'), 1);
  assert.equal(await ask(({ m }) => m.sky.day), 1);
});
test('nothing complained', () => assert.deepEqual(t.problems, []));
test('it also starts as a file on the disk, without any server', async () => {
  const p = await t.context.newPage(), problems = []; p.on('pageerror', e => problems.push(String(e))); await p.goto('file://' + fileURLToPath(new URL('../../dist/SlopcraftZ.html', import.meta.url))); await p.waitForFunction(() => window.game?.scene?.name === 'Title', null, { timeout: 60000 }); assert.deepEqual(problems, []); await p.close();
});
