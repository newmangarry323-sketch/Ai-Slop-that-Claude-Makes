// The Scene and the Game window: looking around, selecting, pulling, and playing.
import { after } from 'node:test';
import assert from 'node:assert/strict';
import { close } from './harness.mjs';
import { person, until } from './person.mjs';

after(close);
const scene = me => me.page.getByRole('application', { name: 'Scene' }), camera = me => me.ask(() => { const c = window.editor.viewport.camera, { at } = c.goal; return { yaw: c.yaw, pitch: c.pitch, distance: c.goal.distance ?? c.distance, flat: c.flat, at: [at.x, at.y, at.z] }; });
/** A place in the scene, as a place on the page. And the middle of the picture. */
const where = (me, x, y, z) => me.ask(p => window.editor.viewport.where(...p), [x, y, z]), middle = async me => { const b = await scene(me).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, grip = (me, part) => me.ask(p => window.editor.viewport.grip(p), part);
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} instead of ${b}`);

person('looking around: turn, fly, circle, sideways, closer, and from the side', async me => {
  await me.newProject('Empty', 'Look'); await me.make('Shapes', 'Cube'); const { page } = me, [x, y] = await middle(me), was = await camera(me); await page.mouse.move(x, y); await page.mouse.down({ button: 'right' }); await page.mouse.move(x + 60, y + 20, { steps: 4 }); const turned = await camera(me); assert.notEqual(turned.yaw, was.yaw); assert.notEqual(turned.pitch, was.pitch);
  await page.keyboard.down('w'); await until('it flies', async () => { const a = (await camera(me)).at; return Math.hypot(...a.map((n, i) => n - turned.at[i])) > 1; }); await page.keyboard.up('w'); await page.mouse.up({ button: 'right' }); assert.equal(await page.getByRole('menu').count(), 0, 'no menu after flying');
  const flown = await camera(me); await page.keyboard.down('Alt'); await me.drag([x, y], [x - 80, y]); await page.keyboard.up('Alt'); const round = await camera(me); assert.notEqual(round.yaw, flown.yaw); assert.deepEqual(round.at, flown.at); await page.mouse.move(x, y); await page.mouse.wheel(0, -300); assert.ok((await camera(me)).distance < round.distance);
  await page.mouse.down({ button: 'middle' }); await page.mouse.move(x + 50, y, { steps: 3 }); await page.mouse.up({ button: 'middle' }); assert.notDeepEqual((await camera(me)).at, round.at); await me.object('Cube').click(); await scene(me).press('f'); await until('it is in the middle', async () => { const [a, b] = await where(me, 0, 0, 0), m = await middle(me); return Math.hypot(a - m[0], b - m[1]) < 2; });
  // The little cross in the corner: from above, and without perspective.
  await me.button('Camera of this window').click(); await me.choose('From above'); await until('from above', async () => { const [a, b] = await where(me, 0, 0, 0), [c, d] = await where(me, 0, 5, 0); return Math.hypot(a - c, b - d) < 3; }); const box = await scene(me).boundingBox(); await page.mouse.click(box.x + box.width - 46, box.y + 46); assert.equal((await camera(me)).flat, !was.flat);
});

person('selecting in the picture: with a click, with Shift, with a frame', async me => {
  await me.newProject('Empty', 'Pick'); await me.make('Shapes', 'Cube'); await me.make('Shapes', 'Sphere'); await me.type('Position X', '-3'); const { page } = me, cube = await where(me, 0, 0, 0), ball = await where(me, -3, 0, 0), view = await scene(me).boundingBox(); await page.mouse.click(cube[0] - 4, cube[1] + 8); assert.deepEqual(await me.picked(), ['Cube']);
  await page.keyboard.down('Shift'); await page.mouse.click(ball[0], ball[1] + 8); await page.keyboard.up('Shift'); assert.deepEqual(await me.picked(), ['Cube', 'Sphere']); await page.mouse.click(view.x + 20, view.y + view.height - 20); assert.deepEqual(await me.picked(), []);
  await me.drag([Math.min(cube[0], ball[0]) - 60, Math.min(cube[1], ball[1]) - 60], [Math.max(cube[0], ball[0]) + 60, Math.max(cube[1], ball[1]) + 60]); assert.deepEqual(await me.picked(), ['Cube', 'Sphere']); await me.press('Delete'); assert.deepEqual(await me.names(), ['Main Camera', 'Sun']);
});

person('turning and changing the size with handles, in whole steps, and never mind', async me => {
  await me.newProject('Empty', 'Handles'); await me.make('Shapes', 'Cube'); const { page } = me, pull = async (part, dx, dy, o) => { const g = await grip(me, part); assert.ok(g, part); await me.drag(g, [g[0] + dx, g[1] + dy], o); }; await scene(me).focus(); await me.press('e'); assert.equal(await me.button('Turn (E)').getAttribute('aria-pressed'), 'true'); await pull('y', 60, 0); const turned = Number(await me.value('Rotation Y')); assert.ok(Math.abs(turned) > 3, `${turned}`); assert.equal(await me.value('Rotation X'), '0'); await me.press('Control+z'); assert.equal(await me.value('Rotation Y'), '0');
  await page.keyboard.down('Control'); await pull('y', 60, 0); await page.keyboard.up('Control'); const whole = Number(await me.value('Rotation Y')); assert.ok(whole && Math.abs(whole) % 15 === 0, `${whole}`); await me.press('Control+z');
  await me.press('r'); await pull('x', 50, 12); assert.notEqual(await me.value('Scale X'), '1'); assert.equal(await me.value('Scale Y'), '1'); await me.press('Control+z'); await pull('all', 60, -20); const [a, b] = [await me.value('Scale X'), await me.value('Scale Y')]; assert.equal(a, b); assert.notEqual(a, '1'); await me.press('Control+z');
  // Escape while pulling: as if nothing happened.
  await me.press('w'); await pull('y', 0, -70, { drop: false }); assert.notEqual(await me.ask(() => window.editor.ed.picked[0].transform.position.y), 0); await me.press('Escape'); await until('it is back', async () => await me.value('Position Y') === '0'); await page.mouse.up(); assert.equal(await me.value('Position Y'), '0'); await me.button('In whole steps').click(); await pull('y', 0, -70); const y = Number(await me.value('Position Y')); assert.ok(y > 0 && y % 0.5 === 0, `${y}`);
});

person('a text on the screen is pulled to its place and made wider', async me => {
  await me.newProject('Empty', 'Screen'); await me.make('On the screen', 'Text'); const { page } = me, box = () => me.ask(() => { const v = window.editor.viewport, r = v.box(v.graphic(window.editor.ed.picked[0])), e = v.el.getBoundingClientRect(); return [e.x + r.x, e.y + r.y, r.width, r.height]; }), [x, y, w, h] = await box(); await me.drag([x + w / 2, y + h / 2], [x + w / 2 + 40, y + h / 2 + 30]); const now = await box(); near(now[0], x + 40, 1.5); near(now[1], y + 30, 1.5);
  await me.drag([now[0] + w, now[1] + h / 2], [now[0] + w + 50, now[1] + h / 2]); const wide = await box(); near(wide[2], w + 50, 1.5); near(wide[0], now[0], 1.5); near(wide[3], h, 0.5); await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); assert.deepEqual(await box(), [x, y, w, h]);
});

person('a prefab that is opened is in the middle of the picture and selected, and the scene comes back as it was', async me => {
  const looks = () => me.ask(() => { const { goal: g } = window.editor.viewport.camera; return [g.at.x, g.at.y, g.at.z, g.yaw, g.pitch, g.distance].map(n => Math.round(n * 100) / 100); }), open = async () => { await me.file('Cube').dblclick(); await me.button('Back to the scene').waitFor(); };
  await me.newProject('Empty', 'Looks'); await me.make('Shapes', 'Cube'); await me.type('Position X', '40'); await me.rightClick(me.object('Cube'), 'Make prefab'); await me.object('Cube').click(); await me.page.getByRole('application', { name: 'Scene' }).press('f'); const scene = await looks();
  await open(); assert.deepEqual(await me.picked(), ['Cube']); assert.equal(await me.value('Name'), 'Cube'); const [x, y, z, , , far] = await looks(); assert.deepEqual([x, y, z], [0, 0, 0]); assert.ok(far > 1 && far < 6, String(far)); await me.page.mouse.move(...await middle(me)); await me.page.mouse.wheel(0, 300); const prefab = await looks(); assert.notEqual(prefab[5], far);
  await me.button('Back to the scene').click(); await me.object('Main Camera').waitFor(); assert.deepEqual(await looks(), scene); await open(); assert.deepEqual(await looks(), prefab, 'every scene and every prefab is remembered');
});
person('the menu of the picture, and a prefab that is dropped on something', async me => {
  await me.newProject('Empty', 'Drop'); const { page } = me, [x, y] = await middle(me); await page.mouse.click(x, y, { button: 'right' }); await me.choose('Shapes', 'Cube'); assert.deepEqual(await me.picked(), ['Cube']); await me.type('Scale X', '4'); await me.type('Scale Z', '4'); await me.make('Shapes', 'Sphere'); await me.rightClick(me.object('Sphere'), 'Make prefab'); await me.object('Sphere').click(); await me.press('Delete'); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube']);
  await me.drag(me.file('Sphere'), await where(me, 0.5, 0.5, 0.5)); assert.deepEqual(await me.picked(), ['Sphere']); near(Number(await me.value('Position Y')), 1, 0.02); near(Number(await me.value('Position X')), 0.5, 0.1);
});

person('playing: the game gets the keys and the mouse, waits, and goes on one picture at a time', async me => {
  await me.newProject('Empty', 'Playing'); await me.script('Keys', 'using UnityEngine;\npublic class Keys : MonoBehaviour\n{\n    public int pictures;\n    void Update()\n    {\n        pictures++;\n        if (Input.GetKeyDown(KeyCode.Delete)) Debug.Log("Key");\n        if (Input.GetMouseButtonDown(0)) { Cursor.lockState = CursorLockMode.Locked; Debug.Log("Mouse"); }\n        if (Input.GetAxis("Mouse X") > 0.2f) Debug.Log("To the right");\n    }\n}\n');
  await me.make('Empty'); await me.add('keys'); const { page } = me, count = () => me.ask(() => window.editor.ed.engine.scene.roots[2]._components[1].pictures), game = page.getByRole('group', { name: 'Game', exact: true }); await me.press('Control+p'); await me.button('Stop').waitFor(); await until('it runs', async () => await count() > 3); await me.press('Delete'); await me.console.getByText('Key', { exact: true }).waitFor(); assert.equal((await me.names()).length, 3, 'the key was for the game only');
  await game.click(); await me.console.getByText('Mouse', { exact: true }).waitFor(); await until('the mouse is caught', () => me.ask(() => !!document.pointerLockElement)); const b = await game.boundingBox(); await page.mouse.move(b.x + b.width / 2 + 90, b.y + b.height / 2, { steps: 5 }); await me.console.getByText('To the right').waitFor(); await me.ask(() => document.exitPointerLock());
  await me.button('Pause').click(); const n = await count(); await page.waitForTimeout(250); assert.equal(await count(), n); await me.button('One picture further').click(); assert.equal(await count(), n + 1); await me.button('Pause').click(); await until('it goes on', async () => await count() > n + 2); await me.press('Control+p'); await me.button('Play').waitFor(); assert.equal(await count(), 0); assert.equal(await me.tab('Game').getAttribute('aria-selected'), 'false', 'back to where one was before');
});

person('a script that never ends is stopped, and the editor goes on', async me => {
  await me.newProject('Empty', 'Endless'); await me.script('Forever', 'using UnityEngine;\npublic class Forever : MonoBehaviour\n{\n    void Update()\n    {\n        while (true) { transform.Rotate(0, 1, 0); }\n    }\n}\n'); await me.make('Shapes', 'Cube'); await me.add('forever'); await me.button('Play').click({ timeout: 20000 }); await me.console.getByText(/ran for too long/).waitFor({ timeout: 20000 }); const t = await me.ask(() => window.editor.ed.engine.clock.time); await until('the rest goes on', () => me.ask(t => window.editor.ed.engine.clock.time > t + 0.2, t), 3000); assert.equal(await me.inspector.getByLabel('Forever on').isChecked(), false); await me.button('Stop').click(); assert.equal(await me.inspector.getByLabel('Forever on').isChecked(), true); await me.button('Play').waitFor(); await me.make('Shapes', 'Sphere'); assert.deepEqual(await me.picked(), ['Sphere']);
});

person('a scene without a camera says so, and gets one', async me => {
  await me.newProject('Empty', 'Dark'); await me.object('Main Camera').click(); await me.press('Delete'); await me.tab('Game').click(); await me.button('Add a camera').click(); assert.deepEqual(await me.names(), ['Sun', 'Camera']); await until('the message is gone', async () => await me.page.getByText('There is no camera in this scene').isHidden());
});
