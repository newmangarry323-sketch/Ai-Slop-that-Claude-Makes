// The whole way through the editor, as a person would go: from an empty project to a finished game.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { close, open, shots } from './harness.mjs';
import { editor, until } from './person.mjs';

after(close);
const SPIN = `using UnityEngine;

public class Spin : MonoBehaviour
{
    public float speed = 90;

    void Update()
    {
        transform.Rotate(0, speed * Time.deltaTime, 0)
    }
}
`;

test('from an empty project to a finished game', async () => {
  const me = await editor(), { page, object } = me; await me.newProject('Empty', 'My first game'); assert.deepEqual(await me.names(), ['Main Camera', 'Sun']);

  // A cube, moved with its red arrow, there and back again.
  await me.menu('Object', 'Shapes', 'Cube'); assert.equal(await object('Cube').getAttribute('aria-selected'), 'true'); assert.equal(await me.value('Position X'), '0'); const grip = await me.ask(() => window.editor.viewport.grip('x')); assert.ok(grip, 'there is a red arrow'); await me.drag(grip, [grip[0] + 90, grip[1]]);
  const x = Number(await me.value('Position X')); assert.ok(Math.abs(x) > 0.3, `moved by ${x}`); assert.equal(await me.value('Position Y'), '0'); await page.keyboard.press('Control+z'); assert.equal(await me.value('Position X'), '0'); await page.keyboard.press('Control+y'); assert.equal(Number(await me.value('Position X')), x);
  await me.type('Position Y', '1+1'); assert.equal(await me.value('Position Y'), '2');

  // A script with a mistake in it.
  await me.files.getByRole('button', { name: 'New' }).click(); await me.choose('Script'); await page.keyboard.type('Spin'); await page.keyboard.press('Enter'); const code = page.getByRole('textbox', { name: 'Code of Spin.cs' }); await code.waitFor(); await code.fill(SPIN); await me.console.getByText(/Spin\.cs:9/).waitFor(); await me.button('Play').click(); await me.toasts.getByText(/mistake/).waitFor(); assert.equal(await me.button('Stop').count(), 0);
  await code.press('Control+Home'); for (let i = 0; i < 8; i++) await code.press('ArrowDown'); await code.press('End'); await code.press(';'); await until('no mistakes', async () => await me.console.getByText(/Spin\.cs:9/).count() === 0);

  // Onto the cube, and played. What is changed while playing is gone afterwards.
  await object('Cube').click(); await me.button('Add component').click(); await page.keyboard.type('spin'); await page.keyboard.press('Enter'); assert.equal(await me.value('Speed'), '90'); await me.button('Play').click(); await me.button('Stop').waitFor(); await until('it turns', async () => Number(await me.value('Rotation Y')) !== 0); await me.type('Speed', '5'); assert.equal(await me.value('Speed'), '5'); await me.button('Stop').click(); assert.equal(await me.value('Speed'), '90'); assert.equal(await me.value('Rotation Y'), '0');

  // A prefab, placed twice more.
  await me.rightClick(object('Cube'), 'Make prefab'); await me.file('Cube').waitFor(); await me.tab('Scene').click(); const view = await page.getByRole('application', { name: 'Scene' }).boundingBox(); for (const k of [0.3, 0.7]) await me.drag(me.file('Cube'), [view.x + view.width * k, view.y + view.height * 0.7]); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube', 'Cube (1)', 'Cube (2)']); await me.shot('editor-way');

  // Saved by itself, and there again.
  await me.saved(); await page.reload(); await me.ready(); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube', 'Cube (1)', 'Cube (2)']); await object('Cube (2)').click(); assert.equal(await me.value('Speed'), '90');

  // The finished game runs on its own.
  await me.button('Build').click(); const d = page.getByRole('dialog'), got = page.waitForEvent('download'); await d.getByRole('button', { name: 'Build', exact: true }).click(); const file = await got; assert.equal(file.suggestedFilename(), 'My first game.html'); await writeFile(join(shots, '../built.html'), await readFile(await file.path())); assert.deepEqual(me.problems, []); await page.close();
  const game = await open('/built.html'); await until('the game runs', () => game.page.evaluate(() => window.game?.playing && window.game.clock.time > 0.2)); assert.equal(await game.page.evaluate(() => window.game.scene.roots.length), 5); assert.deepEqual(game.problems, []); await game.page.close();
});

test('in the smallest window of the Windows program nothing covers anything', async () => {
  const me = await editor({ width: 800, height: 500 }); await me.newProject('Empty', 'Small'); const covered = () => me.ask(() => [...document.querySelectorAll('.window > header button, .window > header h2, .top button')].filter(b => b.offsetParent && !b.disabled).filter(b => { const r = b.getBoundingClientRect(), at = [[r.left + 5, r.top + r.height / 2], [r.right - 5, r.top + r.height / 2]].map(([x, y]) => document.elementFromPoint(x, y)); return !at.every(e => b.contains(e)); }).map(b => b.getAttribute('aria-label') ?? b.textContent));
  await me.shot('editor-small'); assert.deepEqual(await covered(), []); await me.page.close();
});

test('Slopcraft Z opens and plays in the editor', async () => {
  const me = await editor(), { page } = me; await me.inside('Samples').getByRole('button', { name: /^Slopcraft Z/ }).click(); await me.ready(); await me.button('Play').click(); await me.button('Stop').waitFor(); await until('it plays', () => me.ask(() => window.editor.ed.engine.clock.time > 1), 20000); await me.shot('editor-slopcraft'); await me.button('Stop').click(); await me.button('Play').waitFor(); assert.deepEqual(await me.ask(() => window.editor.ed.log.filter(l => l.level !== 'log').map(l => l.text)), []); assert.deepEqual(me.problems, []); await page.close();
});
