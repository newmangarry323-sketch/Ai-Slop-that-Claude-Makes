// Nothing gets lost: saving, coming back, files that are damaged, two windows, and finished games.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { close } from './harness.mjs';
import { editor, person, until } from './person.mjs';

after(close);
const projects = me => me.inside('Your projects'), list = me => projects(me).locator('li .what').allInnerTexts(), more = async (me, name, ...what) => { await projects(me).getByRole('button', { name: `More about ${name}`, exact: true }).click(); await me.choose(...what); }, home = async me => { await me.button('All projects').click(); await me.inside('New project').waitFor(); };
/** Lets a file fall onto the page, as if it came from the computer. */
const fall = (me, name, text) => me.ask(([n, t]) => { const d = new DataTransfer(); d.items.add(new File([t], n)); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); }, [name, text]);

person('a change and the page is loaded again right after it', async me => {
  await me.newProject('Empty', 'Quick'); await me.make('Shapes', 'Cube'); await me.type('Position X', '7'); await me.page.reload(); await me.ready(); await me.object('Cube').click(); assert.equal(await me.value('Position X'), '7');
  await me.makeFile('Script', 'Half'); const code = me.page.getByRole('textbox', { name: 'Code of Half.cs' }); await code.fill('// Not finished'); await me.page.reload(); await me.ready(); assert.equal(await me.page.getByRole('textbox', { name: 'Code of Half.cs' }).inputValue(), '// Not finished', 'and the tab is open again'); await me.saved();
});

person('a damaged project file: a message, and what is open stays as it is', async me => {
  await me.newProject('Empty', 'Mine'); await me.make('Shapes', 'Cube'); const at = me.page.url(); await fall(me, 'Broken.slopworks.json', '{"format": 1, "name": "Bro'); await me.toasts.getByText(/“Broken\.slopworks\.json” can’t be opened\. It is damaged.*wasn’t touched/).waitFor(); await fall(me, 'Other.slopworks.json', '{"cookies": 12}'); await me.toasts.getByText(/“Other\.slopworks\.json” can’t be opened\. This is not a Slopworks project/).waitFor(); assert.equal(me.page.url(), at); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube']); await me.make('Shapes', 'Sphere'); await me.saved();
  await home(me); assert.deepEqual(await list(me), ['Mine']); await me.page.getByLabel('Project file', { exact: true }).setInputFiles({ name: 'Broken.slopworks.json', mimeType: 'application/json', buffer: Buffer.from('nonsense') }); await me.toasts.getByText(/nonsense|damaged/).last().waitFor(); assert.deepEqual(await list(me), ['Mine']);
});

person('the start screen: other names, copies, deleting and Undo', async me => {
  await me.newProject('Empty', 'One'); await me.make('Shapes', 'Cube'); await home(me); assert.deepEqual(await list(me), ['One']); await more(me, 'One', 'Duplicate'); await until('there are two', async () => (await list(me)).length === 2); await more(me, 'One 2', 'Rename…'); await me.page.keyboard.type('Two'); await me.press('Enter'); await until('it has its name', async () => (await list(me)).includes('Two'));
  await more(me, 'One', 'Delete'); await until('it is gone', async () => (await list(me)).join() === 'Two'); await me.toasts.getByRole('button', { name: 'Undo' }).click(); await until('it is back', async () => (await list(me)).length === 2); for (const n of ['One', 'Two']) { await projects(me).getByRole('button', { name: new RegExp(`^${n}`) }).click(); await me.ready(); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube']); await home(me); }
  await me.newProject('Empty', 'One'); assert.equal(await me.page.title(), 'One 2 – Slopworks Engine', 'no two projects with the same name');
});

person('a project as a file, and back', async me => {
  await me.newProject('First person', 'Travel'); await me.make('Shapes', 'Cube'); const got = me.page.waitForEvent('download'); await me.menu('File', 'Save a copy as a file…'); const file = await got; assert.equal(file.suggestedFilename(), 'Travel.slopworks.json'); const names = await me.names(), files = await me.ask(() => window.editor.ed.project.all().map(r => r.path).sort()), buffer = await readFile(await file.path()); await home(me);
  await me.page.getByLabel('Project file', { exact: true }).setInputFiles({ name: 'Travel.slopworks.json', mimeType: 'application/json', buffer }); await me.ready(); assert.equal(await me.page.title(), 'Travel 2 – Slopworks Engine'); assert.deepEqual(await me.names(), names); assert.deepEqual(await me.ask(() => window.editor.ed.project.all().map(r => r.path).sort()), files); await me.button('Play').click(); await me.button('Stop').waitFor(); assert.deepEqual(await me.ask(() => window.editor.ed.log.map(l => l.text)), []);
});

person('the same project in two windows', async me => {
  await me.newProject('Empty', 'Twice'); await me.saved(); const two = await editor({ context: me.context, path: `/SlopworksEditor.html${new URL(me.page.url()).hash}` }), d = two.page.getByRole('dialog', { name: 'This project is already open' }); await d.getByRole('button', { name: 'Back to the projects' }).click(); await two.inside('New project').waitFor(); await projects(two).getByRole('button', { name: /^Twice/ }).click(); await d.getByRole('button', { name: 'Open it anyway' }).click(); assert.deepEqual(await two.names(), ['Main Camera', 'Sun']); assert.deepEqual(two.problems, []); await two.page.close();
});

person('when nothing can be saved', async me => {
  await me.newProject('Empty', 'Full'); await me.saved(); await me.ask(() => { const s = window.editor.shelf; window.write = s.write; s.write = () => Promise.reject(new Error('There is no room left.')); }); await me.make('Shapes', 'Cube'); const status = me.page.getByRole('status', { name: 'Saving' }); await status.getByText('Not saved').waitFor(); const got = me.page.waitForEvent('download'); await me.toasts.getByRole('button', { name: 'Save as a file' }).click(); const file = JSON.parse(await readFile(await (await got).path(), 'utf8')); assert.ok(file.assets.find(a => a.path === 'Scenes/Main.scene').text.includes('"Cube"'));
  await me.button('All projects').click(); const d = me.page.getByRole('dialog', { name: '“Full” couldn’t be saved' }); await d.getByText('There is no room left.').waitFor(); await d.getByRole('button', { name: 'Stay here' }).click(); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube']); await me.ask(() => { window.editor.shelf.write = window.write; }); await me.press('Control+s'); await me.saved(); await me.page.reload(); await me.ready(); assert.equal((await me.names()).length, 3);
});

person('the Windows program asks before it closes its window', async me => {
  await me.newProject('Empty', 'Closing'); await me.saved(); await me.make('Shapes', 'Cube'); assert.equal(await me.ask(() => window.editor.quit()), true); await me.page.reload(); await me.ready(); assert.deepEqual(await me.names(), ['Main Camera', 'Sun', 'Cube']);
  await me.ask(() => { window.editor.shelf.write = () => Promise.reject(new Error('There is no room left.')); }); await me.make('Shapes', 'Sphere'); const answer = me.ask(() => window.editor.quit()); await me.page.getByRole('dialog', { name: '“Closing” couldn’t be saved' }).getByRole('button', { name: 'Stay here' }).click(); assert.equal(await answer, false);
  await me.button('All projects').click(); await me.page.getByRole('button', { name: 'Leave without saving' }).click(); await me.inside('New project').waitFor(); assert.equal(await me.ask(() => window.editor.quit()), true, 'nothing is open');
});

person('two scenes: which one the finished game starts with, built and played', async me => {
  await me.newProject('Empty', 'Built'); await me.menu('File', 'New scene…'); await me.page.keyboard.type('Second'); await me.press('Enter'); await until('it is open', async () => (await me.names()).length > 0 && await me.ask(() => window.editor.ed.engine.scene.name) === 'Second'); await me.make('Shapes', 'Sphere'); await me.press('Control+b'); const d = me.page.getByRole('dialog', { name: 'Build the game' }); await d.getByLabel('Title').fill('Two scenes'); await d.getByRole('button', { name: 'Move Second up' }).click(); assert.match(await d.getByRole('listitem').first().innerText(), /Second\s+The game starts here/);
  const opened = me.context.waitForEvent('page'); await d.getByRole('button', { name: 'Build and play' }).click(); const game = await opened; await until('it plays', () => game.evaluate(() => window.game?.playing && window.game.scene.name === 'Second')); assert.equal(await game.title(), 'Two scenes'); await game.close(); assert.equal(await d.count(), 0); await me.press('Control+b'); assert.match(await d.getByRole('listitem').first().innerText(), /Second/, 'and it is remembered'); await me.press('Escape');
});

test('opened as a file from the disk, without any server', async () => {
  const me = await editor({ path: new URL('../../dist/SlopworksEditor.html', import.meta.url).href }); await me.newProject('Block world', 'Local'); await me.make('Shapes', 'Cube'); await me.saved(); await me.page.reload(); await me.ready(); assert.ok((await me.names()).includes('Cube')); await me.button('Play').click(); await me.button('Stop').waitFor(); await until('it plays', () => me.ask(() => window.editor.ed.engine.clock.time > 0.5), 20000); assert.deepEqual(me.problems, []); await me.page.close();
});
