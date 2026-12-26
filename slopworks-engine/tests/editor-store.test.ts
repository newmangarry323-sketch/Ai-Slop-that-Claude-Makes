// How the editor keeps projects: saving by itself, and nothing lost when the page goes away too early.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Project, type Store } from '../src/engine';
import { type Changes, load, memoryShelf, type Shelf, Saver, type Saved } from '../src/editor/store';

let shelf: Shelf, notes: Map<string, string>, journal: Store, broken = '', writes: Changes[];
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
beforeEach(() => {
  const m = memoryShelf(); writes = []; broken = ''; shelf = { ...m, write: async c => { if (broken) throw new Error(broken); writes.push(c); await m.write(c); } }; notes = new Map();
  journal = { getItem: k => notes.get(k) ?? null, setItem: (k, v) => { if (v.length > 5000) throw new Error('full'); notes.set(k, v); }, removeItem: k => void notes.delete(k) };
});
const info = (id = 'p1'): Saved => ({ id, name: 'One', changed: 0, settings: new Project().settings }), start = async (id = 'p1') => { const p = new Project(), s = new Saver(shelf, journal, p, info(id), 10); return { p, s }; };
const paths = async (id = 'p1') => (await load(shelf, journal, id))!.project.all().map(r => `${r.path}=${r.text ?? [...r.bytes!]}`);

test('changes save themselves a moment later, only what changed, and once for many changes', async () => {
  const { p, s } = await start(), a = p.add('A.txt', '1'), b = p.add('B.png', new Uint8Array([1, 2])); assert.equal(s.state, 'waiting'); assert.equal(writes.length, 0); await wait(30); assert.equal(s.state, 'saved'); assert.equal(writes.length, 1); assert.deepEqual(await paths(), ['A.txt=1', 'B.png=1,2']);
  p.write(a.id, '2'); p.write(a.id, '3'); p.move(b.id, 'C.png'); await wait(30); assert.equal(writes.length, 2); p.write(a.id, '4'); await wait(30); assert.deepEqual(writes[2].files.map(f => f.path), ['A.txt']); p.remove(b.id); await s.flush(); assert.deepEqual(writes[3].gone, [b.id]); assert.deepEqual(await paths(), ['A.txt=4']);
});
test('the name and the settings are saved as well', async () => {
  const { p, s } = await start(); p.name = 'Two'; p.settings.title = 'Two!'; p.settings.scenes = ['x']; s.note({ camera: 5 }); s.touch(); await s.flush(); const got = await load(shelf, journal, 'p1'); assert.equal(got!.project.name, 'Two'); assert.equal(got!.project.settings.title, 'Two!'); assert.deepEqual(got!.info.view, { camera: 5 }); assert.ok(got!.info.changed > 0);
  assert.deepEqual((await shelf.projects()).map(p => p.name), ['Two']);
});
test('what was changed while it was being saved is saved too', async () => {
  let go = () => { }; const slow = { ...shelf, write: async (c: Changes) => { await new Promise<void>(r => go = r); await shelf.write(c); } }, p = new Project(), s = new Saver(slow, journal, p, info(), 5), said: string[] = []; s.changed = () => said.push(s.state); const a = p.add('A.txt', '1'); await wait(15); assert.equal(s.state, 'saving'); p.write(a.id, '2'); go(); await wait(15); go(); await wait(15); assert.equal(s.state, 'saved'); assert.deepEqual(await paths(), ['A.txt=2']); assert.deepEqual(said, ['waiting', 'saving', 'waiting', 'saving', 'saved']);
});
test('when saving fails it says so, keeps everything, and tries again', async () => {
  const { p, s } = await start(), said: string[] = []; s.changed = () => said.push(s.state); broken = 'The disk is full.'; const a = p.add('A.txt', '1'); await wait(20); assert.equal(s.state, 'failed'); assert.equal(s.error, 'The disk is full.'); broken = ''; p.write(a.id, '2'); await wait(40); assert.equal(s.state, 'saved'); assert.deepEqual(await paths(), ['A.txt=2']); assert.deepEqual(said, ['waiting', 'saving', 'failed', 'waiting', 'saving', 'saved']);
});
test('leaving too early: the changes wait in the browser’s notes until the project is opened again', async () => {
  const { p, s } = await start(), a = p.add('A.txt', 'old'), b = p.add('B.txt', 'b'); await s.flush(); p.write(a.id, 'new'); p.remove(b.id); p.add('C.png', new Uint8Array([7, 8])); assert.equal(s.leave(), true); s.end(); await wait(30); assert.deepEqual((await shelf.read('p1')).map(r => r.text), ['old', 'b'], 'nothing more was saved'); assert.equal(notes.size, 1);
  assert.deepEqual(await paths(), ['A.txt=new', 'C.png=7,8']); assert.equal(notes.size, 0); assert.deepEqual(await paths(), ['A.txt=new', 'C.png=7,8'], 'and from now on they are saved');
});
test('nothing to save, nothing to note; too much to note, and the page has to ask', async () => {
  const { p, s } = await start(); assert.equal(s.leave(), true); assert.equal(notes.size, 0); const a = p.add('A.txt', 'x'.repeat(9000)); assert.equal(s.leave(), false); await s.flush(); assert.equal(s.leave(), true); p.write(a.id, 'y'); s.leave(); assert.equal(notes.size, 1); await s.flush(); assert.equal(notes.size, 0, 'saved after all, so the note is old');
});
test('notes that can’t be read don’t keep a project from opening', async () => { const { p, s } = await start(); p.add('A.txt', '1'); await s.flush(); for (const k of ['{', '5', '{"files":3}']) { notes.set('slopworks:unsaved:p1', k); assert.deepEqual(await paths(), ['A.txt=1']); } });
test('projects can be deleted, and unknown ones are null', async () => { const { p, s } = await start(); p.add('A.txt', '1'); await s.flush(); const other = await start('p10'); other.p.add('B.txt', '2'); await other.s.flush(); await shelf.remove('p1'); assert.equal(await load(shelf, journal, 'p1'), null); assert.deepEqual(await paths('p10'), ['B.txt=2']); assert.equal((await shelf.projects()).length, 1); });
