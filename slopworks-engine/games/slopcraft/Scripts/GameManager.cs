using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;

public enum GameMode { Survival, Endurance, Creative }
/// What the player is looking at.
public enum View { Loading, Play, Bag, Pause, Dead }

// Runs one game: starts it, saves it, and decides what happens when the player dies.
// Everything else finds its way around through GameManager.Instance.
public class GameManager : MonoBehaviour {
    public static GameManager Instance;

    // The title screen sets these before it loads the world.
    public static GameMode mode = GameMode.Survival;
    public static bool continueSaved;
    public static int newSeed;

    public VoxelWorld world;
    public PlayerController player;
    public PlayerHealth health;
    public PlayerHands hands;
    public DayNight sky;
    public MobSpawner spawner;

    [HideInInspector] public View view = View.Loading;
    public readonly Inventory bag = new Inventory();
    /// How far away from the start the player has been, in metres.
    [HideInInspector] public float farthest;
    /// What killed the player.
    [HideInInspector] public string cause = "";
    /// Endurance: this was the best game so far.
    [HideInInspector] public bool isRecord;

    Vector3 start;
    float nextSave;

    // --- starting --------------------------------------------------------------------------------

    void Awake() {
        Instance = this;
        Items.Load(world.blocks);
        Recipes.Load();
        Settings.Apply();
        // Things that lie on the ground don't get in anybody's way.
        int things = LayerMask.NameToLayer("Things");
        foreach (string other in new string[] { "Player", "Creatures", "Things" }) Physics.IgnoreLayerCollision(things, LayerMask.NameToLayer(other));
        world.viewDistance = Settings.View;
        world.seed = continueSaved ? PlayerPrefs.GetInt(Key("seed")) : newSeed;
    }

    IEnumerator Start() {
        yield return null;                                          // shows the loading screen first
        if (!(continueSaved && LoadGame())) NewGame();
        world.LoadNow(player.transform.position, 3);
        while (world.progress < 0.4f) yield return null;
        SetView(View.Play);
        nextSave = Time.time + 15;
    }

    void NewGame() {
        world.LoadNow(Vector3.zero, 3);
        start = FindStart();
        player.Teleport(start);
        sky.time = 0.3f; sky.day = 1;
        if (mode == GameMode.Endurance) {
            // Endurance begins with something to fight with.
            bag.Add(Items.Find("Pistol"), 1, 0, 12);
            bag.Add(Items.Find("Stone pickaxe"));
            bag.Add(Items.Find("Stone axe"));
            bag.Add(Items.Find("Torch"), 12);
            bag.Add(Items.Find("Bandage"), 2);
            bag.Add(Items.Find("Bullets"), 60);
        }
        if (mode == GameMode.Creative) foreach (string n in new string[] { "Grass", "Stone", "Planks", "Stone bricks", "Glass", "Lamp", "Log", "Leaves", "Rifle" }) bag.Add(Items.Find(n));
    }

    /// The nearest place to the middle of the world where one can stand under the open sky.
    Vector3 FindStart() {
        for (int r = 0; r < 24; r++) for (int x = -r; x <= r; x++) for (int z = -r; z <= r; z++) {
            if (Mathf.Max(Mathf.Abs(x), Mathf.Abs(z)) != r) continue;
            int y = world.GetHeight(x, z);
            BlockType ground = world.blocks.Get(world.GetBlock(x, y - 1, z));
            if (ground.name == "Grass" && !world.blocks.Get(world.GetBlock(x, y, z)).liquid) return new Vector3(x + 0.5f, y, z + 0.5f);
        }
        return new Vector3(0.5f, world.GetHeight(0, 0), 0.5f);
    }

    // --- every frame -------------------------------------------------------------------------------

    void Update() {
        Vector3 p = player.transform.position;
        if (view == View.Play || view == View.Bag) farthest = Mathf.Max(farthest, new Vector2(p.x, p.z).magnitude);

        switch (view) {
            case View.Play:
                if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) SetView(View.Pause);
                else if (Input.GetKeyDown(KeyCode.E)) SetView(View.Bag);
                if (Time.time > nextSave) { Save(); nextSave = Time.time + 15; }
                break;
            case View.Bag: if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.E)) SetView(View.Play); break;
            case View.Pause: if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) SetView(View.Play); break;
            case View.Dead: if (Input.GetKeyDown(KeyCode.Return)) AfterDeath(); break;
        }
    }

    public void SetView(View next) {
        view = next;
        Cursor.lockState = next == View.Play ? CursorLockMode.Locked : CursorLockMode.None;
        Time.timeScale = next == View.Pause ? 0 : 1;
    }

    // --- the end ---------------------------------------------------------------------------------------

    public void PlayerDied(string cause) {
        this.cause = cause;
        Sfx.Play("Death");
        SetView(View.Dead);
        if (mode == GameMode.Endurance) KeepRecord();
    }

    /// What the button on the death screen does: another try, or back to the title.
    public void AfterDeath() {
        if (mode == GameMode.Endurance) { Leave(); return; }
        player.Teleport(start);
        world.LoadNow(start, 3);
        health.Restore();
        foreach (Creature c in Creature.All.ToArray()) Destroy(c.gameObject);
        SetView(View.Play);
    }

    public void Leave() {
        Save();
        Time.timeScale = 1;
        SceneManager.LoadScene("Title");
    }

    // --- saving -------------------------------------------------------------------------------------------

    static string Key(string what) => mode + " " + what;
    public static bool HasSaved(GameMode m) => PlayerPrefs.HasKey(m + " edits");

    void OnApplicationPause(bool away) { if (away) Save(); }
    void OnApplicationQuit() { Save(); }

    public void Save() {
        if (view == View.Loading) return;
        if (mode == GameMode.Endurance) { KeepRecord(); return; }           // one life, and nothing to come back to
        Vector3 p = view == View.Dead ? start : player.transform.position;
        PlayerPrefs.SetInt(Key("seed"), world.seed);
        PlayerPrefs.SetString(Key("edits"), world.SaveEdits());
        PlayerPrefs.SetString(Key("bag"), bag.Save());
        PlayerPrefs.SetString(Key("player"), string.Join(" ", p.x, p.y, p.z, player.yaw, player.pitch, view == View.Dead ? PlayerHealth.Full : health.health, farthest, start.x, start.y, start.z));
        PlayerPrefs.SetFloat(Key("time"), sky.time);
        PlayerPrefs.SetInt(Key("day"), sky.day);
        PlayerPrefs.SetInt(Key("goal"), Goals.Instance.Number);
        PlayerPrefs.Save();
    }

    bool LoadGame() {
        string[] words = PlayerPrefs.GetString(Key("player")).Split(' ');
        float[] n = new float[10];
        bool good = words.Length == n.Length;
        for (int i = 0; good && i < n.Length; i++) good = float.TryParse(words[i], out n[i]);
        if (!good || !world.LoadEdits(PlayerPrefs.GetString(Key("edits")))) {
            Hud.Say("The saved world is damaged. This is a new one.", 8);
            world.Regenerate(Random.Range(1, 1000000));
            return false;
        }
        bag.Load(PlayerPrefs.GetString(Key("bag")));
        player.Teleport(new Vector3(n[0], n[1], n[2]));
        player.Look(n[3], n[4]);
        health.health = Mathf.Clamp((int)n[5], 1, PlayerHealth.Full);
        farthest = n[6];
        start = new Vector3(n[7], n[8], n[9]);
        sky.time = PlayerPrefs.GetFloat(Key("time"), 0.3f);
        sky.day = PlayerPrefs.GetInt(Key("day"), 1);
        Goals.Instance.Number = PlayerPrefs.GetInt(Key("goal"));
        return true;
    }

    void KeepRecord() {
        int metres = (int)farthest;
        isRecord |= metres > PlayerPrefs.GetInt("Best distance") || sky.day > PlayerPrefs.GetInt("Best days");
        PlayerPrefs.SetInt("Best distance", Mathf.Max(metres, PlayerPrefs.GetInt("Best distance")));
        PlayerPrefs.SetInt("Best days", Mathf.Max(sky.day, PlayerPrefs.GetInt("Best days")));
    }
}
