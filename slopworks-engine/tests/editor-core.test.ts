// The editor without its windows: what a person does in it, and that every step can be taken back.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Color, Vector3 } from '../src/math/index';
import { AudioSource, BoxCollider, Camera, GameObject, infoOf, Light, type Material, MeshRenderer, MissingScript, Project, ready, Rigidbody, Text } from '../src/engine';
import { Editor, type Say } from '../src/editor/editor';
import { emptyProject } from '../src/editor/start';

/* eslint-disable @typescript-eslint/no-explicit-any */
await ready;
let ed: Editor, said: Say[];
const open = (p = emptyProject('Test')) => { ed = new Editor(p); said = []; ed.on('say', s => said.push(s)); ed.open(p.scenes()[0].id); return ed; };
beforeEach(() => { open(); });
const roots = () => ed.engine.scene.roots.map(g => g._name).join(' '), all = () => [...ed.engine.scene.objects()].map(g => g._name).join(' '), get = (name: string) => [...ed.engine.scene.objects()].find(g => g._name === name)!, steps = () => ed.history.done.map(s => s.name);
const file = () => ed.project.record(ed.doc)!.text!, picked = () => ed.picked.map(g => g._name).join(' '), script = (g: GameObject, name: string) => g._components.find(c => c.constructor.name === name) as any;
const xyz = (v: Vector3) => [v.x, v.y, v.z];
const problems = () => ed.log.filter(l => l.level !== 'log').map(l => `${l.file}:${l.line} ${l.text}`), play = (n: number) => { for (let i = 0; i < n; i++) ed.frame(0.02); };
/** Takes everything back and does it all again. Both times, the files have to be exactly as they were. */
function backAndForth() {
  const now = () => JSON.stringify(ed.project.toJSON()), after = now(), n = ed.history.done.length; const states: string[] = []; for (let i = 0; i < n; i++) { states.push(now()); assert.equal(ed.undo(), true); } const start = now(); for (let i = 0; i < n; i++) { ed.redo(); assert.equal(now(), states[n - 1 - i], ed.history.next!.name); } assert.equal(now(), after); for (let i = 0; i < n; i++) ed.undo(); assert.equal(now(), start); for (let i = 0; i < n; i++) ed.redo();
}

test('a new project has a scene with a camera and a sun', () => { assert.equal(roots(), 'Main Camera Sun'); assert.ok(get('Main Camera').GetComponent(Camera)); assert.equal(get('Main Camera').tag, 'MainCamera'); assert.equal(get('Sun').GetComponent(Light)!.type, 1); assert.deepEqual(ed.project.settings.scenes, [ed.doc]); assert.equal(ed.undo(), false); });

// --- objects ------------------------------------------------------------------------------

test('making things', () => {
  const c = ed.create('Cube')!; assert.equal(picked(), 'Cube'); assert.ok(c.GetComponent(BoxCollider)); ed.create('Cube'); assert.equal(roots(), 'Main Camera Sun Cube Cube (1)'); ed.pick([c]); const e = ed.create('Empty', c)!; assert.equal(e.transform.parent, c.transform); assert.deepEqual(steps(), ['Create Cube', 'Create Cube', 'Create Empty']);
  ed.undo(); ed.undo(); assert.equal(roots(), 'Main Camera Sun Cube'); assert.equal(picked(), 'Cube'); ed.undo(); assert.equal(picked(), ''); ed.redo(); assert.equal(picked(), 'Cube'); backAndForth();
});
test('everything in the menu can be made, and draws no complaint', () => { for (const m of ed.things()) assert.ok(ed.create(m.name), m.name); assert.ok(all().includes('Block world')); assert.deepEqual(problems(), []); assert.ok(get('Text').GetComponent(Text)!.text); backAndForth(); });
test('changing something is one step, and typing in one field too', () => {
  const c = ed.create('Cube')!; ed.commit('Nothing'); assert.equal(steps().length, 1, 'nothing changed, so nothing to take back'); for (const x of [1, 12, 123]) { c.transform.localPosition = new Vector3(x, 0, 0); ed.commit('Position', 'px'); } assert.deepEqual(steps(), ['Create Cube', 'Position']); ed.undo(); assert.equal(c.transform.localPosition.x, 0); ed.redo(); assert.equal(c.transform.localPosition.x, 123); assert.match(file(), /123/);
});
test('duplicating, deleting, cutting and pasting', () => {
  const a = ed.create('Empty')!, b = ed.create('Cube', a)!; a._name = 'A'; b._name = 'B'; b.transform.localPosition = new Vector3(0, 5, 0); a.transform.localPosition = new Vector3(1, 0, 0); ed.commit('Set up'); ed.pick([a, b]); ed.duplicate(); assert.equal(all(), 'Main Camera Sun A B A (1) B'); assert.equal(picked(), 'A (1)'); // B went along with A
  ed.pick([b]); ed.duplicate(); assert.equal(all(), 'Main Camera Sun A B B (1) A (1) B'); ed.pick([b]); ed.copy(); ed.pick([get('Sun')]); ed.paste(); assert.equal(get('Sun').transform.childCount, 0); assert.equal(roots(), 'Main Camera Sun B A A (1)'); assert.deepEqual(xyz(ed.picked[0].transform.position).map(Math.round), [1, 5, 0], 'it stays where it was');
  ed.pick([get('A'), b]); ed.delete(); assert.equal(all(), 'Main Camera Sun B A (1) B'); assert.equal(picked(), ''); ed.pick([get('B')]); ed.cut(); assert.equal(roots(), 'Main Camera Sun A (1)'); ed.paste(); ed.paste(); assert.equal(roots(), 'Main Camera Sun A (1) B B (1)'); backAndForth();
});
test('what is copied can be put into another scene', () => { const c = ed.create('Cube')!; c.AddComponent(Rigidbody)!.mass = 7; ed.commit('Mass'); ed.copy(); ed.newScene('Two'); ed.paste(); assert.equal(get('Cube').GetComponent(Rigidbody)!.mass, 7); });
test('moving in the tree keeps things where they are in the world', () => {
  const a = ed.create('Empty')!, b = ed.create('Cube')!, c = ed.create('Sphere')!; a.transform.localPosition = new Vector3(3, 0, 0); a.transform.localScale = new Vector3(2, 2, 2); b.transform.localPosition = new Vector3(5, 0, 0); ed.commit('Set up'); ed.move([b, c], a, 0); assert.deepEqual(a.transform._kids.map(k => k._go), [b, c]); assert.equal(b.transform.position.x, 5); assert.equal(b.transform.localPosition.x, 1);
  ed.move([c], a, 0); assert.deepEqual(a.transform._kids.map(k => k._go), [c, b]); ed.move([a], b); assert.equal(a.transform.parent, null, 'not into itself'); ed.move([b], null, 0); assert.equal(roots(), 'Cube Main Camera Sun Empty'); ed.move([get('Sun')], null, 0); assert.equal(roots(), 'Sun Cube Main Camera Empty'); ed.move([get('Sun')], null, 3); assert.equal(roots(), 'Cube Main Camera Sun Empty'); backAndForth();
});
test('adding, removing and reordering components', () => {
  const c = ed.create('Cube')!; ed.addComponent([c], 'Rigidbody'); assert.ok(c.GetComponent(Rigidbody)); ed.addComponent([c], 'Rigidbody'); assert.equal(said.length, 1); assert.match(said[0].text, /already has/); assert.equal(steps().length, 2); const names = () => get('Cube')._components.map(c => infoOf(c)!.name).join(' '); assert.equal(names(), 'Transform MeshFilter MeshRenderer BoxCollider Rigidbody');
  ed.shiftComponent(c.GetComponent(Rigidbody)!, -1); assert.equal(names(), 'Transform MeshFilter MeshRenderer Rigidbody BoxCollider'); ed.removeComponents([get('Cube').GetComponent(BoxCollider)!]); assert.equal(names(), 'Transform MeshFilter MeshRenderer Rigidbody'); ed.undo(); assert.equal(names(), 'Transform MeshFilter MeshRenderer Rigidbody BoxCollider'); backAndForth();
  ed.removeComponents([get('Cube').GetComponent(Rigidbody)!]); ed.addComponent([get('Cube'), get('Sun')], 'AudioSource'); assert.ok(get('Sun')._components.some(c => infoOf(c)!.name === 'AudioSource'));
});

// --- scripts --------------------------------------------------------------------------------------

test('a script: written, wrong, mended, used', () => {
  const s = ed.newFile('Script', 'Scripts', 'Spin')!; assert.equal(s.path, 'Scripts/Spin.cs'); assert.match(s.text!, /class Spin : MonoBehaviour/); ed.compile(); assert.equal(ed.problems.length, 0); const c = ed.create('Cube')!; ed.addComponent([c], 'Spin', s.path); assert.ok(script(get('Cube'), 'Spin'));
  ed.type(s.id, 'using UnityEngine;\npublic class Spin : MonoBehaviour\n{\n    public float speed = 90;\n    void Update() { transform.Rotate(0, speed * Time.deltaTime, 0) }\n}\n'); ed.compile(); assert.equal(ed.problems.length, 1); assert.equal(ed.problems[0].line, 5); assert.equal(ed.broken, true); assert.ok(script(get('Cube'), 'Spin'), 'the last one that worked is still there');
  assert.equal(ed.play(), false); assert.equal(ed.playing, false); assert.match(said.pop()!.text, /mistake/); ed.type(s.id, ed.project.record(s.id)!.text!.replace(', 0) }', ', 0); }')); assert.equal(ed.play(), true); assert.equal(ed.broken, false); play(50); assert.ok(Math.abs(get('Cube').transform.eulerAngles.y - 90) < 3); ed.stop(); assert.equal(get('Cube').transform.eulerAngles.y, 0); assert.deepEqual(problems(), []);
});
test('a script gets a new field: old values stay, and other objects aren’t touched', () => {
  const s = ed.newFile('Script', 'Scripts', 'Spin')!; ed.type(s.id, 'using UnityEngine;\npublic class Spin : MonoBehaviour { public float speed = 90; public GameObject friend; }'); ed.compile(); const c = ed.create('Cube')!, o = ed.create('Sphere')!; ed.addComponent([c], 'Spin', s.path); script(c, 'Spin').speed = 5; script(c, 'Spin').friend = o; ed.commit('Speed'); ed.pick([c]);
  ed.type(s.id, 'using UnityEngine;\npublic class Spin : MonoBehaviour { public float speed = 90; public GameObject friend; public string word = "hi"; }'); ed.compile(); const n = script(get('Cube'), 'Spin'); assert.deepEqual([n.speed, n.friend, n.word], [5, o, 'hi']); assert.equal(get('Sphere'), o); assert.equal(picked(), 'Cube'); assert.equal(ed.picked[0], get('Cube')); ed.undo(); assert.equal(script(get('Cube'), 'Spin').speed, 90);
});
test('a project with a script that never worked keeps what was set on it', () => {
  const s = ed.newFile('Script', '', 'Spin')!; ed.compile(); const c = ed.create('Cube')!; ed.addComponent([c], 'Spin', s.path); ed.type(s.id, s.text!.replace('{', '{ public int lives = 3;')); ed.compile(); script(get('Cube'), 'Spin').lives = 8; ed.commit('Lives'); const good = ed.project.record(s.id)!.text!; ed.type(s.id, 'class {'); const saved = ed.project.toJSON();
  open(new Project(JSON.parse(JSON.stringify(saved)))); assert.ok(get('Cube').GetComponent(MissingScript)); get('Cube')._name = 'Box'; ed.commit('Name'); ed.type(s.id, good); ed.compile(); assert.equal(script(get('Box'), 'Spin').lives, 8);
});

// --- playing ----------------------------------------------------------------------------------------------

test('changes while playing are gone afterwards, and are no steps', () => {
  const c = ed.create('Cube')!; ed.addComponent([c], 'Rigidbody'); const was = file(); ed.pick([c]); let news = 0; ed.on('play', () => news++); assert.equal(ed.play(), true); assert.equal(picked(), 'Cube'); assert.equal(ed.picked[0], get('Cube')); play(50); assert.ok(get('Cube').transform.position.y < -2); get('Cube').GetComponent(Rigidbody)!.mass = 9; ed.commit('Mass'); ed.create('Sphere'); assert.ok(get('Sphere')); assert.equal(steps().length, 2);
  ed.stop(); assert.equal(all(), 'Main Camera Sun Cube'); assert.equal(get('Cube').transform.position.y, 0); assert.equal(get('Cube').GetComponent(Rigidbody)!.mass, 1); assert.equal(picked(), 'Cube'); assert.equal(file(), was); assert.equal(news, 2); assert.equal(ed.undo(), true);
});
test('pause, step, and scripts that pause or quit', () => {
  const s = ed.newFile('Script', '', 'Ending')!; ed.type(s.id, 'using UnityEngine;\npublic class Ending : MonoBehaviour { public int n; void Update() { n++; if (n == 5) Debug.Break(); if (n == 8) Application.Quit(); } }'); const g = ed.create('Empty')!; ed.compile(); ed.addComponent([g], 'Ending', s.path); const n = () => script(get('Empty'), 'Ending').n;
  ed.play(); play(3); ed.pause(); play(5); assert.equal(n(), 3); ed.step(); assert.equal(n(), 4); assert.equal(ed.paused, true); ed.pause(); play(10); assert.equal(n(), 5); assert.equal(ed.paused, true); ed.pause(); play(10); assert.equal(ed.playing, false); assert.equal(n(), 0); ed.play(); assert.equal(ed.paused, false); assert.equal(n(), 0); ed.stop();
});
test('scripts that change while playing count from the next time on', () => {
  ed.clearOnPlay = false; const s = ed.newFile('Script', '', 'Say')!, code = (word: string) => `using UnityEngine;\npublic class Say : MonoBehaviour { static int times; void Start() { times++; Debug.Log("${word} " + times); } }`; ed.type(s.id, code('one')); const g = ed.create('Empty')!; ed.compile(); ed.addComponent([g], 'Say', s.path); ed.play(); play(2); ed.type(s.id, code('two')); ed.compile(); play(2); ed.stop(); ed.play(); play(2); ed.stop(); assert.deepEqual(ed.log.map(l => l.text), ['one 1', 'two 1']);
});

// --- prefabs --------------------------------------------------------------------------------------------------

test('a prefab: made, placed, changed in its own window, and all of them follow', () => {
  const c = ed.create('Cube')!; c._name = 'Coin'; c.transform.localPosition = new Vector3(1, 2, 3); ed.commit('Name'); const scene = ed.doc, r = ed.makePrefab([c])!; assert.equal(r[0].path, 'Prefabs/Coin.prefab'); const two = ed.place(r[0].id, new Vector3(5, 0, 0))!; assert.equal(picked(), 'Coin (1)', 'names of placed ones are counted'); assert.equal(two.transform.position.x, 5); assert.deepEqual(steps().slice(-2), ['Make prefab Coin', 'Place Coin']);
  ed.open(r[0].id); assert.equal(ed.inPrefab, true); assert.equal(roots(), 'Coin'); assert.deepEqual(xyz(get('Coin').transform.localPosition), [0, 0, 0]); ed.addComponent([get('Coin')], 'Rigidbody'); ed.create('Sphere', get('Coin')); ed.create('Capsule'); assert.equal(all(), 'Coin Sphere Capsule', 'in a prefab, everything is in its one object'); ed.back(); assert.equal(ed.doc, scene); assert.equal(all(), 'Main Camera Sun Coin Sphere Capsule Coin (1) Sphere Capsule'); assert.ok(two._dead); for (const g of ed.engine.scene.roots.slice(2)) assert.ok(g.GetComponent(Rigidbody)); backAndForth();
});
test('changes on a placed prefab: shown, taken over, or taken back', () => {
  const c = ed.create('Cube')!, id = ed.makePrefab([c])![0].id, b = ed.place(id)!; b.GetComponent(BoxCollider)!.isTrigger = true; b.transform.localScale = new Vector3(3, 3, 3); ed.commit('Set up'); ed.revertPrefab([b]); assert.equal(ed.picked[0].GetComponent(BoxCollider)!.isTrigger, false); assert.equal(ed.picked[0].transform.localScale.x, 1); assert.equal(ed.picked[0]._name, 'Cube (1)', 'the name isn’t taken back'); ed.undo(); const again = ed.engine.scene.roots[3]; assert.equal(again.GetComponent(BoxCollider)!.isTrigger, true);
  ed.applyPrefab(again); assert.equal(ed.engine.scene.roots[2].GetComponent(BoxCollider)!.isTrigger, true); assert.equal(ed.engine.scene.roots[2].transform.localScale.x, 3); assert.equal(roots(), 'Main Camera Sun Cube Cube (1)'); assert.equal(JSON.parse(ed.project.record(id)!.text!).name, 'Cube', 'the prefab keeps its name'); ed.pick([ed.engine.scene.roots[3]]); ed.unpackPrefab(ed.picked); assert.equal(ed.picked[0]._prefab, ''); ed.addComponent(ed.picked, 'Rigidbody'); assert.ok(ed.picked[0].GetComponent(Rigidbody)); backAndForth();
});
test('files can be dropped on objects', () => {
  const c = ed.create('Cube')!, look = c.GetComponent(MeshRenderer)!, { project } = ed; project.add('Scripts/Spin.cs', 'using UnityEngine; public class Spin : MonoBehaviour { public float speed = 3; }'); const mat = ed.newFile('Material', 'Materials', 'Red')!, sound = ed.newFile('Sound', 'Sounds', 'Bang')!, slip = ed.newFile('Physics material', 'Materials', 'Ice')!; ed.compile(); const id = (p: string) => project.at(p)!.id;
  assert.equal(ed.giveFile(id('Scripts/Spin.cs'), c), true); assert.equal(infoOf(c._components.at(-1)!)!.name, 'Spin'); assert.equal(ed.giveFile(mat.id, c), true); assert.equal(look.sharedMaterial, project.get(mat.id)); assert.equal(ed.giveFile(sound.id, c), true); assert.equal(c.GetComponent(AudioSource)!.clip, project.get(sound.id)); assert.equal(ed.giveFile(slip.id, c), true); assert.equal(c.GetComponent(BoxCollider)!.sharedMaterial, project.get(slip.id));
  assert.deepEqual(steps().slice(-4), ['Add Spin', 'Material Red', 'Sound Bang', 'Physics material Ice']); backAndForth(); const e = ed.create('Empty')!; said.length = 0; assert.equal(ed.giveFile(mat.id, e), false); assert.match(said[0].text, /no Mesh renderer/);
});
test('a picture that is dropped on an object becomes a material', () => {
  const a = ed.create('Cube')!, b = ed.create('Cube')!, { project } = ed, r = project.add('Textures/Wood.png', new Uint8Array([1, 2, 3])); assert.equal(ed.giveFile(r.id, a), true); const m = project.at('Materials/Wood.mat')!; assert.ok(m); const used = a.GetComponent(MeshRenderer)!.sharedMaterial!; assert.equal(used._asset, m.id); assert.equal(used.mainTexture, project.get(r.id)); assert.equal(ed.giveFile(r.id, b), true); assert.equal(b.GetComponent(MeshRenderer)!.sharedMaterial, used); assert.equal(project.all().filter(x => x.path.endsWith('.mat')).length, 1); backAndForth();
});
test('a new script is put on what is selected, as one step', () => {
  const c = ed.create('Cube')!, n = c._components.length, r = ed.newScript('Jump high', [c])!; assert.equal(r.path, 'Scripts/Jump high.cs'); assert.equal(infoOf(get('Cube')._components.at(-1)!)!.name, 'JumpHigh'); assert.equal(picked(), 'Cube'); assert.equal(steps().at(-1), 'Create Jump high'); backAndForth(); ed.undo(); assert.equal(ed.project.at(r.path), undefined); assert.equal(get('Cube')._components.length, n);
  ed.type(ed.newFile('Script', 'Scripts', 'Bad')!.id, 'class {'); said.length = 0; const made = ed.newScript('Fine', [get('Cube')])!; assert.ok(ed.project.record(made.id)); assert.match(said[0].text, /mistakes/); assert.equal(picked(), 'Cube');
});
test('values can be copied from one component to others', () => {
  const [a, b, c] = ['Cube', 'Cube', 'Cube'].map(n => ed.create(n)!), box = (g: GameObject) => g.GetComponent(BoxCollider)!; box(a).center = new Vector3(1, 2, 3); box(a).isTrigger = true; ed.commit('Set'); ed.copyComponent(box(a), [box(b), box(c)]); for (const g of [b, c]) { assert.deepEqual(xyz(box(g).center), [1, 2, 3]); assert.equal(box(g).isTrigger, true); } assert.notEqual(box(b).center, box(a).center); assert.equal(steps().at(-1), 'Paste Box collider'); backAndForth();
});
test('old messages are gone when the game starts, but not its first ones', () => {
  ed.project.add('Scripts/Hello.cs', 'using UnityEngine; public class Hello : MonoBehaviour { void Awake() { Debug.Log("hello"); } }'); ed.compile(); const c = ed.create('Cube')!; ed.addComponent([c], 'Hello', 'Scripts/Hello.cs'); const texts = () => ed.log.map(l => l.text); ed.engine.log('log', 'old'); ed.play(); assert.deepEqual(texts(), ['hello']); ed.stop(); assert.deepEqual(texts(), ['hello']); ed.clearOnPlay = false; ed.play(); assert.deepEqual(texts(), ['hello', 'hello']);
});
test('one value goes back to what the prefab says', () => {
  const c = ed.create('Cube')!, id = ed.makePrefab([c])![0].id, a = ed.place(id)!, b = ed.place(id)!; for (const g of [a, b]) { const box = g.GetComponent(BoxCollider)!; box.isTrigger = true; box.center = new Vector3(0, 1, 0); } ed.commit('Set up'); ed.revertField([a, b].map(g => g.GetComponent(BoxCollider)!), 'isTrigger');
  for (const g of ed.engine.scene.roots.slice(3)) { const box = g.GetComponent(BoxCollider)!; assert.equal(box.isTrigger, false); assert.equal(box.center.y, 1); } assert.equal(steps().at(-1), 'Back to the prefab’s value'); backAndForth();
});
test('values can be set back to what they are on a new one', () => {
  const c = ed.create('Cube')!; ed.addComponent([c], 'Rigidbody'); const r = c.GetComponent(Rigidbody)!; r.mass = 9; r.useGravity = false; ed.commit('Mass'); ed.resetField([r], 'mass'); assert.equal(r.mass, 1); assert.equal(r.useGravity, false); ed.resetComponents([r]); assert.equal(r.useGravity, true); assert.deepEqual(steps().slice(-2), ['Reset Mass', 'Reset Rigidbody']); backAndForth();
});
test('what a placed prefab is made of can only be changed in the prefab', () => {
  const c = ed.create('Cube')!, k = ed.create('Sphere', c)!; ed.makePrefab([c]); const n = steps().length, locked: GameObject[] = []; ed.on('locked', g => locked.push(g)); ed.addComponent([c], 'Rigidbody'); ed.create('Empty', c); ed.move([get('Sun')], c); ed.move([k], null); ed.pick([k]); ed.delete(); ed.removeComponents([c.GetComponent(BoxCollider)!]); assert.deepEqual(locked, [c, c, c, c, c, c]); assert.equal(steps().length, n); assert.equal(all(), 'Main Camera Sun Cube Sphere'); ed.pick([k]); ed.duplicate(); assert.equal(locked.length, 7); ed.pick([c]); ed.duplicate(); assert.equal(all(), 'Main Camera Sun Cube Sphere Cube (1) Sphere'); assert.ok(ed.picked[0]._prefab);
});
test('a prefab can’t be put into itself', () => { const c = ed.create('Cube')!, id = ed.makePrefab([c])![0].id; ed.open(id); assert.equal(ed.place(id), null); assert.match(said.pop()!.text, /itself/); assert.equal(all(), 'Cube'); });
test('from a prefab, Play starts the scene it was opened from', () => { const c = ed.create('Cube')!, scene = ed.doc, id = ed.makePrefab([c])![0].id; ed.open(id); ed.play(); assert.equal(ed.engine.scene.roots.length, 3); ed.stop(); assert.equal(ed.doc, scene); });

// --- files -----------------------------------------------------------------------------------------------------

test('materials: made, changed, used, deleted and brought back', () => {
  const r = ed.newFile('Material', 'Materials', 'Gold')!, m = ed.project.get(r.id) as Material, c = ed.create('Cube')!; assert.equal(r.path, 'Materials/Gold.mat'); m.color = new Color(1, 0.8, 0, 1); ed.editAsset(m, 'Colour', 'c'); m.color = new Color(1, 0.7, 0, 1); ed.editAsset(m, 'Colour', 'c'); assert.equal(ed.project.get(r.id), m); assert.deepEqual(steps(), ['Create Gold', 'Create Cube', 'Colour']);
  c.GetComponent(MeshRenderer)!.sharedMaterial = m; ed.commit('Material'); ed.undo(); ed.undo(); assert.equal(c.GetComponent(MeshRenderer)!.sharedMaterial!.name, 'Default material'); ed.redo(); ed.redo(); assert.ok(Math.abs(c.GetComponent(MeshRenderer)!.sharedMaterial!.color.g - 0.7) < 1e-6); ed.deleteFiles([r.id]); assert.equal(ed.project.all().some(f => f.path.includes('Gold')), false); assert.equal(c.GetComponent(MeshRenderer)!.sharedMaterial, null); ed.undo(); assert.ok(Math.abs(c.GetComponent(MeshRenderer)!.sharedMaterial!.color.g - 0.7) < 1e-6); backAndForth();
});
test('a picture that a material uses, which a prefab uses, which is in the scene', () => {
  const mat = ed.newFile('Material', '', 'M')!, m = ed.project.get(mat.id) as Material, c = ed.create('Cube')!; c.GetComponent(MeshRenderer)!.sharedMaterial = m; ed.commit('Material'); const prefab = ed.makePrefab([c])![0]; m.metallic = 0.5; ed.editAsset(m, 'Metal'); ed.undo(); const now = get('Cube').GetComponent(MeshRenderer)!.sharedMaterial!; assert.equal(now.metallic, 0); assert.equal(now, ed.project.get(mat.id)); assert.equal((ed.project.get(prefab.id) as GameObject).GetComponent(MeshRenderer)!.sharedMaterial, now);
});
test('renaming, moving, folders', () => {
  const a = ed.newFile('Material', 'Materials', 'A')!, b = ed.newFile('Material', 'Materials', 'A')!; assert.equal(b.path, 'Materials/A 1.mat'); ed.renameFile(a.id, 'Red'); assert.equal(a.path, 'Materials/Red.mat'); assert.equal(ed.project.get(a.id)!.name, 'Red'); ed.renameFile(b.id, 'Red'); assert.equal(b.path, 'Materials/A 1.mat'); assert.match(said.pop()!.text, /already/); ed.renameFile(b.id, 'a/b'); assert.match(said.pop()!.text, /\//); ed.renameFile(b.id, '  '); assert.equal(b.path, 'Materials/A 1.mat');
  assert.deepEqual(ed.folders(), ['Materials', 'Scenes']); ed.newFolder('Materials', 'Metal'); assert.deepEqual(ed.folders(), ['Materials', 'Materials/Metal', 'Scenes']); ed.moveFiles([a.id, b.id], 'Materials/Metal'); assert.equal(a.path, 'Materials/Metal/Red.mat'); ed.renameFolder('Materials', 'Stuff'); assert.equal(a.path, 'Stuff/Metal/Red.mat'); assert.deepEqual(ed.folders(), ['Scenes', 'Stuff', 'Stuff/Metal']); ed.moveFolder('Stuff/Metal', ''); assert.deepEqual(ed.folders(), ['Metal', 'Scenes', 'Stuff']); ed.moveFolder('Metal', 'Metal'); ed.newFolder('', 'Empty'); ed.deleteFolder('Metal'); assert.equal(ed.project.record(a.id), undefined); assert.deepEqual(ed.folders(), ['Empty', 'Scenes', 'Stuff']); backAndForth();
});
test('copies of files', () => { const a = ed.newFile('Material', 'M', 'A')!, m = ed.project.get(a.id) as Material; m.metallic = 0.25; ed.editAsset(m, 'Metal'); const [b] = ed.duplicateFiles([a.id]); assert.equal(b.path, 'M/A 1.mat'); assert.equal((ed.project.get(b.id) as Material).metallic, 0.25); assert.deepEqual(ed.pickedFiles, [b.id]); const s = ed.newFile('Script', '', 'Spin')!, [t] = ed.duplicateFiles([s.id]); assert.equal(t.path, 'Spin1.cs'); assert.match(t.text!, /class Spin1 /); ed.compile(); assert.deepEqual(ed.problems, []); });
test('files from outside', () => { const got = ed.importFiles([{ name: 'a.png', bytes: new Uint8Array([1]) }, { name: 'b.txt', bytes: new TextEncoder().encode('hé') }, { name: 'c.psd', bytes: new Uint8Array([1]) }], 'Art'); assert.deepEqual(got.map(r => r.path), ['Art/a.png', 'Art/b.txt']); assert.equal(got[1].text, 'hé'); assert.match(said.pop()!.text, /c\.psd.*\.png/s); assert.equal(steps().length, 1); });
test('deleting the open scene, or the last one', () => { const one = ed.doc; ed.newScene('Two'); const two = ed.doc; assert.deepEqual(ed.project.settings.scenes, [one, two]); ed.deleteFiles([two]); assert.equal(ed.doc, one); assert.deepEqual(ed.project.settings.scenes, [one]); ed.undo(); assert.deepEqual(ed.project.settings.scenes, [one, two]); ed.deleteFiles([one, two]); assert.match(said.pop()!.text, /last scene/); assert.ok(ed.project.record(one)); });
test('names of scripts make good class names', () => { for (const [name, cls] of [['Player', 'Player'], ['my player', 'MyPlayer'], ['2nd try!', '_2ndTry'], ['Übung', 'Übung'], ['class', 'Class']]) assert.match(ed.newFile('Script', '', name)!.text!, new RegExp(`class ${cls} :`)); ed.compile(); assert.deepEqual(ed.problems, []); });
test('settings can be taken back too', () => { ed.change('Title', () => { ed.project.settings.title = 'New'; ed.project.settings.layers[8] = 'Enemies'; }); assert.deepEqual(steps(), ['Title']); ed.undo(); assert.equal(ed.project.settings.title, 'Test'); assert.equal(ed.project.settings.layers[8], undefined); ed.redo(); assert.equal(ed.project.settings.title, 'New'); });

// --- one line of steps for everything ----------------------------------------------------------------------------

test('undo goes back to the scene where it happened', () => { const one = ed.doc; ed.create('Cube'); ed.newScene('Two'); ed.create('Sphere'); ed.undo(); assert.equal(roots(), 'Main Camera Sun'); ed.undo(); assert.equal(ed.doc, one, 'the second scene is gone'); ed.undo(); assert.equal(roots(), 'Main Camera Sun'); ed.redo(); assert.equal(roots(), 'Main Camera Sun Cube'); ed.redo(); ed.redo(); assert.equal(roots(), 'Main Camera Sun Sphere'); backAndForth(); });
test('not while playing', () => { ed.create('Cube'); ed.play(); assert.equal(ed.undo(), false); assert.match(said.pop()!.text, /Stop/); ed.stop(); assert.equal(ed.undo(), true); });
test('typed code isn’t lost when the step before it is taken back', () => { const s = ed.newFile('Script', '', 'Spin')!; ed.type(s.id, '// all my work'); ed.undo(); assert.equal(ed.project.record(s.id), undefined); ed.redo(); assert.equal(ed.project.record(s.id)!.text, '// all my work'); });
test('a scene file that is damaged is not overwritten', () => { const r = ed.project.add('Scenes/Bad.scene', '{"objects": [', 'bad'), one = ed.doc; assert.equal(ed.open('bad'), false); assert.equal(ed.doc, one); assert.match(said.pop()!.text, /damaged/); ed.create('Cube'); assert.equal(r.text, '{"objects": ['); });
/** How long a change and its undo take in a scene with this many objects. (The fastest of several, because other programs only ever make it slower.) */
function stepTime(objects: number): number {
  for (let i = 0; i < objects; i++) new GameObject('N' + i).AddComponent(BoxCollider); ed.commit('Many'); const g = get('N5'), fastest = (f: (i: number) => void) => { let ms = Infinity; for (let i = 0; i < 5; i++) { const t = performance.now(); f(i); ms = Math.min(ms, performance.now() - t); } return ms; };
  const change = fastest(i => { g.transform.localPosition = new Vector3(i + 1, 0, 0); ed.commit('Move'); }), undo = fastest(() => ed.undo()); assert.equal(get('N5'), g); ed.newScene(`With ${objects}`); return change + undo;
}
// How long a step takes depends on the computer. That four times as many objects take about four times as long doesn't: 16 times would be a mistake.
test('thousands of objects are no problem', () => { stepTime(500); const few = stepTime(500), many = stepTime(2000); assert.ok(many < few * 9, `${many} ms for a step with 2000 objects, ${few} ms with 500`); });
