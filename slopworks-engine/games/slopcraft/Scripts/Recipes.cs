using System.Collections.Generic;

// What can be made out of what. One line for each recipe: first what comes out, then what goes in.
public class Recipe {
    public Item item;
    public int count;
    public readonly List<Stack> needs = new List<Stack>();

    public bool CanMake(Inventory bag) {
        foreach (Stack n in needs) if (bag.Count(n.item) < n.count) return false;
        return true;
    }

    /// Takes what is needed out of the bag and puts the new thing in. Says whether it worked.
    public bool Make(Inventory bag) {
        if (!CanMake(bag)) return false;
        foreach (Stack n in needs) bag.Take(n.item, n.count);
        if (bag.Add(item, count) == 0) return true;
        // No room: everything goes back to how it was.
        bag.Take(item, count);
        foreach (Stack n in needs) bag.Add(n.item, n.count);
        return false;
    }
}

public static class Recipes {
    public static readonly List<Recipe> All = new List<Recipe>();

    public static void Load() {
        All.Clear();
        Add("4 Planks", "1 Log");
        Add("4 Stick", "2 Planks");
        Tools("Wooden", "Planks");
        Tools("Stone", "Stone");
        Add("4 Torch", "1 Coal", "1 Stick");
        Add("1 Bandage", "3 Rag");
        Add("4 Stone bricks", "4 Stone");
        Add("4 Sandstone", "4 Sand");
        Add("2 Glass", "2 Sand", "1 Coal");
        Add("1 Grass", "1 Dirt", "1 Tall grass");

        Add("1 Iron", "1 Iron ore", "1 Coal");
        Tools("Iron", "Iron");
        Add("16 Bullets", "1 Iron", "1 Coal");
        Add("1 Pistol", "6 Iron", "2 Planks");
        Add("8 Shells", "1 Iron", "2 Coal");
        Add("1 Shotgun", "10 Iron", "4 Planks");
        Add("4 Steel", "2 Iron", "2 Stone");

        Add("1 Gold", "1 Gold ore", "1 Coal");
        Add("1 Rifle", "14 Iron", "3 Gold", "2 Planks");
        Add("1 Long rifle", "12 Iron", "4 Gold", "1 Crystal", "3 Planks");

        Tools("Crystal", "Crystal");
        Add("1 Lamp", "1 Gold", "1 Crystal", "2 Glass");
        Add("1 Beamer", "8 Iron", "6 Gold", "6 Crystal");
        Add("20 Power cell", "1 Crystal", "1 Gold");

        Add("3 Grenade", "1 Blast powder", "1 Iron");
        Add("2 Blast charge", "1 Blast powder", "2 Planks");
    }

    static void Tools(string metal, string from) {
        Add("1 " + metal + " pickaxe", "3 " + from, "2 Stick");
        Add("1 " + metal + " axe", "3 " + from, "2 Stick");
        Add("1 " + metal + " shovel", "1 " + from, "2 Stick");
        Add("1 " + metal + " machete", "2 " + from, "1 Stick");
    }

    static void Add(string makes, params string[] needs) {
        Stack result = Read(makes);
        Recipe r = new Recipe { item = result.item, count = result.count };
        foreach (string n in needs) r.needs.Add(Read(n));
        All.Add(r);
    }

    /// "3 Iron" becomes three pieces of iron.
    static Stack Read(string text) {
        int space = text.IndexOf(' ');
        Stack s = new Stack();
        s.Set(Items.Find(text.Substring(space + 1)), int.Parse(text.Substring(0, space)));
        return s;
    }
}
