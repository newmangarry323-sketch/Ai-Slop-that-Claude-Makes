// The Project window, the Console and the code: what a person does with files and scripts.
import { after } from 'node:test';
import assert from 'node:assert/strict';
import { close } from './harness.mjs';
import { person, until } from './person.mjs';
import { deflateSync, crc32 } from 'node:zlib';

after(close);
/** A picture of two by two dots, as a .png file. */
const DOTS = (() => { const part = (type, data) => { const n = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(body)); return Buffer.concat([n, body, c]); }; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0])), part('IDAT', deflateSync(Buffer.from([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 0]))), part('IEND', Buffer.alloc(0))]); })();
const folder = (me, name) => me.files.getByRole('treeitem', { name, exact: true }), shown = me => me.files.getByRole('option').evaluateAll(l => l.map(e => e.getAttribute('aria-label')));
const lines = me => me.console.getByRole('option').evaluateAll(l => l.map(e => e.querySelector('.what').textContent)), cursor = code => code.evaluate(t => t.value.slice(0, t.selectionStart).split('\n').length);

person('folders and files are made, moved, renamed, copied, deleted and brought back', async me => {
  const { page, file } = me; await me.newProject('Empty', 'Files'); await me.files.getByRole('button', { name: 'New', exact: true }).click(); await me.choose('Folder'); await page.keyboard.type('Stuff'); await me.press('Enter'); assert.deepEqual(await shown(me), ['Scenes', 'Stuff']);
  await me.makeFile('Material', 'Red'); assert.deepEqual(await shown(me), ['Red']); await me.drag(file('Red'), folder(me, 'Stuff')); assert.deepEqual(await shown(me), []); await folder(me, 'Stuff').click(); assert.deepEqual(await shown(me), ['Red']);
  await file('Red').click(); await me.press('F2'); await page.keyboard.type('Crimson'); await me.press('Enter'); assert.deepEqual(await shown(me), ['Crimson']); await me.press('Control+z'); assert.deepEqual(await shown(me), ['Red']);
  await file('Red').click(); await me.press('Control+d'); assert.deepEqual(await shown(me), ['Red', 'Red 1']); await me.press('Delete'); assert.deepEqual(await shown(me), ['Red']); await me.toasts.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await shown(me), ['Red', 'Red 1']);
  await me.rightClick(folder(me, 'Stuff'), 'Rename'); await page.keyboard.type('Things'); await me.press('Enter'); assert.deepEqual(await shown(me), ['Red', 'Red 1']); await me.drag(folder(me, 'Things'), folder(me, 'Materials')); assert.equal(await folder(me, 'Things').getAttribute('aria-level'), '3');
  await me.rightClick(folder(me, 'Materials'), 'Delete'); assert.equal(await folder(me, 'Things').count(), 0); await me.press('Control+z'); await folder(me, 'Things').click(); assert.deepEqual(await shown(me), ['Red', 'Red 1']);
});

person('new files go where they belong', async me => {
  await me.newProject('Empty', 'Places'); const paths = () => me.ask(() => window.editor.ed.project.all().map(r => r.path).sort());
  await me.makeFile('Material', 'Red'); await me.makeFile('Script', 'Ball'); await me.makeFile('Sound', 'Ping'); await folder(me, 'Scenes').click(); await me.makeFile('Physics material', 'Ice'); assert.deepEqual(await paths(), ['Materials/Ice.physmat', 'Materials/Red.mat', 'Scenes/Main.scene', 'Scripts/Ball.cs', 'Sounds/Ping.sound'], 'the folder that is open is the usual place for something else');
  await me.make('Shapes', 'Cube'); await folder(me, 'Scripts').click(); await me.drag(me.object('Cube'), me.files.getByRole('listbox')); assert.ok((await paths()).includes('Prefabs/Cube.prefab'), 'and so does an object that is dropped there');
  await folder(me, 'Places').click(); await me.files.getByRole('button', { name: 'New', exact: true }).click(); await me.choose('Folder'); await me.page.keyboard.type('Level 2'); await me.press('Enter'); await folder(me, 'Level 2').click(); await me.makeFile('Script', 'Door'); assert.ok((await paths()).includes('Level 2/Door.cs'), 'a folder of one’s own');
});
person('with the keyboard through files and folders', async me => {
  await me.newProject('First person', 'Keys'); await folder(me, 'Keys').click(); const all = await shown(me); await me.files.getByRole('option').first().click(); assert.ok(all.includes('Scenes') && all.includes('Scripts'));
  await me.press('End'); await me.press('Enter'); const inside = await shown(me); assert.ok(inside.length, 'the last folder is open'); await me.press('ArrowRight'); assert.equal(await me.files.locator('.grid [aria-selected=true]').count(), 1); await me.press('Backspace'); assert.deepEqual(await shown(me), all);
});

person('files from the computer, and those that can’t be used', async me => {
  await me.newProject('Empty', 'Import'); await me.files.getByLabel('Files to import').setInputFiles([{ name: 'Dots.png', mimeType: 'image/png', buffer: DOTS }, { name: 'letter.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }]); await me.toasts.getByText(/letter\.docx.*can’t be used here/).waitFor(); await me.file('Dots').waitFor(); await me.inspector.getByText('2 × 2 pixels').waitFor();
  await me.make('Shapes', 'Cube'); const view = await me.page.getByRole('application', { name: 'Scene' }).boundingBox(); await me.drag(me.file('Dots'), [view.x + view.width / 2, view.y + view.height / 2]); await me.object('Cube').click(); assert.equal(await me.chosen('Materials 0'), 'Dots');
  await me.files.getByLabel('Files to import').setInputFiles([{ name: 'Torn.png', mimeType: 'image/png', buffer: DOTS.subarray(0, 40) }]); await me.console.getByText(/Torn\.png' can't be read as a picture/).waitFor();
});

person('searching for files', async me => {
  await me.newProject('First person', 'Find'); const search = me.page.getByRole('searchbox', { name: 'Search files' }); await search.fill('.cs'); const all = await shown(me); assert.ok(all.includes('FirstPersonController'), all.join()); await search.fill('nothing like this'); await me.files.getByText('No file has this name.').waitFor(); await search.press('Escape'); assert.equal(await search.inputValue(), '');
});

person('the Console: what is said often stands there once, and leads to the place', async me => {
  await me.newProject('Empty', 'Console'); const code = await me.script('Loud', 'using UnityEngine;\n\npublic class Loud : MonoBehaviour\n{\n    void Start()\n    {\n        Debug.Log("Hello"); Debug.LogWarning("Careful");\n    }\n\n    void Update()\n    {\n        Transform nobody = null;\n        nobody.Rotate(0, 1, 0);\n    }\n}\n');
  await me.object('Sun').click(); await me.add('loud'); await me.button('Play').click(); const mistake = me.console.getByRole('option', { name: /Loud\.cs:13/ }); await mistake.waitFor(); await until('it is counted', async () => Number(await mistake.locator('b').innerText()) > 5); assert.equal((await lines(me)).length, 3); assert.ok(await me.ask(() => window.editor.ed.playing), 'the game goes on');
  await mistake.getByRole('button', { name: 'Loud.cs:13' }).click(); // while new messages come in all the time
  assert.equal(await me.tab('Loud.cs').getAttribute('aria-selected'), 'true'); assert.equal(await cursor(code), 13); await me.button('Stop').click(); await me.button('Play').waitFor();
  await me.console.getByRole('button', { name: 'Mistakes' }).click(); assert.deepEqual(await lines(me), ['Hello', 'Careful']); await me.page.getByRole('searchbox', { name: 'Search messages' }).fill('care'); assert.deepEqual(await lines(me), ['Careful']); await me.console.getByRole('button', { name: 'Clear' }).click(); await until('it is empty', async () => !(await lines(me)).length);
  await me.page.getByRole('searchbox', { name: 'Search messages' }).fill(''); await me.console.getByRole('button', { name: 'Mistakes' }).click(); await me.button('Play').click(); await mistake.waitFor(); await me.object('Main Camera').click(); await mistake.click(); assert.equal(await me.console.getByRole('button', { name: 'Scripts/Loud.cs:13' }).count(), 2, 'the place, and the way there'); await me.console.getByRole('button', { name: 'Show “Sun”' }).click(); assert.deepEqual(await me.picked(), ['Sun']);
});

person('writing code: suggestions, notes, lines that move, finding and replacing', async me => {
  await me.newProject('Empty', 'Code'); const { page } = me, code = await me.script('Walk', 'using UnityEngine;\n\npublic class Walk : MonoBehaviour\n{\n    void Update()\n    {\n        \n    }\n}\n'), line = async n => (await code.inputValue()).split('\n')[n - 1];
  await me.press('Control+Home'); for (let i = 0; i < 6; i++) await me.press('ArrowDown'); await me.press('End'); await page.keyboard.type('transform.Tra'); const offers = page.getByRole('listbox', { name: 'Suggestions' }); assert.equal(await offers.getByRole('option').first().getAttribute('aria-label'), 'Translate'); await me.press('Enter'); await page.keyboard.type('(0, 0, 1);'); assert.equal(await line(7), '        transform.Translate(0, 0, 1);');
  await me.press('Control+/'); assert.equal(await line(7), '        // transform.Translate(0, 0, 1);'); await me.press('Control+/'); await me.press('Control+d'); assert.equal(await line(8), await line(7)); await page.keyboard.type(' // again'); await me.press('Alt+ArrowUp'); assert.match(await line(7), /again$/); await me.press('Shift+Tab'); assert.match(await line(7), /^ {4}transform/); await me.press('Control+z'); assert.match(await line(7), /^ {8}transform/);
  await me.press('Control+f'); await page.keyboard.type('translate'); await me.page.getByText('1 of 2').or(me.page.getByText('2 of 2')).first().waitFor(); await me.press('Escape'); await me.press('Control+h'); await page.getByRole('textbox', { name: 'Find', exact: true }).fill('Translate'); await page.getByRole('textbox', { name: 'Replace with' }).fill('Rotate'); await me.button('Replace all').click(); assert.equal((await code.inputValue()).split('Rotate').length, 3); assert.equal(await me.ask(() => window.editor.ed.project.scripts()[0].text.includes('Translate')), false);
  await me.press('Escape'); await code.press('Control+Home'); await me.press('ArrowDown'); await me.press('ArrowDown'); await me.press('End'); await me.press('F1'); await page.getByRole('heading', { name: 'MonoBehaviour' }).first().waitFor();
});

person('a mistake is marked where it is, and the message goes when it is corrected', async me => {
  await me.newProject('Empty', 'Wrong'); await me.makeFile('Script', 'Bad'); const code = me.page.getByRole('textbox', { name: 'Code of Bad.cs' }); await code.fill('using UnityEngine;\n\npublic class Bad : MonoBehaviour\n{\n    public int speed = "fast";\n}\n'); await me.console.getByText(/Bad\.cs:5/).waitFor(); await me.button('Play').click(); const toast = me.toasts.getByText(/mistake/); await toast.waitFor(); assert.equal(await me.page.locator('.gutter b.error').innerText(), '5');
  await code.fill('using UnityEngine;\n\npublic class Bad : MonoBehaviour\n{\n    public int speed = 5;\n}\n'); await until('no mistakes', async () => await me.console.getByText(/Bad\.cs:5/).count() === 0); await me.button('Play').click(); await me.button('Stop').waitFor(); assert.equal(await toast.count(), 0, 'the message is gone');
});

person('a script gets another name, and stays where it was', async me => {
  await me.newProject('Empty', 'Rename'); await me.script('Spin', 'using UnityEngine;\npublic class Spin : MonoBehaviour\n{\n    public float speed = 90;\n}\n'); await me.object('Sun').click(); await me.add('spin'); await me.type('Speed', '12'); await me.file('Spin').click(); await me.press('F2'); await me.page.keyboard.type('Turn'); await me.press('Enter'); assert.equal(await me.tab('Turn.cs').count(), 1); await me.object('Sun').click(); assert.equal(await me.value('Speed'), '12'); await me.button('Play').click(); await me.button('Stop').waitFor(); assert.equal(await me.value('Speed'), '12');
});
