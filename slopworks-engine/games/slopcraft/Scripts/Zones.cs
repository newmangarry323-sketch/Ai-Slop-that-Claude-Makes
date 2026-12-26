using UnityEngine;

// The world is made of rings around the start. The further out, the more dangerous.
public class Zone {
    public string name;
    public float from;      // metres from the start
    public int danger;      // how strong the creatures are
    public Color sky;       // tints the sky and the light
    public float haze;      // 0 clear, 1 thick

    public Zone(string name, float from, int danger, Color sky, float haze) { this.name = name; this.from = from; this.danger = danger; this.sky = sky; this.haze = haze; }
}

public static class Zones {
    public static readonly Zone[] All = {
        new Zone("Meadow", 0, 0, new Color(1, 1, 1), 0),
        new Zone("Desert", 220, 1, new Color(1.05f, 0.97f, 0.85f), 0.25f),
        new Zone("Mountains", 480, 2, new Color(0.95f, 1, 1.05f), 0.1f),
        new Zone("Snow", 760, 3, new Color(0.92f, 0.98f, 1.08f), 0.45f),
        new Zone("Scorched land", 1050, 5, new Color(1.1f, 0.62f, 0.5f), 0.6f),
    };
    static readonly Noise edges = new Noise(77);

    /// How far out a place is, in metres. The borders wind a little, so that they don't look drawn with a compass.
    public static float Distance(float x, float z) => Mathf.Sqrt(x * x + z * z) + edges.Simplex2(x / 90, z / 90) * 28;

    public static int Number(float distance) {
        int n = 0;
        while (n + 1 < All.Length && distance >= All[n + 1].from) n++;
        return n;
    }

    public static Zone At(float x, float z) => All[Number(Distance(x, z))];
}
