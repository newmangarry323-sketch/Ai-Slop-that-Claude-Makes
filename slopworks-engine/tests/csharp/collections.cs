using System;
using System.Collections;
using System.Collections.Generic;

class Item { public string name; public int count; public Item(string n, int c) { name = n; count = c; } public override string ToString() => name + "x" + count; }

class Program {
  static void Print<T>(IEnumerable<T> items) { Console.WriteLine("[" + string.Join(" ", items) + "]"); }
  static void Try(string label, Action action) { try { action(); Console.WriteLine(label + " fine"); } catch (Exception e) { Console.WriteLine(label + " " + e.GetType().Name + ": " + e.Message); } }

  static void Main() {
    // List
    List<int> list = new List<int>(); list.Add(5); list.Add(3); list.Insert(1, 8); list.AddRange(new[] { 1, 3 }); Print(list);
    Console.WriteLine(list.Count + " " + list[1] + " " + list.IndexOf(3) + " " + list.LastIndexOf(3) + " " + list.Contains(8) + " " + list.Contains(80));
    Console.WriteLine(list.Remove(3) + " " + list.Remove(99)); list.RemoveAt(0); Print(list); list[0] += 2; list[0]++; Print(list);
    list.Sort(); Print(list); list.Reverse(); Print(list); list.Sort((a, b) => b - a); Print(list);
    list.AddRange(new List<int> { 7, 7, 2 }); Console.WriteLine(list.RemoveAll(n => n == 7) + " " + list.Find(n => n < 3) + " " + list.Find(n => n > 1000) + " " + list.FindIndex(n => n == 2) + " " + list.Exists(n => n == 11) + " " + list.TrueForAll(n => n > 0));
    Print(list.FindAll(n => n > 1)); Print(list.GetRange(1, 2)); list.RemoveRange(0, 1); Print(list); list.ForEach(n => Console.Write(n + ";")); Console.WriteLine(); int[] arr = list.ToArray(); arr[0] = 0; Print(list); list.Clear(); Console.WriteLine(list.Count);
    List<Item> items = new List<Item> { new Item("wood", 3), new Item("iron", 9), new Item("coal", 3) }; items.Sort((a, b) => a.count != b.count ? a.count.CompareTo(b.count) : string.Compare(a.name, b.name)); Print(items); items[0].count = 50; Console.WriteLine(items[0]);
    for (int i = items.Count - 1; i >= 0; i--) if (items[i].count > 10) items.RemoveAt(i); Print(items); List<List<int>> nest = new List<List<int>> { new List<int> { 1 }, new List<int>() }; nest[1].Add(4); Console.WriteLine(nest[0].Count + nest[1][0]);
    List<string> filled = new List<string>(new[] { "a", "b" }); filled.InsertRange(1, new[] { "x", "y" }); Print(filled); Print(filled.ConvertAll(s => s.Length)); Console.WriteLine(filled.BinarySearch("a") >= 0);

    // Dictionary
    Dictionary<string, int> ages = new Dictionary<string, int> { { "ann", 30 }, { "bob", 25 } }; ages["cat"] = 5; ages["ann"]++; ages.Add("dan", 1);
    foreach (KeyValuePair<string, int> pair in ages) Console.Write(pair.Key + "=" + pair.Value + " "); Console.WriteLine(ages.Count);
    foreach (var (name, age) in ages) Console.Write(name[0] + "" + age); Console.WriteLine(); Print(ages.Keys); Print(ages.Values);
    if (ages.TryGetValue("bob", out int bob)) Console.WriteLine(bob); Console.WriteLine(ages.TryGetValue("zed", out bob) + " " + bob + " " + ages.ContainsKey("cat") + " " + ages.ContainsValue(5) + " " + ages.Remove("cat") + " " + ages.Remove("cat") + " " + ages.TryAdd("ann", 1) + " " + ages.GetValueOrDefault("nope", -7));
    Dictionary<int, List<string>> groups = new Dictionary<int, List<string>>(); foreach (string w in new[] { "hi", "yo", "hey", "a" }) { if (!groups.ContainsKey(w.Length)) groups[w.Length] = new List<string>(); groups[w.Length].Add(w); } foreach (int k in groups.Keys) Console.Write(k + ":" + string.Join(",", groups[k]) + " "); Console.WriteLine();
    var byChar = new Dictionary<char, int>(); foreach (char c in "hello") { byChar.TryGetValue(c, out int n); byChar[c] = n + 1; } foreach (var kv in byChar) Console.Write(kv.Key + "" + kv.Value); Console.WriteLine(); Dictionary<Item, int> byRef = new Dictionary<Item, int>(); Item it = new Item("q", 1); byRef[it] = 4; it.count = 2; Console.WriteLine(byRef[it] + " " + byRef.ContainsKey(new Item("q", 2)));

    // Set, queue, stack
    HashSet<int> set = new HashSet<int> { 1, 2, 3, 2 }; Console.WriteLine(set.Count + " " + set.Add(3) + " " + set.Add(4) + " " + set.Contains(4) + " " + set.Remove(1)); set.UnionWith(new[] { 10, 2 }); Print(set); set.IntersectWith(new[] { 2, 10, 77 }); Print(set); set.ExceptWith(new[] { 2 }); Print(set);
    Queue<string> q = new Queue<string>(); q.Enqueue("a"); q.Enqueue("b"); q.Enqueue("c"); Console.WriteLine(q.Dequeue() + q.Peek() + q.Count); Print(q); Stack<int> stack = new Stack<int>(); stack.Push(1); stack.Push(2); stack.Push(3); Console.WriteLine(stack.Pop() + " " + stack.Peek() + " " + stack.Count); Print(stack); Console.WriteLine(stack.TryPop(out int top) + " " + top);
    LinkedList<int> linked = new LinkedList<int>(); linked.AddLast(2); linked.AddFirst(1); linked.AddLast(3); linked.Remove(2); Print(linked); Console.WriteLine(linked.First.Value + linked.Last.Value + linked.Count);
    SortedDictionary<string, int> sorted = new SortedDictionary<string, int> { { "b", 2 }, { "a", 1 }, { "c", 3 } }; foreach (var kv in sorted) Console.Write(kv.Key + kv.Value); Console.WriteLine();

    // Arrays
    int[] nums = { 5, 1, 4 }; Array.Sort(nums); Print(nums); Array.Reverse(nums); Print(nums); Console.WriteLine(Array.IndexOf(nums, 4) + " " + nums.Length + " " + Array.IndexOf(nums, 99)); int[] bigger = new int[5]; Array.Copy(nums, 0, bigger, 1, 3); Print(bigger); Array.Clear(bigger, 0, 2); Print(bigger); Array.Resize(ref bigger, 7); Console.WriteLine(bigger.Length); Array.Fill(bigger, 3); Print(bigger); nums.CopyTo(bigger, 2); Print(bigger);
    string[] names = new string[2]; Console.WriteLine(names[0] == null); bool[] flags = new bool[2]; Console.WriteLine(flags[1]); float[] fs = new float[3]; fs[0] = 0.1f; fs[1] += 2; Print(fs); char[] cs = new char[2]; cs[0] = 'x'; Console.WriteLine((int)cs[1] + "" + cs[0]);
    int[,] map = new int[3, 4]; map[1, 2] = 7; map[2, 3]++; int sum = 0; foreach (int v in map) sum += v; Console.WriteLine(sum + " " + map.GetLength(0) + " " + map.GetLength(1) + " " + map.Length + " " + map[1, 2]); int[,] lit = { { 1, 2, 3 }, { 4, 5, 6 } }; Console.WriteLine(lit[1, 0] + lit[0, 2]); int[][] jag = new int[2][]; jag[0] = new int[] { 1, 2 }; jag[1] = new[] { 3 }; Console.WriteLine(jag[0].Length + jag[1][0]); string[,,] cube = new string[2, 2, 2]; cube[1, 0, 1] = "c"; Console.WriteLine(cube[1, 0, 1] + (cube[0, 0, 0] ?? "-"));
    Item[] objs = Array.ConvertAll(nums, n => new Item("n", n)); Console.WriteLine(objs[0] + " " + Array.Find(objs, o => o.count == 4) + " " + Array.Exists(objs, o => o.count == 40)); Array.Sort(objs, (a, b) => a.count - b.count); Print(objs); Array.ForEach(objs, o => o.count *= 2); Print(objs);

    // Mistakes
    Try("index", () => { int v = nums[3]; }); Try("negative", () => { nums[-1] = 2; }); Try("list", () => { var v = new List<int>()[0]; }); Try("key", () => { int v = ages["nobody"]; }); Try("twice", () => ages.Add("ann", 3)); Try("queue", () => new Queue<int>().Dequeue()); Try("stack", () => new Stack<int>().Pop()); Try("change", () => { var l = new List<int> { 1, 2, 3 }; foreach (int v in l) l.Add(v); }); Try("remove", () => new List<int>().RemoveAt(0)); Try("changed dict", () => { foreach (var k in ages.Keys) ages.Remove(k); foreach (var k in ages) ages["new" + k.Key] = 1; });
    Try("null", () => { Item none = null; Console.WriteLine(none.name); }); Try("size", () => { int size = -1; var v = new int[size]; }); Try("fine", () => { });
    IList<int> asInterface = new List<int> { 4, 5 }; asInterface.Add(6); Console.WriteLine(asInterface.Count + " " + asInterface[2]); IReadOnlyList<int> ro = nums; Console.WriteLine(ro.Count); ICollection<int> col = new HashSet<int> { 1 }; Console.WriteLine(col.Count); IDictionary<string, int> idict = ages; Console.WriteLine(idict.ContainsKey("bob")); IEnumerable plain = new List<int> { 1, 2 }; foreach (object o in plain) Console.Write(o); Console.WriteLine();
    using (var e = list.GetEnumerator()) { Console.WriteLine(e.MoveNext()); } IEnumerator<int> walk = asInterface.GetEnumerator(); while (walk.MoveNext()) Console.Write(walk.Current + ","); Console.WriteLine();
  }
}
