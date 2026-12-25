import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, parseExpression } from '../src/csharp/parser';
import type { Expr, TypeNode, Pattern } from '../src/csharp/ast';

// Prints an expression as nested brackets, so tests can show its structure on one line.
const T = (t?: TypeNode | null): string => !t ? '_' : t.k === 'tname' ? (t.qual ? T(t.qual) + '.' : '') + t.name + (t.args.length ? `<${t.args.map(T).join(',')}>` : '')
  : t.k === 'tarray' ? `${T(t.elem)}[${','.repeat(t.rank - 1)}]` : t.k === 'tnullable' ? T(t.elem) + '?' : `(${t.items.map(i => T(i.type)).join(',')})`;
const P = (p: Pattern): string => p.k === 'pconst' ? S(p.e) : p.k === 'ptype' ? `${T(p.type)}${p.name ? ':' + p.name : ''}` : p.k === 'pnot' ? `not ${P(p.p)}`
  : p.k === 'pbin' ? `(${p.op} ${P(p.l)} ${P(p.r)})` : p.k === 'prel' ? `${p.op}${S(p.e)}` : p.k === 'pdiscard' ? '_' : p.k === 'pvar' ? `var ${p.name}` : '{…}';
function S(e: Expr | null | undefined): string {
  if (!e) return '_';
  switch (e.k) {
    case 'lit': return e.type === 'string' ? JSON.stringify(e.value) : e.type === 'char' ? `'${String.fromCharCode(e.value as number)}'` : String(e.value) + (e.type === 'float' ? 'f' : '');
    case 'name': return e.name + (e.targs ? `<${e.targs.map(T).join(',')}>` : '');
    case 'member': return `${S(e.obj)}${e.cond ? '?.' : '.'}${e.name}${e.targs ? `<${e.targs.map(T).join(',')}>` : ''}`;
    case 'type': return T(e.type);
    case 'call': return `(call ${S(e.fn)}${e.args.map(a => ' ' + (a.name ? a.name + ':' : '') + (a.mode ? a.mode + ' ' : '') + (a.decl ? `${a.decl.type ? T(a.decl.type) : "var"} ${a.decl.name}` : S(a.e))).join('')})`;
    case 'index': return `${S(e.obj)}${e.cond ? '?' : ''}[${e.args.map(a => S(a.e)).join(',')}]`;
    case 'bin': return `(${e.op} ${S(e.l)} ${S(e.r)})`;
    case 'assign': return `(${e.op} ${S(e.l)} ${S(e.r)})`;
    case 'un': return `(${e.op}${S(e.e)})`;
    case 'inc': return e.prefix ? `(${e.op}${S(e.e)})` : `(${S(e.e)}${e.op})`;
    case 'cond': return `(? ${S(e.c)} ${S(e.a)} ${S(e.b)})`;
    case 'cast': return `(cast ${T(e.type)} ${S(e.e)})`;
    case 'is': return `(is ${S(e.e)} ${P(e.p)})`;
    case 'as': return `(as ${S(e.e)} ${T(e.type)})`;
    case 'lambda': return `(λ ${e.params.map(p => (p.type ? T(p.type) + ' ' : '') + p.name).join(',')} → ${'stmts' in e.body ? '{…}' : S(e.body)})`;
    case 'new': return `(new ${T(e.type)}${e.args.map(a => ' ' + S(a.e)).join('')}${e.init ? ' {' + e.init.map(i => i.name ? `${i.name}=${S(i.value)}` : i.index ? `[${i.index.map(S)}]=${S(i.value)}` : S(i.value)).join(',') + '}' : ''})`;
    case 'newarr': return `(newarr ${T(e.elem)} [${e.sizes.map(S).join(',')}]${e.init ? ' ' + S(e.init) : ''})`;
    case 'arrinit': return `{${e.items.map(S).join(',')}}`;
    case 'interp': return `(interp ${e.parts.map(p => typeof p === 'string' ? JSON.stringify(p) : S(p.e) + (p.align ? ',' + S(p.align) : '') + (p.format ? ':' + p.format : '')).join(' ')})`;
    case 'typeof': return `(typeof ${T(e.type)})`;
    case 'nameof': return `(nameof ${S(e.e)})`;
    case 'default': return `(default ${T(e.type)})`;
    case 'switchx': return `(switch ${S(e.e)} ${e.arms.map(a => `${P(a.p)}${a.when ? ' when ' + S(a.when) : ''}→${S(a.value)}`).join(' ')})`;
    case 'tuple': return `(tuple ${e.items.map(i => S(i.e)).join(' ')})`;
    case 'throwx': return `(throw ${S(e.e)})`;
    default: return e.k;
  }
}
const shows = (src: string, expected: string) => {
  const { expr, errors } = parseExpression(src);
  assert.deepEqual(errors.map(e => e.message), [], src);
  assert.equal(S(expr), expected, src);
};

test('operators group the way C# groups them', () => {
  shows('1 + 2 * 3', '(+ 1 (* 2 3))');
  shows('a - b - c', '(- (- a b) c)');
  shows('a = b = c', '(= a (= b c))');
  shows('a || b && c == d', '(|| a (&& b (== c d)))');
  shows('a ?? b ?? c', '(?? a (?? b c))');
  shows('x ? y : z ? 1 : 2', '(? x y (? z 1 2))');
  shows('-a.b * !c', '(* (-a.b) (!c))');
  shows('i++ + ++j', '(+ (i++) (++j))');
  shows('a << 2 >> b', '(>> (<< a 2) b)');
  shows('a >>= 2', '(>>= a 2)');
  shows('a & b | c ^ d', '(| (& a b) (^ c d))');
  shows('x is Enemy e && e.hp > 0', '(&& (is x Enemy:e) (> e.hp 0))');
  shows('o as Player ?? p', '(?? (as o Player) p)');
});

test('generic calls and comparisons are told apart', () => {
  shows('GetComponent<Rigidbody>()', '(call GetComponent<Rigidbody>)');
  shows('go.GetComponent<Rigidbody>().mass', '(call go.GetComponent<Rigidbody>).mass');
  shows('a < b', '(< a b)');
  shows('i < n && j > m', '(&& (< i n) (> j m))');
  shows('new Dictionary<string, List<int>>()', '(new Dictionary<string,List<int>>)');
  shows('f(a < b, c > d)', '(call f (< a b) (> c d))');
});

test('casts and brackets are told apart', () => {
  shows('(int)x', '(cast int x)');
  shows('(int)-x', '(cast int (-x))');
  shows('(a) - b', '(- a b)');
  shows('(Player)obj', '(cast Player obj)');
  shows('(float)(a + b) / 2', '(/ (cast float (+ a b)) 2)');
  shows('(a + b) * c', '(* (+ a b) c)');
  shows('(List<int>)x', '(cast List<int> x)');
});

test('lambdas, object creation, arrays', () => {
  shows('x => x + 1', '(λ x → (+ x 1))');
  shows('(a, b) => a.CompareTo(b)', '(λ a,b → (call a.CompareTo b))');
  shows('() => { }', '(λ  → {…})');
  shows('(int a, string b) => a', '(λ int a,string b → a)');
  shows('new Vector3(1, 2f, 3)', '(new Vector3 1 2f 3)');
  shows('new Foo { a = 1, b = { 2 } }', '(new Foo {a=1,b={2}})');
  shows('new List<int> { 1, 2 }', '(new List<int> {1,2})');
  shows('new Dictionary<string,int> { ["a"] = 1 }', '(new Dictionary<string,int> {["a"]=1})');
  shows('new int[5]', '(newarr int [5])');
  shows('new int[2, 3]', '(newarr int [2,3])');
  shows('new int[3][]', '(newarr int[] [3])');
  shows('new[] { 1, 2 }', '(newarr _ [] {1,2})');
  shows('new int[] { 1 }', '(newarr int [] {1})');
  shows('new(1, 2)', '(new _ 1 2)');
});

test('member access, ref and out, named arguments, null checks', () => {
  shows('Physics.Raycast(ray, out hit, 5f)', '(call Physics.Raycast ray out hit 5f)');
  shows('F(out var x, ref y, z: 3)', '(call F out var x ref y z:3)');
  shows('F(out int n)', '(call F out int n)');
  shows('a?.b?[0].c', 'a?.b?[0].c');
  shows('OnDied?.Invoke(1)', '(call OnDied?.Invoke 1)');
  shows('int.Parse("4")', '(call int.Parse "4")');
  shows('map[x, y]', 'map[x,y]');
  shows('typeof(List<int>)', '(typeof List<int>)');
  shows('nameof(a.b)', '(nameof a.b)');
  shows('default(int)', '(default int)');
});

test('numbers and strings', () => {
  shows('0xFF', '255'); shows('1_000', '1000'); shows('0b101', '5'); shows('1.5f', '1.5f'); shows('.5', '0.5'); shows('1e3', '1000');
  shows(String.raw`"a\n\"b\" \u0041"`, JSON.stringify('a\n"b" A'));
  shows('@"C:\\dir ""x"""', JSON.stringify('C:\\dir "x"'));
  shows(String.raw`'\n'`, "'\n'");
  shows('$"hp {hp:F1}/{max,5} {{x}}"', '(interp "hp " hp:F1 "/" max,5 " {x}")');
  shows('$"{(a ? "yes" : "no")} {d["k"]}"', '(interp (? a "yes" "no") " " d["k"])');
});

test('switch expressions, patterns, tuples', () => {
  shows('s switch { 1 => "a", > 5 => "b", _ => "c" }', '(switch s 1→"a" >5→"b" _→"c")');
  shows('x is not null', '(is x not null)');
  shows('x is > 1 and < 5 or 9', '(is x (or (and >1 <5) 9))');
  shows('(1, "a")', '(tuple 1 "a")');
  shows('x ?? throw new Exception("no")', '(?? x (throw (new Exception "no")))');
});

const unit = (src: string) => parse(src, 'Test.cs');

test('a typical script', () => {
  const { unit: u, errors } = unit(`
using UnityEngine;
using System.Collections.Generic;

namespace Game {
  /// <summary>Moves the player.</summary>
  [RequireComponent(typeof(Rigidbody))]
  public class Player : MonoBehaviour, IDamageable {
    [SerializeField, Range(0, 10)] private float speed = 5f, jump;
    public static int count;
    public int Health { get; private set; } = 100;
    public bool Alive => Health > 0;
    public event System.Action<int> OnHit;
    enum State { Idle, Run = 5, Jump }
    void Start() { count++; }
    protected virtual void Update()
    {
      for (int i = 0, n = 3; i < n; i++) { if (i == 1) continue; else break; }
      foreach (var e in FindObjectsOfType<Enemy>()) e.Hit(1);
      int[] a = { 1, 2 };
      Vector3 v = transform.position; v.x += 1;
      switch (State.Idle) { case State.Idle: case State.Run: v.y = 1; break; default: return; }
      do { a[0]--; } while (a[0] > 0);
      try { Hurt(3, flag: true); } catch (System.Exception ex) when (ex != null) { throw; } finally { }
      int Local(int q) => q * 2;
    }
    IEnumerator Blink(float t = 0.5f, params int[] more) { yield return new WaitForSeconds(t); yield break; }
    public T Find<T>(string name) where T : Component, new() { return null; }
    public static Player operator +(Player a, Player b) { return a; }
    public static implicit operator bool(Player p) => p != null;
    public int this[int i] { get { return i; } set { count = value; } }
    public Player(int hp) : base() { Health = hp; }
  }
  public interface IDamageable { void Hurt(int amount, bool flag); int Hp { get; } }
  public struct Cell { public int x, y; }
  public delegate void Handler(object sender, int e);
}`);
  assert.deepEqual(errors, []);
  assert.deepEqual(u.types.map(t => `${t.kind} ${t.name}`), ['class Player', 'interface IDamageable', 'struct Cell', 'delegate Handler']);
  const p = u.types[0];
  assert.equal(p.ns, 'Game');
  assert.match(p.doc ?? '', /Moves the player/);
  assert.deepEqual(p.bases.map(T), ['MonoBehaviour', 'IDamageable']);
  assert.deepEqual(p.members.map(m => m.k), ['field', 'field', 'prop', 'prop', 'field', 'typedecl', 'method', 'method', 'method', 'method', 'operator', 'operator', 'prop', 'ctor']);
  assert.deepEqual(p.attrs.map(a => a.name), ['RequireComponent']);
});

const firstError = (src: string) => { const e = unit(src).errors[0]; return e ? `${e.code} ${e.line} ${e.message}` : 'none'; };

test('explicit interface members keep the interface they belong to', () => {
  const { unit: u, errors } = unit('class A : IB<int> { void IB<int>.Go() { } int IC.N { get; } T Pick<T>(T a) { return a; } }');
  assert.deepEqual(errors, []);
  assert.deepEqual(u.types[0].members.map(m => m.k === 'method' ? `${T(m.iface)} ${m.name}` : m.k === 'prop' ? m.name : ''), ['IB<int> Go', 'N', '_ Pick']);
});

test('syntax errors point at the right line', () => {
  assert.match(firstError('class A {\n void F() {\n  int x = 5\n  x++;\n }\n}'), /^CS1002 3 /);
  assert.match(firstError('class A {\n void F() {\n  if (x {\n  }\n }\n}'), /^CS1026 3 /);
  assert.match(firstError('class A {\n void F() {\n  int y = ;\n }\n}'), /^CS1525 3 /);
  assert.match(firstError('class A {\n void F() {\n   G();\n'), /^CS1513 3 /);
  assert.match(firstError('class A {\n string s = "abc;\n}'), /^CS1010 2 /);
  assert.match(firstError('class A {\n void F() { }\n}\n}'), /^CS1022 4 /);
});

test('one mistake does not hide a second one further down', () => {
  const lines = unit('class A {\n void F() {\n  int x = 5\n  x++;\n }\n void G() {\n  y = = 3;\n }\n int ok;\n}').errors.map(e => e.line);
  assert.deepEqual(lines, [3, 7]);
});

test('unsupported features are named plainly', () => {
  assert.match(firstError('class A { async void F() { await G(); } }'), /async.*coroutine/i);
  assert.match(firstError('class A { unsafe void F() { } }'), /unsafe/);
});

test('#if picks a branch, #region is ignored, comments are skipped', () => {
  const { unit: u, errors } = unit('#region X\nclass A {\n#if UNITY_EDITOR\n int bad;\n#elif SLOPWORKS && !NOPE\n int good; /* int no; */ // int no2;\n#else\n int bad2;\n#endif\n}\n#endregion');
  assert.deepEqual(errors, []);
  assert.deepEqual(u.types[0].members.map(m => m.k === 'field' && m.decls[0].name), ['good']);
});

test('broken input never hangs or crashes the parser', () => {
  const src = `using X; class A<T> : B { [Range(0,1)] public float s = 1.5f; void F(int a, ref int b) { for (int i = 0; i < 3; i++) { x[i] = $"a{i:F2}" + (int)y; } var q = new List<int> { 1, 2 }; switch (a) { case 1: break; } foreach (var z in q) if (z is int k) G(out var m, (p, r) => p + r); } }`;
  let seed = 12345; const rnd = (n: number) => { seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 1 | 0; return (seed >>> 0) % n; };
  const bits = ['{', '}', '(', ')', '<', '>', ';', ',', '"', "'", '$"', '=', '=>', 'class', 'new', 'if', '[', ']', '.', '?', 'int', '#if', '/*', '@', '1', ':', 'case'];
  const start = Date.now();
  for (let n = 0; n < 2000; n++) {
    let s = src;
    for (let k = 1 + rnd(4); k > 0; k--) {
      const i = rnd(s.length);
      s = rnd(2) ? s.slice(0, i) + s.slice(i + 1 + rnd(12)) : s.slice(0, i) + bits[rnd(bits.length)] + s.slice(i);
    }
    parse(s, 'Fuzz.cs');
  }
  assert.ok(Date.now() - start < 8000, 'too slow');
});
