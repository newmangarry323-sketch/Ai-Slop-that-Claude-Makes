using System.Collections.Generic;
using UnityEngine;

// Makes the land, one column of 16 x 16 blocks at a time. The engine calls Begin once and then Generate
// for every column that comes into view. The same seed always gives the same world.
//
// Each step below works on its own, so you can switch one off to see what it does.
public class TerrainGenerator : VoxelGenerator {
    [Header("Lower than this there is water")]
    public int seaLevel = 40;
    [Range(0, 2)] public float hills = 1;
    [Range(0, 2)] public float caves = 1;
    [Range(0, 2)] public float ores = 1;
    [Range(0, 2)] public float trees = 1;
    [Range(0, 2)] public float ruins = 1;

    const int Lava = 9;             // caves are full of lava up to here
    const int Meadow = 0, Desert = 1, Mountains = 2, Snowland = 3, Scorched = 4;

    int seed;
    Noise shape, detail, tunnelA, tunnelB, halls;
    BlockSet set;
    int air, bedrock, stone, dirt, grass, sand, sandstone, snow, ice, ash, basalt, water, lava, log, leaves, pineLeaves, cactus, bricks, torch, crate, coal, iron, gold, crystal, tallGrass, redFlower, blueFlower, deadBush, glowCap;

    // The height of the ground is worked out for every fourth block, also a little beyond the column, and filled in between.
    const int Step = 4, Edge = 8, Points = (16 + 2 * Edge) / Step + 1;
    readonly float[] coarse = new float[Points * Points];
    readonly int[] zones = new int[Points * Points];

    /// The names of all blocks that are used here.
    public List<string> Used() => new List<string> { "Bedrock", "Stone", "Dirt", "Grass", "Sand", "Sandstone", "Snow", "Ice", "Ash", "Basalt", "Water", "Lava", "Log", "Leaves", "Pine leaves", "Cactus", "Stone bricks", "Torch", "Crate", "Coal ore", "Iron ore", "Gold ore", "Crystal ore", "Tall grass", "Red flower", "Blue flower", "Dead bush", "Glow cap" };

    public override void Begin(int seed) {
        this.seed = seed;
        shape = new Noise(seed); detail = new Noise(seed + 1); tunnelA = new Noise(seed + 2); tunnelB = new Noise(seed + 3); halls = new Noise(seed + 4);
        set = GetComponent<VoxelWorld>().blocks;
        air = 0; bedrock = Number("Bedrock"); stone = Number("Stone"); dirt = Number("Dirt"); grass = Number("Grass"); sand = Number("Sand"); sandstone = Number("Sandstone"); snow = Number("Snow"); ice = Number("Ice");
        ash = Number("Ash"); basalt = Number("Basalt"); water = Number("Water"); lava = Number("Lava"); log = Number("Log"); leaves = Number("Leaves"); pineLeaves = Number("Pine leaves"); cactus = Number("Cactus");
        bricks = Number("Stone bricks"); torch = Number("Torch"); crate = Number("Crate"); coal = Number("Coal ore"); iron = Number("Iron ore"); gold = Number("Gold ore"); crystal = Number("Crystal ore");
        tallGrass = Number("Tall grass"); redFlower = Number("Red flower"); blueFlower = Number("Blue flower"); deadBush = Number("Dead bush"); glowCap = Number("Glow cap");
    }

    int Number(string name) {
        int n = set.Find(name);
        if (n < 0) Debug.LogError("The block set has no '" + name + "', which the terrain needs.");
        return Mathf.Max(n, 0);
    }

    public override void Generate(VoxelChunk chunk) {
        Measure(chunk.worldX, chunk.worldZ);
        Ground(chunk);
        Caves(chunk);
        Ores(chunk);
        Plants(chunk);
        CaveCrate(chunk);
        Ruins(chunk);
    }

    // --- how high the ground is ------------------------------------------------------------------------

    void Measure(int x0, int z0) {
        for (int i = 0; i < Points; i++) for (int k = 0; k < Points; k++) {
            float x = x0 - Edge + i * Step, z = z0 - Edge + k * Step, distance = Zones.Distance(x, z);
            int zone = Zones.Number(distance);
            float height = HeightIn(zone, x, z);
            // Close to the next ring the two heights melt into each other.
            if (zone + 1 < Zones.All.Length) {
                float near = 1 - (Zones.All[zone + 1].from - distance) / 40;
                if (near > 0) height = Mathf.Lerp(height, HeightIn(zone + 1, x, z), Mathf.SmoothStep(0, 1, near));
            }
            // The start is always on dry land.
            float middle = Mathf.Sqrt(x * x + z * z);
            if (middle < 48) height = Mathf.Lerp(seaLevel + 7, height, Mathf.SmoothStep(0, 1, (middle - 10) / 38));
            coarse[i * Points + k] = Mathf.Clamp(height, 12, 108);
            zones[i * Points + k] = zone;
        }
    }

    float HeightIn(int zone, float x, float z) {
        switch (zone) {
            case Meadow: return seaLevel + 6 + shape.Fractal2(x / 130, z / 130, 4) * 15 * hills;
            case Desert: return seaLevel + 5 + shape.Fractal2(x / 160, z / 160, 3) * 10 * hills + (1 - Mathf.Abs(detail.Simplex2(x / 46, z / 80))) * 5 * hills;
            case Mountains: { float r = shape.Ridged2(x / 150, z / 150, 5); return seaLevel + 6 + r * r * 58 * hills; }
            case Snowland: return seaLevel + 9 + shape.Fractal2(x / 110, z / 110, 4) * 22 * hills;
            default: {
                // Cracks full of lava run through the burnt land.
                float crack = Mathf.Abs(detail.Simplex2(x / 70, z / 70));
                return seaLevel + 6 + shape.Fractal2(x / 100, z / 100, 4) * 14 * hills - Mathf.Max(0, 1 - crack * 9) * 14;
            }
        }
    }

    /// The first free height above the ground. x and z are counted from the corner of the column, from -8 to 23.
    int HeightAt(int x, int z) {
        float fx = (x + Edge) / (float)Step, fz = (z + Edge) / (float)Step;
        int i = Mathf.Min((int)fx, Points - 2), k = Mathf.Min((int)fz, Points - 2);
        float tx = fx - i, tz = fz - k;
        float a = coarse[i * Points + k] * (1 - tz) + coarse[i * Points + k + 1] * tz, b = coarse[(i + 1) * Points + k] * (1 - tz) + coarse[(i + 1) * Points + k + 1] * tz;
        return (int)(a * (1 - tx) + b * tx);
    }

    int ZoneOf(int x, int z) => zones[(x + Edge + Step / 2) / Step * Points + (z + Edge + Step / 2) / Step];

    // --- earth, stone and water ----------------------------------------------------------------------------

    void Ground(VoxelChunk chunk) {
        chunk.Fill(0, 0, 0, 16, 1, 16, bedrock);
        for (int x = 0; x < 16; x++) for (int z = 0; z < 16; z++) {
            int h = HeightAt(x, z), zone = ZoneOf(x, z);
            bool wet = h <= seaLevel, steep = Mathf.Abs(HeightAt(x + 1, z) - HeightAt(x - 1, z)) + Mathf.Abs(HeightAt(x, z + 1) - HeightAt(x, z - 1)) > 3;
            float dice = Noise.Hash(chunk.worldX + x, chunk.worldZ + z, seed);

            int top = grass, below = dirt, deep = 3;
            switch (zone) {
                case Meadow: if (wet || h == seaLevel + 1) { top = sand; below = sand; } break;
                case Desert: top = sand; below = h - 4 > seaLevel ? sandstone : sand; deep = 5; break;
                case Mountains: if (steep || h > 74 + dice * 6) { top = stone; below = stone; } if (h > 84 + dice * 6 && !steep) { top = snow; below = snow; } if (wet) { top = sand; below = sand; } break;
                case Snowland: top = snow; if (steep && dice < 0.6f) { top = stone; below = stone; } break;
                case Scorched: top = ash; below = basalt; deep = 8; break;
            }
            chunk.Fill(x, 1, z, x + 1, h - deep, z + 1, stone);
            chunk.Fill(x, Mathf.Max(1, h - deep), z, x + 1, h - 1, z + 1, below);
            chunk.SetBlock(x, h - 1, z, top == grass && wet ? dirt : top);
            if (zone == Desert) chunk.SetBlock(x, h - 2, z, sand);

            if (!wet) continue;
            chunk.Fill(x, h, z, x + 1, seaLevel + 1, z + 1, zone == Scorched ? lava : water);
            if (zone == Snowland) chunk.SetBlock(x, seaLevel, z, ice);
        }
    }

    // --- under the ground --------------------------------------------------------------------------------------

    void Caves(VoxelChunk chunk) {
        if (caves <= 0) return;
        // A tunnel is where two kinds of noise are both close to zero. Halls are where a third one is high.
        float[] a = tunnelA.ForChunk(chunk, 0.026f, 0.042f), b = tunnelB.ForChunk(chunk, 0.026f, 0.042f), c = halls.ForChunk(chunk, 0.019f, 0.034f);
        byte[] blocks = chunk.blocks;
        float wide = 0.011f * caves, open = 1 - 0.42f * caves;
        for (int x = 0; x < 16; x++) for (int z = 0; z < 16; z++) {
            int h = HeightAt(x, z);
            // Not under lakes: they would hang in the air.
            int roof = h <= seaLevel + 2 ? h - 5 : h;
            for (int y = 2; y < roof; y++) {
                int i = chunk.Index(x, y, z);
                if (a[i] * a[i] + b[i] * b[i] < wide || y < 34 && c[i] > open) blocks[i] = (byte)(y <= Lava ? lava : air);
            }
        }
    }

    void Ores(VoxelChunk chunk) {
        //   ore      tries  size  lowest  highest
        Veins(chunk, coal, 15, 9, 6, 70, 1);
        Veins(chunk, iron, 11, 6, 4, 50, 2);
        Veins(chunk, gold, 5, 5, 3, 30, 3);
        Veins(chunk, crystal, 3, 4, 2, 18, 4);
    }

    void Veins(VoxelChunk chunk, int ore, int tries, int size, int lowest, int highest, int salt) {
        // Richer the further away from the start.
        int danger = Zones.All[ZoneOf(8, 8)].danger;
        int count = Mathf.RoundToInt(tries * ores * (1 + danger * 0.12f));
        for (int n = 0; n < count; n++) {
            float x = Dice(chunk, salt, n * 7) * 16, z = Dice(chunk, salt, n * 7 + 1) * 16, y = Mathf.Lerp(lowest, highest, Dice(chunk, salt, n * 7 + 2));
            for (int s = 0; s < size; s++) {
                int bx = (int)x, by = (int)y, bz = (int)z;
                if (chunk.GetBlock(bx, by, bz) == stone) chunk.SetBlock(bx, by, bz, ore);
                float way = Dice(chunk, salt + 50, n * 31 + s);
                if (way < 0.33f) x += way < 0.165f ? 1 : -1; else if (way < 0.66f) z += way < 0.5f ? 1 : -1; else y += way < 0.83f ? 1 : -1;
            }
        }
    }

    /// A number from 0 to 1 that is always the same for this column.
    float Dice(VoxelChunk chunk, int salt, int n) => Noise.Hash(chunk.x * 131 + salt * 7919, chunk.z * 137 + n, seed);

    void CaveCrate(VoxelChunk chunk) {
        if (Dice(chunk, 9, 0) > 0.4f) return;
        int x = (int)(Dice(chunk, 9, 1) * 16), z = (int)(Dice(chunk, 9, 2) * 16), roof = HeightAt(x, z) - 8;
        for (int y = Lava + 2; y < roof; y++) {
            if (chunk.GetBlock(x, y, z) != air || chunk.GetBlock(x, y - 1, z) == air || chunk.GetBlock(x, y - 1, z) == lava) continue;
            chunk.SetBlock(x, y, z, crate);
            return;
        }
    }

    // --- plants -------------------------------------------------------------------------------------------------

    void Plants(VoxelChunk chunk) {
        for (int x = 0; x < 16; x++) for (int z = 0; z < 16; z++) {
            int h = HeightAt(x, z), ground = chunk.GetBlock(x, h - 1, z);
            if (h <= seaLevel || chunk.GetBlock(x, h, z) != air) continue;
            float dice = Noise.Hash(chunk.worldX + x, chunk.worldZ + z, seed + 11);
            // Flowers grow in patches.
            if (ground == grass) {
                float patch = detail.Simplex2((chunk.worldX + x) / 24f, (chunk.worldZ + z) / 24f);
                if (dice < 0.05f + patch * 0.08f) chunk.SetBlock(x, h, z, tallGrass);
                else if (dice > 0.985f - Mathf.Max(0, patch) * 0.03f) chunk.SetBlock(x, h, z, patch > 0.2f ? redFlower : blueFlower);
            } else if (ground == sand && ZoneOf(x, z) == Desert && dice < 0.012f) chunk.SetBlock(x, h, z, deadBush);
            else if (ground == ash && dice < 0.01f) chunk.SetBlock(x, h, z, dice < 0.004f ? glowCap : deadBush);
        }

        // Glowing caps on the floor of caves.
        for (int n = 0; n < 6; n++) {
            int x = (int)(Dice(chunk, 12, n * 3) * 16), z = (int)(Dice(chunk, 12, n * 3 + 1) * 16), y = Lava + 2 + (int)(Dice(chunk, 12, n * 3 + 2) * 26);
            for (int down = 0; down < 6 && y > Lava + 1; down++, y--) {
                if (y >= HeightAt(x, z) - 4 || chunk.GetBlock(x, y, z) != air || chunk.GetBlock(x, y - 1, z) != stone) continue;
                chunk.SetBlock(x, y, z, glowCap);
                break;
            }
        }

        // One place for a tree in every square of 7 x 7 blocks. Trees of the neighbouring column can reach into this one,
        // so the squares around it are looked at too; SetBlock ignores what is outside.
        const int Square = 7;
        int fromX = Floor(chunk.worldX - 4, Square), toX = Floor(chunk.worldX + 19, Square), fromZ = Floor(chunk.worldZ - 4, Square), toZ = Floor(chunk.worldZ + 19, Square);
        for (int sx = fromX; sx <= toX; sx++) for (int sz = fromZ; sz <= toZ; sz++) {
            float dice = Noise.Hash(sx, sz, seed + 21), a = Noise.Hash(sx, sz, seed + 22), b = Noise.Hash(sx, sz, seed + 23), size = Noise.Hash(sx, sz, seed + 24);
            int x = sx * Square + 1 + (int)(a * 5) - chunk.worldX, z = sz * Square + 1 + (int)(b * 5) - chunk.worldZ;
            if (x < -5 || x > 20 || z < -5 || z > 20) continue;
            int h = HeightAt(x, z), zone = ZoneOf(x, z);
            if (h <= seaLevel + 1 || Mathf.Abs(HeightAt(x + 1, z) - HeightAt(x - 1, z)) > 2) continue;
            float wood = shape.Simplex2((chunk.worldX + x) / 80f, (chunk.worldZ + z) / 80f);     // forests and clearings
            switch (zone) {
                case Meadow: if (dice < (0.34f + wood * 0.34f) * trees) Oak(chunk, x, h, z, 4 + (int)(size * 3)); break;
                case Desert: if (dice < 0.12f * trees) for (int y = 0; y < 2 + (int)(size * 3); y++) chunk.SetBlock(x, h + y, z, cactus); break;
                case Mountains: if (h < 72 && dice < (0.2f + wood * 0.2f) * trees) Pine(chunk, x, h, z, 6 + (int)(size * 4)); break;
                case Snowland: if (dice < (0.24f + wood * 0.3f) * trees) Pine(chunk, x, h, z, 6 + (int)(size * 4)); break;
                case Scorched: if (dice < 0.1f * trees) DeadTree(chunk, x, h, z, 3 + (int)(size * 3), a); break;
            }
        }
    }

    static int Floor(int value, int step) => (int)Mathf.Floor(value / (float)step);

    void Leaf(VoxelChunk chunk, int x, int y, int z, int block) { if (chunk.GetBlock(x, y, z) == air) chunk.SetBlock(x, y, z, block); }

    void Oak(VoxelChunk chunk, int x, int h, int z, int height) {
        chunk.SetBlock(x, h - 1, z, dirt);
        for (int y = 0; y < height; y++) chunk.SetBlock(x, h + y, z, log);
        for (int y = height - 2; y <= height + 1; y++) {
            int r = y < height ? 2 : 1;
            for (int i = -r; i <= r; i++) for (int k = -r; k <= r; k++) {
                bool corner = Mathf.Abs(i) == r && Mathf.Abs(k) == r;
                if (corner && (y == height + 1 || Noise.Hash(chunk.worldX + x + i, h + y, chunk.worldZ + z + k) < 0.5f)) continue;
                Leaf(chunk, x + i, h + y, z + k, leaves);
            }
        }
    }

    void Pine(VoxelChunk chunk, int x, int h, int z, int height) {
        for (int y = 0; y < height; y++) chunk.SetBlock(x, h + y, z, log);
        for (int y = 2; y <= height; y++) {
            int r = y == height ? 0 : (height - y) % 2 == 1 ? Mathf.Min(1, height - y) : Mathf.Min(2, (height - y) / 2 + 1);
            for (int i = -r; i <= r; i++) for (int k = -r; k <= r; k++) if (r < 2 || Mathf.Abs(i) + Mathf.Abs(k) < 4) Leaf(chunk, x + i, h + y, z + k, pineLeaves);
        }
        Leaf(chunk, x, h + height + 1, z, pineLeaves);
    }

    void DeadTree(VoxelChunk chunk, int x, int h, int z, int height, float dice) {
        for (int y = 0; y < height; y++) chunk.SetBlock(x, h + y, z, log);
        chunk.SetBlock(x + (dice < 0.5f ? 1 : -1), h + height - 1, z, log);
        if (dice > 0.3f) chunk.SetBlock(x, h + height - 2, z + (dice < 0.6f ? 1 : -1), log);
    }

    // --- ruins ---------------------------------------------------------------------------------------------------

    // Small broken houses with a crate inside: something to look for.
    void Ruins(VoxelChunk chunk) {
        const int Square = 56, Half = 3;
        for (int sx = Floor(chunk.worldX - Half, Square); sx <= Floor(chunk.worldX + 15 + Half, Square); sx++) for (int sz = Floor(chunk.worldZ - Half, Square); sz <= Floor(chunk.worldZ + 15 + Half, Square); sz++) {
            if (Noise.Hash(sx, sz, seed + 31) > 0.6f * ruins) continue;
            int wx = sx * Square + 8 + (int)(Noise.Hash(sx, sz, seed + 32) * 40), wz = sz * Square + 8 + (int)(Noise.Hash(sx, sz, seed + 33) * 40);
            if (wx * wx + wz * wz < 32 * 32) continue;                                           // not on top of the start
            int x0 = wx - chunk.worldX, z0 = wz - chunk.worldZ;
            if (x0 < -Half || x0 > 15 + Half || z0 < -Half || z0 > 15 + Half) continue;
            int h = HeightAt(x0, z0);
            if (h <= seaLevel + 1 || h > 90) continue;
            int door = (int)(Noise.Hash(sx, sz, seed + 34) * 4);
            for (int i = -Half; i <= Half; i++) for (int k = -Half; k <= Half; k++) {
                bool wall = Mathf.Abs(i) == Half || Mathf.Abs(k) == Half, gap = door == 0 && i == Half && k == 0 || door == 1 && i == -Half && k == 0 || door == 2 && k == Half && i == 0 || door == 3 && k == -Half && i == 0;
                for (int y = -4; y < 6; y++) {
                    int block = air;
                    if (y < 0) block = y == -1 || wall ? bricks : stone;
                    else if (wall && y < 4 && !(gap && y < 2) && Noise.Hash(wx + i, h + y, wz + k) > y * 0.17f) block = bricks;
                    if (y >= 0 || chunk.GetBlock(x0 + i, h + y, z0 + k) == air || y == -1) chunk.SetBlock(x0 + i, h + y, z0 + k, block);
                }
            }
            chunk.SetBlock(x0 - 2, h, z0 - 2, crate);
            if (Noise.Hash(sx, sz, seed + 35) < 0.4f) chunk.SetBlock(x0 + 2, h, z0 - 2, crate);
            chunk.SetBlock(x0 + 2, h, z0 + 2, torch);
        }
    }
}
