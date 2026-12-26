import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Compiler, describeError, load, setLoopLimit } from '../src/csharp/index';
import { scriptFrames } from '../src/csharp/lib/exceptions';
import { Vector3 } from '../src/math/index';

const dir = join(process.cwd(), 'tests/csharp');

/** A tiny engine, enough to check how scripts connect to one. */
const API = `
namespace Slopworks {
  public class Object { public string name { get; set; } [Inline("$x.same($1,$2)")] public static bool operator ==(Object a, Object b); [Inline("!$x.same($1,$2)")] public static bool operator !=(Object a, Object b); [Inline("$x.alive($1)")] public static implicit operator bool(Object o); public static void Destroy(Object o); }
  public class Component : Object { public T GetComponent<T>(); public Transform transform { get; } }
  public class MonoBehaviour : Component { public bool enabled { get; set; } }
  public class ScriptableObject : Object { }
  public class Transform : Component { public Vector3 position { get; set; } public void Translate(float x, float y, float z); }
  public struct Vector3 { public float x, y, z; public Vector3(float x, float y, float z); public static Vector3 zero { get; } public float magnitude { get; } public void Normalize(); public static Vector3 operator +(Vector3 a, Vector3 b); public static Vector3 operator *(Vector3 a, float s); public string ToString(); }
  public static class Random { [JS("Range")] public static float Range(float a, float b); [JS("RangeInt")] public static int Range(int a, int b); }
  public class SerializeField : System.Attribute { } public class HideInInspector : System.Attribute { } public class Range : System.Attribute { public Range(float min, float max); } public class Header : System.Attribute { public Header(string text); }
}`;
const compiler = new Compiler([{ path: 'engine.cs', text: API }]);

class EngineObject { name = 'thing'; dead = false; static Destroy(o: EngineObject) { o.dead = true; } ToString() { return this.name; } Equals(o: unknown) { return this === o; } }
class Component extends EngineObject { parts: unknown[] = []; get transform() { return transform; } GetComponent(T: { is(x: unknown): boolean }) { return this.parts.find(p => T.is(p)) ?? null; } }
class Transform extends Component { p = new Vector3(1, 2, 3); get position() { return this.p.$clone(); } set position(v: Vector3) { this.p = v.$clone(); } Translate(x: number, y: number, z: number) { this.p.x += x; this.p.y += y; this.p.z += z; } }
const transform = new Transform();
const alive = (o: EngineObject | null) => o != null && !o.dead;
const engine = {
  Object: EngineObject, Component, MonoBehaviour: class extends Component { enabled = true; }, ScriptableObject: class extends EngineObject { }, Transform, Vector3,
  Random: { Range: () => 0.5, RangeInt: (a: number) => a }, alive, same: (a: EngineObject | null, b: EngineObject | null) => (alive(a) ? a : null) === (alive(b) ? b : null),
};

function run(text: string, path = 'Test.cs', entry = 'Program') {
  const result = compiler.compile([{ path, text }]);
  assert.deepEqual(result.diagnostics.filter(d => d.severity === 'error').map(d => `${d.line}:${d.col} ${d.code} ${d.message}`), []);
  let out = '';
  const classes = load(result.scripts, { engine, write: s => { out += s; } });
  const main = classes.get(entry) as unknown as { Main(): void } | undefined;
  return { result, classes, main: () => { main!.Main(); return out; }, out: () => out };
}
/** Runs statements and returns what they print. */
const say = (body: string, more = '') => run(`using System; using System.Collections.Generic; using System.Linq; using UnityEngine;\n${more}\nclass Program { static void Main() {\n${body}\n} }`).main().trimEnd();

for (const f of readdirSync(dir).filter(f => f.endsWith('.cs'))) test(`${f} prints what real .NET prints`, () => {
  assert.equal(run(readFileSync(join(dir, f), 'utf8'), f).main(), readFileSync(join(dir, f.replace('.cs', '.out')), 'utf8'));
});

test('a crash names the C# file and line', () => {
  const p = run(`using System;
class Player {
  public string name;
  public int Length() {
    // a comment
    return name
      .Trim()
      .Length;
  }
}
class Program {
  static void Main() {
    int[] scores = { 1, 2 };
    var p = new Player();
    try { Console.WriteLine(scores[2]); }
    catch (IndexOutOfRangeException e) { Console.WriteLine(e.StackTrace.Contains("Crash.cs:15")); }

    Console.WriteLine(p.Length());
  }
}`, 'Crash.cs');
  let e: unknown;
  try { p.main(); } catch (x) { e = x; }
  assert.equal(p.out(), 'True\n');
  const d = describeError(e);
  assert.equal(`${d.type} ${d.file}:${d.line}`, 'NullReferenceException Crash.cs:7');
  assert.match(d.stack, /Player\.Length.*Crash\.cs:7[\s\S]*Program\.Main.*Crash\.cs:18/);
  assert.match(d.message, /null/i);
});

test('an endless loop is stopped and named', () => {
  const p = run(`class Program {
  static int n;
  static void Main() {
    while (true) {
      for (int i = 0; i < 10; i++) n++;
    }
  }
}`, 'Loop.cs');
  setLoopLimit(150);
  try { p.main(); assert.fail('should have been stopped'); } catch (e) { const d = describeError(e); assert.equal(d.file, 'Loop.cs'); assert.ok(d.line === 4 || d.line === 5, `line ${d.line}`); assert.match(d.message, /loop/); } finally { setLoopLimit(5000); }
});

test('calling itself forever is explained', () => {
  const p = run('class Program {\n static int F(int n) { return F(n + 1); }\n static void Main() { F(0); }\n}');
  try { p.main(); assert.fail('should have thrown'); } catch (e) { const d = describeError(e); assert.equal(d.type, 'StackOverflowException'); assert.equal(d.line, 2); assert.match(d.message, /itself/); }
});

test('float arithmetic rounds like .NET', () => {
  assert.equal(say('float t = 0; int n = 0; while (t < 1f) { t += 0.1f; n++; } Console.WriteLine(n + " " + (0.1f + 0.2f == 0.3f) + " " + (0.1 + 0.2 == 0.3) + " " + t.ToString("R"));'), '10 True False 1.0000001');
});

// --- mistakes ----------------------------------------------------------------
// [what, code, expected error code, text the message must contain]. `|` marks where the error should start.

const IN = (body: string) => `using System;\nusing System.Collections.Generic;\nusing UnityEngine;\nclass Item { public int count; int secret; public void Use(int times) { } public string Title => "t"; public static int Total; }\nabstract class Shape { public abstract float Area(); }\nclass T : MonoBehaviour {\nItem item = new Item(); float speed; int whole; string label; readonly int fixedOnce = 1; const int Max = 3; List<int> list = new List<int>();\nint Twice(int n) { return n * 2; } void Nothing() { } static void Still() { }\nvoid Test() {\n${body}\n}\n}`;
const MISTAKES: [string, string, string, string?][] = [
  ['misspelt variable', '|spede = 3;', 'CS0103', "Did you mean 'speed'?"],
  ['misspelt method', '|Twise(2);', 'CS0103', "Did you mean 'Twice'?"],
  ['misspelt member', 'item.|cuont = 1;', 'CS1061', "Did you mean 'count'?"],
  ['misspelt type', '|Itme i = null;', 'CS0246', "Did you mean 'Item'?"],
  ['private member', 'item.|secret = 1;', 'CS0122', 'public'],
  ['text into number', 'whole = |"5";', 'CS0029', 'int.Parse'],
  ['decimal number into float', 'speed = |2.5;', 'CS0664', '2.5f'],
  ['float into int', 'whole = |speed;', 'CS0266', '(int)'],
  ['number into text', 'label = |whole;', 'CS0029', 'ToString()'],
  ['assignment in a condition', 'if (|whole = 3) { }', 'CS0029', '=='],
  ['wrong argument type', 'item.Use(|"two");', 'CS1503', 'times'],
  ['missing argument', 'item.|Use();', 'CS7036', 'times'],
  ['too many arguments', 'item.|Use(1, 2);', 'CS1501', 'Use(int times)'],
  ['no such overload', 'Console.|WriteLine(1, 2, 3, 4, whole => 5);', 'CS1501'],
  ['method without brackets', '|item.Use;', 'CS0201', '()'],
  ['missing return value', '} int Bad() { |return;', 'CS0126', 'int'],
  ['missing return', '} int |Bad() { if (whole > 3) return 1;', 'CS0161', 'return'],
  ['returning from void', '|return 3;', 'CS0127', 'void'],
  ['instance member from static', '} static void S() { |whole = 1;', 'CS0120', 'static'],
  ['instance method on the type', '|Item.Use(3);', 'CS0120', 'Item'],
  ['static through an object', '|item.Total = 1;', 'CS0176', 'Item.Total'],
  ['used before assigned', 'int x; whole = |x;', 'CS0165', 'x'],
  ['declared twice', 'int x = 1; int |x = 2;', 'CS0128', 'x'],
  ['hidden by an inner variable', 'int x = 1; if (whole > 1) { int |x = 2; }', 'CS0136', 'x'],
  ['changing a copy', 'transform.|position.x = 3;', 'CS1612', 'transform.position'],
  ['read-only property', 'item.|Title = "x";', 'CS0200', 'Title'],
  ['read-only field', '|fixedOnce = 2;', 'CS0191', 'readonly'],
  ['changing a constant', '|Max = 4;', 'CS0131', 'const'],
  ['foreach over a number', 'foreach (int i in |whole) { }', 'CS1579', 'int'],
  ['changing the foreach variable', 'foreach (int i in list) { |i = 3; }', 'CS1656', 'foreach'],
  ['break outside a loop', '|break;', 'CS0139', 'loop'],
  ['fall-through in a switch', 'switch (whole) { |case 1: whole = 2; case 2: break; }', 'CS0163', 'break'],
  ['same case twice', 'switch (whole) { case 1: break; case |1: break; }', 'CS0152', '1'],
  ['making an abstract object', 'var s = |new Shape();', 'CS0144', 'abstract'],
  ['making a script with new', 'var s = |new T();', 'CS0000', 'AddComponent'],
  ['constructor arguments', 'var i = |new Item(3);', 'CS1729', 'Item'],
  ['operator on wrong types', 'bool b = |label > 3;', 'CS0019', "'>'"],
  ['not on a number', 'bool b = |!whole;', 'CS0023', '!'],
  ['number too big', 'byte b = |300;', 'CS0031', 'byte'],
  ['int number too big', 'int n = |3000000000;', 'CS0266', 'int'],
  ['type used as a value', 'var v = |Item;', 'CS0119', 'Item'],
  ['var without a value', 'var |v;', 'CS0818', 'var'],
  ['var from null', 'var |v = null;', 'CS0815', 'null'],
  ['indexing something that has no items', 'whole = |item[0];', 'CS0021', 'Item'],
  ['calling a number', '|whole();', 'CS1955', 'whole'],
  ['no value from void', 'whole = |Nothing();', 'CS0029', 'void'],
  ['lambda with the wrong number of inputs', 'Func<int, int> f = |(a, b) => a;', 'CS1593', '1'],
  ['wrong generic count', '|List l = null;', 'CS0305', 'List<int>'],
  ['constant condition type', 'while (|whole) { }', 'CS0029', 'bool'],
  ['ref forgotten', '} void R(ref int n) { } void S() { R(|whole);', 'CS1620', 'ref'],
  ['ref to a property', '} void R(ref string n) { } void S() { R(ref |item.Title);', 'CS0206', 'ref'],
  ['using a missing namespace name', '|StringBuilder sb = null;', 'CS0246', 'using System.Text;'],
];
for (const [what, body, code, text] of MISTAKES) test(`mistake: ${what}`, () => {
  const marked = IN(body), at = marked.indexOf('|', marked.indexOf('void Test')), source = marked.slice(0, at) + marked.slice(at + 1);
  const { diagnostics } = compiler.compile([{ path: 'T.cs', text: source }]), errors = diagnostics.filter(d => d.severity === 'error');
  const shown = errors.map(e => `${e.line}:${e.col} ${e.code} ${e.message}`).join('\n');
  assert.equal(errors.length, 1, shown || 'no error reported');
  const line = marked.slice(0, at).split('\n').length, col = at - marked.lastIndexOf('\n', at - 1);
  assert.equal(`${errors[0].code} at ${errors[0].line}:${errors[0].col}`, `${code} at ${line}:${col}`, shown);
  if (text) assert.ok(errors[0].message.includes(text), `"${errors[0].message}" should mention "${text}"`);
});

const CLASS_MISTAKES: [string, string, string, string][] = [
  ['override without a base', 'class A { public override void Jmp() { } }', 'CS0115', 'Jmp'],
  ['override of a plain method', 'class A { public void Go() { } } class B : A { public override void Go() { } }', 'CS0506', 'virtual'],
  ['abstract member left out', 'abstract class A { public abstract int Go(); } class B : A { }', 'CS0534', 'Go'],
  ['interface member left out', 'interface I { void Go(int n); } class B : I { }', 'CS0535', 'Go(int n)'],
  ['interface member not public', 'interface I { void Go(); } class B : I { void Go() { } }', 'CS0535', 'public'],
  ['duplicate class', 'class A { } class A { }', 'CS0101', 'A'],
  ['duplicate method', 'class A { void F(int a) { } void F(int b) { } }', 'CS0111', 'F'],
  ['duplicate field', 'class A { int x; float x; }', 'CS0102', 'x'],
  ['circular inheritance', 'class A : B { } class B : A { }', 'CS0146', 'itself'],
  ['base constructor needs arguments', 'class A { public A(int n) { } } class B : A { }', 'CS7036', 'n'],
  ['unknown using', 'using Sytem; class A { }', 'CS0246', "Did you mean 'System'?"],
  ['method without body', 'class A { void F(); }', 'CS0501', 'F'],
  ['static class instance member', 'static class A { int x; }', 'CS0708', 'static'],
];
for (const [what, source, code, text] of CLASS_MISTAKES) test(`mistake: ${what}`, () => {
  const errors = compiler.compile([{ path: 'T.cs', text: source }]).diagnostics.filter(d => d.severity === 'error'), shown = errors.map(e => `${e.line}:${e.col} ${e.code} ${e.message}`).join('\n');
  assert.ok(errors.length >= 1, 'no error reported');
  assert.equal(errors[0].code, code, shown);
  assert.ok(errors[0].message.includes(text), shown);
});

test('missing using System.Linq is recognised', () => {
  const { diagnostics } = compiler.compile([{ path: 'T.cs', text: 'using System.Collections.Generic; class A { int F(List<int> l) { return l.Where(x => x > 1).Count(); } }' }]);
  assert.match(diagnostics[0].message, /using System\.Linq;/);
});

test('one mistake does not hide the next, or invent others', () => {
  const { diagnostics } = compiler.compile([{ path: 'T.cs', text: IN('int a = "x";\nfoo.bar.baz(1).qux = 3;\nvar q = missing(3); q.anything();\nwhole = 1;') }]);
  assert.deepEqual(diagnostics.map(d => `${d.line} ${d.code}`), ['10 CS0029', '11 CS0103', '12 CS0103']);
});

test('files see each other, whatever their order', () => {
  const a = { path: 'A.cs', text: 'using System;\nclass Program : Base { static void Main() { Console.WriteLine(new Program().Hi() + new Outer.Inner().v + Outer.Kind.B); } }' };
  const b = { path: 'B.cs', text: 'class Base : Outer.Inner { public string Hi() => "hi" + v; }\nclass Outer { public class Inner { public int v = Later.start; } public enum Kind { A, B } }\nstatic class Later { public static int start = 4; }' };
  for (const files of [[a, b], [b, a]]) {
    const r = compiler.compile(files); assert.deepEqual(r.diagnostics, []);
    let out = ''; const classes = load(r.scripts, { engine, write: s => { out += s; } });
    (classes.get('Program') as unknown as { Main(): void }).Main();
    assert.equal(out, 'hi44B\n');
  }
});

// --- the engine side -----------------------------------------------------------

test('scripts and their fields are listed for the Inspector', () => {
  const { result, classes } = run(`using UnityEngine; using System.Collections.Generic;
public enum Team { Red, Blue }
[System.Serializable] public class Slot { public string item = "none"; public int amount = 1; }
/// <summary>Moves about.</summary>
public class Mover : MonoBehaviour {
  [Header("Motion")] [Range(0, 10)] public float speed = 5f; public int lives = 3; public bool jump = true; public string title = "hi";
  public Vector3 direction = new Vector3(0, 1, 0); public Team team = Team.Blue; public Transform target; public List<Slot> slots = new List<Slot>(); public int[] numbers = { 1, 2 }; public Mover other;
  [SerializeField] int hidden = 7; int secret = 1; [HideInInspector] public int quiet; public static int shared; public const int K = 1; [System.NonSerialized] public int skipped; public readonly int fixedOne = 1; public int Prop { get; set; } public System.Action callback; public Dictionary<int, int> map;
  void Update() { transform.Translate(speed, 0, 0); }
}
public abstract class Base : MonoBehaviour { } public class Data : ScriptableObject { public int v = 2; } class Plain { }`);
  assert.deepEqual(result.types.map(t => `${t.kind} ${t.name}`), ['component Mover', 'asset Data']);
  const m = result.types[0];
  assert.deepEqual(m.fields.map(f => f.name), ['speed', 'lives', 'jump', 'title', 'direction', 'team', 'target', 'slots', 'numbers', 'other', 'hidden', 'quiet']);
  const f = Object.fromEntries(m.fields.map(x => [x.name, x]));
  assert.deepEqual([f.speed.type, f.speed.range, f.speed.header], [{ k: 'float' }, [0, 10], 'Motion']);
  assert.deepEqual(f.team.type, { k: 'enum', name: 'Team', names: ['Red', 'Blue'], values: [0, 1], flags: false });
  assert.deepEqual(f.target.type, { k: 'ref', name: 'Transform' }); assert.deepEqual(f.other.type, { k: 'ref', name: 'Mover' });
  assert.deepEqual(f.numbers.type, { k: 'list', of: { k: 'int' }, array: true });
  assert.equal(f.quiet.hidden, true);
  const slot = f.slots.type as { k: string; of: { k: string; name: string; fields: { name: string }[] } };
  assert.equal(slot.k, 'list'); assert.equal(slot.of.k, 'object'); assert.deepEqual(slot.of.fields.map(x => x.name), ['item', 'amount']);
  assert.equal(m.doc, 'Moves about.');
  const o = new (classes.get('Mover') as unknown as new () => { speed: number; hidden: number; Update(): void })();
  assert.deepEqual([o.speed, o.hidden], [5, 7]);
  transform.p = new Vector3(); o.Update(); assert.equal(transform.p.x, 5);
});

test('destroyed objects equal null, and structs from the engine are copied', () => {
  assert.equal(say(`
var t = new Transform(); Vector3 p = t.position; p.x = 9; Console.WriteLine(t.position.x + " " + p.x); t.position = p; p.x = 1; Console.WriteLine(t.position.x);
Vector3 q = p; q += new Vector3(1, 1, 1) * 2; Console.WriteLine(p.x + " " + q.x); q.Normalize(); Console.WriteLine(q.magnitude);
Console.WriteLine((t == null) + " " + (t ? "alive" : "gone")); Object.Destroy(t); Console.WriteLine((t == null) + " " + (t ? "alive" : "gone") + " " + (!t));
Console.WriteLine(UnityEngine.Random.Range(1, 5) + " " + Random.Range(1f, 5f));`), '1 9\n9\n1 3\n1\nFalse alive\nTrue gone True\n1 0.5');
});

test('GetComponent finds classes and interfaces', () => {
  const p = run(`using UnityEngine; interface IHurt { int Hurt(int n); } class Enemy : MonoBehaviour, IHurt { public int hp = 9; public int Hurt(int n) { hp -= n; return hp; } } class Gun : MonoBehaviour { public int Fire() { var h = GetComponent<IHurt>(); return h == null ? -1 : h.Hurt(2); } public bool Has() => GetComponent<Enemy>() != null; }`);
  const make = (n: string) => new (p.classes.get(n) as unknown as new () => { parts: unknown[]; Fire(): number; Has(): boolean })();
  const g = make('Gun'); assert.deepEqual([g.Fire(), g.Has()], [-1, false]); g.parts.push(make('Enemy')); assert.deepEqual([g.Fire(), g.Has()], [7, true]);
});

test('common patterns that are easy to get wrong', () => {
  assert.equal(say('string s = null; s += "a"; s += 1; s += 2.5f; s += true; s += \'c\'; Console.WriteLine(s + null + "!");'), 'a12.5Truec!');
  assert.equal(say('int a = 7; a /= 2; a *= 3; a -= 1; a %= 5; a <<= 3; a |= 1; a ^= 2; Console.WriteLine(a); byte b = 250; b += 10; Console.WriteLine(b); uint u = 0; u--; Console.WriteLine(u); int big = int.MaxValue; big++; Console.WriteLine(big); long l = 5000000000; Console.WriteLine(l * 2 + " " + l / 3);'), '27\n4\n4294967295\n-2147483648\n10000000000 1666666666');
  assert.equal(say('var d = new Dictionary<string, List<int>>(); if (!d.ContainsKey("a")) d["a"] = new List<int>(); d["a"].Add(3); d["a"][0]++; d["a"][0] += 5; foreach (var (k, v) in d) Console.WriteLine(k + v[0]); foreach (KeyValuePair<string, List<int>> kv in d) Console.WriteLine(kv.Key + kv.Value.Count);'), 'a9\na1');
  assert.equal(say('int i = 5; int j = i++ + ++i; Console.WriteLine(i + " " + j); int[] a = { 0, 0, 0 }; int k = 0; a[k++] = k; a[k++] += 5; Console.WriteLine(a[0] + " " + a[1] + " " + k);'), '7 12\n1 5 2');
  assert.equal(say('int[,] g = new int[2, 3]; g[1, 2] = 4; g[0, 1]++; int t = 0; foreach (int v in g) t += v; Console.WriteLine(t + " " + g.Length + " " + g.GetLength(1)); int[][] jag = new int[2][]; jag[0] = new[] { 1, 2 }; Console.WriteLine(jag[0][1] + " " + (jag[1] == null));'), '5 6 3\n2 True');
  assert.equal(say('Console.WriteLine(P.Get()?.next?.v ?? -1); Console.WriteLine(P.Get().next?.next?.ToString() == null); P p = null; p?.Hit(P.Boom()); Console.WriteLine(P.n);', 'class P { public P next; public int v = 3; public static int n; public static P Get() { n++; return new P { next = new P() }; } public void Hit(int x) { } public static int Boom() { n = 100; return 1; } }'), '3\nTrue\n2');
  assert.equal(say('var list = new List<(string name, int score)> { ("a", 2), ("b", 9) }; list.Sort((x, y) => y.score.CompareTo(x.score)); Console.WriteLine(list[0].name + " " + list.Max(x => x.score) + " " + list[1]); var (n, s) = list[0]; Console.WriteLine(n + s);'), 'b 9 (a, 2)\nb9');
  assert.equal(say('object[] all = { 1, 2f, "x", null }; int c = 0; foreach (var o in all) if (o is int or float) c++; Console.WriteLine(c); Console.WriteLine(string.Format("{0,5}|{1,-5}|{2:0.0}", 1, "ab", 2.55f)); Console.WriteLine($"{1 + 1,3}{(true ? "y" : "n")}{{}}");'), '2\n    1|ab   |2.6\n  2y{}');
});

// --- autocomplete ---------------------------------------------------------------

test('autocomplete offers what fits', () => {
  const at = (text: string) => { const offset = text.indexOf('|'); return compiler.complete([{ path: 'T.cs', text: text.replace('|', '') }], 'T.cs', offset); };
  const names = (text: string) => at(text).map(c => c.name);
  const wrap = (body: string) => `using UnityEngine; using System.Collections.Generic; class Foe { public int hp; int own; public void Hit(int n) { } public static Foe First; } enum Team { Red, Blue } class T : MonoBehaviour { Foe foe; float speed; void Update() { int local = 1; ${body} } void Later() { } }`;
  assert.deepEqual(names(wrap('foe.|')).filter(n => !['Equals', 'GetHashCode', 'GetType', 'ToString'].includes(n)), ['Hit', 'hp']);
  assert.ok(names(wrap('transform.|')).includes('position')); assert.deepEqual(names(wrap('Team.|')), ['Blue', 'Red']); assert.ok(names(wrap('Foe.|')).includes('First'));
  const all = names(wrap('|')); for (const n of ['local', 'speed', 'foe', 'Later', 'transform', 'Foe', 'Vector3', 'if', 'foreach']) assert.ok(all.includes(n), n);
  assert.ok(names(wrap('var x = new List<Foe>(); x[0].|')).includes('hp')); assert.ok(names(wrap('foreach (var f in new List<Foe>()) { f.| }')).includes('hp'));
  assert.ok(names(wrap('System.Action<Foe> a = f => f.|;')).includes('hp'));
  const hit = at(wrap('foe.H|')).find(c => c.name === 'Hit')!; assert.equal(hit.kind, 'method'); assert.equal(hit.detail, 'void Hit(int n)');
  assert.deepEqual(names('class T { void F() { "|'), []);
});

test('stack traces of other browsers are read as well', () => {
  const of = (l: string) => scriptFrames(l).map(f => `${f.name} ${f.file} ${f.line} ${f.col}`)[0];
  assert.equal(of('    at Loud.Update (Scripts/Loud.cs:13:9)'), 'Loud.Update Scripts/Loud.cs 13 9'); assert.equal(of('Update@Scripts/My%20things/Loud.cs:13:9'), 'Update Scripts/My things/Loud.cs 13 9'); assert.equal(of('    at Scripts/Loud.cs:3:1'), ' Scripts/Loud.cs 3 1');
  assert.equal(of('    at async Loud.Go (Scripts/Loud (1).cs:2:5)'), 'Loud.Go Scripts/Loud (1).cs 2 5'); assert.equal(of('    at Engine.frame (http://localhost/page:1:2345)'), undefined);
});
