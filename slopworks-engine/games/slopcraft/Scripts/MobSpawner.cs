using UnityEngine;

// Puts creatures into the dark around the player. The further out and the later, the more and the stronger.
public class MobSpawner : MonoBehaviour {
    [Header("Who comes")]
    public Zombie zombie;
    public Zombie runner;
    public Zombie brute;
    public Dragon dragon;
    [Header("How many")]
    [Tooltip("At the same time, in the first night at the start. Danger makes it more.")] public int most = 4;
    [Tooltip("Seconds between two of them in the first night. Danger makes it less.")] public float pause = 3;
    public float nearest = 18, farthest = 38;
    [Header("The dragon")]
    [Tooltip("The first night in which it comes. In Endurance it comes one night earlier.")] public int dragonNight = 3;

    /// Creative: whether creatures come at all.
    public static bool creativeCreatures;

    float next;
    int dragonDay;          // the last day on which it was here

    bool Endurance => GameManager.mode == GameMode.Endurance;
    bool Works => GameManager.mode != GameMode.Creative || creativeCreatures;

    /// How dangerous it is here and now: 0 on the first day at the start.
    public float Danger {
        get {
            GameManager game = GameManager.Instance;
            Vector3 p = game.player.transform.position;
            return Zones.At(p.x, p.z).danger + (game.sky.day - 1) * 0.4f + (Endurance ? 1.5f : 0);
        }
    }

    void Update() {
        GameManager game = GameManager.Instance;
        if (!Works || Time.time < next || game.view == View.Loading || game.view == View.Dead) return;
        float danger = Danger;
        next = Time.time + pause / (1 + danger * 0.3f) / (Endurance ? 1.5f : 1);

        int day = game.sky.day;
        if (game.sky.IsNight && game.sky.time > 0.85f && dragonDay != day && day >= dragonNight - (Endurance ? 1 : 0)) { dragonDay = day; CreateDragon(); }

        if (Creature.All.Count >= Mathf.Min(18, most + danger * 1.7f)) return;
        for (int tries = 0; tries < 6; tries++) if (FindPlace(game, out Vector3 place)) { Create(Choose(danger), place); return; }
    }

    static string Choose(float danger) {
        float dice = Random.value;
        if (dice < Mathf.Min(0.22f, danger * 0.045f)) return "Brute";
        if (dice > 1 - Mathf.Min(0.35f, 0.05f + danger * 0.08f)) return "Runner";
        return "Zombie";
    }

    /// Looks for a dark place to stand: on the land at night, or in a cave at any time.
    bool FindPlace(GameManager game, out Vector3 place) {
        VoxelWorld world = game.world;
        Vector3 player = game.player.transform.position;
        float angle = Random.value * Mathf.PI * 2, distance = Random.Range(nearest, farthest);
        int x = Mathf.FloorToInt(player.x + Mathf.Cos(angle) * distance), z = Mathf.FloorToInt(player.z + Mathf.Sin(angle) * distance);
        int top = world.GetHeight(x, z), y = top;
        place = new Vector3(x + 0.5f, y, z + 0.5f);
        if (top == 0) return false;                                 // not loaded
        bool deep = player.y < world.GetHeight(Mathf.FloorToInt(player.x), Mathf.FloorToInt(player.z)) - 6;
        if (deep || !game.sky.IsNight) {
            // Somewhere under the ground, about as deep as the player.
            y = Mathf.FloorToInt(player.y) + Random.Range(-10, 10);
            for (int i = 0; i < 8 && world.GetBlock(x, y - 1, z) == 0; i++) y--;
            if (y < 2 || y >= top - 2 || world.GetSkyLight(x, y, z) > 3) return false;
        }
        place.y = y;
        return world.GetBlock(x, y, z) == 0 && world.GetBlock(x, y + 1, z) == 0 && world.blocks.Get(world.GetBlock(x, y - 1, z)).solid && world.GetBlockLight(x, y, z) == 0;
    }

    public void Create(string kind, Vector3 place) {
        Zombie prefab = kind == "Brute" ? brute : kind == "Runner" ? runner : zombie;
        Zombie z = Instantiate(prefab, place, Quaternion.Euler(0, Random.value * 360, 0));
        float danger = Danger;
        z.health = Mathf.RoundToInt(z.health * (1 + danger * 0.12f));
        z.damage = Mathf.RoundToInt(z.damage * (1 + danger * 0.08f));
        z.speed *= Random.Range(0.9f, 1.15f);
    }

    public void CreateDragon() {
        Vector3 player = GameManager.Instance.player.transform.position;
        float angle = Random.value * Mathf.PI * 2;
        Dragon d = Instantiate(dragon, player + new Vector3(Mathf.Cos(angle) * 60, 32, Mathf.Sin(angle) * 60), Quaternion.identity);
        d.health = Mathf.RoundToInt(d.health * (1 + Danger * 0.1f));
        Hud.Say("Something large is in the air.", 5);
    }
}
