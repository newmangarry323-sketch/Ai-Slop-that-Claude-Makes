// The Hierarchy and the Inspector: what a person does with objects and their values.
import { after } from 'node:test';
import assert from 'node:assert/strict';
import { close } from './harness.mjs';
import { person, until } from './person.mjs';

after(close);
/** The upper edge of a row, where something is dropped before it. */
const above = async row => { const b = await row.boundingBox(); return [b.x + 60, b.y + 3]; };

person('objects are put into each other and into another order', async me => {
  await me.newProject('Empty', 'Tree'); await me.make('Shapes', 'Cube'); await me.make('Shapes', 'Sphere'); await me.type('Position X', '4'); const { object } = me;
  await me.drag(object('Sphere'), object('Cube')); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube', 'Sphere']); assert.equal(await me.level('Sphere'), 2); assert.equal(await me.value('Position X'), '4', 'it stays where it is');
  await me.drag(object('Cube'), await above(object('Main Camera'))); assert.deepEqual(await me.names(), ['Cube', 'Sphere', 'Main Camera', 'Sun']);
  // Something can't be put into what is inside of it.
  await me.drag(object('Cube'), object('Sphere')); assert.deepEqual(await me.names(), ['Cube', 'Sphere', 'Main Camera', 'Sun']); assert.equal(await me.level('Sphere'), 2);
  await object('Cube').click(); await me.press('ArrowLeft'); assert.deepEqual(await me.names(), ['Cube', 'Main Camera', 'Sun']); await me.press('ArrowRight'); await me.press('ArrowDown'); assert.deepEqual(await me.picked(), ['Sphere']);
  await me.press('Control+z'); await me.press('Control+z'); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube', 'Sphere']); assert.equal(await me.level('Sphere'), 1);
});

person('several objects: selected, copied, renamed, deleted and brought back', async me => {
  await me.newProject('Empty', 'Several'); await me.make('Shapes', 'Cube'); await me.make('Shapes', 'Capsule'); const { object } = me; await object('Cube').click(); await object('Capsule').click({ modifiers: ['Control'] }); assert.deepEqual(await me.picked(), ['Cube', 'Capsule']);
  await me.type('Position Y', '3'); for (const n of ['Cube', 'Capsule']) { await object(n).click(); assert.equal(await me.value('Position Y'), '3'); }
  await object('Cube').click(); await object('Capsule').click({ modifiers: ['Shift'] }); await me.press('Control+d'); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube', 'Cube (1)', 'Capsule', 'Capsule (1)']); assert.deepEqual(await me.picked(), ['Cube (1)', 'Capsule (1)']);
  await me.press('Delete'); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube', 'Capsule']); await me.press('Control+z'); assert.equal((await me.names()).length, 6);
  await object('Cube (1)').click(); await me.press('F2'); await me.page.keyboard.type('Box'); await me.press('Escape'); assert.equal(await object('Cube (1)').count(), 1); await me.press('F2'); await me.page.keyboard.type('Box'); await me.press('Enter'); assert.equal(await object('Box').count(), 1); assert.equal(await me.value('Name'), 'Box');
  await me.press('Control+c'); await object('Capsule').click(); await me.press('Control+v'); assert.equal((await me.names()).filter(n => n.startsWith('Box')).length, 2);
});

person('searching in the Hierarchy', async me => {
  await me.newProject('Empty', 'Search'); await me.make('Shapes', 'Cube'); await me.make('Lights', 'Point light'); const search = me.page.getByRole('searchbox', { name: 'Search objects' }); await search.fill('cub'); assert.deepEqual(await me.names(), ['Cube']); await search.fill('light'); assert.deepEqual(await me.names(), ['Sun', 'Point light'], 'components are found as well'); await me.object('Sun').click(); await search.fill(''); assert.equal((await me.names()).length, 4); assert.deepEqual(await me.picked(), ['Sun']);
});

person('a colour is chosen, and one Undo takes it back', async me => {
  await me.newProject('Empty', 'Colour'); await me.object('Sun').click(); const color = me.field('Color'); await color.click(); const code = me.page.getByRole('textbox', { name: 'Colour code' }); await code.fill('#ff8800'); assert.equal(await color.getAttribute('data-value'), '#ff8800'); const area = await me.page.getByRole('slider', { name: 'Strength and brightness' }).boundingBox(); await me.drag([area.x + 40, area.y + 40], [area.x + area.width - 2, area.y + 2]); assert.match(await color.getAttribute('data-value'), /^#f/); await me.press('Escape'); assert.equal(await me.page.getByRole('dialog').count(), 0);
  assert.notEqual(await me.ask(() => window.editor.ed.engine.scene.roots[1]._components[1].color.b), 1); await me.press('Control+z'); assert.equal(await color.getAttribute('data-value'), '#ffffff');
});

person('numbers: typed, calculated, pulled at their name, changed with the arrow keys', async me => {
  await me.newProject('Empty', 'Numbers'); await me.object('Sun').click(); await me.type('Intensity', '2*1.5'); assert.equal(await me.value('Intensity'), '3'); const name = me.inspector.locator('.label', { hasText: /^Intensity$/ }), b = await name.boundingBox(); await me.drag([b.x + 10, b.y + 10], [b.x + 70, b.y + 10]); const pulled = Number(await me.value('Intensity')); assert.ok(pulled > 3.5, `${pulled}`);
  await me.press('Control+z'); assert.equal(await me.value('Intensity'), '3', 'the whole pull is one step'); await me.field('Intensity').click(); await me.press('ArrowUp'); assert.equal(await me.value('Intensity'), '3.1'); await me.press('Shift+ArrowUp'); assert.equal(await me.value('Intensity'), '4.1'); await me.type('Intensity', 'rubbish'); assert.equal(await me.value('Intensity'), '4.1');
  await me.type('Position X', '-12.75'); const fits = await me.field('Position X').evaluate(e => e.scrollWidth <= e.clientWidth); assert.ok(fits, 'numbers like -12.75 can be read'); await me.type('Rotation Y', '-30'); await me.type('Rotation X', '15'); assert.deepEqual([await me.value('Rotation X'), await me.value('Rotation Y')], ['15', '-30'], 'an angle stays as it was typed');
});

person('references and lists: chosen from a list, dropped, added, moved and removed', async me => {
  await me.newProject('Empty', 'Lists'); await me.make('Shapes', 'Cube'); await me.inspector.locator('button[aria-label^="Mesh: "]').click(); await me.page.keyboard.type('sph'); await me.press('Enter'); assert.equal(await me.chosen('Mesh'), 'Sphere');
  await me.makeFile('Material', 'Red'); await me.makeFile('Material', 'Blue'); await me.object('Cube').click(); await me.drag(me.file('Red'), me.inspector.locator('button[aria-label^="Materials 0: "]')); assert.equal(await me.chosen('Materials 0'), 'Red');
  await me.drag(me.file('Blue'), me.inspector.getByRole('button', { name: 'Materials', exact: true })); assert.equal(await me.chosen('Materials 1'), 'Blue'); const grips = me.inspector.getByRole('list', { name: 'Materials' }).locator('.grip'); await me.drag(grips.nth(1), await above(me.inspector.getByRole('listitem').nth(0))); assert.equal(await me.chosen('Materials 0'), 'Blue'); assert.equal(await me.chosen('Materials 1'), 'Red');
  await me.inspector.getByRole('listitem').nth(0).hover(); await me.inspector.getByRole('button', { name: 'Remove Materials 0' }).click(); assert.equal(await me.chosen('Materials 0'), 'Red'); assert.equal(await me.inspector.getByRole('listitem').count(), 1); await me.press('Control+z'); await me.press('Control+z'); assert.equal(await me.chosen('Materials 0'), 'Red'); assert.equal(await me.chosen('Materials 1'), 'Blue');
});

person('components: added, switched off, moved, copied, removed', async me => {
  const parts = async () => (await me.inspector.locator('section.part > header .what').allInnerTexts()).slice(1); await me.newProject('Empty', 'Parts'); await me.make('Shapes', 'Cube'); await me.add('rigidb'); assert.deepEqual(await parts(), ['Mesh filter', 'Mesh renderer', 'Box collider', 'Rigidbody']); await me.type('Mass', '7');
  const more = async (name, ...what) => { await me.inspector.getByRole('button', { name: `More about ${name}` }).click(); await me.choose(...what); }; await more('Rigidbody', 'Move up'); assert.deepEqual(await parts(), ['Mesh filter', 'Mesh renderer', 'Rigidbody', 'Box collider']); await more('Rigidbody', 'Copy values');
  await me.make('Shapes', 'Sphere'); await me.add('rigidbody'); assert.equal(await me.value('Mass'), '1'); await more('Rigidbody', 'Paste values'); assert.equal(await me.value('Mass'), '7'); await me.inspector.getByLabel('Mesh renderer on').uncheck(); assert.equal(await me.ask(() => window.editor.ed.picked[0]._components[2].enabled), false);
  await more('Mesh renderer', 'Remove'); assert.deepEqual(await parts(), ['Mesh filter', 'Sphere collider', 'Rigidbody']); await me.press('Control+z'); assert.equal((await parts()).length, 4); await more('Rigidbody', 'What does it do?'); assert.equal(await me.tab('Reference').getAttribute('aria-selected'), 'true'); await me.page.getByRole('heading', { name: 'Rigidbody' }).waitFor();
});

person('a button on the screen calls a script', async me => {
  await me.newProject('Empty', 'Button'); await me.script('Counter', 'using UnityEngine;\npublic class Counter : MonoBehaviour\n{\n    int n;\n    public void Count() { n++; Debug.Log("Pressed " + n); }\n}\n'); await me.make('On the screen', 'Button'); await me.add('counter'); await me.button('Add to On click').click(); await me.inspector.locator('button[aria-label^="On click 0 object: "]').click(); await me.page.keyboard.type('Button'); await me.press('Enter'); await me.inspector.getByRole('button', { name: 'On click 0 method' }).click(); await me.choose('Count').catch(() => me.page.getByRole('menuitemcheckbox', { name: 'Count' }).click());
  await me.button('Play').click(); await me.button('Stop').waitFor(); const game = me.page.getByRole('group', { name: 'Game', exact: true }); await game.click(); await me.console.getByText('Pressed 1').waitFor(); await game.click(); await me.console.getByText('Pressed 2').waitFor();
});

person('what a placed prefab has of its own is shown, and can be taken back or passed on', async me => {
  await me.newProject('Empty', 'Prefabs'); await me.make('Shapes', 'Cube'); await me.rightClick(me.object('Cube'), 'Make prefab'); await me.object('Cube').click(); await me.press('Control+d'); const open = me.inspector.getByRole('group', { name: 'Prefab' }); await me.type('Scale Y', '3'); await open.getByText('1 change').waitFor(); await open.getByRole('button', { name: 'More about this prefab' }).click(); await me.choose('Go back to the prefab'); assert.equal(await me.value('Scale Y'), '1');
  await me.type('Scale Y', '2'); await open.getByRole('button', { name: 'More about this prefab' }).click(); await me.choose('Apply changes to Cube'); await me.object('Cube').click(); assert.equal(await me.value('Scale Y'), '2');
  // Something that only the prefab can say.
  await me.add('rigidbody'); const d = me.page.getByRole('dialog'); await d.getByRole('button', { name: 'Open the prefab' }).click(); await me.hierarchy.getByRole('treeitem').first().waitFor(); assert.deepEqual(await me.names(), ['Cube']); await me.object('Cube').click(); await me.add('rigidbody'); await me.button('Back to the scene').click(); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube', 'Cube (1)']); for (const n of ['Cube', 'Cube (1)']) { await me.object(n).click(); await until('it has the new component', async () => await me.inspector.getByRole('group', { name: 'Rigidbody' }).count() === 1); }
});
