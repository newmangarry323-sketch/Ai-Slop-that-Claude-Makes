using UnityEngine;

// Tears a hole into the world and hurts everybody who is near.
public static class Explosion {
    /// radius: how far ordinary stone breaks, in metres. damage: right in the middle; it gets less with the distance.
    public static void At(Vector3 where, float radius, int damage) {
        GameManager game = GameManager.Instance;
        VoxelWorld world = game.world;
        Effects.Create("Explosion", where);
        Sfx.PlayAt("Explosion", where);

        int far = Mathf.CeilToInt(radius) + 1;
        Vector3Int middle = Vector3Int.FloorToInt(where);
        for (int x = -far; x <= far; x++) for (int y = -far; y <= far; y++) for (int z = -far; z <= far; z++) {
            Vector3Int at = middle + new Vector3Int(x, y, z);
            int block = world.GetBlock(at);
            if (block == 0) continue;
            BlockType b = world.blocks.Get(block);
            float distance = Vector3.Distance(Breaking.Middle(at), where);
            if (b.name == "Blast charge") {
                if (distance < radius + 1) BlastCharge.Light(at, Random.Range(0.15f, 0.5f));
                continue;
            }
            // Hard blocks need to be closer. A bit of chance makes the edge of the hole rough.
            float power = radius - distance + Random.Range(-0.4f, 0.4f);
            if (power > b.hardness * 0.3f - 0.4f && b.hardness < 5) Breaking.Break(at, Random.value < 0.3f, true);
        }

        float reach = radius * 2;
        foreach (Creature c in Creature.All.ToArray()) {
            float near = 1 - Vector3.Distance(c.Middle, where) / reach;
            if (near > 0) c.Hurt(Mathf.CeilToInt(damage * 3 * near), (c.Middle - where).normalized * 9 * near);
        }
        Vector3 player = game.player.transform.position + Vector3.up;
        float close = 1 - Vector3.Distance(player, where) / reach;
        CameraShake.Shake(Mathf.Clamp01(1.3f - Vector3.Distance(player, where) / (radius * 7)));
        if (close <= 0) return;
        game.health.Hurt(Mathf.CeilToInt(damage * close), where, "You were blown up.");
        game.player.Push(((player - where).normalized + Vector3.up * 0.4f) * 10 * close);
    }
}
