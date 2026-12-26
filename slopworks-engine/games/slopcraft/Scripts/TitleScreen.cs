using UnityEngine;
using UnityEngine.SceneManagement;

// The first thing one sees: the name of the game over a landscape, and the way into the three kinds of games.
public class TitleScreen : MonoBehaviour {
    public VoxelWorld world;
    public Transform turning;           // the camera hangs on it
    public float turnSpeed = 1.6f;

    string page = "";
    GameMode mode;
    string seed = "";
    bool sure;

    void Awake() {
        Settings.Apply();
        world.seed = Random.Range(1, 100000);
        world.viewDistance = Mathf.Min(world.viewDistance, Settings.View);
        Cursor.lockState = CursorLockMode.None;
        Time.timeScale = 1;
    }

    void Start() {
        world.LoadNow(Vector3.zero, 2);
        // High enough to look over the hills around.
        int high = 0;
        for (int x = -24; x <= 24; x += 4) for (int z = -24; z <= 24; z += 4) high = Mathf.Max(high, world.GetHeight(x, z));
        turning.position = new Vector3(0.5f, high + 9, 0.5f);
    }

    void Update() {
        turning.Rotate(0, turnSpeed * Time.deltaTime, 0);
        if (Input.GetKeyDown(KeyCode.Escape)) page = "";
    }

    void OnGUI() {
        Ui.Begin();
        float x = Mathf.Floor(Ui.width / 2), y = Mathf.Floor(Ui.height / 2);
        if (page != "Keys") Ui.Draw("Logo", x - Ui.Picture("Logo").width / 2, Mathf.Floor(y * 0.36f));
        y -= 34;
        switch (page) {
            case "": DrawModes(x, y); break;
            case "Mode": DrawMode(x, y); break;
            case "Options": Ui.Options(new Rect(x - 140, y - 4, 280, 140)); Back(x, y + 144); break;
            case "Keys": Ui.Keys(new Rect(x - 140, y - 100, 280, 190)); Back(x, y + 98); break;
        }
        Ui.Label(new Rect(6, Ui.height - 14, 300, 12), "Made with the Slopworks Engine", new Color(1, 1, 1, 0.6f));
    }

    void Back(float x, float y) { if (Ui.Button(new Rect(x - 60, y, 120, 18), "Back")) page = ""; }

    void DrawModes(float x, float y) {
        if (Mode(x, y, "Survival", "Dig, build, and survive the nights.")) Open(GameMode.Survival);
        if (Mode(x, y + 26, "Endurance", "One life. How far do you get?")) Open(GameMode.Endurance);
        if (Mode(x, y + 52, "Creative", "Everything is yours. Fly and build.")) Open(GameMode.Creative);
        if (Ui.Button(new Rect(x - 95, y + 86, 92, 18), "Options")) page = "Options";
        if (Ui.Button(new Rect(x + 3, y + 86, 92, 18), "Keys")) page = "Keys";
    }

    static bool Mode(float x, float y, string name, string what) {
        bool pressed = Ui.Button(new Rect(x - 95, y, 190, 22), name);
        Ui.Label(new Rect(x + 102, y + 6, 200, 12), what, Ui.White);
        return pressed;
    }

    void Open(GameMode chosen) { mode = chosen; page = "Mode"; seed = ""; sure = false; }

    void DrawMode(float x, float y) {
        bool saved = mode != GameMode.Endurance && GameManager.HasSaved(mode);
        Rect r = new Rect(x - 120, y - 4, 240, saved ? 132 : 108);
        Ui.Panel(r);
        Ui.Label(new Rect(r.x, r.y + 10, r.width, 12), mode.ToString(), Ui.Yellow, TextAnchor.UpperCenter);
        y = r.y + 28;
        if (saved) {
            if (Ui.Button(new Rect(x - 75, y, 150, 18), "Go on")) Play(true);
            y += 24;
        }
        if (mode == GameMode.Endurance) {
            int best = PlayerPrefs.GetInt("Best distance");
            Ui.Label(new Rect(r.x, y, r.width, 24), best == 0 ? "Every game has a new world.\nThe farther from the start, the better." : "Your record: " + best + " m, day " + PlayerPrefs.GetInt("Best days") + ".", Ui.White, TextAnchor.UpperCenter);
            y += 28;
        } else {
            Ui.Label(new Rect(x - 75, y, 60, 16), "Seed", Ui.White, TextAnchor.MiddleLeft);
            seed = Ui.Field(new Rect(x - 45, y, 120, 16), seed, 12);
            if (seed == "") Ui.Label(new Rect(x - 39, y, 110, 16), "any", Ui.Grey, TextAnchor.MiddleLeft);
            y += 22;
        }
        string words = !saved ? mode == GameMode.Endurance ? "Start" : "New world" : sure ? "Yes, replace my old world" : "New world";
        if (Ui.Button(new Rect(x - 75, y, 150, 18), words)) { if (saved && !sure) sure = true; else Play(false); }
        Back(x, r.y + r.height + 6);
    }

    void Play(bool saved) {
        GameManager.mode = mode;
        GameManager.continueSaved = saved;
        // Any words can be a seed: the same words always give the same number, and so the same world.
        int number = 0;
        foreach (char c in seed) number = (number * 31 + c) % 1000000007;
        GameManager.newSeed = seed == "" ? Random.Range(1, 1000000) : int.TryParse(seed, out int typed) ? typed : number;
        SceneManager.LoadScene("World");
    }
}
