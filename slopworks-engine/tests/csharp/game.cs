// The kind of code games are made of: items, crafting, a block world in chunks, path finding, states, noise.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace Game.Items
{
    public enum BlockType : byte { Air, Grass, Dirt, Stone, Wood, Leaves = 10, Water, Torch }
    [Flags] public enum Side { None = 0, Left = 1, Right = 2, Up = 4, Down = 8, Front = 16, Back = 32, All = Left | Right | Up | Down | Front | Back }

    public struct Int3 : IEquatable<Int3>
    {
        public int x, y, z;
        public static readonly Int3 zero = new Int3(0, 0, 0), up = new Int3(0, 1, 0);
        public Int3(int x, int y, int z) { this.x = x; this.y = y; this.z = z; }
        public static Int3 operator +(Int3 a, Int3 b) => new Int3(a.x + b.x, a.y + b.y, a.z + b.z);
        public static Int3 operator -(Int3 a, Int3 b) { return new Int3(a.x - b.x, a.y - b.y, a.z - b.z); }
        public static Int3 operator *(int k, Int3 a) => new Int3(a.x * k, a.y * k, a.z * k);
        public static Int3 operator -(Int3 a) => new Int3(-a.x, -a.y, -a.z);
        public static bool operator ==(Int3 a, Int3 b) => a.x == b.x && a.y == b.y && a.z == b.z;
        public static bool operator !=(Int3 a, Int3 b) => !(a == b);
        public static implicit operator Int3((int, int, int) t) => new Int3(t.Item1, t.Item2, t.Item3);
        public static explicit operator int(Int3 a) => a.x + a.y + a.z;
        public int this[int i] { get { switch (i) { case 0: return x; case 1: return y; case 2: return z; default: throw new IndexOutOfRangeException("axis " + i); } } set { if (i == 0) x = value; else if (i == 1) y = value; else z = value; } }
        public bool Equals(Int3 o) => this == o;
        public override bool Equals(object o) => o is Int3 p && Equals(p);
        public override int GetHashCode() => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
        public override string ToString() => $"({x}, {y}, {z})";
        public void Deconstruct(out int a, out int b, out int c) { a = x; b = y; c = z; }
        public int Manhattan => Math.Abs(x) + Math.Abs(y) + Math.Abs(z);
        public Int3 Moved(int dx) { x += dx; return this; }
    }

    [Serializable]
    public class ItemStack
    {
        public BlockType type; public int count; public float wear = 1f;
        public const int Max = 64;
        public ItemStack(BlockType type, int count = 1) { this.type = type; this.count = count; }
        public bool IsEmpty => type == BlockType.Air || count <= 0;
        public override string ToString() => IsEmpty ? "-" : $"{type} x{count}";
    }

    public class Inventory : IEnumerable<ItemStack>
    {
        readonly ItemStack[] slots;
        public event Action<int, ItemStack> Changed;
        public int Selected { get; private set; }
        public Inventory(int size) { slots = new ItemStack[size]; }
        public ItemStack this[int i] { get => slots[i]; set { slots[i] = value; Changed?.Invoke(i, value); } }
        public int Add(BlockType type, int count)
        {
            for (int i = 0; i < slots.Length && count > 0; i++)
            {
                var s = slots[i];
                if (s == null || s.type != type || s.count >= ItemStack.Max) continue;
                int moved = Math.Min(ItemStack.Max - s.count, count);
                s.count += moved; count -= moved; Changed?.Invoke(i, s);
            }
            for (int i = 0; i < slots.Length; i++)
            {
                if (count == 0) break;
                if (slots[i] != null) continue;
                int moved = Math.Min(ItemStack.Max, count); this[i] = new ItemStack(type, moved); count -= moved;
            }
            return count;
        }
        public bool Take(BlockType type, int count)
        {
            if (slots.Where(s => s?.type == type).Sum(s => s.count) < count) return false;
            for (int i = slots.Length - 1; i >= 0 && count > 0; --i)
            {
                if (slots[i]?.type != type) continue;
                int moved = Math.Min(slots[i].count, count); slots[i].count -= moved; count -= moved;
                if (slots[i].count == 0) this[i] = null; else Changed?.Invoke(i, slots[i]);
            }
            return true;
        }
        public void Scroll(int by) { Selected = ((Selected + by) % slots.Length + slots.Length) % slots.Length; }
        public IEnumerator<ItemStack> GetEnumerator() { foreach (var s in slots) if (s != null) yield return s; }
        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
    }

    public abstract class Recipe
    {
        public string Name { get; protected set; } = "?";
        protected readonly List<(BlockType type, int count)> needs = new List<(BlockType, int)>();
        public abstract ItemStack Result();
        public virtual bool CanMake(Inventory inv) => needs.All(n => inv.Where(s => s.type == n.type).Sum(s => s.count) >= n.count);
        public bool Make(Inventory inv) { if (!CanMake(inv)) return false; foreach (var (type, count) in needs) inv.Take(type, count); var r = Result(); inv.Add(r.type, r.count); return true; }
        public override string ToString() { var sb = new StringBuilder(Name).Append(": "); for (int i = 0; i < needs.Count; i++) sb.Append(i > 0 ? " + " : "").Append(needs[i].count).Append(' ').Append(needs[i].type.ToString().ToLower()); return sb.ToString(); }
    }
    public sealed class SimpleRecipe : Recipe
    {
        private readonly BlockType _out; private readonly int _count;
        public SimpleRecipe(string name, BlockType result, int count, params (BlockType, int)[] needs) { Name = name; _out = result; _count = count; this.needs.AddRange(needs); }
        public override ItemStack Result() => new ItemStack(_out, _count);
    }
}

namespace Game
{
    using Items;
    using static System.Math;

    public class Chunk
    {
        public const int Size = 8, Height = 16;
        readonly byte[] blocks = new byte[Size * Size * Height];
        public readonly int cx, cz; public bool Dirty { get; set; }
        public Chunk(int cx, int cz) { this.cx = cx; this.cz = cz; }
        static int Index(int x, int y, int z) => (y * Size + z) * Size + x;
        public BlockType this[int x, int y, int z] { get => (BlockType)blocks[Index(x, y, z)]; set { blocks[Index(x, y, z)] = (byte)value; Dirty = true; } }
        public int Count(Func<BlockType, bool> match) { int n = 0; foreach (byte b in blocks) if (match((BlockType)b)) n++; return n; }
    }

    public class World
    {
        readonly Dictionary<(int, int), Chunk> chunks = new Dictionary<(int, int), Chunk>();
        readonly int seed;
        static readonly Int3[] dirs = { new Int3(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1) };
        public World(int seed) => this.seed = seed;
        static int Floor(int a, int n) => a >= 0 ? a / n : -((-a + n - 1) / n);
        public uint Hash(int x, int z) { uint h = (uint)seed; unchecked { h ^= (uint)x * 374761393u; h = (h << 13) | (h >> 19); h += (uint)z * 668265263u; h *= 1274126177u; h ^= h >> 16; } return h; }
        public float Value(int x, int z) => (Hash(x, z) & 0xffff) / 65535f;
        public float Noise(float x, float z)
        {
            int x0 = (int)Math.Floor(x), z0 = (int)Math.Floor(z); float fx = x - x0, fz = z - z0;
            float Fade(float t) => t * t * (3 - 2 * t);
            float Lerp(float a, float b, float t) => a + (b - a) * t;
            fx = Fade(fx); fz = Fade(fz);
            return Lerp(Lerp(Value(x0, z0), Value(x0 + 1, z0), fx), Lerp(Value(x0, z0 + 1), Value(x0 + 1, z0 + 1), fx), fz);
        }
        public int Ground(int x, int z) => 4 + (int)(Noise(x * 0.17f, z * 0.17f) * 7f);
        public Chunk Load(int cx, int cz)
        {
            if (chunks.TryGetValue((cx, cz), out Chunk c)) return c;
            c = new Chunk(cx, cz); chunks.Add((cx, cz), c);
            for (int x = 0; x < Chunk.Size; x++) for (int z = 0; z < Chunk.Size; z++)
            {
                int top = Ground(cx * Chunk.Size + x, cz * Chunk.Size + z);
                for (int y = 0; y <= top; y++) c[x, y, z] = y == top ? BlockType.Grass : y > top - 3 ? BlockType.Dirt : BlockType.Stone;
            }
            c.Dirty = false; return c;
        }
        public BlockType this[Int3 p]
        {
            get { if (p.y < 0) return BlockType.Stone; if (p.y >= Chunk.Height) return BlockType.Air; int cx = Floor(p.x, Chunk.Size), cz = Floor(p.z, Chunk.Size); return Load(cx, cz)[p.x - cx * Chunk.Size, p.y, p.z - cz * Chunk.Size]; }
            set { if (p.y < 0 || p.y >= Chunk.Height) return; int cx = Floor(p.x, Chunk.Size), cz = Floor(p.z, Chunk.Size); Load(cx, cz)[p.x - cx * Chunk.Size, p.y, p.z - cz * Chunk.Size] = value; }
        }
        public Side OpenSides(Int3 p) { var s = Side.None; for (int i = 0; i < dirs.Length; i++) if (this[p + dirs[i]] == BlockType.Air) s |= (Side)(1 << new[] { 1, 0, 2, 3, 4, 5 }[i]); return s; }
        public List<Int3> Path(Int3 from, Int3 to, int limit = 4000)
        {
            var open = new PriorityQueue<Int3, int>(); var came = new Dictionary<Int3, Int3>(); var cost = new Dictionary<Int3, int> { [from] = 0 };
            open.Enqueue(from, 0);
            while (open.Count > 0 && limit-- > 0)
            {
                var p = open.Dequeue(); if (p == to) break;
                foreach (var d in dirs)
                {
                    if (d.y != 0) continue;
                    for (int up = -1; up <= 1; up++)
                    {
                        var q = p + d + up * Int3.up; if (this[q] != BlockType.Air || this[q - Int3.up] == BlockType.Air) continue;
                        int next = cost[p] + 1 + Abs(up); if (cost.TryGetValue(q, out int old) && old <= next) continue;
                        cost[q] = next; came[q] = p; open.Enqueue(q, next * 1000 + (to - q).Manhattan * 1000 + (q.x * 31 + q.z * 17 + q.y) % 1000);
                    }
                }
            }
            if (!came.ContainsKey(to)) return null;
            var path = new List<Int3> { to }; while (path[path.Count - 1] != from) path.Add(came[path[^1]]); path.Reverse(); return path;
        }
        public string Slice(int y, int from, int to) { var sb = new StringBuilder(); for (int z = from; z < to; z++) { for (int x = from; x < to; x++) sb.Append(this[(x, y, z)] switch { BlockType.Air => '.', BlockType.Grass => 'g', BlockType.Dirt => 'd', BlockType.Stone => '#', _ => '?' }); sb.Append('/'); } return sb.ToString(); }
        public int Loaded => chunks.Count;
        public IEnumerable<Chunk> DirtyChunks { get { foreach (var kv in chunks.OrderBy(k => k.Key.Item1).ThenBy(k => k.Key.Item2)) if (kv.Value.Dirty) yield return kv.Value; } }
    }

    public interface IState { string Name { get; } IState Next(Zombie z, float dt); }
    public class Zombie
    {
        public float health = 20, x, target = 10; public IState state = new Idle(); public readonly List<string> log = new List<string>(); private static int made; public readonly int id = ++made;
        class Idle : IState { float time; public string Name => "idle"; public IState Next(Zombie z, float dt) { time += dt; return time > 0.5f ? new Chase() : (IState)this; } }
        class Chase : IState { public string Name => "chase"; public IState Next(Zombie z, float dt) { z.x = Move(z.x, z.target, 6 * dt); if (z.health < 5) return new Flee { speed = 9 }; return z.x == z.target ? new Attack(this) : this; } static float Move(float a, float b, float by) => Math.Abs(b - a) <= by ? b : a + Math.Sign(b - a) * by; }
        class Attack : IState { readonly IState back; int hits; public Attack(IState back) { this.back = back; } public string Name { get { return "attack" + hits; } } public IState Next(Zombie z, float dt) { if (++hits < 3) return this; z.target += 3; z.health -= 9; return back; } }
        class Flee : IState { public float speed; public string Name => $"flee({speed:0.0})"; public IState Next(Zombie z, float dt) { z.x -= speed * dt; speed *= 0.5f; return speed < 1 ? null : this; } }
        public void Run(int steps, float dt) { string last = ""; while (steps-- > 0 && state != null) { if (state.Name != last) log.Add(last = state.Name); state = state.Next(this, dt); } }
    }

    public static class Extensions
    {
        public static T Pick<T>(this IList<T> list, Func<int, int> random) => list[random(list.Count)];
        public static string Pretty<K, V>(this IDictionary<K, V> d) where K : IComparable<K> => string.Join(", ", d.OrderBy(p => p.Key).Select(p => $"{p.Key}={p.Value}"));
        public static void Each<T>(this IEnumerable<T> xs, Action<T, int> f) { int i = 0; foreach (var x in xs) f(x, i++); }
        public static bool Between(this int x, int lo, int hi) => x >= lo && x < hi;
    }

    class Program
    {
        static IEnumerator<string> Countdown(int from, Func<bool> stop) { try { for (int i = from; i > 0; i--) { if (stop()) yield break; yield return i.ToString(); } yield return "go"; } finally { Console.Write("[end]"); } }
        static void Main()
        {
            var inv = new Inventory(5); var events = new List<string>(); Action<int, ItemStack> log = (i, s) => events.Add(i + ":" + (s?.ToString() ?? "none")); inv.Changed += log;
            Console.WriteLine(inv.Add(BlockType.Wood, 70) + " " + inv.Add(BlockType.Stone, 5) + " " + string.Join(" | ", inv)); inv.Changed -= log; inv.Add(BlockType.Dirt, 3); inv.Changed += log;
            var recipes = new List<Recipe> { new SimpleRecipe("Torch", BlockType.Torch, 4, (BlockType.Wood, 1)), new SimpleRecipe("Hut", BlockType.Leaves, 1, (BlockType.Wood, 60), (BlockType.Stone, 5)), new SimpleRecipe("Tower", BlockType.Stone, 9, (BlockType.Stone, 99)) };
            foreach (var r in recipes) Console.WriteLine($"{r,-34}|{r.CanMake(inv),6}|{r.Make(inv)}"); Console.WriteLine(string.Join(" | ", inv.Select(s => s.ToString()))); Console.WriteLine(string.Join(" ", events)); inv.Scroll(-1); Console.Write(inv.Selected + " "); inv.Scroll(7); Console.WriteLine(inv.Selected);

            var w = new World(1234); Console.WriteLine(w.Hash(3, -7) + " " + w.Value(1, 2).ToString("F4") + " " + w.Noise(0.5f, 1.25f).ToString("F5") + " " + string.Join(",", Enumerable.Range(-4, 9).Select(x => w.Ground(x, 0)))); Console.WriteLine(w.Slice(7, -3, 9));
            Int3 a = (0, w.Ground(0, 0) + 1, 0), b = (12, w.Ground(12, -9) + 1, -9); var path = w.Path(a, b); Console.WriteLine(path == null ? "no path" : path.Count + " steps: " + string.Join(" ", path.Take(5)) + " … " + path.Last()); Console.WriteLine(w.Loaded + " " + w.OpenSides(a - Int3.up) + " " + w.OpenSides(a) + " " + (Side)5 + " " + (Side.All & ~Side.Up));
            w[a] = BlockType.Torch; w[(12, 3, -9)] = BlockType.Air; w[a + (0, 100, 0)] = BlockType.Dirt; foreach (var c in w.DirtyChunks) Console.Write($"dirty {c.cx},{c.cz} air={c.Count(t => t == BlockType.Air)} "); Console.WriteLine();
            var (px, py, pz) = b; Int3 copy = b; copy.x = 99; copy[2] = 5; var moved = b.Moved(1); Console.WriteLine($"{px} {py} {pz} {copy} {b} {moved} {(int)copy} {-copy} {copy.Equals((object)copy)} {copy != b} {Int3.zero}"); try { Console.WriteLine(b[3]); } catch (IndexOutOfRangeException e) when (e.Message.Length > 3) { Console.WriteLine("caught " + e.Message); }
            Int3[] arr = { a, b }; arr[0].x = 7; var list = new List<Int3>(arr); var first = list[0]; first.y = -1; Console.WriteLine(arr[0] + " " + list[0] + " " + first + " " + a); foreach (var p in arr) p.Moved(5); Console.WriteLine(arr[1]); arr[1].z = 42; Console.WriteLine(arr[1]);

            var zs = new[] { new Zombie(), new Zombie { health = 3, target = 1.5f } }; foreach (var z in zs) { z.Run(40, 0.25f); Console.WriteLine($"{z.id} {string.Join(">", z.log)} x={z.x:F3} hp={z.health} {(z.state == null ? "gone" : z.state.Name)}"); }
            bool stop = false; var it = Countdown(3, () => stop); while (it.MoveNext()) { Console.Write(it.Current + " "); if (it.Current == "2") stop = true; } Console.WriteLine(); foreach (var s in new[] { 1, 2 }.Select(x => x * 10)) Console.Write(s + " "); int seedling = 5; Console.WriteLine(new List<string> { "a", "b", "c" }.Pick(n => seedling % n) + " " + new Dictionary<string, int> { ["z"] = 1, ["b"] = 2 }.Pretty() + " " + 5.Between(1, 5) + 4.Between(1, 5)); "xyz".Each((c, i) => Console.Write(c + i.ToString() + (char)(c + 1) + (c + 1) + " ")); Console.WriteLine();
            var byKind = from s in inv where s.count > 1 group s by s.count > 5 into g orderby g.Key select g; foreach (var g in byKind) Console.Write(g.Key + ":" + g.Count() + ":" + g.Max(s => s.count) + " "); Console.WriteLine(); var actions = new List<Action>(); for (int i = 0; i < 3; i++) { int k = i; actions.Add(() => Console.Write(k + "/" + i + " ")); } foreach (var x in new[] { "p", "q" }) actions.Add(() => Console.Write(x + " ")); actions.ForEach(f => f()); Console.WriteLine();
        }
    }
}
