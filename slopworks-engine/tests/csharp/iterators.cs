using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;

class Bag : IEnumerable<string> { List<string> items = new List<string>(); public void Add(string s) { items.Add(s); } public IEnumerator<string> GetEnumerator() { foreach (var s in items) yield return s; } IEnumerator IEnumerable.GetEnumerator() { return GetEnumerator(); } }
class Tree { public int v; public Tree l, r; public Tree(int v, Tree l = null, Tree r = null) { this.v = v; this.l = l; this.r = r; } public IEnumerable<int> Walk() { if (l != null) foreach (int x in l.Walk()) yield return x; yield return v; if (r != null) foreach (int x in r.Walk()) yield return x; } }
class Countdown : IEnumerator<int> { int n; public Countdown(int n) { this.n = n + 1; } public int Current => n; object IEnumerator.Current => n; public bool MoveNext() => --n > 0; public void Reset() { } public void Dispose() { Console.Write("disposed "); } }
class Down { public Countdown GetEnumerator() => new Countdown(3); }

class Program {
  static IEnumerable<int> Naturals() { int i = 0; while (true) yield return i++; }
  static IEnumerable<int> UpTo(int n) { for (int i = 1; i <= n; i++) { if (i == 4) yield break; yield return i; } Console.Write("end "); }
  static IEnumerator Steps(List<string> log) { log.Add("start"); yield return null; log.Add("middle"); yield return Wait(2); log.Add("late"); yield return 5; }
  static IEnumerator Wait(int n) { while (n-- > 0) yield return n; }
  static IEnumerable<string> Guarded() { try { yield return "a"; yield return "b"; } finally { Console.Write("cleanup "); } }
  int seed = 3; IEnumerable<int> Mine(int k) { for (int i = 0; i < k; i++) yield return seed * i; }
  static void Drive(IEnumerator e, List<string> log) { while (e.MoveNext()) { if (e.Current is IEnumerator inner) { Drive(inner, log); } else log.Add(e.Current == null ? "null" : e.Current.ToString()); } }

  static void Main() {
    foreach (int i in Naturals()) { if (i > 5) break; Console.Write(i); } Console.WriteLine(); foreach (int i in UpTo(3)) Console.Write(i); foreach (int i in UpTo(9)) Console.Write(i); Console.WriteLine(); Console.WriteLine(string.Join(",", Naturals().Where(n => n % 3 == 0).Skip(1).Take(4)));
    var bag = new Bag { "x", "y" }; bag.Add("z"); foreach (string s in bag) Console.Write(s); Console.WriteLine(bag.Count() + string.Join("", bag)); var tree = new Tree(5, new Tree(2, new Tree(1)), new Tree(8)); Console.WriteLine(string.Join(" ", tree.Walk()) + " " + tree.Walk().Sum());
    var log = new List<string>(); Drive(Steps(log), log); Console.WriteLine(string.Join(" ", log)); foreach (string s in Guarded()) { Console.Write(s); break; } Console.WriteLine(); foreach (string s in Guarded()) Console.Write(s); Console.WriteLine(); foreach (int n in new Down()) Console.Write(n); Console.WriteLine();
    var again = new Program().Mine(3); Console.WriteLine(again.Sum() + again.Sum()); IEnumerator<int> e = UpTo(2).GetEnumerator(); Console.WriteLine(e.MoveNext() + " " + e.Current + " " + e.MoveNext() + " " + e.Current + " "); Console.WriteLine(e.MoveNext()); IEnumerable<int> Local(int m) { for (int i = m; i > 0; i--) yield return i; } Console.WriteLine(string.Join("", Local(4)));
  }
}
