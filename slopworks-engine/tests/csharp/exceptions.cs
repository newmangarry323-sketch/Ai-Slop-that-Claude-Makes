using System;
using System.Collections.Generic;

class GameException : Exception { public int code; public GameException(string m, int c) : base(m) { code = c; } public GameException() : base("default game error") { } }
class DeepException : GameException { public DeepException() : base("deep", 7) { } public override string Message => "[" + base.Message + "]"; }
class Node { public Node next; public int v; }

class Program {
  static void Try(Action a) { try { a(); Console.WriteLine("no error"); } catch (Exception e) { Console.WriteLine(e.GetType().Name + ": " + e.Message); } }
  static int Risky(int n) { try { if (n == 0) throw new GameException("zero", 1); return 10 / (n - 1); } catch (GameException e) when (e.code == 1) { return -1; } catch (DivideByZeroException) { return -2; } finally { Console.Write("f" + n + " "); } }
  static void Main() {
    Try(() => { Node n = new Node(); n.next.v = 3; }); Try(() => { Node n = null; n.v++; }); Try(() => { string s = null; Console.WriteLine(s.Length); }); Try(() => { Action a = null; a(); }); Try(() => { object o = "text"; int i = (int)o; }); Try(() => { object o = 5; string s = (string)o; }); Try(() => { int z = 0; Console.WriteLine(5 / z); }); Try(() => { int z = 0; Console.WriteLine(5 % z); }); Try(() => int.Parse("abc")); Try(() => float.Parse("")); Try(() => int.Parse("99999999999")); Try(() => "abc".Substring(5)); Try(() => { char c = "abc"[3]; }); Try(() => throw new GameException()); Try(() => throw new DeepException()); Try(() => throw new NotImplementedException()); Try(() => throw new ArgumentNullException("target")); Try(() => throw new ArgumentOutOfRangeException("slot")); Try(() => throw new ArgumentException("Bad value", "size")); Try(() => { int? n = null; int v = n.Value; }); Try(() => new List<int>().Find(null)); Try(() => throw new NotSupportedException("nope")); Try(() => Enum.Parse<DayOfWeek>("Blursday")); Try(() => { int[] a = null; a[0] = 1; });
    Console.WriteLine(Risky(0) + " " + Risky(1) + " " + Risky(2)); try { throw new DeepException(); } catch (GameException e) { Console.WriteLine(e.code + " " + (e is DeepException) + " " + e.Message); } Exception kept = null; try { throw new Exception("kept"); } catch (Exception e) { kept = e; } Console.WriteLine(kept.Message + " " + (kept.StackTrace != null) + " " + (kept.InnerException == null)); int tries = 0; while (true) { try { tries++; if (tries < 3) throw new Exception(); break; } catch { continue; } finally { Console.Write("t" + tries + " "); } } Console.WriteLine(tries); Func<int, int> f = n => n > 0 ? n : throw new ArgumentException("neg"); Try(() => f(-1)); string name = null; Try(() => { string x = name ?? throw new InvalidOperationException("no name"); }); try { Rec(0); } catch (GameException e) { Console.WriteLine(e.Message); }
  }
  static void Rec(int n) { if (n == 50) throw new GameException("depth " + n, 0); Rec(n + 1); }
}
