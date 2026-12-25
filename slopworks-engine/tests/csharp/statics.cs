using System;
using System.Collections.Generic;

static class Table { public static readonly Dictionary<string, Entry> All = new Dictionary<string, Entry>(); public static readonly List<Entry> Ordered = new List<Entry>(); public static Entry Add(string n, int v) { var e = new Entry(n, v); All[n] = e; Ordered.Add(e); return e; } }
class Entry { static int next = 1; public readonly int id; public readonly string name; public readonly int value; public Entry(string n, int v) { id = next++; name = n; value = v * Config.Scale; } }
static class Things { public static readonly Entry Wood = Table.Add("wood", 2), Iron = Table.Add("iron", Wood.value + 1); public static int Total => Wood.value + Iron.value; }
static class Config { public static int Scale = Base * 2; public const int Base = 5; public static string Text; static Config() { Text = "scale" + Scale; } }
class Derived : Parent { public static string mine = shared + "!"; public static new int hidden = 2; } class Parent { protected static string shared = "sh"; public static int hidden = 1; public static int Touch() => ++hidden; }
class WithDefaults { public static float f; public static bool b; public static string s; public static int[] a = { 1, 2, 3 }; public static int sum = Sum(); static int Sum() { int t = 0; foreach (int x in a) t += x; return t; } }

class Program {
  static int order = 0; static readonly int[] squares = Make(4); static int[] Make(int n) { var r = new int[n]; for (int i = 0; i < n; i++) r[i] = i * i; return r; }
  static void Main() {
    Console.WriteLine(Things.Total + " " + Things.Iron.id + " " + Table.Ordered.Count + " " + Table.All["iron"].name); Console.WriteLine(Config.Text + " " + Config.Scale); Console.WriteLine(Derived.mine + " " + Derived.hidden + " " + Parent.hidden + " " + Derived.Touch() + " " + Parent.hidden); Console.WriteLine(WithDefaults.f + " " + WithDefaults.b + " " + (WithDefaults.s == null) + " " + WithDefaults.sum); order += squares[3]; Program.order++; Console.WriteLine(order);
  }
}
