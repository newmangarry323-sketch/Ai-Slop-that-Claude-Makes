using System.Collections.Generic;
using UnityEngine;

// Everything that fits into the bag.
//
// To add a thing of your own:
//   1. write a line in Items.Load below,
//   2. put a picture with the same name into Resources/Items,
//   3. add a recipe in Recipes.cs, or let creatures and crates drop it in Loot.cs.
// Blocks are here by themselves: every block of Blocks/World.blocks is a thing too.

public enum ItemKind { Block, Tool, Gun, Throwable, Medicine, Material }

public class Item {
    public string name;
    public ItemKind kind = ItemKind.Material;
    public int stack = 99;      // how many share one slot
    public int block;           // blocks: their number in the block set
    public string tool = "";    // tools: what they are, in the words of the block set
    public int tier;            // tools: 1 wood, 2 stone, 3 iron, 4 crystal
    public float speed = 1;     // tools: how many times faster than bare hands
    public int uses;            // tools: how many times they can be used
    public int damage = 2;      // what one hit or one bullet takes away
    public Gun gun;             // guns: how they shoot
}

public class Gun {
    public string ammo;
    public int clip;                // shots until it has to be loaded again
    public float shotsPerSecond;
    public float reload;            // seconds
    public float spread;            // degrees that a bullet can be off
    public float kick;              // degrees that the view jumps up
    public float zoom = 1.3f;       // how much larger things look with the right mouse button
    public int bullets = 1;         // that leave the barrel at once
    public bool automatic;          // goes on while the button is held
    public bool beam;               // draws a bright line
    public string sound;
}

public static class Items {
    public static readonly List<Item> All = new List<Item>();
    static readonly Dictionary<string, Item> byName = new Dictionary<string, Item>();

    public static Item Find(string name) {
        if (byName.TryGetValue(name, out Item item)) return item;
        Debug.LogError("There is no thing called '" + name + "'. Look at the names in Items.cs.");
        return null;
    }

    public static void Load(BlockSet blocks) {
        All.Clear(); byName.Clear();

        // Everything in the block set, except air, liquids and what can't be broken.
        for (int i = 1; i < blocks.Count; i++) {
            BlockType b = blocks.Get(i);
            if (!b.liquid && b.hardness < Blocks.Forever) Add(new Item { name = b.name, kind = ItemKind.Block, block = i });
        }

        //    metal      tier speed uses damage (of the machete)
        Tools("Wooden",  1, 2, 60, 4);
        Tools("Stone",   2, 4, 130, 5);
        Tools("Iron",    3, 6, 300, 7);
        Tools("Crystal", 4, 9, 1200, 10);

        Add(new Item { name = "Pistol", damage = 6, gun = new Gun { ammo = "Bullets", clip = 12, shotsPerSecond = 5, reload = 1.1f, spread = 0.6f, kick = 1.6f, sound = "Pistol" } });
        Add(new Item { name = "Shotgun", damage = 4, gun = new Gun { ammo = "Shells", clip = 6, shotsPerSecond = 1.3f, reload = 2, spread = 4, kick = 5, bullets = 8, sound = "Shotgun" } });
        Add(new Item { name = "Rifle", damage = 6, gun = new Gun { ammo = "Bullets", clip = 30, shotsPerSecond = 9, reload = 1.7f, spread = 1.3f, kick = 0.8f, zoom = 1.6f, automatic = true, sound = "Rifle" } });
        Add(new Item { name = "Long rifle", damage = 34, gun = new Gun { ammo = "Bullets", clip = 5, shotsPerSecond = 0.9f, reload = 2.4f, spread = 0, kick = 5, zoom = 5, sound = "Long rifle" } });
        Add(new Item { name = "Beamer", damage = 14, gun = new Gun { ammo = "Power cell", clip = 40, shotsPerSecond = 7, reload = 1.4f, spread = 0.2f, kick = 0.4f, zoom = 2, automatic = true, beam = true, sound = "Beam" } });

        Add(new Item { name = "Bullets" });
        Add(new Item { name = "Shells" });
        Add(new Item { name = "Power cell" });
        Add(new Item { name = "Grenade", kind = ItemKind.Throwable });
        Add(new Item { name = "Bandage", kind = ItemKind.Medicine });

        foreach (string material in new string[] { "Stick", "Coal", "Iron", "Gold", "Crystal", "Rag", "Blast powder" }) Add(new Item { name = material });
    }

    static void Tools(string metal, int tier, float speed, int uses, int damage) {
        foreach (string tool in new string[] { "Pickaxe", "Axe", "Shovel", "Machete" }) {
            Add(new Item { name = metal + " " + tool.ToLower(), kind = ItemKind.Tool, stack = 1, tool = tool, tier = tier, speed = speed, uses = uses, damage = tool == "Machete" ? damage : 1 + tier });
        }
    }

    static void Add(Item item) {
        if (item.gun != null) { item.kind = ItemKind.Gun; item.stack = 1; }
        All.Add(item);
        byName[item.name] = item;
    }
}
