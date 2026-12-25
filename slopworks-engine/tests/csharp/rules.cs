// The rules people rarely think about: order of evaluation, copies, overflow, hiding, cleaning up.
using System;
using System.Collections.Generic;
using System.Linq;

class Tracer { public static List<string> log = new List<string>(); public static T L<T>(string s, T v) { log.Add(s); return v; } public static void Show(string name) { Console.WriteLine(name + ": " + string.Join(" ", log)); log.Clear(); } }

class Base
{
    public string made = "field"; protected int calls;
    public Base() { made += "-" + Kind(); Tracer.log.Add("Base()"); }
    public Base(string s) : this() { made += "-" + s; }
    protected virtual string Kind() => "base";
    public virtual int Value { get; set; } = 1;
    public virtual string this[string k] => "B" + k;
    public string Hidden() => "base hidden"; public static string Where = "base static";
    public override string ToString() => $"{GetType().Name}({made})";
}
class Derived : Base
{
    readonly string early = Tracer.L("early", "e"); int extra = 5;
    public Derived() : base("d") { Tracer.log.Add("Derived()"); extra++; }
    public Derived(int n) { extra = n; }
    protected override string Kind() => "derived" + (early ?? "null") + extra;
    public override int Value { get => base.Value * 10; set { calls++; base.Value = value + calls; } }
    public override string this[string k] => base[k] + "D";
    public new string Hidden() => "derived hidden/" + base.Hidden(); public new static string Where = "derived static";
}
sealed class Leaf : Derived { public override int Value { set { base.Value = value * 2; } } protected override string Kind() { return "leaf/" + base.Kind(); } }

struct Counter { public int n; public int[] shared; public Counter(int n) { this.n = n; shared = new int[1]; } public int Next() { shared[0]++; return ++n; } public void Next2() { n += 2; } public Counter With(int v) { var c = this; c.n = v; return c; } public override string ToString() => n + "/" + (shared == null ? "null" : shared[0].ToString()); }
class Holder { public Counter field = new Counter(10); public Counter Prop { get; set; } = new Counter(20); public readonly Counter fixedOne = new Counter(30); public Counter? maybe; public Counter[] many = new Counter[2]; }

class Res : IDisposable { readonly string n; public Res(string n) { this.n = n; Tracer.log.Add("open " + n); } public void Dispose() => Tracer.log.Add("close " + n); }
class MyError : Exception { public int Code { get; } public MyError(int code, string m = "mine") : base(m) { Code = code; } }
interface IShape { double Area { get; } string Info(); } class Sq : IShape { public double Area => 4; public string Info() => "area " + Area.ToString("0.0"); } class Ci : IShape { public double Area => 3.14159; public string Info() => "circle"; }
class Pool<T> where T : class, new() { static int created; readonly Stack<T> free = new Stack<T>(); public T Get() { if (free.Count > 0) return free.Pop(); created++; return new T(); } public void Put(T t) => free.Push(t); public static int Created => created; }
class Node<T> where T : IComparable<T> { public T value; public Node<T> left, right; public Node(T v) { value = v; } public void Add(T v) { ref_(v.CompareTo(value) < 0, v); } void ref_(bool l, T v) { if (l) { if (left == null) left = new Node<T>(v); else left.Add(v); } else if (right == null) right = new Node<T>(v); else right.Add(v); } public IEnumerable<T> Walk() { if (left != null) foreach (var x in left.Walk()) yield return x; yield return value; if (right != null) foreach (var x in right.Walk()) yield return x; } }

class Program
{
    static int f; static int F() => ++f; static int G(int x) { Tracer.log.Add("G" + x); return x; }
    static string O(int x) => "int"; static string O(long x) => "long"; static string O(float x) => "float"; static string O(double x) => "double"; static string O(object x) => "object"; static string O(string x) => "string"; static string O(params int[] x) => "params" + x.Length; static string O(int a, float b) => "int,float"; static string O(float a, float b) => "float,float"; static string O(char c) => "char";
    static string N(int a, int b = 2, string c = "c", params string[] rest) => $"{a}{b}{c}{rest.Length}";
    static int Try(int how) { try { Tracer.log.Add("try"); if (how == 1) return G(1); if (how == 2) throw new MyError(7); if (how == 3) throw new ArgumentException("bad", "how"); Tracer.log.Add("end"); } catch (MyError e) when (e.Code > 5) { Tracer.log.Add("mine" + e.Code); return G(2); } catch (ArgumentException e) { Tracer.log.Add(e.ParamName); throw new InvalidOperationException("wrapped", e); } finally { Tracer.log.Add("finally"); } return G(3); }
    static void Swap<T>(ref T a, ref T b) { T t = a; a = b; b = t; } static bool Half(int x, out int h) { h = x / 2; return x % 2 == 0; } static int Sum(in Counter c, ref int total) { total += c.n; return total; }
    static string Kind(object o) => o switch { null => "null", int i when i < 0 => "negative", int and > 100 => "big", int i => "int" + i, string { Length: 0 } => "empty", string s => "s" + s.Length, Base { Value: 1 } b => "base1 " + b.made.Length, ValueTuple<int, int> t => "pair" + (t.Item1 + t.Item2), IShape { Area: > 3 and < 4 } => "roundish", Array a => "array" + a.Length, _ => o.GetType().Name };

    struct P2 { public int x, y; public P2(int x, int y) { this.x = x; this.y = y; } public void Deconstruct(out int a, out int b) { a = x; b = y; } }
    static string Quad(int x, int y) => (x, y) switch { (0, 0) => "origin", (0, _) => "y axis", (_, 0) => "x axis", (var a, var b) when a == b => "diag" + a, ( > 0, > 0) => "q1", _ => "other" };
    static string Where(object o) { switch (o) { case P2(0, 0): return "zero"; case P2(var a, 0) p when a > 1: return "on x " + p.x; case P2 { x: 1, y: var q }: return "one " + q; case P2(_, not 5) p: return "p" + p.y; default: return "?"; } }

    static void Main()
    {
        var d = new Derived(); Tracer.Show("order"); Base b = d; b.Value = 5; Console.WriteLine($"{d} {b.Value} {b["k"]} {b.Hidden()} | {d.Hidden()} | {Base.Where} {Derived.Where} {new Leaf { Value = 3 }.Value} {new Leaf()} {new Derived(9)}"); Tracer.log.Clear();
        int i = 0; int[] a = new int[5]; a[i++] = i; a[i] = i++; a[i] += i++ + ++i; int x = 5; x = x++ + ++x; int y = x; y += y++ * 2; Console.WriteLine($"{string.Join(",", a)} {i} {x} {y} {F() + F() * F()} {(f > 2 ? F() : 0)}"); G(1); if (G(0) == 1 && G(5) == 5 || G(2) == 2 | G(3) == 0) Tracer.log.Add("yes"); Tracer.Show("logic"); int[] arr = { 1, 2, 3 }; int Idx() { Tracer.log.Add("idx"); return 1; } arr[Idx()] += G(4); arr[Idx()]++; Tracer.Show("compound " + arr[1]);
        var h = new Holder(); h.field.Next(); h.Prop.Next(); h.fixedOne.Next(); h.many[1].Next2(); var copy = h.field; copy.Next(); copy.n += 100; h.many[0] = copy; h.many[0].n++; var list = new List<Counter> { copy }; var got = list[0]; got.n = -1; list[0].Next(); h.maybe = copy; Console.WriteLine($"{h.field} {h.Prop} {h.fixedOne} {copy} {h.many[0]} {h.many[1]} {list[0]} {h.maybe?.With(3)} {h.maybe.Value.n} {h.field.With(8)} {h.field}"); object boxed = copy; copy.n = 0; Console.WriteLine($"{boxed} {((Counter)boxed).n} {copy}");
        foreach (int how in new[] { 0, 1, 2, 3 }) try { int r = Try(how); Tracer.Show("try" + how + "=" + r); } catch (InvalidOperationException e) { Tracer.Show(e.Message + "<" + e.InnerException.Message + ">"); } using (var r1 = new Res("a")) using (new Res("b")) { Tracer.log.Add("use"); } { using var r2 = new Res("c"); Tracer.log.Add("body"); } Tracer.Show("using"); try { try { throw new MyError(1); } finally { Tracer.log.Add("inner"); } } catch (Exception e) { Tracer.log.Add(e.GetType().Name + e.Message); } Tracer.Show("nested");
        byte by = 250; by += 10; by++; sbyte sb = 127; sb++; short sh = unchecked((short)40000); ushort us = 65535; us++; int big = int.MaxValue; big++; uint u = 0; u--; long l = big; l -= 1; int sh2 = 1 << 33; int neg = -17; char c = 'a'; c++; c += (char)2; Console.WriteLine($"{by} {sb} {sh} {us} {big} {u} {l} {sh2} {neg / 5} {neg % 5} {neg >> 2} {(uint)neg >> 28} {c} {c + 1} {(char)(c + 1)} {'a' + 'b'} {(int)'z'} {big * 2} {unchecked((int)3000000000)} {-7.5 % 2} {5 / 2f} {1e3f} {7 & 3 | 8 ^ 1} {~5}");
        int? p = 5, q = null; int? s1 = p + q, s2 = p * 2; bool? t = null; Console.WriteLine($"[{s1}] {s2} {p > q} {q == null} {q ?? -1} {p.HasValue} {q.GetValueOrDefault(4)} {(t == true ? "T" : "not T")} {p == 5} {Nullable(q)} {s2.Value.CompareTo(3)}"); q ??= 9; q++; q += p; Console.WriteLine(q); string ns = null; ns += "x"; ns += 1 + 2 + "y" + 1 + 2; ns += 'c'; ns += 1.50f; Console.WriteLine(ns + null + true); static string Nullable(int? v) => v is int n ? "has" + n : "none";
        Console.WriteLine($"{O(1)} {O(1L)} {O(1f)} {O(1.0)} {O((byte)1)} {O('c')} {O("s")} {O(new object())} {O(1, 2)} {O(1f, 2)} {O(1, 2, 3)} {O()} {O(1u)} {O(null as string)} {O(true)} | {N(1)} {N(1, c: "z")} {N(b: 5, a: 4)} {N(1, 2, "3", "4", "5")} {N(c: "q", a: 0)}"); string sa = "a", sbb = "b"; Swap(ref sa, ref sbb); Swap(ref arr[0], ref arr[2]); Swap(ref h.many[0], ref h.many[1]); int total = 3; Console.WriteLine($"{sa}{sbb} {arr[0]}{arr[2]} {h.many[0]} {Half(7, out int half)} {half} {(Half(8, out half) ? half : 0)} {Sum(h.field, ref total)} {total} {(int.TryParse("12x", out var bad) ? 1 : bad)}");
        Console.WriteLine(string.Join(" ", new object[] { null, -4, 500, 7, "", "abc", new Base(), (3, 4), new Ci(), new Sq(), new int[3], 2.5f, 'c' }.Select(Kind))); IShape[] shapes = { new Sq(), new Ci() }; foreach (var z in shapes) Console.Write(z.Info() + "; "); var pool = new Pool<List<int>>(); var one = pool.Get(); pool.Put(one); Console.WriteLine($"{ReferenceEquals(one, pool.Get())} {pool.Get().Count} {Pool<List<int>>.Created} {Pool<Holder>.Created}"); var tree = new Node<string>("m"); foreach (var w in "q c x a n".Split(' ')) tree.Add(w); Console.WriteLine(string.Join("", tree.Walk()) + " " + tree.Walk().Skip(1).First());
        Console.WriteLine(string.Join(" ", new[] { Quad(0, 0), Quad(0, 3), Quad(4, 0), Quad(2, 2), Quad(3, 1), Quad(-1, 1) }) + " | " + string.Join(" ", new object[] { new P2(0, 0), new P2(4, 0), new P2(1, 9), new P2(7, 7), new P2(7, 5), 3 }.Select(Where))); var pt = new P2(3, 4); if (pt is (3, var py)) Console.Write(py + " "); if ((pt.x, "k") is (> 2, { Length: 1 } key)) Console.WriteLine(key);
        Func<int, int> fib = null; fib = n => n < 2 ? n : fib(n - 1) + fib(n - 2); Func<int, Func<int, int>> add = m => n => m + n; int count = 0; Action inc = () => count++; inc += inc; inc(); inc(); Func<int> multi = () => 1; multi += () => 2; var fs = new Func<int>[3]; for (int k = 0; k < 3; k++) fs[k] = () => k * k; Console.WriteLine($"{fib(15)} {add(3)(4)} {count} {multi()} {string.Join(",", fs.Select(g => g()))} {new Func<string>(d.ToString)().Length} {((Func<int, bool>)(v => v > 3)).Invoke(4)}");
        for (int m = 0; m < 5; m++) { switch (m) { case 0: continue; case 1: case 2: Console.Write("m" + m); break; case 3 when count > 100: Console.Write("never"); break; default: Console.Write("d" + m); goto_(); break; } if (m == 3) break; } void goto_() { count -= 1; } Console.WriteLine(" " + count); int w1 = 0; do { w1++; if (w1 == 2) continue; if (w1 > 4) break; } while (w1 < 10); while (true) { if (++w1 > 7) break; } Console.WriteLine($"{w1} {(w1 > 5 ? w1 > 7 ? "a" : "b" : "c")} {string.Format("{0:D3}|{1,6:F2}|{2:X}|{3:N0}|{4:P1}|{5:0.##}|{6:e2}", 7, 3.14159, 255, 1234567.8, 0.256, 2.50, 12345.678)} {1.0 / 3:F3} {float.MaxValue} {double.Epsilon > 0} {0.1 + 0.2} {100000000f} {1e16} {-0.0} {double.NaN == double.NaN} {1 / 0.0}");
        var dict = new Dictionary<string, List<int>>(); foreach (var word in new[] { "one", "two", "three", "four" }) { if (!dict.TryGetValue(word.Substring(0, 1), out var l2)) dict[word.Substring(0, 1)] = l2 = new List<int>(); l2.Add(word.Length); } Console.WriteLine(string.Join(" ", dict.Select(e => e.Key + "=" + string.Join("+", e.Value)))); var counts = new Dictionary<char, int>(); foreach (char ch in "hello") counts[ch] = counts.TryGetValue(ch, out int n0) ? n0 + 1 : 1; counts['h']++; counts['l'] *= 5; Console.WriteLine(string.Join("", counts.OrderByDescending(e => e.Value).ThenBy(e => e.Key).Select(e => $"{e.Key}{e.Value}"))); int[,] grid = new int[3, 4]; for (int r = 0; r < grid.GetLength(0); r++) for (int k = 0; k < grid.GetLength(1); k++) grid[r, k] = r * k; grid[2, 3] += 4; int[][] jag = { new[] { 1 }, new[] { 2, 3 }, new int[0] }; jag[1][0]--; Console.WriteLine($"{grid[2, 3]} {grid.Length} {jag.Sum(j => j.Length)} {jag[1][0]} {grid.Cast<int>().Max()} {new string('-', 3)} {new string(new[] { 'o', 'k' })} {string.Concat("a", 1, 'b')} {"abc"[^1]} {"abcdef"[1..4]} {"a,b;c".Split(',', ';').Length}");
    }
}
