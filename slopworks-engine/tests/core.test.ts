import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Color, Quaternion, Vector3 } from '../src/math/index';
import {
  Behaviour, component, Component, type ComponentInfo, Debug, Engine, EngineObject, F, GameObject, type LogEntry, MonoBehaviour, PlayerPrefs, Project, Resources, same, SceneManager,
  ScriptableObject, serializeScene, Time, toPrefab, Transform, WaitForEndOfFrame, WaitForFixedUpdate, WaitForSeconds, WaitUntil,
} from '../src/core/index';

const { Destroy, Instantiate } = EngineObject;
const near = (a: Vector3, x: number, y: number, z: number, eps = 1e-6) => assert.ok(Math.abs(a.x - x) < eps && Math.abs(a.y - y) < eps && Math.abs(a.z - z) < eps, `${[a.x, a.y, a.z]} is not ${[x, y, z]}`);

let said: string[] = [], logs: LogEntry[] = [], engine: Engine;
const heard = () => said.splice(0).join(' ');
/** Writes down every message it gets. */
class Probe extends MonoBehaviour {
  only = '';
  note(what: string) { if (!this.only || this.only.includes(what)) said.push(`${this.name}.${what}`); }
  Awake() { this.note('Awake'); } OnEnable() { this.note('OnEnable'); } Start() { this.note('Start'); } FixedUpdate() { this.note('Fixed'); } Update() { this.note('Update'); } LateUpdate() { this.note('Late'); } OnDisable() { this.note('OnDisable'); } OnDestroy() { this.note('OnDestroy'); }
}
class Item { label = 'x'; amount = 1; where = new Vector3(); }
class Holder extends MonoBehaviour {
  speed = 1; count = 2; on = false; words = 'hi'; at = new Vector3(1, 2, 3); tint = new Color(1, 0, 0, 1); kind = 0; friend: GameObject | null = null; body: Component | null = null; look: EngineObject | null = null;
  path: Transform[] = []; numbers = new Float32Array(0); item = new Item(); items: Item[] = [];
}
const ITEM: ComponentInfo['fields'] = [F.string('label'), F.int('amount'), F.vector3('where')];
class Paint extends ScriptableObject { shade = 5; }
component(Probe, { name: 'Probe', fields: [F.string('only')] });
component(Holder, {
  name: 'Holder', fields: [
    F.float('speed'), F.int('count'), F.bool('on'), F.string('words'), F.vector3('at'), F.color('tint'), F.enum('kind', 'Kind', ['Small', 'Large']), F.ref('friend', 'GameObject'), F.ref('body', 'Component'), F.ref('look', 'Paint'),
    F.array('path', { k: 'ref', name: 'Transform' }), F.array('numbers', { k: 'float' }), F.object('item', 'Item', ITEM, () => new Item()), F.list('items', { k: 'object', name: 'Item', id: 'Item', fields: ITEM }, () => new Item()),
  ],
});

beforeEach(() => { engine = new Engine(new Project()); engine.on('log', l => logs.push(l)); engine.play(); said = []; logs = []; });
const make = (name: string, parent?: GameObject) => { const g = new GameObject(name); if (parent) g.transform.SetParent(parent.transform); return g; };
const probe = (name: string, only = '') => { const g = new GameObject(name); g.SetActive(false); const p = g.AddComponent(Probe) as Probe; p.only = only; g.SetActive(true); return p; };
const frames = (n: number, dt = 0.02) => { for (let i = 0; i < n; i++) engine.frame(dt); };

// --- transforms ---------------------------------------------------------------------

test('a child follows its parent, also when that is turned and stretched', () => {
  const a = make('a'), b = make('b', a);
  a.transform.position = new Vector3(10, 0, 0); a.transform.rotation = Quaternion.Euler(0, 90, 0); a.transform.localScale = new Vector3(2, 2, 2);
  b.transform.localPosition = new Vector3(0, 0, 3);
  near(b.transform.position, 16, 0, 0);
  near(b.transform.forward, 1, 0, 0); near(b.transform.right, 0, 0, -1); near(b.transform.lossyScale, 2, 2, 2);
  near(b.transform.TransformPoint(new Vector3(0, 1, 0)), 16, 2, 0); near(b.transform.InverseTransformPoint(new Vector3(16, 2, 0)), 0, 1, 0);
  near(b.transform.TransformDirection(Vector3.forward), 1, 0, 0); near(b.transform.InverseTransformDirection(Vector3.right), 0, 0, 1); near(a.transform.TransformVector(Vector3.up), 0, 2, 0);
  b.transform.position = new Vector3(10, 4, 0); near(b.transform.localPosition, 0, 2, 0);
  b.transform.eulerAngles = new Vector3(0, 90, 0); near(b.transform.localEulerAngles, 0, 0, 0, 1e-4);
});

test('changing the parent keeps the place in the world, unless told not to', () => {
  const a = make('a'), b = make('b'); a.transform.position = new Vector3(5, 1, 0); a.transform.rotation = Quaternion.Euler(20, 30, 40); a.transform.localScale = new Vector3(3, 3, 3);
  b.transform.position = new Vector3(1, 2, 3); b.transform.rotation = Quaternion.Euler(10, 20, 30);
  b.transform.SetParent(a.transform); near(b.transform.position, 1, 2, 3); near(b.transform.eulerAngles, 10, 20, 30, 1e-4); near(b.transform.lossyScale, 1, 1, 1); near(b.transform.localScale, 1 / 3, 1 / 3, 1 / 3);
  b.transform.parent = null; near(b.transform.position, 1, 2, 3); near(b.transform.localScale, 1, 1, 1);
  b.transform.SetParent(a.transform, false); near(b.transform.localPosition, 1, 2, 3); assert.equal(b.transform.root, a.transform);
  assert.throws(() => a.transform.SetParent(b.transform), /inside itself/); assert.equal(a.transform.parent, null);
});

test('moving, turning and looking', () => {
  const t = make('t').transform; t.Rotate(0, 90, 0); t.Translate(0, 0, 2); near(t.position, 2, 0, 0); t.Translate(new Vector3(0, 0, 2), 0); near(t.position, 2, 0, 2);
  t.position = Vector3.zero; t.LookAt(new Vector3(0, 0, -5)); near(t.forward, 0, 0, -1); t.rotation = Quaternion.identity; t.position = new Vector3(1, 0, 0); t.RotateAround(Vector3.zero, Vector3.up, 90); near(t.position, 0, 0, -1); near(t.forward, 1, 0, 0);
  t.rotation = Quaternion.Euler(90, 0, 0); t.Rotate(new Vector3(0, 90, 0), 0); near(t.up, 1, 0, 0); t.forward = new Vector3(0, 0, 3); near(t.forward, 0, 0, 1);
  t.localEulerAngles = new Vector3(0, 450, 0); assert.equal(t.localEulerAngles.y, 450 % 360);
});

test('children can be counted, found, reordered and walked through', () => {
  const a = make('a'), b = make('b', a), c = make('c', a), d = make('d', c);
  assert.equal(a.transform.childCount, 2); assert.equal(a.transform.GetChild(1), c.transform); assert.equal(a.transform.Find('c/d'), d.transform); assert.equal(a.transform.Find('d'), null); assert.throws(() => a.transform.GetChild(2), /out of bounds/);
  c.transform.SetAsFirstSibling(); assert.deepEqual([...a.transform].map(t => (t as Transform).name), ['c', 'b']); assert.equal(b.transform.GetSiblingIndex(), 1); assert.ok(d.transform.IsChildOf(a.transform)); assert.ok(!a.transform.IsChildOf(d.transform));
  a.transform.DetachChildren(); assert.equal(a.transform.childCount, 0); assert.equal(b.transform.parent, null);
});

// --- the life of a script -----------------------------------------------------------------

test('messages come in Unity’s order, for objects of the scene and for new ones', () => {
  const data = (() => { const e = new Engine(new Project()); for (const n of ['a', 'b']) new GameObject(n).AddComponent(Probe); return serializeScene(e.scene); })();
  engine = new Engine(new Project()); said = []; engine.play(data);
  assert.equal(heard(), 'a.Awake a.OnEnable b.Awake b.OnEnable');
  frames(1); assert.equal(heard(), 'a.Start b.Start a.Fixed b.Fixed a.Update b.Update a.Late b.Late');
  probe('c'); assert.equal(heard(), 'c.Awake c.OnEnable');
  frames(1); assert.equal(heard(), 'c.Start a.Fixed b.Fixed c.Fixed a.Update b.Update c.Update a.Late b.Late c.Late');
});

test('switched-off objects and scripts wait', () => {
  const g = make('g'); g.SetActive(false); const p = g.AddComponent(Probe) as Probe; frames(1); assert.equal(heard(), '');
  p.enabled = false; g.SetActive(true); assert.equal(heard(), 'g.Awake'); frames(1); assert.equal(heard(), '');
  p.enabled = true; assert.equal(heard(), 'g.OnEnable'); frames(1); assert.equal(heard(), 'g.Start g.Fixed g.Update g.Late');
  const top = make('top'); g.transform.SetParent(top.transform); top.SetActive(false); assert.equal(heard(), 'g.OnDisable'); assert.equal(g.activeSelf, true); assert.equal(g.activeInHierarchy, false); assert.equal(p.isActiveAndEnabled, false);
  g.transform.SetParent(null); assert.equal(heard(), 'g.OnEnable');
});

test('Destroy waits for the end of the frame, and then the object counts as null', () => {
  const a = probe('a', 'OnDisable OnDestroy'), g = a.gameObject, kid = make('kid', g), kidT = kid.transform; let seen = '';
  class Killer extends MonoBehaviour { Update() { Destroy(g); seen = `${same(g, null)} ${g.activeSelf}`; } LateUpdate() { seen += ` ${same(g, null)}`; Destroy(this); } }
  make('k').AddComponent(Killer); frames(1);
  assert.equal(seen, 'false true false'); assert.ok(same(g, null)); assert.ok(same(a, null)); assert.ok(same(kid, null)); assert.ok(same(kidT, null)); assert.equal(heard(), 'a.OnDisable a.OnDestroy');
  assert.throws(() => g.transform, /destroyed/); assert.throws(() => a.gameObject, /The Probe 'a' has been destroyed/); assert.equal(GameObject.Find('a'), null);
  const c = make('c'), h = c.AddComponent(Holder)!; Destroy(h); assert.ok(c.GetComponent(Holder)); frames(1); assert.equal(c.GetComponent(Holder), null); assert.ok(!same(c, null));
  Destroy(c, 0.05); frames(2); assert.ok(!same(c, null)); frames(2); assert.ok(same(c, null)); Destroy(null); Destroy(c);
});

test('one broken script doesn’t stop the others', () => {
  class Broken extends MonoBehaviour { Update() { (null as unknown as Transform).position; } }
  make('x').AddComponent(Broken); probe('ok', 'Update'); frames(3);
  assert.equal(heard(), 'ok.Update ok.Update ok.Update'); assert.equal(logs.length, 3); assert.equal(logs[0].level, 'error'); assert.match(logs[0].text, /^NullReferenceException: Something used here is null/); assert.equal(logs[0].object?.name, 'x');
});

test('time: scale, fixed steps, and a limit after a long pause', () => {
  let fixed = 0, inFixed = 0, last = 0;
  class Clock extends MonoBehaviour { FixedUpdate() { fixed++; inFixed = Time.deltaTime; } Update() { last = Time.deltaTime; } }
  make('c').AddComponent(Clock); for (let i = 0; i < 50; i++) engine.frame(0.01); assert.equal(fixed, 25); assert.ok(Math.abs(inFixed - 0.02) < 1e-9); assert.ok(Math.abs(last - 0.01) < 1e-9); assert.ok(Math.abs(Time.time - 0.5) < 1e-6); assert.equal(Time.frameCount, 50);
  Time.timeScale = 0; const before = fixed; frames(5); assert.equal(fixed, before); assert.equal(last, 0); assert.ok(Time.unscaledDeltaTime > 0); Time.timeScale = 2; frames(1); assert.ok(Math.abs(last - 0.04) < 1e-9); assert.equal(fixed, before + 2);
  Time.timeScale = 1; frames(1, 10); assert.ok(last <= 0.34); assert.ok(fixed < before + 25);
});

// --- coroutines and timers -----------------------------------------------------------------------

/** A JavaScript generator, seen as C# sees an iterator. */
const steps = (g: Generator<unknown>) => ({ Current: null as unknown, MoveNext() { const r = g.next(); this.Current = r.value; return !r.done; }, Dispose() { g.return(undefined); } });

test('coroutines wait for frames, seconds, conditions and each other', () => {
  class Co extends MonoBehaviour { }
  const c = make('c').AddComponent(Co)!, note = (s: string) => said.push(`${s}@${Time.frameCount}`); let door = false;
  c.StartCoroutine(steps(function* () { note('go'); yield null; note('next'); yield new WaitForSeconds(0.1); note('later'); yield c.StartCoroutine(steps(function* () { yield null; note('inner'); }())); note('after'); yield new WaitUntil(() => door); note('open'); yield new WaitForEndOfFrame(); note('end'); yield new WaitForFixedUpdate(); note('fixed'); yield steps(function* () { yield 0; note('plain'); }()); note('done'); }()));
  assert.equal(heard(), 'go@0'); frames(1); assert.equal(heard(), 'next@1'); frames(4); assert.equal(heard(), ''); frames(1); assert.equal(heard(), 'later@6'); frames(1); assert.equal(heard(), 'inner@7 after@7'); frames(3); assert.equal(heard(), ''); door = true; frames(1); assert.equal(heard(), 'open@11 end@11'); frames(1); assert.equal(heard(), 'fixed@12'); frames(1); assert.equal(heard(), 'plain@13 done@13');
});

test('coroutines stop when told to, and with their object', () => {
  class Co extends MonoBehaviour { }
  const c = make('c').AddComponent(Co)!, tick = (n: string) => steps(function* () { try { for (;;) { said.push(n); yield null; } } finally { said.push(n + '-end'); } }());
  const a = c.StartCoroutine(tick('a'))!, bIt = tick('b'); c.StartCoroutine(bIt); c.StartCoroutine(tick('c')); frames(1); assert.equal(heard(), 'a b c a b c'); c.StopCoroutine(a); assert.equal(heard(), 'a-end'); c.StopCoroutine(bIt); assert.equal(heard(), 'b-end'); frames(1); assert.equal(heard(), 'c');
  c.enabled = false; frames(1); assert.equal(heard(), 'c'); c.gameObject.SetActive(false); assert.equal(heard(), 'c-end'); c.gameObject.SetActive(true); frames(1); assert.equal(heard(), '');
  c.StartCoroutine(tick('d')); c.StopAllCoroutines(); assert.equal(heard(), 'd d-end'); c.StartCoroutine(steps(function* () { yield null; throw new Error('oops'); }())); frames(2); assert.equal(logs.length, 1); assert.match(logs[0].text, /oops/);
});

test('Start may be a coroutine; Invoke and SendMessage find methods by name', () => {
  class S extends MonoBehaviour { *gen() { said.push('one'); yield null; said.push('two'); } Start() { return steps(this.gen()); } Fire() { said.push('fire@' + Time.frameCount); } Hit$int(n: number) { said.push('hit' + n); } }
  const s = make('s').AddComponent(S)!; frames(1); assert.equal(heard(), 'one'); frames(1); assert.equal(heard(), 'two');
  s.Invoke('Fire', 0.05); s.InvokeRepeating('Fire', 0.1, 0.04); assert.ok(s.IsInvoking('Fire')); frames(10); assert.equal(heard(), 'fire@5 fire@7 fire@9 fire@11'); s.CancelInvoke(); frames(5); assert.equal(heard(), '');
  s.gameObject.SendMessage('Hit', 5); const top = make('top'); s.transform.SetParent(top.transform); top.BroadcastMessage('Hit', 6); assert.equal(heard(), 'hit5 hit6'); s.gameObject.SendMessage('Nope'); assert.match(logs.pop()!.text, /has no script with a method called 'Nope'/); s.Invoke('Nope', 1); assert.match(logs.pop()!.text, /'Nope'/);
});

// --- playing and stopping -----------------------------------------------------------------

test('Stop brings the scene back as it was, and says goodbye to the scripts', () => {
  class Mover extends Probe { override Update() { this.transform.Translate(1, 0, 0); this.only += '!'; new GameObject('made in play'); } OnApplicationQuit() { said.push('quit'); } }
  component(Mover, { name: 'Mover', fields: [F.string('only')] });
  engine = new Engine(new Project()); const m = new GameObject('m').AddComponent(Mover)!; m.only = 'OnDestroy'; const old = m.gameObject, before = serializeScene(engine.scene); said = [];
  engine.play(); assert.equal(heard(), ''); frames(3); const now = engine.scene.roots[0]; assert.notEqual(now, old); near(now.transform.position, 3, 0, 0); assert.equal(engine.scene.roots.length, 4);
  engine.stop(); assert.equal(heard(), 'quit m.OnDestroy'); assert.deepEqual(serializeScene(engine.scene), before); assert.equal(engine.playing, false); frames(2); assert.equal(heard(), ''); assert.equal(engine.scene.roots.length, 1);
});

test('the engine’s own components also work while editing, scripts don’t', () => {
  class Lamp extends Behaviour { override _attach() { said.push('on'); } override _detach() { said.push('off'); } }
  class NeedsLamp extends Probe { }
  component(Lamp, { name: 'Lamp', fields: [], single: true }); component(NeedsLamp, { name: 'NeedsLamp', fields: [], requires: ['Lamp'] });
  engine = new Engine(new Project()); const g = new GameObject('g'); g.AddComponent(NeedsLamp); assert.equal(heard(), 'on'); assert.equal(engine.scene.all(Lamp).length, 1); assert.equal(g.AddComponent(Lamp), null);
  const l = g.GetComponent(Lamp)!; l.enabled = false; assert.equal(heard(), 'off'); assert.equal(engine.scene.all(Lamp).length, 0); l.enabled = true; g.SetActive(false); assert.equal(heard(), 'on off'); g.SetActive(true); engine.play(); assert.equal(heard(), 'on off on g.Awake g.OnEnable'); assert.equal(engine.scene.all(Lamp).length, 1);
  EngineObject.DestroyImmediate(engine.scene.roots[0]); assert.equal(heard(), 'off g.OnDisable g.OnDestroy'); assert.equal(engine.scene.all(Lamp).length, 0);
});

// --- finding things --------------------------------------------------------------------------------------

test('objects and components can be found', () => {
  const a = make('a'), b = make('b', a), h = b.AddComponent(Holder)!; a.tag = 'Player'; const hidden = make('hidden', a); hidden.AddComponent(Holder); hidden.SetActive(false);
  assert.equal(GameObject.Find('b'), b); assert.equal(GameObject.Find('a/b'), b); assert.equal(GameObject.Find('hidden'), null); assert.equal(GameObject.FindWithTag('Player'), a); assert.ok(a.CompareTag('Player')); assert.equal(GameObject.FindGameObjectsWithTag('Player').length, 1);
  assert.equal(a.GetComponent(Holder), null); assert.equal(a.GetComponentInChildren(Holder), h); assert.equal(a.GetComponentsInChildren(Holder).length, 1); assert.equal(a.GetComponentsInChildren(Holder, true).length, 2); assert.equal(b.GetComponentInParent(Transform), b.transform); const out = { v: null as Holder | null }; assert.ok(b.TryGetComponent(Holder, out)); assert.equal(out.v, h); assert.ok(!a.TryGetComponent(Holder, out)); assert.equal(out.v, null);
  assert.equal(EngineObject.FindObjectOfType(Holder), h); assert.equal(EngineObject.FindObjectsOfType(Behaviour).length, 1); assert.equal(h.GetComponent(Transform), b.transform); assert.equal(a.AddComponent(Transform), null); assert.match(logs.pop()!.text, /already has a Transform/);
});

// --- saving and copying -------------------------------------------------------------------------------------

function filled() {
  const e = new Engine(new Project()), a = make('a'), b = make('b', a), h = b.AddComponent(Holder)!; void e;
  a.tag = 'Player'; a.layer = 3; b.SetActive(false); b.transform.localEulerAngles = new Vector3(10, 200, 30); b.transform.localPosition = new Vector3(0.1, 0.2, 0.3);
  Object.assign(h, { speed: Math.fround(0.1), count: 7, on: true, words: 'a "quoted" word', at: new Vector3(4, 5, 6), tint: new Color(0.5, 0.25, 0, 1), kind: 1, friend: a, body: h, path: [a.transform, null, b.transform], numbers: new Float32Array([1.5, Math.fround(0.2)]) });
  h.item.label = 'inner'; h.item.where = new Vector3(9, 9, 9); const it = new Item(); it.amount = 3; h.items = [it]; h.enabled = false;
  return e;
}
test('saving, loading and saving again gives the same file', () => {
  const e = filled(), data = JSON.parse(JSON.stringify(serializeScene(e.scene))), e2 = new Engine(new Project()); e2.open(data); assert.deepEqual(serializeScene(e2.scene), data);
  const [a] = e2.scene.roots, b = a.transform.GetChild(0).gameObject, h = b._components[1] as Holder; assert.equal(h.friend, a); assert.equal(h.body, h); assert.equal(h.path[2], b.transform); assert.equal(h.path[1], null); assert.equal(h.enabled, false); assert.equal(a.tag, 'Player'); assert.equal(h.item.label, 'inner'); assert.ok(h.items[0] instanceof Item); assert.equal(h.items[0].amount, 3); assert.equal(h.numbers[1], Math.fround(0.2)); assert.ok(h.tint instanceof Color);
  assert.equal((data.objects[0].children[0].components[0].data.speed), 0.1); assert.deepEqual(data.objects[0].children[0].rotation, [10, 200, 30]);
});

test('a copy points at its own parts, and at the same things outside', () => {
  const outside = make('outside'), a = make('a'), b = make('b', a), h = a.AddComponent(Holder)!; h.friend = b; h.body = h; h.path = [b.transform, outside.transform]; h.items = [new Item()]; h.item.amount = 42; h.at.x = 77;
  const c = Instantiate(a) as GameObject, k = c.GetComponent(Holder) as Holder; assert.equal(c.name, 'a(Clone)'); assert.equal(k.friend, c.transform.GetChild(0).gameObject); assert.notEqual(k.friend, b); assert.equal(k.body, k); assert.equal(k.path[0], c.transform.GetChild(0)); assert.equal(k.path[1], outside.transform); assert.notEqual(k.items[0], h.items[0]); assert.equal(k.item.amount, 42); assert.notEqual(k.at, h.at); assert.equal(k.at.x, 77);
  const m = Instantiate(h, new Vector3(1, 2, 3), Quaternion.Euler(0, 90, 0)) as Holder; assert.ok(m instanceof Holder); near(m.transform.position, 1, 2, 3); near(m.transform.forward, 1, 0, 0); const n = Instantiate(b, a.transform) as GameObject; assert.equal(n.transform.parent, a.transform); assert.throws(() => Instantiate(null), /null/);
  probe('p'); heard(); const off = make('off'); off.SetActive(false); off.AddComponent(Probe); Instantiate(off); assert.equal(heard(), '');
});

test('placed prefabs follow the prefab, and keep what was changed on them', () => {
  const project = new Project(), e = new Engine(project), coin = make('Coin'), face = make('Face', coin), h = coin.AddComponent(Holder)!; h.speed = 5; h.friend = face; h.words = 'old';
  const id = project.add('Prefabs/Coin.prefab', JSON.stringify(toPrefab(coin))).id;
  const one = e.scene.place(id), two = e.scene.place(id); one.transform.position = new Vector3(1, 0, 0); two.transform.position = new Vector3(2, 0, 0); (two.GetComponent(Holder) as Holder).speed = 9; two.name = 'Big coin'; coin._destroyNow();
  const pointer = make('pointer').AddComponent(Holder)!; pointer.friend = two.transform.GetChild(0).gameObject; pointer.body = two.GetComponent(Holder);
  const data = JSON.parse(JSON.stringify(serializeScene(e.scene))); assert.equal(data.objects.length, 3); assert.equal(data.objects[0].children, undefined); assert.equal(data.objects[0].changes, undefined); assert.deepEqual(Object.values(data.objects[1].changes), [{ speed: 9 }]);
  const file = JSON.parse(project.at('Prefabs/Coin.prefab')!.text!); file.components[0].data.speed = 6; file.components[0].data.words = 'new'; file.children.push({ ...file.children[0], id: '99', name: 'Rim' }); project.write(id, JSON.stringify(file)); e.open(data);
  const [x, y, z] = e.scene.roots, hx = x.GetComponent(Holder) as Holder, hy = y.GetComponent(Holder) as Holder, hz = z.GetComponent(Holder) as Holder; assert.equal(hx.speed, 6); assert.equal(hy.speed, 9); assert.equal(hy.words, 'new'); assert.equal(y.name, 'Big coin'); assert.equal(x.transform.childCount, 2); assert.equal(hx.friend, x.transform.GetChild(0).gameObject); near(y.transform.position, 2, 0, 0); assert.equal(hz.friend, y.transform.GetChild(0).gameObject); assert.equal(hz.body, hy); assert.deepEqual(serializeScene(e.scene), data);
});

test('prefabs can hold prefabs, and be made during play', () => {
  const project = new Project(), e = new Engine(project), gem = make('Gem'); gem.AddComponent(Holder); const gemId = project.add('Gem.prefab', JSON.stringify(toPrefab(gem))).id, ring = make('Ring'), set = e.scene.place(gemId); set.transform.SetParent(ring.transform); const ringId = project.add('Ring.prefab', JSON.stringify(toPrefab(ring))).id;
  gem._destroyNow(); ring._destroyNow(); const placed = e.scene.place(ringId); (make('p').AddComponent(Holder) as Holder).body = placed.transform.GetChild(0).GetComponent(Holder); const data = serializeScene(e.scene); e.play(data); const p = GameObject.Find('p')!.GetComponent(Holder) as Holder; assert.equal(p.body!.name, 'Gem'); assert.deepEqual(serializeScene(e.scene), data);
  const template = project.get(ringId) as GameObject, live = Instantiate(template) as GameObject; assert.equal(template.activeInHierarchy, false); assert.ok(live.activeInHierarchy); assert.equal(live.transform.GetChild(0).name, 'Gem'); assert.equal(live.name, 'Ring(Clone)');
  p.friend = template; p.look = null; const again = serializeScene(e.scene).objects[1].components![0].data; assert.deepEqual(again.friend, { $asset: ringId });
});

test('a script or prefab that is missing keeps its data', () => {
  const data = { settings: {}, objects: [{ id: '1', name: 'a', position: [0, 0, 0], rotation: [0, 0, 0], components: [{ id: '2', type: 'Gone', script: 'Gone.cs', data: { speed: 4, target: { $obj: '3' } } }] }, { id: '3', name: 'b', prefab: 'nowhere', position: [1, 0, 0], rotation: [0, 0, 0], changes: { 5: { speed: 1 } } }] };
  engine.open(data as never); assert.deepEqual(serializeScene(engine.scene), data); assert.equal(engine.scene.roots[0]._components[1].constructor.name, 'MissingScript');
});

// --- project, scenes and saved values --------------------------------------------------------------------------------

test('scenes load by name, and objects can stay', () => {
  const project = new Project(); engine = new Engine(project); new GameObject('second'); const two = serializeScene(engine.scene); project.add('Scenes/Two.scene', JSON.stringify(two)); engine.open(null); engine.play();
  probe('gone', 'OnDestroy'); const stay = probe('stay', 'OnDestroy OnDisable'); EngineObject.DontDestroyOnLoad(stay.gameObject); heard(); SceneManager.LoadScene('Two'); assert.ok(GameObject.Find('gone')); frames(1); assert.equal(heard(), 'gone.OnDestroy'); assert.deepEqual(engine.scene.roots.map(r => r.name).sort(), ['second', 'stay']); assert.equal(SceneManager.GetActiveScene().name, 'Two');
  SceneManager.LoadScene('Nope'); assert.match(engine.lastLog!.text, /no scene called 'Nope'/i);
});

test('assets load once, by path or by reference, and changes made in play are forgotten', () => {
  const project = new Project(), e = new Engine(project); e.setScripts([{ kind: 'asset', name: 'Paint', id: 'Paint', file: 'Paint.cs', fields: [F.int('shade')] }], new Map([['Paint', Paint as never]]));
  const id = project.add('Resources/Red.asset', JSON.stringify({ type: 'Paint', data: { shade: 12 } })).id; e.play(); const red = Resources.Load(Paint, 'Red') as Paint; assert.equal(red.shade, 12); assert.equal(red.name, 'Red'); assert.equal(project.get(id), red); red.shade = 1; e.stop(); e.play(); assert.equal((Resources.Load(Paint, 'Red') as Paint).shade, 12); assert.equal(Resources.Load(Paint, 'Blue'), null);
  assert.equal(project.at('Resources/Red.asset')!.id, id); project.move(id, 'Paints/Red.asset'); assert.equal(project.at('Resources/Red.asset'), undefined); assert.equal(project.record(id)!.path, 'Paints/Red.asset'); const again = new Project(project.toJSON()); assert.equal(again.record(id)!.path, 'Paints/Red.asset'); assert.equal(project.add('Paints/Red.asset', '{}').path, 'Paints/Red 1.asset');
});

test('PlayerPrefs remembers', () => {
  PlayerPrefs.SetInt('n', 5); PlayerPrefs.SetFloat('f', 1.5); PlayerPrefs.SetString('s', 'text'); assert.equal(PlayerPrefs.GetInt('n'), 5); assert.equal(PlayerPrefs.GetFloat('f'), 1.5); assert.equal(PlayerPrefs.GetString('s'), 'text'); assert.equal(PlayerPrefs.GetInt('missing', 7), 7); assert.ok(PlayerPrefs.HasKey('n')); PlayerPrefs.DeleteKey('n'); assert.ok(!PlayerPrefs.HasKey('n')); PlayerPrefs.DeleteAll(); assert.equal(PlayerPrefs.GetString('s'), '');
});

test('Debug.Log prints values the C# way', () => {
  const g = make('Hero'); Debug.Log(true); Debug.Log(null); Debug.Log(g); Debug.LogWarning(new Vector3(1, 2, 3)); Debug.LogError('bad', g); assert.deepEqual(logs.map(l => `${l.level}:${l.text}`), ['log:True', 'log:Null', 'log:Hero (Slopworks.GameObject)', 'warning:(1.00, 2.00, 3.00)', 'error:bad']); assert.equal(logs[4].object, g);
});
