// The projects one can begin with. People learn from them, so they have to work without a single message.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { Vector3 } from '../src/math/index';
import { GameObject, InputSystem, KeyCode, Project, ready, Rigidbody, Screen, setScreenSize, UiSystem, VoxelWorld } from '../src/engine';
import { Editor } from '../src/editor/editor';
import { emptyProject } from '../src/editor/start';
import { art } from '../tools/index';
import { toPng } from '../tools/png';
import { readFolder } from '../tools/folder';
import { Paper } from './paper';

await ready;
let ed: Editor;
const load = (name: string) => readFolder(`templates/${name}`), names = readdirSync('templates');
function open(name: string) { ed = new Editor(new Project(load(name))); setScreenSize(1280, 720); ed.engine.part(UiSystem).surface = new Paper(); assert.ok(ed.open(ed.project.settings.scenes[0])); return ed; }
const play = (seconds: number) => { for (let i = 0; i < seconds * 50; i++) ed.frame(0.02); }, key = (k: number, down: boolean) => ed.engine.part(InputSystem).key(k, down), hold = (k: number, s: number) => { key(k, true); play(s); key(k, false); play(0.04); };
const find = (name: string) => [...ed.engine.scene.objects()].find(g => g.name === name)!, at = () => find('Player').transform.position, quiet = () => assert.deepEqual(ed.log.map(l => l.text), []);
beforeEach(() => { ed = null as never; });

test('there are two of them', () => assert.deepEqual(names.sort(), ['block-world', 'first-person']));
for (const name of names) {
  test(`${name}: no mistakes, no messages, nothing that isn’t used`, () => {
    open(name); assert.deepEqual(ed.problems.map(d => d.message), []); const before = ed.project.record(ed.doc)!.text; ed.commit('Nothing'); assert.equal(ed.history.done.length, 0, 'saved the way the editor writes it'); ed.play(); play(3); quiet(); ed.stop(); assert.equal(ed.project.record(ed.doc)!.text, before);
    const all = ed.project.all().filter(r => !r.path.endsWith('.cs')).map(r => r.text ?? '').join('\n'); for (const r of ed.project.all()) if (!r.path.endsWith('.scene')) assert.ok(all.includes(JSON.stringify(r.id).slice(0, -1)), `${r.path} isn’t used`);
  });
  test(`${name}: everything on the screen can be seen`, () => { open(name); for (const g of ed.engine.part(UiSystem).elements()) { const r = g._rect(); assert.ok(r.xMin >= 0 && r.yMin >= 0 && r.xMax <= Screen.width && r.yMax <= Screen.height, `${g.name}: ${r}`); } });
  test(`${name}: scripts are short and explain themselves`, () => { for (const a of load(name).assets) if (a.path.endsWith('.cs')) { const lines = a.text!.split('\n'); assert.ok(lines.length < 110, `${a.path} has ${lines.length} lines`); assert.ok(lines.filter(l => l.includes('//')).length > lines.length / 12, a.path); assert.ok(lines.every(l => l.length <= 120), a.path); } });
  test(`${name}: the pictures are what the tools draw`, () => { const drawn = art(`templates/${name}`); for (const a of load(name).assets) if (a.base64) { const p = drawn[a.path]; assert.ok(p, a.path); assert.deepEqual(readFileSync(`templates/${name}/${a.path}`), Buffer.from(p instanceof Uint8Array ? p : toPng(p)), a.path); } });
}
test('both walk with the same script', () => { const text = (n: string) => load(n).assets.find(a => a.path === 'Scripts/FirstPersonController.cs')!.text; assert.equal(text('first-person'), text('block-world')); });

test('first person: walking, running, jumping, looking around', () => {
  open('first-person'); ed.play(); play(0.5); const a = at(); hold(KeyCode.W, 1); const walked = Vector3.Distance(a, at()); assert.ok(walked > 3 && walked < 5, `${walked} m`); const b = at(); key(KeyCode.LeftShift, true); hold(KeyCode.S, 0.8); key(KeyCode.LeftShift, false); const ran = Vector3.Distance(b, at()); assert.ok(ran > walked, `${ran} m`);
  const floor = at().y; key(KeyCode.Space, true); play(0.04); key(KeyCode.Space, false); let top = 0; for (let i = 0; i < 60; i++) { ed.frame(0.02); top = Math.max(top, at().y - floor); } assert.ok(top > 1 && top < 1.4, `${top} m high`); assert.ok(Math.abs(at().y - floor) < 0.01);
  ed.engine.part(InputSystem).point(640, 360, 200, 0); play(0.1); assert.ok(find('Player').transform.eulerAngles.y > 5); quiet();
});
test('first person: up the ramp, up the stairs, and crates that can be pushed', () => {
  open('first-person'); ed.play(); play(0.5); type Place = { x: number; y: number; z: number };
  /** Walks from `a` metres in front of one place towards another. */
  const go = (from: Place, to: Place, a: number, s: number) => { const p = find('Player'), d = Math.hypot(to.x - from.x, to.z - from.z), back = a / d; p.transform.position = new Vector3(from.x - (to.x - from.x) * back, 0.1, from.z - (to.z - from.z) * back); p.transform.LookAt(new Vector3(to.x, 0.1, to.z)); play(0.1); hold(KeyCode.W, s); };
  const ramp = find('Ramp').transform, top = ramp.TransformPoint(new Vector3(0, 0.5, 0.5)); go(ramp.TransformPoint(new Vector3(0, 0.5, -0.5)), top, 1, 2.6); assert.ok(at().y > top.y - 0.3, `only ${at().y} m up the ramp`);
  const steps = find('Stairs').transform._kids.map(k => k.position), last = steps[steps.length - 1]; go(steps[0], last, 1, 1.6); assert.ok(at().y > last.y - 0.4, `only ${at().y} m up the stairs`);
  const crate = [...ed.engine.scene.objects()].filter(g => g.GetComponent(Rigidbody)).sort((a, b) => a.transform.position.x - b.transform.position.x)[0], c = crate.transform.position; go({ x: c.x - 1, y: 0, z: c.z }, c, 1, 1.5); assert.ok(Vector3.Distance(c, crate.transform.position) > 0.5, 'the crate didn’t move'); quiet();
});
test('block world: on the ground, a block away, a block there', () => {
  open('block-world'); ed.play(); play(1); const w = find('World').GetComponent(VoxelWorld)!, p = at(), input = ed.engine.part(InputSystem), click = (k: number) => { key(k, true); play(0.04); key(k, false); play(0.04); }, below = [Math.floor(p.x), Math.floor(p.y - 0.5), Math.floor(p.z)] as const;
  const stones = () => { let n = 0; for (let x = -6; x < 7; x++) for (let y = -1; y < 6; y++) for (let z = -6; z < 7; z++) if (w.GetBlock(below[0] + x, below[1] + y, below[2] + z) === w.blocks!.Find('Stone')) n++; return n; };
  assert.ok(w.GetBlock(...below) > 0, 'stands on something'); input.point(640, 360, 0, -2000); play(0.1); click(KeyCode.Mouse0); assert.equal(w.GetBlock(...below), 0); play(0.6); assert.ok(at().y < p.y - 0.9, 'falls into the hole');
  const had = stones(); click(KeyCode.Alpha3); click(KeyCode.Mouse1); assert.equal(stones(), had, 'not where the player stands'); input.point(640, 360, 0, 640); play(0.1); click(KeyCode.Mouse1); assert.equal(stones(), had + 1); quiet();
});
test('the object menu has a block world for every project', () => {
  ed = new Editor(emptyProject('Test')); ed.kit = load('block-world'); assert.ok(ed.open(ed.project.settings.scenes[0])); const g = ed.create('Block world')!; assert.ok(g instanceof GameObject); const w = g.GetComponent(VoxelWorld)!; assert.ok(w.blocks!.Count > 5); assert.equal(g._components.length, 3); w._load(new Vector3(0, 60, 0)); w.LoadNow(new Vector3(0, 60, 0), 1); assert.ok(w.GetHeight(0, 0) > 10); assert.deepEqual(ed.history.done.map(s => s.name), ['Create Block world']); quiet();
  const paths = ed.project.all().map(r => r.path); assert.ok(paths.includes('Scripts/Hills.cs')); assert.ok(!paths.some(p => p.includes('Builder') || p.includes('FirstPerson')), 'only what the world needs'); ed.undo(); assert.deepEqual(ed.project.all().map(r => r.path), ['Scenes/Main.scene']); ed.redo(); assert.ok(find('Block world').GetComponent(VoxelWorld)!.blocks!.Count > 5); ed.create('Block world'); assert.equal(ed.project.all().length, paths.length, 'the second one uses the same blocks');
});
