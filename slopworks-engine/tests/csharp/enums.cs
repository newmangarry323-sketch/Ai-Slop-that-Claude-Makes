using System;
using System.Collections.Generic;

enum Block { Air, Stone, Dirt = 5, Grass, Last = Grass } enum Small : byte { A = 1, B = 200 }
[Flags] enum Sides { None = 0, Left = 1, Right = 2, Top = 4, Both = Left | Right }
class Tile { public Block block = Block.Dirt; public Sides sides; public Block Other { get; set; } }

class Program {
  static string Name(Block b) { switch (b) { case Block.Air: return "nothing"; case Block.Stone: return "hard"; default: return b.ToString().ToLower(); } }
  static void Main() {
    Block b = Block.Grass; Console.WriteLine(b + " " + (int)b + " " + (Block)1 + " " + (Block)77 + " " + Block.Last + " " + b.ToString()); Console.WriteLine($"{b} {Block.Stone} {(int)Block.Dirt}"); Console.WriteLine(Name(Block.Air) + Name(Block.Stone) + Name(Block.Dirt)); b++; Console.WriteLine((int)b); b = Block.Stone + 4; Console.WriteLine(b); Console.WriteLine((b == Block.Dirt) + " " + (b > Block.Air) + " " + (Block.Grass - Block.Dirt));
    Sides s = Sides.Left | Sides.Top; Console.WriteLine(s + " " + (int)s + " " + s.HasFlag(Sides.Top) + " " + ((s & Sides.Right) != 0) + " " + Sides.Both + " " + Sides.None + " " + (Sides)8 + " " + (s ^ Sides.Top) + " " + (s & ~Sides.Left)); s |= Sides.Right; s &= ~Sides.Top; Console.WriteLine(s);
    Console.WriteLine(Enum.Parse<Block>("Stone") + " " + (Block)Enum.Parse(typeof(Block), "Dirt") + " " + Enum.TryParse("Nope", out Block bad) + " " + bad + " " + Enum.TryParse("grass", true, out Block ok) + " " + ok); foreach (Block v in Enum.GetValues(typeof(Block))) Console.Write(v + ","); Console.WriteLine(string.Join("|", Enum.GetNames(typeof(Sides))) + " " + Enum.GetValues(typeof(Small)).Length + " " + Enum.IsDefined(typeof(Block), 5));
    Dictionary<Block, int> counts = new Dictionary<Block, int>(); counts[Block.Dirt] = 3; counts[Block.Air] = 1; foreach (var kv in counts) Console.Write(kv.Key + "=" + kv.Value + " "); Console.WriteLine(counts.ContainsKey((Block)5)); Tile t = new Tile(); Console.WriteLine(t.block + " " + t.sides + " " + t.Other); Block[] row = new Block[3]; row[1] = Block.Stone; Console.WriteLine(string.Join(" ", row)); object o = Block.Dirt; Console.WriteLine(o + " " + (o is Block) + " " + (o is int) + " " + (Block)o + " " + o.Equals(Block.Dirt)); Small sm = Small.B; Console.WriteLine(sm + " " + (byte)sm); Block? maybe = null; Console.WriteLine((maybe ?? Block.Stone) + " " + maybe.HasValue); Block zero = 0; Console.WriteLine(zero); List<Block> list = new List<Block> { Block.Grass, Block.Air }; list.Sort(); Console.WriteLine(list[0] + " " + list.Contains(Block.Grass)); Console.WriteLine(Block.Stone.CompareTo(Block.Dirt) + " " + Block.Stone.Equals(Block.Stone) + " " + string.Format("{0:D} {0}", Block.Dirt)); int index = (int)Block.Dirt % 3; Console.WriteLine(index); const Block Start = Block.Dirt; Console.WriteLine(Start);
  }
}
