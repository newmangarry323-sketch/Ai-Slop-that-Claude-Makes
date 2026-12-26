using UnityEngine;

// Taking blocks out of the world: the player, creatures and explosions all come through here.
public static class Breaking {
    static VoxelWorld World => GameManager.Instance.world;
    static BlockType At(Vector3Int at) => World.blocks.Get(World.GetBlock(at));

    public static Vector3 Middle(Vector3Int at) => at + new Vector3(0.5f, 0.5f, 0.5f);

    /// Removes a block, with noise and dust. Says whether that was possible.
    public static bool Break(Vector3Int at, bool drops, bool quiet = false) {
        int block = World.GetBlock(at);
        BlockType b = World.blocks.Get(block);
        if (block == 0 || b.liquid || b.hardness >= Blocks.Forever) return false;
        if (!World.SetBlock(at, Fill(at))) return false;
        if (!quiet) { Effects.Dust(b, Middle(at), 14); Sfx.PlayAt(Blocks.Sound(b), Middle(at)); }
        if (drops) foreach (Drop d in Loot.FromBlock(b)) Pickup.Create(d.item, d.count, Middle(at));

        // Flowers and torches can't stand on nothing.
        Vector3Int above = at + Vector3Int.up;
        if (World.GetBlock(above) != 0 && At(above).shape != BlockShape.Cube) Break(above, drops, quiet);
        return true;
    }

    // Water and lava run into a hole next to them. They don't run any further than that.
    static int Fill(Vector3Int at) {
        foreach (Vector3Int side in new Vector3Int[] { Vector3Int.up, Vector3Int.left, Vector3Int.right, Vector3Int.forward, Vector3Int.back }) {
            int next = World.GetBlock(at + side);
            if (World.blocks.Get(next).liquid) return next;
        }
        return 0;
    }
}
