// Projects as folders, and finished games in one file.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileProject, connect } from '../src/csharp/host';
import { Engine, GameObject, jsonText, type LogEntry, Project } from '../src/engine';
import { gamePage } from '../src/player/export';
import { readFolder, writeFolder } from '../tools/folder';

let dir = ''; beforeEach(t => { dir = mkdtempSync(join(tmpdir(), 'slop-')); (t as { after?(f: () => void): void }).after?.(() => rmSync(dir, { recursive: true, force: true })); });
const put = (path: string, content: string | Uint8Array) => { mkdirSync(join(dir, path, '..'), { recursive: true }); writeFileSync(join(dir, path), content); };

test('files that people may read are written with one line for each small thing', () => {
  const data = { name: 'Lamp', position: [1, 2.5, -3], parts: [{ id: '1', type: 'Light', data: { color: '#ffffff', range: 10 } }, { id: '2', type: 'Something with a long name', data: { text: 'x'.repeat(90), list: [1, 2, 3] } }], empty: {}, none: null };
  const text = jsonText(data); assert.deepEqual(JSON.parse(text), data); assert.ok(text.endsWith('}\n')); const lines = text.split('\n'); assert.ok(lines.includes('  "position": [1, 2.5, -3],'), text); assert.ok(lines.includes('    { "id": "1", "type": "Light", "data": { "color": "#ffffff", "range": 10 } },'), text); assert.ok(lines.includes('  "empty": {},')); assert.ok(lines.every(l => l.length < 130));
  assert.equal(jsonText({ a: undefined, b: 1 }), '{ "b": 1 }\n'); assert.equal(jsonText([]), '[]\n'); assert.equal(jsonText(Object.assign([], { 2: 'a' })), '[null, null, "a"]\n');
});
test('a folder is a project: files are known by their paths', () => {
  put('project.json', JSON.stringify({ format: 1, name: 'Tiny', settings: { title: 'Tiny game', scenes: ['Scenes/Main.scene'] } })); put('Scenes/Main.scene', '{"settings":{},"objects":[]}'); put('Scripts/A.cs', 'class A { }'); put('Textures/Dot.png', new Uint8Array([137, 80, 78, 71])); put('.DS_Store', 'x'); put('Textures/.hidden', 'x');
  const p = new Project(readFolder(dir)); assert.equal(p.name, 'Tiny'); assert.equal(p.settings.title, 'Tiny game'); assert.deepEqual(p.settings.gravity, [0, -9.81, 0]);
  assert.deepEqual(p.all().map(r => [r.id, r.path]), ['Scenes/Main.scene', 'Scripts/A.cs', 'Textures/Dot.png'].map(f => [f, f])); assert.equal(p.record('Scripts/A.cs')!.text, 'class A { }'); assert.deepEqual([...p.record('Textures/Dot.png')!.bytes!], [137, 80, 78, 71]); assert.deepEqual(readFolder(dir + '/').assets.map(a => a.path), p.all().map(r => r.path), 'with a slash at the end'); assert.deepEqual(p.scenes().map(r => r.id), ['Scenes/Main.scene']);
});
test('a project that was changed in the editor can become a folder again', () => {
  const p = new Project(); p.name = 'Back'; p.settings.title = 'Back'; p.add('Scripts/B.cs', 'class B { }', 'Scripts/B.cs'); p.add('Pictures/New.png', new Uint8Array([1, 2, 3]), 'x7k2', { filter: 'Point' }); p.add('Old name.mat', '{}', 'Materials/Wall.mat');
  put('Scripts/Gone.cs', 'old'); put('README.md', 'about it'); put('project.json', JSON.stringify({ format: 1, name: 'Back', settings: {} }));
  const names = writeFolder(dir, p.toJSON()); assert.deepEqual(names.sort(), ['Old name.mat', 'Pictures/New.png', 'Scripts/B.cs', 'project.json']);
  assert.deepEqual(readdirSync(join(dir, 'Scripts')), ['B.cs'], 'files that were removed are gone'); assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), 'about it', 'what the project doesn’t know stays');
  const again = new Project(readFolder(dir)); assert.deepEqual(again.toJSON(), p.toJSON());
});
test('a folder without project.json, or with a damaged one, says so', () => { assert.throws(() => readFolder(dir), /project\.json/); put('project.json', '{ oops'); assert.throws(() => readFolder(dir), /project\.json/); });

const parts = (html: string) => ({ data: JSON.parse(/<script type="application\/json" id="game">([\s\S]*?)<\/script>/.exec(html)![1]) as { project: ReturnType<Project['toJSON']>; program: Parameters<typeof connect>[1]; scene: string }, code: /<script>([\s\S]*?)<\/script>/.exec(html)![1] });
const small = () => {
  const p = new Project(); p.settings.title = 'Cats & <dogs>'; p.add('Hello.cs', 'using UnityEngine; public class Hello : MonoBehaviour { public string words; void Start() { Debug.Log(words); } }', 'hello'); p.add('Note.txt', 'ends with </script> and <!-- too', 'note');
  p.add('Main.scene', JSON.stringify({ settings: {}, objects: [{ id: '1', name: 'thing', components: [{ id: '2', type: 'Hello', script: 'Hello.cs', data: { words: 'It runs' } }] }] }), 'main'); return p;
};
test('a finished game is one page with everything in it', () => {
  const p = small(), html = gamePage(p, compileProject(p), 'console.log("</script>", "<!-- x")'), { data, code } = parts(html);
  assert.ok(html.startsWith('<!doctype html>')); assert.match(html, /<title>Cats &amp; &lt;dogs&gt;<\/title>/); assert.equal(code.includes('</script'), false); assert.equal(new Function('console', code).toString().includes('<!--'), false); let said: string[] = []; new Function('console', code)({ log: (...a: string[]) => { said = a; } }); assert.deepEqual(said, ['</script>', '<!-- x']);
  assert.deepEqual(data.project.assets.map(a => a.path), ['Main.scene', 'Note.txt'], 'without the C# files'); assert.equal(data.project.assets[1].text, 'ends with </script> and <!-- too'); assert.equal(data.scene, 'main'); assert.equal(html.match(/<\/script>/g)!.length, 2); assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/, 'it needs nothing from the internet');
  const engine = new Engine(new Project(data.project)), logs: LogEntry[] = []; engine.on('log', l => logs.push(l)); connect(engine, data.program); engine.start(data.scene); engine.frame(0.02); assert.deepEqual(logs.map(l => l.text), ['It runs']); assert.ok(engine.scene.roots[0] instanceof GameObject);
});
test('a game without a scene, or with mistakes in it, is refused', () => {
  const p = small(); p.remove('main'); assert.throws(() => gamePage(p, compileProject(p), ''), /scene/); const q = small(); q.write('hello', 'class {'); assert.throws(() => gamePage(q, compileProject(q), ''), /Hello\.cs:1/);
});
