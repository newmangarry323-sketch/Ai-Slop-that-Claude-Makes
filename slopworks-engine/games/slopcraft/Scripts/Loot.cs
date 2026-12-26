using System.Collections.Generic;
using UnityEngine;

// What falls out of crates, leaves and creatures.
public class Drop {
    public Item item;
    public int count;
}

public static class Loot {
    /// One line of a table: how likely it is (0 to 1), what it is, and how many at least and at most.
    struct Line {
        public float chance; public string name; public int least, most;
        public Line(float chance, string name, int least, int most) { this.chance = chance; this.name = name; this.least = least; this.most = most; }
    }

    static readonly Dictionary<string, Line[]> tables = new Dictionary<string, Line[]> {
        { "Leaves", new Line[] { new Line(0.12f, "Stick", 1, 2), new Line(0.2f, "Leaves", 1, 1) } },
        { "Pine leaves", new Line[] { new Line(0.12f, "Stick", 1, 2), new Line(0.2f, "Pine leaves", 1, 1) } },
        { "Tall grass", new Line[] { new Line(0.2f, "Tall grass", 1, 1) } },
        { "Crate", new Line[] {
            new Line(0.7f, "Bullets", 8, 24), new Line(0.45f, "Iron", 2, 6), new Line(0.4f, "Bandage", 1, 2), new Line(0.3f, "Shells", 4, 10), new Line(0.3f, "Torch", 4, 10),
            new Line(0.2f, "Gold", 1, 3), new Line(0.15f, "Grenade", 1, 2), new Line(0.12f, "Crystal", 1, 2), new Line(0.12f, "Pistol", 1, 1), new Line(1, "Planks", 1, 3) } },
        { "Zombie", new Line[] { new Line(0.5f, "Rag", 1, 2), new Line(0.25f, "Bullets", 2, 6), new Line(0.12f, "Coal", 1, 2) } },
        { "Runner", new Line[] { new Line(0.6f, "Rag", 1, 2), new Line(0.3f, "Shells", 1, 4), new Line(0.15f, "Bandage", 1, 1) } },
        { "Brute", new Line[] { new Line(1, "Iron", 2, 4), new Line(0.5f, "Bullets", 6, 14), new Line(0.3f, "Gold", 1, 2), new Line(0.2f, "Crystal", 1, 1) } },
        { "Dragon", new Line[] { new Line(1, "Blast powder", 4, 7), new Line(1, "Gold", 4, 8), new Line(1, "Crystal", 3, 5) } },
    };

    public static List<Drop> Roll(string table) {
        List<Drop> drops = new List<Drop>();
        foreach (Line l in tables[table]) if (Random.value < l.chance) drops.Add(new Drop { item = Items.Find(l.name), count = Random.Range(l.least, l.most + 1) });
        return drops;
    }

    /// What a block gives. In the block set, 'drop' is empty when it gives itself,
    /// "-" when it gives nothing, the name of a table above, or the name of a thing.
    public static List<Drop> FromBlock(BlockType b) {
        if (b.drop == "-") return new List<Drop>();
        if (tables.ContainsKey(b.drop)) return Roll(b.drop);
        return new List<Drop> { new Drop { item = Items.Find(b.drop == "" ? b.name : b.drop), count = 1 } };
    }

    /// Everything that can be found without crafting. For checking that nothing in the game is out of reach.
    public static List<string> Names() {
        List<string> names = new List<string>();
        foreach (Line[] table in tables.Values) foreach (Line l in table) names.Add(l.name);
        BlockSet blocks = GameManager.Instance.world.blocks;
        TerrainGenerator land = GameManager.Instance.world.GetComponent<TerrainGenerator>();
        foreach (string b in land.Used()) {
            BlockType t = blocks.Get(blocks.Find(b));
            if (t.hardness < Blocks.Forever && !t.liquid && t.drop != "-" && !tables.ContainsKey(t.drop)) names.Add(t.drop == "" ? t.name : t.drop);
        }
        return names;
    }
}
