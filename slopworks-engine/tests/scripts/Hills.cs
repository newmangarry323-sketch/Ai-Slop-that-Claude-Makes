using Slopworks;

/// <summary>Grassy hills with caves for a block world.</summary>
public class Hills : VoxelGenerator
{
    public float height = 40;
    public float hilliness = 12;

    Noise noise;
    byte grass, dirt, stone;

    public override void Begin(int seed)
    {
        noise = new Noise(seed);
        BlockSet blocks = GetComponent<VoxelWorld>().blocks;
        grass = (byte)blocks.Find("Grass"); dirt = (byte)blocks.Find("Dirt"); stone = (byte)blocks.Find("Stone");
    }

    public override void Generate(VoxelChunk chunk)
    {
        float[] caves = noise.ForChunk(chunk, 0.05f, 0.08f, 2);
        byte[] map = chunk.blocks;
        for (int x = 0; x < 16; x++)
            for (int z = 0; z < 16; z++)
            {
                int top = Mathf.RoundToInt(height + noise.Fractal2((chunk.worldX + x) * 0.01f, (chunk.worldZ + z) * 0.01f, 4) * hilliness);
                for (int y = 0; y <= top; y++)
                {
                    int i = chunk.Index(x, y, z);
                    if (y > 0 && caves[i] > 0.55f) continue;
                    map[i] = y == top ? grass : y > top - 4 ? dirt : stone;
                }
            }
        chunk.SetBlock(0, 100, 0, stone);
    }
}
