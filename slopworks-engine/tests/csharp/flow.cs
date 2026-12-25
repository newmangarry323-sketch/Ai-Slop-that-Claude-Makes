using System;
using System.Collections.Generic;

enum Phase { Day, Dusk, Night }
class Shape { } class Circle : Shape { public float r = 2; } class Box : Shape { public float w = 3, h = 4; }
class Res : IDisposable { string n; public Res(string n) { this.n = n; Console.Write("open" + n + " "); } public void Dispose() { Console.Write("close" + n + " "); } }

class Program {
  static string Day(int d) { switch (d) { case 0: case 6: return "weekend"; case 5: Console.Write("tgif "); break; default: return "week"; } return "friday"; }
  static string Kind(string s) { switch (s) { case "a": return "first"; case "b": { string t = "sec"; return t + "ond"; } case null: return "null!"; default: break; } return "other"; }
  static float Area(Shape s) { switch (s) { case Circle c when c.r > 10: return -1; case Circle c: return c.r * c.r * 3; case Box b: return b.w * b.h; case null: return 0; default: return -2; } }
  static string Rate(int hp) => hp switch { <= 0 => "dead", < 20 => "low", 20 or 21 => "edge", > 90 and <= 100 => "full", _ => "ok" };
  static string Where(Phase p, bool safe) { string r = p switch { Phase.Day => "sun", Phase.Night when safe => "bed", Phase.Night => "run", _ => "home" }; return r; }
  static int Find(int[] a, int v) { for (int i = 0; i < a.Length; i++) { if (a[i] == v) return i; } return -1; }
  static int Finally() { try { return 1; } finally { Console.Write("fin "); } }
  static bool Early(object o, out string s) { if (!(o is string t)) { s = "none"; return false; } s = t + "!"; return true; }

  static void Main() {
    Console.WriteLine(Day(0) + Day(6) + Day(3)); Console.WriteLine(Day(5)); Console.WriteLine(Kind("a") + Kind("b") + Kind(null) + Kind("q")); Console.WriteLine(Area(new Circle()) + " " + Area(new Box()) + " " + Area(null) + " " + Area(new Shape()) + " " + Area(new Circle { r = 11 })); foreach (int hp in new[] { -5, 10, 21, 50, 95, 100, 101 }) Console.Write(Rate(hp) + " "); Console.WriteLine(); Console.WriteLine(Where(Phase.Night, true) + Where(Phase.Night, false) + Where(Phase.Dusk, true));
    int w = 0; while (true) { w++; if (w == 2) continue; if (w > 4) break; Console.Write(w); } Console.WriteLine(); do { w--; } while (w > 0); Console.WriteLine(w); for (int i = 0, j = 10; i < j; i += 3, j--) Console.Write(i + ":" + j + " "); Console.WriteLine(); for (;;) { if (++w > 3) break; } Console.WriteLine(w);
    for (int i = 0; i < 3; i++) { for (int j = 0; j < 3; j++) { if (j == 1) continue; if (i == 1) break; Console.Write(i + "" + j + " "); } } Console.WriteLine(); foreach (var p in new[] { Phase.Day, Phase.Night }) { switch (p) { case Phase.Day: continue; case Phase.Night: Console.Write("night "); break; } Console.Write("after "); } Console.WriteLine();
    var acts = new List<Action>(); for (int i = 0; i < 3; i++) acts.Add(() => Console.Write(i)); foreach (var a in acts) a(); Console.Write(" "); acts.Clear(); for (int i = 0; i < 3; i++) { int c = i; acts.Add(() => Console.Write(c)); } foreach (var a in acts) a(); Console.Write(" "); acts.Clear(); foreach (int i in new[] { 7, 8 }) acts.Add(() => Console.Write(i)); foreach (var a in acts) a(); Console.WriteLine();
    try { try { throw new ArgumentException("bad"); } catch (InvalidOperationException) { Console.Write("no "); } finally { Console.Write("inner "); } } catch (ArgumentException e) when (e.Message == "nope") { Console.Write("never "); } catch (Exception e) { Console.Write(e.Message + " " + (e is ArgumentException)); } finally { Console.WriteLine(" done"); } Console.WriteLine(Finally());
    try { try { throw new Exception("one"); } catch (Exception e) { throw new InvalidOperationException("two", e); } } catch (Exception e) { Console.WriteLine(e.Message + " < " + e.InnerException.Message); } try { try { throw new Exception("again"); } catch { Console.Write("rethrow "); throw; } } catch (Exception e) { Console.WriteLine(e.Message); }
    using (var r = new Res("A")) { Console.Write("use "); } Console.WriteLine(); { using var r1 = new Res("B"); using var r2 = new Res("C"); Console.Write("both "); } Console.WriteLine(); try { using (new Res("D")) throw new Exception("x"); } catch { Console.WriteLine("caught"); }
    Console.WriteLine(Early("yes", out string got) + got + Early(5, out got) + got); object[] things = { 1, 2.5f, "s", 'c', null, new[] { 1, 2 }, Phase.Dusk, 7L }; foreach (object o in things) { string d; if (o is int n && n > 0) d = "int" + n; else if (o is float f) d = "float" + f; else if (o is string { Length: 1 } s1) d = "one" + s1; else if (o is null) d = "null"; else if (o is int[] arr) d = "arr" + arr.Length; else if (o is Phase ph) d = "phase" + ph; else if (o is not char) d = "?"; else d = "char"; Console.Write(d + " "); } Console.WriteLine();
    int x = 5; string msg = x > 3 ? x > 4 ? "a" : "b" : "c"; Console.WriteLine(msg); int k = 0; bool sc = k > 0 && 10 / k > 1; Console.WriteLine(sc); x = x > 2 ? -x : x; Console.WriteLine(x); if (x is < 0 and > -10) Console.WriteLine("range"); Console.WriteLine(Find(new[] { 4, 5, 6 }, 6) + Find(new int[0], 1)); int depth = 0; void Dig() { if (++depth < 5) Dig(); } Dig(); Console.WriteLine(depth); int? maybe = 4; if (maybe is int real) Console.WriteLine(real + 1); if (maybe is { } some) Console.WriteLine(some); while (Next(out int step)) Console.Write(step); Console.WriteLine(); checked { depth++; } Console.WriteLine(depth); lock (acts) { depth--; } Console.WriteLine(depth); ; string? maybeText = null; Console.WriteLine(maybeText?.ToString() ?? "nil"); string late = null; late ??= "set"; late ??= "twice"; Console.WriteLine(late);
  }
  static int steps; static bool Next(out int step) { step = ++steps; return steps < 4; }
}
