using UnityEngine;

// The rules for breaking blocks. The numbers for each block are in Blocks/World.blocks.
public static class Blocks {
    /// Blocks with this hardness or more can't be broken.
    public const float Forever = 1000;

    // In the block set, 'tool' says what helps: "Shovel". With a number behind it, such as "Pickaxe 2",
    // the block only gives something when that tool, of at least that tier, is used.
    static string ToolOf(BlockType b) => b.tool.Split(' ')[0];
    static int TierOf(BlockType b) => b.tool.Contains(" ") ? int.Parse(b.tool.Split(' ')[1]) : 0;

    /// Whether breaking this block with this thing in the hand gives something.
    public static bool Gives(BlockType b, Item with) {
        int tier = TierOf(b);
        return tier == 0 || with != null && with.tool == ToolOf(b) && with.tier >= tier;
    }

    /// Seconds until it breaks.
    public static float Seconds(BlockType b, Item with) {
        float speed = with != null && with.tool != "" && with.tool == ToolOf(b) ? with.speed : 1;
        return b.hardness * (Gives(b, with) ? 1.5f : 5) / speed;
    }

    /// The name of the sound that steps on it and hits against it make.
    public static string Sound(BlockType b) {
        if (b.liquid) return "Splash";
        switch (ToolOf(b)) {
            case "Shovel": return "Soft";
            case "Axe": return "Wood";
            case "Pickaxe": return "Stone";
            default: return "Leaves";
        }
    }
}
