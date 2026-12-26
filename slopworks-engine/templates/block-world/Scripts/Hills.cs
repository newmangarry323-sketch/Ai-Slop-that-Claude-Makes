using UnityEngine;

// Makes the land. The engine calls Begin once, and then Generate for every piece of
// 16 x 16 blocks that comes into view. Change a number, and the Scene window shows the new land.
public class Hills : VoxelGenerator
{
    [Range(10, 80)] public int groundHeight = 40;
    [Range(0, 40)] public float hillHeight = 12;
    [Range(20, 300)] public float hillWidth = 90;
    [Range(0, 40)] public int beachHeight = 34;
    [Range(0, 0.05f)] public float trees = 0.008f;

    Noise noise;
    int stone, dirt, grass, sand, log, leaves;

    public override void Begin(int seed)
    {
        noise = new Noise(seed);
        // The numbers of the blocks, by their names in the block set.
        BlockSet blocks = GetComponent<VoxelWorld>().blocks;
        stone = blocks.Find("Stone");
        dirt = blocks.Find("Dirt");
        grass = blocks.Find("Grass");
        sand = blocks.Find("Sand");
        log = blocks.Find("Log");
        leaves = blocks.Find("Leaves");
    }

    public override void Generate(VoxelChunk chunk)
    {
        for (int x = 0; x < 16; x++)
        {
            for (int z = 0; z < 16; z++)
            {
                int top = HeightAt(chunk.worldX + x, chunk.worldZ + z);
                bool beach = top <= beachHeight;
                // Fill(from x, y, z, to x, y, z, block): the end is just outside of what is filled.
                chunk.Fill(x, 0, z, x + 1, top - 3, z + 1, stone);
                chunk.Fill(x, top - 3, z, x + 1, top, z + 1, beach ? sand : dirt);
                chunk.SetBlock(x, top, z, beach ? sand : grass);
            }
        }

        // Trees keep 2 blocks away from the edge, so that all their leaves are inside of this piece.
        for (int x = 2; x < 14; x++)
        {
            for (int z = 2; z < 14; z++)
            {
                int top = HeightAt(chunk.worldX + x, chunk.worldZ + z);
                // Hash gives each place a number from 0 to 1 that never changes.
                float dice = Noise.Hash(chunk.worldX + x, chunk.worldZ + z);
                if (dice < trees && top > beachHeight) Tree(chunk, x, top + 1, z);
            }
        }
    }

    int HeightAt(int x, int z)
    {
        // Fractal2 is smooth noise from -1 to 1. A larger hillWidth stretches it.
        return groundHeight + Mathf.RoundToInt(noise.Fractal2(x / hillWidth, z / hillWidth, 4) * hillHeight);
    }

    void Tree(VoxelChunk chunk, int x, int y, int z)
    {
        chunk.Fill(x - 2, y + 2, z - 2, x + 3, y + 4, z + 3, leaves);
        chunk.Fill(x - 1, y + 4, z - 1, x + 2, y + 6, z + 2, leaves);
        chunk.Fill(x, y, z, x + 1, y + 5, z + 1, log);
    }
}
