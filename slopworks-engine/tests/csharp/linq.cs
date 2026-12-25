using System;
using System.Collections.Generic;
using System.Linq;

class Mob { public string kind; public int hp; public float dist; public List<string> drops = new List<string>(); public Mob(string k, int h, float d) { kind = k; hp = h; dist = d; } public override string ToString() => kind + hp; }

class Program {
  static void P<T>(IEnumerable<T> s) { Console.WriteLine(string.Join(" ", s)); }
  static bool Loud(int n) { Console.Write("<" + n + ">"); return n % 2 == 0; }
  static void Main() {
    int[] n = { 5, 3, 8, 1, 8, 2 };
    P(n.Where(x => x > 2)); P(n.Select(x => x * x)); P(n.Select((x, i) => x * i)); P(n.Where((x, i) => i % 2 == 0)); P(n.OrderBy(x => x)); P(n.OrderByDescending(x => x)); P(n.Distinct()); P(n.Take(2)); P(n.Skip(4)); P(n.TakeWhile(x => x != 1)); P(n.SkipWhile(x => x != 1)); P(n.Reverse()); P(n.Concat(new[] { 9 })); P(n.Append(7).Prepend(6));
    Console.WriteLine(n.Sum() + " " + n.Min() + " " + n.Max() + " " + n.Average() + " " + n.Count() + " " + n.Count(x => x == 8) + " " + n.First() + " " + n.Last() + " " + n.First(x => x > 5) + " " + n.FirstOrDefault(x => x > 50) + " " + n.ElementAt(2) + " " + n.Any() + " " + n.Any(x => x > 7) + " " + n.All(x => x > 0) + " " + n.Contains(3) + " " + n.LastOrDefault(x => x < 3) + " " + n.Single(x => x == 1));
    var mobs = new List<Mob> { new Mob("zombie", 20, 5.5f), new Mob("dragon", 200, 40f), new Mob("zombie", 15, 2.5f), new Mob("bat", 5, 9f) }; mobs[0].drops.Add("rag"); mobs[1].drops.AddRange(new[] { "powder", "scale" });
    P(mobs.OrderBy(m => m.dist)); P(mobs.OrderBy(m => m.kind).ThenByDescending(m => m.hp)); Console.WriteLine(mobs.Min(m => m.dist) + " " + mobs.Max(m => m.hp) + " " + mobs.Sum(m => m.hp) + " " + mobs.Average(m => m.hp) + " " + mobs.Sum(m => m.dist)); P(mobs.SelectMany(m => m.drops)); Mob near = mobs.Where(m => m.kind == "zombie").OrderBy(m => m.dist).FirstOrDefault(); Console.WriteLine(near); Console.WriteLine(mobs.FirstOrDefault(m => m.hp > 1000) == null);
    foreach (var g in mobs.GroupBy(m => m.kind)) Console.Write(g.Key + ":" + g.Count() + "/" + g.Sum(m => m.hp) + " "); Console.WriteLine(); Dictionary<string, int> best = mobs.GroupBy(m => m.kind).ToDictionary(g => g.Key, g => g.Max(m => m.hp)); Console.WriteLine(best["zombie"] + " " + best.Count); P(mobs.ToDictionary(m => m.hp).Keys); Console.WriteLine(mobs.MinBy(m => m.dist) + " " + mobs.MaxBy(m => m.dist));
    P(Enumerable.Range(3, 4)); P(Enumerable.Repeat("ab", 3)); P(n.Zip(new[] { "a", "b", "c" }, (a, b) => a + b)); Console.WriteLine(n.Aggregate((a, b) => a * b) + " " + n.Aggregate(100, (a, b) => a - b)); P(n.Union(new[] { 100, 5 })); P(n.Intersect(new[] { 8, 5, 77 })); P(n.Except(new[] { 8 })); List<int> ls = n.ToList(); ls.Add(1); Console.WriteLine(ls.Count + " " + n.ToArray().Length + " " + n.ToHashSet().Count + " " + n.SequenceEqual(n.ToList()));
    object[] mixed = { 1, "two", 3, "four", 2.5f }; P(mixed.OfType<string>()); P(mixed.OfType<int>()); P(new object[] { 1, 2 }.Cast<int>().Select(x => x + 1)); var lazy = n.Where(Loud).Select(x => x + 100); Console.WriteLine("made"); foreach (int v in lazy) { Console.Write(v + " "); if (v == 108) break; } Console.WriteLine(); Console.WriteLine(new List<float> { 1.5f, 2.5f }.Average() + " " + new List<double>().Sum() + " " + new[] { "aa", "b" }.Max(s => s.Length)); try { new int[0].First(); } catch (InvalidOperationException e) { Console.WriteLine(e.Message); } try { new int[0].Max(); } catch (InvalidOperationException e) { Console.WriteLine(e.Message); } Console.WriteLine(new int[0].DefaultIfEmpty(4).First() + " " + "hello".Count(c => c == 'l') + " " + new string("hello".Reverse().ToArray()) + " " + string.Concat("hello".Where(c => c != 'l')) + " " + "b a c".Split(' ').OrderBy(s => s).First());
    foreach (var chunk in n.Chunk(4)) Console.Write(chunk.Length + " "); var pairs = from x in n where x > 4 orderby x select x * 2; P(pairs); var lookup = mobs.Select(m => (m.kind, m.hp)).Where(t => t.hp > 10).ToList(); Console.WriteLine(lookup[0].kind + lookup.Count);
  }
}
