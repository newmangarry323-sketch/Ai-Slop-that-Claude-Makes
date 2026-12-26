// What the editor does to scenes and prefabs: going back to earlier states, making prefabs, changing placed ones.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Color, Vector3 } from '../src/math/index';
import {
  assetText, BoxCollider, type Component, component, Engine, EngineObject, F, findPath, GameObject, hasChanges, isChanged, Light, makePrefab, Material, MeshRenderer, MonoBehaviour, type ObjectData,
  patchScene, pathOf, PhysicsWorld, prefabWith, Project, Rigidbody, type SceneData, serializeScene, state, unpack,
} from '../src/engine';

class Links extends MonoBehaviour { friend: GameObject | null = null; body: Component | null = null; many: GameObject[] = []; speed = 1; look: Material | null = null; }
component(Links, { name: 'Links', fields: [F.ref('friend', 'GameObject'), F.ref('body', 'Component'), F.array('many', { k: 'ref', name: 'GameObject' }), F.float('speed'), F.ref('look', 'Material')] });

let project: Project, e: Engine, said: string[];
beforeEach(() => { project = new Project(); e = new Engine(project, { editing: true }); said = []; e.on('log', l => said.push(l.text)); e.open(null, 'Main'); });
const make = (name: string, parent?: GameObject) => { const g = new GameObject(name); if (parent) g._t._place(parent._t); return g; };
const cube = (name: string, parent?: GameObject) => { const g = GameObject.CreatePrimitive(3); g.name = name; if (parent) g._t._place(parent._t); return g; };
const get = (name: string) => [...e.scene.objects()].find(g => g._name === name)!, names = () => [...e.scene.objects()].map(g => g._name).join(' ');
const snap = () => JSON.parse(JSON.stringify(serializeScene(e.scene))) as SceneData;
/** The scene is what it would be if it had just been opened. */
function sound(want: SceneData) {
  assert.deepEqual(snap(), want); const list = () => [...e.scene.objects()].map(g => [pathOf(g), g._active, g._scene === e.scene, g._components.map(c => [pathOf(c), c._on, c._go === g])]), working = () => [Light, BoxCollider, MeshRenderer, Rigidbody, Links].map(C => e.scene.all(C as never).map(c => pathOf(c)).sort());
  const here = [list(), working()], other = new Engine(project, { editing: true }); other.open(JSON.parse(JSON.stringify(want))); const old = e; e = other; const there = [list(), working()]; e = state.engine = old; assert.deepEqual(here, there);
}

// --- going back -------------------------------------------------------------------------

test('going back keeps the objects that are the same, and puts back what changed', () => {
  const a = cube('A'), b = make('B'), c = cube('C', b), d = make('D'); c.AddComponent(Rigidbody); const was = snap(), body = c.GetComponent(Rigidbody)!;
  a.transform.localPosition = new Vector3(1, 2, 3); c._name = 'Other'; body.mass = 9; c.layer = 4; c.tag = 'Enemy'; b.SetActive(false); a.GetComponent(BoxCollider)!.enabled = false; c.transform.localScale = new Vector3(2, 2, 2);
  patchScene(e.scene, was); assert.deepEqual([get('A') === a, get('B') === b, get('C') === c, get('D') === d, c.GetComponent(Rigidbody) === body], [true, true, true, true, true]); assert.equal(body.mass, 1); assert.equal(c._active, true); sound(was);
});
test('what was deleted comes back, and everything that pointed at it points at the new one', () => {
  const a = make('A'), l = a.AddComponent(Links)!, b = make('B'), c = cube('C', b), z = make('Z'), box = c.GetComponent(BoxCollider)!; l.friend = c; l.body = box; l.many = [b, z]; l.speed = 3; const was = snap();
  EngineObject.DestroyImmediate(b); assert.equal(names(), 'A Z'); patchScene(e.scene, was);
  assert.equal(names(), 'A B C Z'); assert.equal(get('A'), a); assert.notEqual(get('B'), b); assert.equal(l.friend, get('C')); assert.equal(l.body, get('C').GetComponent(BoxCollider)); assert.deepEqual(l.many, [get('B'), z]); assert.equal(l.speed, 3); sound(was);
});
test('added objects go, and moved ones return to their place in the tree', () => {
  const a = make('A'), b = make('B'), c = make('C', a), d = make('D', a); const was = snap(); make('New'); make('Inner', b); c._t._place(b._t); d._t._place(null, 0); assert.equal(names(), 'D A B Inner C New');
  patchScene(e.scene, was); assert.equal(names(), 'A C D B'); assert.equal(get('A'), a); assert.equal(get('B'), b); sound(was);
});
test('added, removed and changed components', () => {
  const a = make('A'), l = a.AddComponent(Light)!; l.color = new Color(1, 0, 0, 1); a.AddComponent(BoxCollider); const was = snap(); EngineObject.DestroyImmediate(l); a.AddComponent(Rigidbody); patchScene(e.scene, was);
  assert.equal(a._dead, true); assert.deepEqual(get('A').GetComponent(Light)!.color, new Color(1, 0, 0, 1)); assert.equal(get('A').GetComponent(Rigidbody), null); sound(was);
});
test('the settings of the scene go back as well', () => {
  const was = snap(); Object.assign(e.scene.settings, { fog: true, clouds: 1, ambientColor: new Color(1, 0, 1) }); const now = snap(); patchScene(e.scene, was); assert.equal(e.scene.settings.fog, false); assert.equal(e.scene.settings.clouds, 0.35); patchScene(e.scene, now); assert.equal(e.scene.settings.fog, true); sound(now);
});
test('physics knows about it', () => {
  const a = cube('A'), was = snap(); a.transform.localPosition = new Vector3(50, 0, 0); patchScene(e.scene, was); const box = get('A').GetComponent(BoxCollider)!; assert.equal(box.bounds.center.x, 0); EngineObject.DestroyImmediate(a); patchScene(e.scene, was);
  assert.equal(get('A').GetComponent(BoxCollider)!.bounds.center.x, 0); assert.equal(e.part(PhysicsWorld).colliders.filter(c => c).length, 1);
});
test('hundreds of random changes, back and forth', () => {
  let seed = 7; const rnd = (n: number) => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ seed >>> 13) >>> 0) % n; }, pick = <T>(l: T[]) => l[rnd(l.length)];
  const coin = cube('Coin'); make('Shine', coin).AddComponent(Light); const id = makePrefab(coin, 'Coin.prefab').id, states: SceneData[] = [snap()]; let n = 0;
  const all = () => [...e.scene.objects()].filter(g => !g._instance), act: (() => void)[] = [
    () => { cube('Cube' + ++n, rnd(2) && all().length ? pick(all().filter(g => !g._prefab)) : undefined); }, () => { const g = pick(all()); if (g) EngineObject.DestroyImmediate(g); }, () => { const g = pick(all()); if (g) g.transform.localPosition = new Vector3(rnd(9), rnd(9), rnd(9)); },
    () => { const g = pick(all()), to = pick([null, ...all().filter(x => !x._prefab)]); if (g && !(to && to.transform.IsChildOf(g.transform))) g._t._place(to && to._t, rnd(4)); }, () => { pick(all())?.SetActive(!!rnd(2)); }, () => { const g = pick(all()); if (g) g._name = 'N' + ++n; },
    () => { const g = pick(all().filter(g => !g._prefab)); if (!g) return; const l = g.GetComponent(Links) ?? g.AddComponent(Links)!; l.friend = pick(all()) ?? null; l.many = [pick(all()), pick(all())]; l.speed = rnd(9); }, () => { const g = e.scene.place(id); if (rnd(2)) g.transform.localPosition = new Vector3(rnd(9), 0, 0); },
    () => { const g = pick(all().filter(g => g._prefab)); if (g) g.transform.GetChild(0)._go.GetComponent(Light)!.range = 1 + rnd(20); }, () => { const g = pick(all().filter(g => !g._prefab)), c = g && pick(g._components.slice(1)); if (c) EngineObject.DestroyImmediate(c); },
  ];
  for (let i = 0; i < 250; i++) { for (let k = rnd(4); k >= 0; k--) pick(act)(); states.push(snap()); if (rnd(3) === 0) { const to = pick(states.slice(-6)); patchScene(e.scene, to); assert.deepEqual(snap(), to, `after ${i} steps`); if (i % 10 === 0) sound(to); } }
  assert.deepEqual(said, []);
});

// --- names in the file ---------------------------------------------------------------------------

test('objects and components can be found again by their numbers', () => {
  const a = make('A'), inner = cube('In', a), id = makePrefab(a, 'A.prefab').id, b = e.scene.place(id), c = make('C'); snap();
  for (const o of [a, inner, inner.GetComponent(BoxCollider)!, b, b.transform.GetChild(0)._go, b.transform.GetChild(0)._go.GetComponent(BoxCollider)!, c]) assert.equal(findPath(e.scene, pathOf(o)), o, pathOf(o)); assert.equal(findPath(e.scene, '999'), null); assert.match(pathOf(inner), /^\d+\/\d+$/);
});

// --- prefabs --------------------------------------------------------------------------------------

test('a prefab is made from an object, which stays where it is and is then the first one placed', () => {
  const l = make('Boss').AddComponent(Links)!, a = cube('Coin'), k = make('Shine', a); k.AddComponent(Light); l.friend = k; l.body = a.GetComponent(BoxCollider); a.transform.localPosition = new Vector3(4, 5, 6); snap(); const r = makePrefab(a, 'Prefabs/Coin.prefab');
  assert.equal(r.path, 'Prefabs/Coin.prefab'); assert.equal(get('Coin'), a); assert.equal(a._prefab, r.id); const data = snap(), placed = data.objects[1]; assert.deepEqual(Object.keys(placed), ['id', 'prefab', 'position', 'rotation']); assert.deepEqual(placed.position, [4, 5, 6]);
  assert.deepEqual((JSON.parse(r.text!) as ObjectData).position, [0, 0, 0]); e.open(data); const again = get('Boss').GetComponent(Links)!; assert.equal(again.friend, get('Shine')); assert.equal(again.body, get('Coin').GetComponent(BoxCollider)); assert.equal(again.friend!.GetComponent(Light)!._on, true);
  const two = e.scene.place(r.id); assert.equal(two.GetComponentsInChildren(Light).length, 1); assert.equal(two._name, 'Coin');
});
test('prefabs in prefabs, and an object that is a placed prefab already', () => {
  const gem = cube('Gem'), gemId = makePrefab(gem, 'Gem.prefab').id, ring = make('Ring'); gem._t._place(ring._t); gem.transform.localPosition = new Vector3(0, 1, 0); const ringId = makePrefab(ring, 'Ring.prefab').id; assert.equal(gem._prefab, gemId);
  assert.equal((JSON.parse(project.record(ringId)!.text!) as ObjectData).children![0].prefab, gemId); const data = snap(); e.open(data); assert.deepEqual(snap(), data); assert.equal(names(), 'Ring Gem'); const copy = makePrefab(get('Ring'), 'Copy.prefab'); assert.equal(get('Ring')._prefab, copy.id, 'its own prefab from now on'); assert.equal(e.scene.place(copy.id).transform.childCount, 1);
});
test('changes on the parts of a placed prefab are kept, and only those', () => {
  const lamp = make('Lamp'), bulb = make('Bulb', lamp), light = bulb.AddComponent(Light)!; bulb.transform.localPosition = new Vector3(0, 2, 0); light.range = 10; const id = makePrefab(lamp, 'Lamp.prefab').id, b = e.scene.place(id), k = b.transform.GetChild(0)._go; assert.equal(hasChanges(b), false);
  k.GetComponent(Light)!.range = 3; k.transform.localPosition = new Vector3(0, 5, 0); k._name = 'Big bulb'; k.SetActive(false); const data = snap(), mine = data.objects[1].changes!; assert.equal(hasChanges(b), true); assert.equal(hasChanges(lamp), false);
  assert.deepEqual(mine[k.GetComponent(Light)!._id], { range: 3 }); assert.deepEqual(mine[k._id], { $name: 'Big bulb', $active: false, $position: [0, 5, 0] }); assert.equal(data.objects[0].changes, undefined);
  // The lamp gets a wider light and moves its bulb. The changed one keeps its own values.
  const file = JSON.parse(project.record(id)!.text!) as ObjectData; file.children![0].components![0].data.range = 20; file.children![0].components![0].data.intensity = 7; file.children![0].position = [0, 3, 0]; project.write(id, JSON.stringify(file)); patchScene(e.scene, data, new Set([id])); const [x, y] = e.scene.roots.map(g => g._t._kids[0]._go);
  assert.deepEqual([x._name, x.GetComponent(Light)!.range, x.GetComponent(Light)!.intensity, x._t._p.y], ['Bulb', 20, 7, 3]); assert.deepEqual([y._name, y.GetComponent(Light)!.range, y.GetComponent(Light)!.intensity, y._t._p.y, y._active], ['Big bulb', 3, 7, 5, false]); sound(data);
});
test('which values of a placed prefab are its own', () => {
  const a = make('A'), l = a.AddComponent(Links)!, id = makePrefab(a, 'A.prefab').id, b = e.scene.place(id), m = b.GetComponent(Links)!; m.speed = 4; assert.equal(isChanged(m, 'speed'), true); assert.equal(isChanged(m, 'friend'), false); assert.equal(isChanged(l, 'speed'), false); assert.equal(isChanged(make('Z').AddComponent(Links)!, 'speed'), false);
});
test('taking changes over into the prefab', () => {
  const lamp = make('Lamp'), bulb = make('Bulb', lamp); bulb.AddComponent(Light)!.range = 10; lamp.AddComponent(Links); const id = makePrefab(lamp, 'Lamp.prefab').id, b = e.scene.place(id), other = make('Other'); const k = b.transform.GetChild(0)._go, l = b.GetComponent(Links)!; k.GetComponent(Light)!.range = 3; k.transform.localPosition = new Vector3(0, 9, 0);
  l.friend = other; l.speed = 8; l.body = k.GetComponent(Light); b.transform.localPosition = new Vector3(1, 0, 0); b.transform.localScale = new Vector3(2, 2, 2); b.tag = 'Enemy'; const next = prefabWith(b)!; assert.deepEqual(next.position, [0, 0, 0]); assert.deepEqual(next.scale, [2, 2, 2]); assert.equal(next.tag, 'Enemy');
  assert.deepEqual(next.children![0].position, [0, 9, 0]); assert.equal(next.children![0].components![0].data.range, 3); assert.equal(next.components![0].data.speed, 8); assert.equal(next.components![0].data.friend, null, 'a prefab can’t point into a scene'); assert.deepEqual(next.components![0].data.body, { $part: k.GetComponent(Light)!._id });
  assert.equal((JSON.parse(project.record(id)!.text!) as ObjectData).scale, undefined, 'the file itself is left to the caller');
});
test('unpacking makes an object of its own', () => {
  const l = make('Boss').AddComponent(Links)!, a = cube('Coin'), k = make('Shine', a); k.AddComponent(Light); const id = makePrefab(a, 'Coin.prefab').id, b = e.scene.place(id); l.friend = b.transform.GetChild(0)._go; l.body = b.GetComponent(BoxCollider); snap(); unpack(b); assert.equal(b._prefab, ''); const data = snap(), d = data.objects[2]; assert.equal(d.prefab, undefined); assert.equal(d.children!.length, 1);
  const ids = [d.id, ...d.components!.map(c => c.id), d.children![0].id, ...d.children![0].components!.map(c => c.id)]; assert.equal(new Set([...ids, ...data.objects[0].components!.map(c => c.id), data.objects[0].id, data.objects[1].id]).size, ids.length + 3); e.open(data); const again = get('Boss').GetComponent(Links)!; assert.equal(again.friend, e.scene.roots[2]._t._kids[0]._go); assert.equal(again.body, e.scene.roots[2].GetComponent(BoxCollider));
});

// --- files of materials and so on --------------------------------------------------------------------

test('assets are written with only what isn’t as usual, and read the same again', () => {
  const m = new Material(); assert.deepEqual(JSON.parse(assetText(m)), {}); m.color = new Color(1, 0.5, 0, 1); m.metallic = 0.25; m.mode = 1; assert.deepEqual(JSON.parse(assetText(m)), { mode: 'Cutout', color: [1, 0.5, 0, 1], metallic: 0.25 });
  const r = project.add('Gold.mat', assetText(m)), n = project.get(r.id) as Material; assert.deepEqual([n.color, n.metallic, n.mode, n.smoothness], [m.color, 0.25, 1, 0.3]); assert.equal(assetText(n), assetText(m));
});
