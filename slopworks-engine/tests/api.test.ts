// The engine as C# scripts see it: everything the interface promises is really there,
// and scripts written the way Unity's tutorials write them compile unchanged and run.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { type FieldInfo, type FieldType, setLoopLimit } from '../src/csharp/index';
import { type Field, type Member, type Prop, type Type, type TypeDef, isEnum, isStruct, primOf, show } from '../src/csharp/types';
import { compile, compiler, connect, library, type Program } from '../src/csharp/host';
import { AsyncOperation, BLOCK_FIELDS, BlockSet, BlockType, BoxCollider, Camera, CharacterController, Collision, ContactPoint, ControllerColliderHit, Engine, engineComponents, EventSystem, EventType, GameObject, InputSystem, KeyCode, Light, type LogEntry, Material, MeshRenderer, PlayerPrefs, Project, ready, Rigidbody, SETTINGS, setScreenSize, Space, SphereCollider, Text, UiSystem, VoxelChunk, VoxelWorld, infoOf } from '../src/engine';
import { Quaternion, Vector3 } from '../src/math/index';
import { Paper } from './paper';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
await ready;

const lib = library() as Record<string, Any>, api = compiler().api, mine = api.all.filter(d => d.ns === 'Slopworks'), classes = mine.filter(d => (d.kind === 'class' || d.kind === 'struct') && !isAttribute(d));
function isAttribute(d: TypeDef): boolean { for (let b = d.base; b?.k === 'named'; b = b.def.base) if (b.def.name === 'Attribute') return true; return false; }
const members = (d: TypeDef): Member[] => [...d.members.values()].flat();

// --- what is promised is there ----------------------------------------------------------------

/** The inputs of a JavaScript function or class, as they are written. */
function inputs(f: Any): string[] {
  let text = String(f);
  if (/^class\b/.test(text)) { const at = text.search(/\bconstructor\s*\(/); if (at < 0) { const up = Object.getPrototypeOf(f); return up === Function.prototype ? [] : inputs(up); } text = text.slice(at); }
  const out = ['']; let depth = 0;
  for (const c of text.slice(text.indexOf('('))) {
    if ('([{'.includes(c) && ++depth === 1) continue;
    if (')]}'.includes(c) && --depth === 0) break;
    if (c === ',' && depth === 1) out.push(''); else out[out.length - 1] += c;
  }
  return out.map(s => s.trim()).filter(s => s);
}
/** Whether the function can be called with this many values. */
function takes(f: Any, n: number): string | null {
  const ins = inputs(f), most = ins.some(i => i.startsWith('...')) ? Infinity : ins.length, least = f.length;
  return n < least ? `needs ${least} values and gets ${n}` : n > most ? `takes ${most} values and gets ${n}` : null;
}
const find = (o: Any, k: string): PropertyDescriptor | undefined => { for (; o; o = Object.getPrototypeOf(o)) { const d = Object.getOwnPropertyDescriptor(o, k); if (d) return d; } return undefined; };

/** Does what JavaScript gives back fit what C# was told? */
function fits(v: Any, t: Type): boolean {
  if (t.k === 'array') return v === null || Array.isArray(v) || ArrayBuffer.isView(v);
  if (t.k !== 'named') return true;
  const p = primOf(t);
  if (p) return p === 'bool' ? typeof v === 'boolean' : p === 'string' ? v === null || typeof v === 'string' : p === 'object' ? v !== undefined : typeof v === 'number' && (p === 'float' || p === 'double' || Number.isInteger(v));
  if (isEnum(t)) return Number.isInteger(v);
  if (t.def.delegate) return v === null || typeof v === 'function';
  return v === null ? !isStruct(t) : t.def.ns !== 'Slopworks' || v instanceof lib[t.def.name];
}

let engine: Engine, logs: LogEntry[] = [], input: InputSystem;
const start = (project = new Project()) => { setScreenSize(1280, 720); engine = new Engine(project); logs = []; engine.on('log', l => logs.push(l)); input = engine.part(InputSystem); engine.part(UiSystem).surface = new Paper(); };
beforeEach(() => { start(); engine.play(); lib.Random.InitState(1); });
const frames = (n: number, dt = 0.02) => { for (let i = 0; i < n; i++) engine.frame(dt); };
const said = () => logs.map(l => l.text), wrong = () => logs.filter(l => l.level !== 'log').map(l => `${l.file}:${l.line} ${l.text}\n${l.stack}`);

const box = () => new GameObject('box').AddComponent(BoxCollider) as BoxCollider;
/** An object of each class, to look at. */
const examples: Record<string, () => Any> = {
  Object: () => new GameObject('x'), GameObject: () => new GameObject('x'), Component: () => new GameObject('x').transform, Transform: () => new GameObject('x').transform, Behaviour: () => new GameObject('x').AddComponent(Light), Collider: box, Scene: () => engine.scene,
  MonoBehaviour: () => new GameObject('x').AddComponent(class Some extends (lib.MonoBehaviour as { new (): Any }) { }),
  Renderer: () => { const r = new GameObject('x').AddComponent(MeshRenderer) as MeshRenderer; r.sharedMaterials = [new Material()]; return r; }, MeshRenderer: () => examples.Renderer(), Collision: () => new Collision(box()), ContactPoint: () => new ContactPoint(box(), box()),
  ControllerColliderHit: () => new ControllerColliderHit(new GameObject('x').AddComponent(CharacterController) as CharacterController, box()), VoxelChunk: () => new VoxelChunk(null, 0, 0), EventSystem: () => EventSystem.current, AsyncOperation: () => new AsyncOperation(), Graphic: () => new GameObject('x').AddComponent(Text),
};
function example(name: string, C: Any): Any { return examples[name]?.() ?? (C.prototype instanceof lib.Component ? new GameObject('x').AddComponent(C) : new C()); }

for (const d of classes) test(`${d.name}: what the C# interface promises is there`, () => {
  const C = lib[d.name], bad: string[] = []; assert.ok(C, `the engine has no class ${d.name}`);
  assert.equal(C.$full, d.kind === 'class' && d.isStatic && !C.$full ? undefined : 'Slopworks.' + d.name, 'the name scripts see');
  let it: Any; const object = () => it ??= example(d.name, C);
  /** `[Inline("…")]` can use names from the library too. */
  const inline = (m: Member) => { for (const [, a, b] of m.inline!.matchAll(/\$x\.(\w+)(?:\.(\w+))?/g)) if (!(a in lib)) bad.push(`${m.name}: $x.${a} isn't there`); else if (b && !(b in lib[a])) bad.push(`${m.name}: $x.${a} has no ${b}`); for (const [, a] of m.inline!.matchAll(/\$0\.(\w+)/g)) if (!m.isStatic && a !== '$clone' && !(a in object())) bad.push(`${m.name}: $0.${a} isn't there`); };
  for (const m of [...members(d), ...d.ops]) {
    if (m.inline !== undefined) { inline(m); continue; }
    if (m.k === 'field' && m.isConst) continue;
    const on = m.isStatic ? C : object();
    if (m.name === 'this') { const p = m as Prop, n = p.params!.length; for (const [f, k] of [['get_Item', p.get ? n : -1], ['set_Item', p.set ? n + 1 : -1]] as const) { const own = find(on, f), why = k < 0 ? '' : own ? takes(own.value, k) : "isn't there"; if (why) bad.push(`${f} ${why}`); } continue; }
    const own = find(on, m.js);
    if (!own) { bad.push(`${m.name} isn't there`); continue; }
    if (m.k === 'method') {
      if (typeof own.value !== 'function') { bad.push(`${m.name} isn't a method`); continue; }
      if (m.params.some(p => p.mode === 'params')) { bad.push(`${m.name}: 'params' gives one list. Use [Inline] with ...`); continue; }
      const n = (m.erased ? 0 : m.tps.length) + m.params.length, why = takes(own.value, n); if (why) bad.push(`${m.name}(${m.params.map(p => show(p.type)).join(', ')}) ${why}`);
      continue;
    }
    const p = m as Field | Prop, reads = p.k === 'field' || p.get, writes = p.k === 'field' ? !p.readonly : p.set;
    if (own.set || own.get) { if (reads && !own.get) bad.push(`${m.name} can't be read`); if (writes && !own.set) bad.push(`${m.name} can't be set`); }
    if (!reads) continue;
    const v = on[m.js]; if (!fits(v, p.type)) bad.push(`${m.name} should be ${show(p.type)} and is ${typeof v === 'object' ? v?.constructor.name ?? 'null' : `${typeof v} ${v}`}`);
    // A property of a value type gives a copy. If it gives what the engine itself holds, C# has to know, so that it makes the copy.
    if (isStruct(p.type) && primOf(p.type) === null && !isEnum(p.type)) { const live = on[m.js] === v; if (p.k === 'prop' && live) bad.push(`${m.name} gives the engine's own ${show(p.type)}: declare it as a field`); if (p.k === 'field' && !live) bad.push(`${m.name} gives a copy: declare it as a property`); }
    if (writes) try { on[m.js] = v; } catch (e) { bad.push(`${m.name} can't be set: ${e}`); }
  }
  for (const c of d.ctors) { if (c.isStatic) continue; const f = c.js.startsWith('$') ? C[c.js] : C, why = typeof f !== 'function' ? `${c.js} isn't there` : takes(f, d.tps.length + c.params.length); if (why) bad.push(`new ${d.name}(${c.params.map(p => show(p.type)).join(', ')}) ${why}`); }
  assert.deepEqual(bad, []);
});

test('everything has an explanation for the editor', () => {
  assert.deepEqual(mine.filter(d => !d.doc).map(d => d.name), []);
});

// --- values in files and in the Inspector --------------------------------------------------------

const enumOf = (name: string) => { const d = api.find('Slopworks', name); assert.equal(d?.kind, 'enum', `there is no enum ${name}`); return Object.fromEntries((members(d!) as Field[]).map((m, i, all) => [m.name, numberOf(m, all, i)])); };
/** The number of a member: what is written, or one more than the one before. */
function numberOf(m: Field, all: Field[], i: number): number { const e = m.init as Any; if (e?.k === 'lit') return e.value; if (e?.k === 'unary' && e.op === '-') return -e.e.value; return i ? numberOf(all[i - 1], all, i - 1) + 1 : 0; }

test('choices have the same names and numbers everywhere', () => {
  const seen = new Set<string>();
  const visit = (fields: FieldInfo[]) => { for (const f of fields) { const t = f.type.k === 'list' ? f.type.of : f.type; if (t.k === 'object') visit(t.fields); if (t.k !== 'enum' || seen.has(t.name) || t.name === 'Axis') continue; seen.add(t.name); assert.deepEqual(enumOf(t.name), Object.fromEntries(t.names.map((n, i) => [n, t.values[i]])), t.name); } };
  for (const c of engineComponents()) visit(c.fields); for (const n of ['Material', 'PhysicsMaterial', 'SoundRecipe']) visit(infoOf(lib[n])!.fields); visit(SETTINGS); visit(BLOCK_FIELDS); assert.ok(seen.size > 15);
  assert.deepEqual(enumOf('KeyCode'), { ...KeyCode }); assert.deepEqual(enumOf('EventType'), { ...EventType }); assert.deepEqual(enumOf('Space'), { ...Space });
});

test('scripts can use every value that the Inspector shows', () => {
  const says = (t: FieldType): string => t.k === 'list' ? says(t.of) + '[]' : 'name' in t ? t.name : t.k, bad: string[] = [];
  const check = (name: string, fields: FieldInfo[]) => {
    for (const f of fields) {
      let m: Member | undefined; for (let d: TypeDef | null | undefined = api.find('Slopworks', name); d && !m; d = d.base?.k === 'named' ? d.base.def : null) m = d.members.get(f.js)?.[0];
      if (!m || m.k === 'method') { bad.push(`${name}.${f.js} isn't in the interface`); continue; }
      const t = show(m.type).replace(/^List<(.*)>$/, '$1[]'), want = says(f.type); if (t !== want && !(want === 'Axis' || f.js === 'constraints' || t === 'Texture' && want === 'Texture2D')) bad.push(`${name}.${f.js} is ${t}, and ${want} in files`);
    }
  };
  for (const c of engineComponents()) check(c.name, c.fields); for (const n of ['Material', 'PhysicsMaterial', 'SoundRecipe', 'BlockSet']) check(n, infoOf(lib[n])!.fields); check('BlockType', BLOCK_FIELDS); check('RenderSettings', SETTINGS);
  assert.deepEqual(bad, []);
});

// --- scripts ------------------------------------------------------------------------------------------

const dir = join(process.cwd(), 'tests/scripts'), files = readdirSync(dir).map(f => ({ path: 'Scripts/' + f, text: readFileSync(join(dir, f), 'utf8') }));
/** Compiles scripts and gives them to the engine, the way a finished game carries them. */
function use(...scripts: { path: string; text: string }[]): Program {
  const r = compile(scripts); assert.deepEqual(r.diagnostics.map(d => `${d.file}:${d.line}:${d.col} ${d.code} ${d.message}`), []);
  const program = JSON.parse(JSON.stringify({ scripts: r.scripts, types: r.types })) as Program; connect(engine, program); return program;
}
const make = (name: string, at = new Vector3(), ...kinds: string[]) => { const g = new GameObject(name); g.transform.position = at; for (const k of kinds) add(g, k); return g; };
const add = (g: GameObject, kind: string): Any => { const C = engine.kind(kind); assert.ok(C, `there is no ${kind}`); return g.AddComponent(C); };
const cube = (name: string, at: Vector3, size = new Vector3(1, 1, 1)) => { const g = GameObject.CreatePrimitive(3); g.name = name; g.transform.position = at; g.transform.localScale = size; return g; };
const { W, Space: Jump, Escape, Mouse0, Mouse1 } = KeyCode;

test('the example scripts compile without a word', () => { use(...files); assert.ok(engine.kind('Walker')); });

test('a walker walks, jumps, and pushes a box', () => {
  use(...files); cube('floor', new Vector3(0, -0.5, 0), new Vector3(60, 1, 60));
  const box = cube('box', new Vector3(0.2, 0.5, 6)), body = box.AddComponent(Rigidbody) as Rigidbody, g = make('player', new Vector3(0, 1.1, 0)), feet = make('feet', new Vector3(0, 0.1, 0)); feet.transform.SetParent(g.transform);
  const w = add(g, 'Walker'); assert.ok(g.GetComponent(CharacterController), 'added by RequireComponent'); w.feet = feet.transform; w.ground = lib.LayerMask.op_Implicit_LayerMask(1); w.speed = 5;
  frames(25); assert.ok(Math.abs(g.transform.position.y - 1) < 0.05, `stands at ${g.transform.position.y}`); assert.equal(lib.Cursor.lockState, 1);
  input.key(W, true); frames(50); input.key(Jump, true); frames(1); input.key(Jump, false); let top = 0; for (let i = 0; i < 40; i++) { frames(1); top = Math.max(top, g.transform.position.y); }
  assert.equal(w.jumps, 1); assert.ok(top > 2.1 && top < 2.4, `jumped to ${top}`); assert.ok(g.transform.position.z > 5, `walked to ${g.transform.position.z}`); assert.ok(body.position.z > 6.3, `box at ${body.position.z}`);
  assert.deepEqual(wrong(), []);
});

test('looking around with the mouse', () => {
  use(...files); const body = make('body'), head = make('head', new Vector3(0, 1.6, 0)); head.transform.SetParent(body.transform); add(head, 'MouseLook').body = body.transform;
  input.point(400, 300, 0, 0); frames(1); input.point(500, 300, 100, 0); frames(1); assert.ok(Math.abs(body.transform.eulerAngles.y - 10) < 1e-3, String(body.transform.eulerAngles.y));
  input.point(500, 100, 0, -5000); frames(1); assert.ok(Math.abs(Math.abs(head.transform.localRotation.x) - Math.SQRT1_2) < 1e-6, 'no further than straight up'); assert.deepEqual(wrong(), []);
});

test('a ball rolls, collects coins and shows how many', () => {
  use(...files); cube('floor', new Vector3(0, -0.5, 0), new Vector3(60, 1, 60)); const g = GameObject.CreatePrimitive(0); g.transform.position = new Vector3(0, 3, 0); g.AddComponent(Rigidbody);
  const label = make('label', new Vector3(), 'Text').GetComponent(Text) as Text, win = make('win'); g.SetActive(false); const b = add(g, 'Ball'); b.countText = label; b.winMessage = win; g.SetActive(true);
  const coins = [3, 6].map(z => { const c = make('coin', new Vector3(0, 0.5, z), 'SphereCollider'); c.tag = 'Coin'; (c.GetComponent(SphereCollider) as SphereCollider).isTrigger = true; return c; });
  assert.equal(label.text, 'Count: 0'); assert.equal(win.activeSelf, false); input.key(W, true); frames(150);
  assert.equal(label.text, 'Count: 2'); assert.equal(win.activeSelf, true); assert.deepEqual(coins.map(c => c.activeSelf), [false, false]); assert.ok(said().includes('Hit floor at 0.0') || said().includes('Hit floor at -0.0'), said().join('|')); assert.deepEqual(wrong(), []);
});

test('a camera follows', () => {
  use(...files); const t = cube('target', new Vector3(0, 0, 0)), c = make('camera', new Vector3(0, 5, -10), 'Camera', 'Follow'); c.GetComponent(engine.kind('Follow')! as Any); (c.GetComponent(engine.kind('Follow')! as Any) as Any).target = t.transform; frames(1);
  t.transform.position = new Vector3(20, 0, 0); frames(1); const x = c.transform.position.x; assert.ok(x > 0 && x < 5, `starts softly: ${x}`); frames(100); assert.ok(Math.abs(c.transform.position.x - 20) < 0.05); assert.ok(Math.abs(c.transform.forward.x) < 0.01);
  const lines = engine.gizmos([c]); assert.ok(lines.length > 20); assert.ok(lines.every(l => l.color.r > 0.9 && l.color.b < 0.1)); assert.deepEqual(engine.gizmos([]), [], 'only when it is selected'); assert.deepEqual(wrong(), []);
});

test('a spawner makes enemies, which chase the player and can be shot', () => {
  use(...files); const model = cube('Zombie', new Vector3(0, -50, 0)); add(model, 'Enemy').speed = 4; const s = make('spawner', new Vector3(0, 0, 20)), spawner = add(s, 'Spawner'); spawner.prefab = model; spawner.most = 2; spawner.interval = 0.2;
  const player = make('player'); player.tag = 'Player'; model.SetActive(true); frames(9); assert.equal(spawner.Alive, 0); frames(5); assert.equal(spawner.Alive, 1); assert.ok(said().includes('Watch out!')); frames(40); assert.equal(spawner.Alive, 2); assert.equal(s.transform.childCount, 2);
  const first = s.transform.GetChild(0).gameObject; assert.equal(first.name, 'Enemy 1'); const enemy = first.GetComponent(engine.kind('Enemy')! as Any) as Any, from = first.transform.position.magnitude; assert.equal(enemy.state, 0); enemy.sight = 50; frames(25); assert.equal(enemy.state, 1); assert.ok(first.transform.position.magnitude < from - 1);

  // shot by the gun
  first.transform.position = new Vector3(0, 0, 8); const aim = make('eye', new Vector3(0, 0, 0), 'Camera'), data = lib.ScriptableObject.CreateInstance(engine.kind('GunData')); data.damage = 20; data.fireRate = 10; aim.transform.LookAt(first.transform); aim.SetActive(false); const gun = add(aim, 'Gun'); gun.data = data; gun.view = aim.GetComponent(Camera); gun.impact = make('hole'); aim.SetActive(true);
  input.key(Mouse0, true); frames(1); input.key(Mouse0, false); assert.equal(enemy.health, 10); assert.ok(said().includes('Pistol did 20 damage')); assert.ok(first.GetComponent(MeshRenderer)!.material!.color.g < 0.5, 'gets red'); assert.equal(engine.scene.roots.filter(r => r.name === 'hole(Clone)').length, 1);
  frames(6); aim.transform.LookAt(first.transform); input.key(Mouse0, true); frames(1); input.key(Mouse0, false); assert.ok(enemy.health <= 0); assert.equal(enemy.state, 2); frames(30); assert.ok(first._dead); assert.ok(said().includes('Enemy 1 is gone')); assert.deepEqual(wrong(), []);
  spawner.DestroyAll(); frames(2); assert.equal(s.transform.childCount, 0); frames(60); assert.equal(s.transform.childCount, 0, 'it stopped'); assert.deepEqual(wrong(), []);
});

test('a game keeps score, pauses, and starts again', () => {
  const store = new Map<string, string>(), project = new Project(); engine = new Engine(project, { store: { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k) } }); logs = []; engine.on('log', l => logs.push(l)); input = engine.part(InputSystem); const paper = new Paper(); engine.part(UiSystem).surface = paper;
  use(...files); const g = make('game', new Vector3(), 'Game'); project.add('Main.scene', JSON.stringify({ settings: {}, objects: [] }), 'main'); project.settings.scenes = ['main']; engine.play(undefined, 'Main', 'main');
  const game = () => engine.scene.roots.find(r => r.name === 'game')!.GetComponent(engine.kind('Game')! as Any) as Any; assert.ok(g._dead); const e = cube('enemy', new Vector3()), enemy = add(e, 'Enemy'); frames(2); enemy.TakeDamage$int(50); frames(2);
  assert.equal(game().score, 10); assert.equal(PlayerPrefs.GetInt('best'), 10); assert.ok([...store.values()].some(v => v.includes('"best":10'))); assert.ok(/Score 10 {2}Best 10/.test(paper.said), paper.said);
  input.key(Escape, true); frames(1); input.key(Escape, false); assert.equal(game().paused, true); const t = lib.Time.time; frames(5); assert.equal(lib.Time.time, t); assert.ok(paper.said.includes('Quit'));
  let quit = 0; engine.on('quit', () => quit++); input.point(640, 360, 0, 0); input.key(Mouse0, true); frames(1); input.key(Mouse0, false); frames(1); assert.equal(quit, 1);
  input.key(Escape, true); frames(1); input.key(Escape, false); input.key(KeyCode.R, true); frames(1); input.key(KeyCode.R, false); frames(2); assert.ok(said().includes('Loaded Main Single'), said().join('|')); assert.equal(game().score, 10, 'it was kept'); assert.deepEqual(wrong(), []);
});

test('a script makes a block world, and another one builds in it', () => {
  use(...files); const set = new BlockSet(), type = (name: string) => { const t = new BlockType(); t.name = name; return t; }; set.blocks = ['Air', 'Grass', 'Dirt', 'Stone'].map(type);
  const g = make('world'); g.SetActive(false); add(g, 'Hills'); const world = g.AddComponent(VoxelWorld) as VoxelWorld; world.blocks = set; world.viewDistance = 2; world.seed = 7; world.loadTime = 1000; g.SetActive(true);
  const eye = make('eye', new Vector3(5.5, 70, 5.5), 'Camera'), b = add(eye, 'Builder'); b.world = world; b.block = 3; b.reach = 60; eye.tag = 'MainCamera'; eye.transform.rotation = Quaternion.Euler(90, 0, 0); frames(2);
  const top = world.GetHeight(5, 5) - 1; assert.ok(top > 25 && top < 55, String(top)); assert.equal(world.GetBlock(5, top, 5), 1); assert.equal(world.GetBlock(0, 100, 0), 3); assert.equal(b.last, `Grass (5, ${top}, 5) (0, 1, 0) ${(70 - top - 1).toFixed(1)}`);
  input.key(Mouse0, true); frames(1); input.key(Mouse0, false); assert.equal(world.GetBlock(5, top, 5), 0); frames(1); const under = world.GetHeight(5, 5) - 1; assert.ok(under < top); input.key(Mouse1, true); frames(1); input.key(Mouse1, false); assert.equal(world.GetBlock(5, under + 1, 5), 3); assert.deepEqual(wrong(), []);
});

test('every way to call things works', () => {
  use({ path: 'Overloads.cs', text: readFileSync(join(process.cwd(), 'tests/overloads.cs'), 'utf8') }); const floor = cube('floor', new Vector3(0, -0.5, 0), new Vector3(20, 1, 20)); floor.layer = 8; engine.project.settings.layers[8] = 'Ground';
  const g = make('thing', new Vector3(0, 0, 0)); const o = add(g, 'Overloads'); frames(30); assert.deepEqual(wrong(), []); assert.ok(o.done > 150, `${o.done} checks`); assert.equal(o.finished, true, 'the coroutine came to its end');
});

// --- running and mistakes ----------------------------------------------------------------------------------

test('an empty field is named when a script stumbles over it', () => {
  const text = 'using UnityEngine;\nusing System.Collections.Generic;\npublic class Follow : MonoBehaviour {\n  public Transform target, spare;\n  public List<Transform> stops;\n  Rigidbody body;\n  void Start() {\n    transform.position = target.position;\n  }\n  void Update() {\n    body.mass = 2; // not the target\n  }\n  void LateUpdate() {\n    if (stops.Count > 0) transform.position = stops[1].position;\n  }\n}';
  engine.project.add('Scripts/Follow.cs', text); use({ path: 'Scripts/Follow.cs', text }); const f = add(make('Main Camera'), 'Follow'); f.stops.Add(make('A').transform); f.stops.Add(null); frames(1);
  assert.equal(said()[0], 'NullReferenceException: “target” of Follow is empty. Fill it in the Inspector, on the object “Main Camera”.');
  assert.match(said()[1], /^NullReferenceException: Something used here is null/, 'a field that isn’t in the Inspector, and a word in a comment');
  assert.equal(said()[2], 'NullReferenceException: “stops” of Follow has an empty place. Fill it in the Inspector, on the object “Main Camera”.');
});
test('an error in a script is shown with its file and line, and the game goes on', () => {
  use({ path: 'Bad.cs', text: `using UnityEngine;\npublic class Bad : MonoBehaviour {\n  public Rigidbody body;\n  public int frames;\n  void Update() {\n    frames++;\n    body.AddForce(Vector3.up);\n  }\n}` });
  const b = add(make('x'), 'Bad'); frames(3); assert.equal(b.frames, 3); assert.equal(logs.length, 3); assert.equal(logs[0].level, 'error'); assert.equal(`${logs[0].file}:${logs[0].line}`, 'Bad.cs:7'); assert.match(logs[0].text, /NullReferenceException/); assert.equal(logs[0].object, b);
});
test('something that was destroyed is null, and using it anyway says so', () => {
  use({ path: 'Gone.cs', text: `using UnityEngine;\npublic class Gone : MonoBehaviour {\n  public GameObject other;\n  void Start() { DestroyImmediate(other); Debug.Log(other == null); Debug.Log(other ? "there" : "gone"); other.SetActive(false); }\n}` });
  const g = make('x'); (add(g, 'Gone')).other = make('y'); frames(1); assert.deepEqual(said().slice(0, 2), ['True', 'gone']); assert.match(logs[2].text, /MissingReferenceException: The GameObject 'y' has been destroyed/); assert.equal(logs[2].line, 4);
});
test('an error in a starting value is shown, and other scripts still work', () => {
  const { scripts, types } = compile([{ path: 'A.cs', text: 'using UnityEngine; public class A : MonoBehaviour { public static int[] list = new int[2];\n public static int x = list[5]; void Start() { Debug.Log("A"); } }' }, { path: 'B.cs', text: 'using UnityEngine; public class B : MonoBehaviour { void Start() { Debug.Log("B"); } }' }]);
  connect(engine, { scripts, types }); assert.equal(logs.length, 1); assert.match(logs[0].text, /IndexOutOfRange/); assert.equal(`${logs[0].file}:${logs[0].line}`, 'A.cs:2'); add(make('b'), 'B'); frames(1); assert.equal(said()[1], 'B');
});
test('messages know the whole path of the script, so that one can go there', () => {
  use({ path: 'Scripts/Some (old) things/Deep one.cs', text: 'using UnityEngine; public class Deep : MonoBehaviour {\n  void Start() { Debug.Log("a"); Transform t = null; t.Rotate(0, 1, 0); }\n}' }); add(make('x'), 'Deep'); frames(1);
  assert.deepEqual(logs.map(l => `${l.file}:${l.line}`), ['Scripts/Some (old) things/Deep one.cs:2', 'Scripts/Some (old) things/Deep one.cs:2']); assert.match(logs[1].stack, /at Deep\.Start \(Scripts\/Some \(old\) things\/Deep one\.cs:2\)/);
});
test('a loop without an end is stopped', () => {
  use({ path: 'Loop.cs', text: 'using UnityEngine; public class Loop : MonoBehaviour { void Start() { int i = 0; while (true) { i++; } } }' });
  add(make('x'), 'Loop'); const before = performance.now(); setLoopLimit(60); frames(1); setLoopLimit(5000); assert.ok(performance.now() - before < 2000); assert.match(logs[0].text, /EndlessLoop|never ends|too long/);
});
test('a script with such a loop is switched off, so that it can’t stop every picture', () => {
  use({ path: 'Loop.cs', text: 'using UnityEngine; public class Loop : MonoBehaviour { void Update() { int i = 0; while (true) { i++; } } }' });
  const l = add(make('x'), 'Loop'), before = performance.now(); setLoopLimit(60); frames(10); setLoopLimit(5000); assert.ok(performance.now() - before < 400); assert.equal(logs.length, 1); assert.match(logs[0].text, /too long.*switched off/); assert.equal(l.enabled, false);
});
test('Console.WriteLine goes to the Console', () => {
  use({ path: 'C.cs', text: 'using System; using UnityEngine; public class C : MonoBehaviour { void Start() { Console.Write("a"); Console.WriteLine("b"); Console.WriteLine("c\\nd"); print(5); } }' }); add(make('x'), 'C'); frames(1); assert.deepEqual(said(), ['ab', 'c', 'd', '5']);
});
test('scripts hear when the player leaves the game, and what they save then is kept', () => {
  const store = new Map<string, string>(); engine = new Engine(new Project(), { store: { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: k => void store.delete(k) } }); logs = []; engine.on('log', l => logs.push(l)); engine.play();
  use({ path: 'P.cs', text: 'using UnityEngine; public class P : MonoBehaviour { void OnApplicationPause(bool away) { Debug.Log("pause " + away); PlayerPrefs.SetInt("away", away ? 1 : 0); } void OnApplicationFocus(bool here) { Debug.Log("focus " + here); } void OnApplicationQuit() { Debug.Log("quit"); PlayerPrefs.SetInt("away", 7); } }' });
  add(make('x'), 'P'); const off = make('off'); add(off, 'P'); off.SetActive(false); frames(1); engine.tell('OnApplicationFocus', false); engine.tell('OnApplicationPause', true); assert.ok([...store.values()][0].includes('"away":1'), 'no further frame is needed'); engine.tell('OnApplicationPause', false); engine.tell('OnApplicationQuit'); assert.deepEqual(said(), ['focus False', 'pause True', 'pause False', 'quit']); assert.ok([...store.values()][0].includes('"away":7'));
});
test('scripts that were changed replace the old ones', () => {
  const text = (n: number) => ({ path: 'N.cs', text: `using UnityEngine; public class N : MonoBehaviour { public static int made; public int n = ${n}; void Awake() { made++; Debug.Log(n + " " + made); } }` });
  use(text(1)); add(make('a'), 'N'); use(text(2)); add(make('b'), 'N'); assert.deepEqual(said(), ['1 1', '2 1']);
});
test('fields of scripts can be saved, including events', () => {
  use(...files); const types = engine.scriptTypes(), gun = types.find(t => t.name === 'Gun')!, f = (n: string) => gun.fields.find(x => x.name === n)!;
  assert.deepEqual(f('targets').type, { k: 'value', name: 'LayerMask' }); assert.equal(f('onShoot').type.k, 'object'); assert.equal((f('onShoot') as Any).widget, 'event'); assert.equal(f('onHit').type.k, 'object'); assert.deepEqual(f('data').type, { k: 'ref', name: 'GunData' });
  const g = make('gun', new Vector3(), 'Gun'), other = make('other', new Vector3(), 'Spawner'), it = g.GetComponent(engine.kind('Gun')! as Any) as Any; it.targets = lib.LayerMask.op_Implicit_LayerMask(5); it.onShoot._add(other, 'DestroyAll'); const copy = lib.Object.Instantiate(g), c = copy.GetComponent(engine.kind('Gun')); assert.equal(c.targets.value, 5); assert.notEqual(c.targets, it.targets); assert.deepEqual(c.onShoot.calls, [{ target: other, method: 'DestroyAll' }]); assert.notEqual(c.onShoot, it.onShoot);
  const walker = types.find(t => t.name === 'Walker')!; assert.deepEqual(walker.fields.map(x => x.name), ['speed', 'jumpHeight', 'gravity', 'feet', 'ground', 'jumps']); assert.deepEqual(walker.fields[2].range, [-30, 0]); assert.equal(walker.fields[0].header, 'Moving'); assert.equal(walker.fields[0].tooltip, 'Metres per second'); assert.equal(walker.fields[5].hidden, true);
});

test('lists, own classes and events of a script are never null, as if they came from the Inspector', () => {
  use({ path: 'Bag.cs', text: 'using System; using System.Collections.Generic; using UnityEngine; using UnityEngine.Events; [Serializable] public class Item { public string name; public int[] counts; public List<Vector3> places; public Item next; } [Serializable] public class Hit : UnityEvent<int> { } public class Bag : MonoBehaviour { public Item first; public List<Item> items; public string[] names; public UnityEvent used; public Hit hit; public string title; public GameObject owner; [NonSerialized] public Item none; Item hidden; [SerializeField] Item seen; public bool Hidden => hidden == null && none == null && seen != null; void Awake() { hit.AddListener(n => Debug.Log("hit " + n)); } public void Go() { used.Invoke(); hit.Invoke(3); } } [CreateAssetMenu(menuName = "Set")] public class Set : ScriptableObject { public List<int> numbers; }' });
  const b = add(make('bag'), 'Bag'); assert.equal(b.first.name, ''); assert.deepEqual([...b.first.counts], []); assert.equal(b.first.places.Count, 0); assert.equal(b.first.next, null); assert.equal(b.items.Count, 0); assert.equal(b.names.length, 0); assert.equal(b.owner, null); assert.equal(b.Hidden, true); b.Go(); assert.deepEqual(said(), ['hit 3']);
  const set = lib.ScriptableObject.CreateInstance(engine.kind('Set')); assert.equal(set.numbers.Count, 0); const again = make('two', new Vector3(), 'Bag').GetComponent(engine.kind('Bag')! as Any) as Any; assert.notEqual(again.first, b.first); assert.equal(b.title, ''); assert.deepEqual(wrong(), []);
});

// --- help with what doesn't exist here ----------------------------------------------------------------------

const says = (body: string, usings = '') => compile([{ path: 'T.cs', text: `using UnityEngine; using UnityEngine.UI; ${usings}\npublic class T : MonoBehaviour {\n${body}\n}` }]).diagnostics.map(d => d.message);
test('things that Unity has and this engine hasn’t are explained', () => {
  const cases: [string, RegExp, string?][] = [
    ['public TextMeshProUGUI label;', /Use Text/, 'using TMPro;'], ['public TMP_Text label;', /Use Text/, 'using TMPro;'], ['public Canvas canvas;', /don't need a Canvas/], ['public RectTransform area;', /anchor, position and size/], ['public Slider slider;', /fillAmount/],
    ['public Rigidbody2D body;', /3D.*Rigidbody/], ['void OnTriggerEnter2D(Collider2D other) { }', /3D.*Collider/], ['public Animator animator;', /animat/i], ['public NavMeshAgent agent;', /path/i, 'using UnityEngine.AI;'], ['public AnimationCurve curve;', /Mathf/], ['public HingeJoint hinge;', /[Jj]oints/],
    ['void OnGUI() { GUILayout.Label("x"); }', /GUI\.Label.*Rect/], ['public ParticleSystem p; void Start() { var m = p.main; }', /startSpeed/], ['public ParticleSystem p; void Start() { p.emission.enabled = true; }', /rateOverTime/], ['void Start() { System.IO.File.WriteAllText("a", "b"); }', /PlayerPrefs/],
    ['void Start() { File.WriteAllText("a", "b"); }', /PlayerPrefs/, 'using System.IO;'], ['void Start() { var s = JsonUtility.ToJson(this); }', /PlayerPrefs/], ['void Start() { Debug.Log(Input.GetTouch(0)); }', /touch/i], ['public InputAction move;', /Input\.GetAxis/, 'using UnityEngine.InputSystem;'],
    ['void Start() { var t = System.Threading.Tasks.Task.Delay(5); }', /coroutine/], ['void Start() { UnityEditor.EditorApplication.isPlaying = false; }', /editor/], ['public UnityEngine.AI.NavMeshAgent agent;', /path/i], ['public UnityEngine.InputSystem.InputAction move;', /Input\.GetAxis/], ['public Renderer r; void Start() { r.sharedMaterial.SetVector("_A", Vector3.zero); }', /SetColor/],
  ];
  for (const [body, want, usings] of cases) { const got = says(body, usings); assert.equal(got.length, 1, `${body}: ${got.join(' | ')}`); assert.match(got[0], want); }
});
test('names can be written out in full', () => {
  assert.deepEqual(says('public UnityEngine.UI.Text a; public UnityEngine.Events.UnityEvent b; public UnityEngine.Vector3 c; void Start() { GetComponent<UnityEngine.Renderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; UnityEngine.SceneManagement.SceneManager.LoadScene(0); if (UnityEngine.EventSystems.EventSystem.current.IsPointerOverGameObject()) return; UnityEngine.Debug.Log(UnityEngine.Random.value); }'), []);
});
test('attributes that would be ignored say so', () => {
  for (const a of ['[ExecuteInEditMode]', '[ExecuteAlways]', '[DefaultExecutionOrder(5)]']) assert.match(compile([{ path: 'T.cs', text: `using UnityEngine; ${a} public class T : MonoBehaviour { }` }]).diagnostics[0]?.message ?? '', /isn't supported/, a);
  assert.deepEqual(says('[ContextMenu("Go")] void Go() { } [Min(1)] public float a = 1; [Multiline] public string b; [Space] public int c; [NonSerialized] public int d;', 'using System;'), []);
});
