using System;
using System.Collections.Generic;

delegate int Op(int a, int b);
delegate void Changed(object sender, string what);
class HealthArgs : EventArgs { public int amount; }
class Unit {
  public event Action OnDied; public event Action<int, string> OnHit; public event EventHandler<HealthArgs> Healed; public event Changed Named; public static event Action<Unit> AnyDied; public Func<int, int> modify = x => x; int hp = 10; string name = "u";
  public void Hit(int n, string by) { hp -= modify(n); OnHit?.Invoke(n, by); if (hp <= 0) { if (OnDied != null) OnDied(); AnyDied?.Invoke(this); } }
  public void Heal(int n) { hp += n; Healed?.Invoke(this, new HealthArgs { amount = n }); } public string Name { get => name; set { name = value; Named?.Invoke(this, value); } } public int Hp => hp;
}
class Logger { public string prefix; public void Log(int n, string s) { Console.Write(prefix + n + s + " "); } public void Died() { Console.Write(prefix + "died "); } }

class Program {
  static int Add(int a, int b) => a + b; static int Mul(int a, int b) { return a * b; } static int Apply(Op op, int a, int b) => op(a, b);
  static Func<int> Counter() { int n = 0; return () => ++n; } static Func<int, Func<int, int>> Curry() => a => b => a * 10 + b; static void Twice(Action a) { a(); a(); } static void Hello() { Console.Write("hello "); }
  static string Run(Func<string> f) => "f:" + f(); static void Run(Action a) { a(); Console.Write("a "); }

  static void Main() {
    Op op = Add; Console.WriteLine(op(2, 3) + " " + Apply(Mul, 4, 5) + " " + Apply((a, b) => a - b, 9, 4) + " " + Apply(delegate (int a, int b) { return a % b; }, 9, 4)); op = new Op(Mul); op += Add; Console.WriteLine(op(3, 4)); op -= Add; Console.WriteLine(op.Invoke(3, 4));
    var c1 = Counter(); var c2 = Counter(); c1(); c1(); Console.WriteLine(c1() + " " + c2()); Console.WriteLine(Curry()(4)(2)); Action both = Hello; both += Hello; both += () => Console.Write("world "); both(); Console.WriteLine(); both -= Hello; both(); Console.WriteLine(); both -= Hello; both -= Hello; both(); Console.WriteLine(); Action none = Hello; none -= Hello; Console.WriteLine(none == null); Twice(() => Console.Write("t ")); Twice(Hello); Console.WriteLine();
    Unit u = new Unit(); Logger l = new Logger { prefix = "#" }; Logger l2 = new Logger { prefix = "@" }; u.OnHit += l.Log; u.OnHit += l2.Log; u.OnDied += l.Died; Unit.AnyDied += x => Console.Write("any" + x.Hp + " "); u.Healed += (s, e) => Console.Write("heal" + e.amount + (s == u) + " "); u.Named += (s, w) => Console.Write("named " + w + " "); u.Hit(3, "bat"); u.OnHit -= l.Log; u.Hit(2, "cat"); u.modify = d => d * 2; u.Heal(1); u.Name = "bo"; u.Hit(5, "dog"); Console.WriteLine();
    Predicate<int> even = n => n % 2 == 0; Comparison<string> byLen = (a, b) => a.Length - b.Length; List<string> words = new List<string> { "ccc", "a", "bb" }; words.Sort(byLen); Console.WriteLine(string.Join(",", words) + " " + even(4) + even(5)); Func<double, double> sq = Math.Sqrt; Console.WriteLine(sq(16)); Dictionary<string, Action> cmds = new Dictionary<string, Action> { ["hi"] = Hello, ["bye"] = () => Console.Write("bye ") }; cmds["hi"](); cmds["bye"]?.Invoke(); Console.WriteLine(cmds.ContainsKey("x"));
    int total = 0; Action<int> addTo = v => { total += v; if (v > 2) return; total += 100; }; addTo(1); addTo(5); Console.WriteLine(total); Func<int, int> fact = null; fact = n => n <= 1 ? 1 : n * fact(n - 1); Console.WriteLine(fact(6)); Console.WriteLine(Run(() => "s")); Run(() => { }); Console.WriteLine(); Action a1 = l.Died, a2 = l.Died, a3 = l2.Died; Console.WriteLine((a1 == a2) + " " + (a1 == a3) + " " + a1.Equals(a2)); Func<int, string, bool> check = (n, s) => s.Length == n; Console.WriteLine(check(2, "ab")); Action<string> pr = Console.WriteLine; pr("group"); new List<int> { 1, 2 }.ForEach(Console.WriteLine); foreach (Delegate d in both.GetInvocationList()) Console.Write("d"); Console.WriteLine();
    Func<Unit> make = () => new Unit(); Console.WriteLine(make().Hp); Func<object, string> str = o => o.ToString(); Func<string, object> asObj = str; Console.WriteLine(asObj("co")); int Outer(Func<int, int> g) => g(g(2)); Console.WriteLine(Outer(x => x * 3)); void Refd(ref int r) { r *= 2; } int z = 4; Refd(ref z); Console.WriteLine(z);
  }
}
