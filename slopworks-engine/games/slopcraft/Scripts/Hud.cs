using System.Collections.Generic;
using UnityEngine;

// What is on the screen while playing: the bar, hearts, messages, the goal, and the way to go.
public class Hud : MonoBehaviour {
    static Hud instance;

    class Note { public string text; public float until; }
    readonly List<Note> notes = new List<Note>();
    float hitUntil, nameUntil, zoneUntil;
    string zone = "";
    Item shown;
    bool info;
    float frames, framesAt, rate;

    void Awake() { instance = this; }

    /// Shows a message for some seconds.
    public static void Say(string text, float seconds) {
        if (instance == null) return;
        // The same message again only stays longer.
        foreach (Note n in instance.notes) if (n.text == text) { n.until = Time.time + seconds; return; }
        instance.notes.Add(new Note { text = text, until = Time.time + seconds });
        if (instance.notes.Count > 5) instance.notes.RemoveAt(0);
    }

    readonly Dictionary<string, int> picked = new Dictionary<string, int>();
    float pickedUntil;
    public static void PickedUp(Item item, int count) {
        if (Time.time > instance.pickedUntil) instance.picked.Clear();
        instance.picked.TryGetValue(item.name, out int before);
        instance.picked[item.name] = before + count;
        instance.pickedUntil = Time.time + 2.5f;
    }

    /// Flashes the mark that says a shot or a blow has hit.
    public static void HitMark() { if (instance != null) instance.hitUntil = Time.time + 0.12f; }

    void Update() {
        GameManager game = GameManager.Instance;
        if (Input.GetKeyDown(KeyCode.F3)) info = !info;
        frames++;
        if (Time.unscaledTime - framesAt > 0.5f) { rate = frames / (Time.unscaledTime - framesAt); frames = 0; framesAt = Time.unscaledTime; }
        if (game.view == View.Loading) return;
        Vector3 p = game.player.transform.position;
        string now = Zones.At(p.x, p.z).name;
        if (now != zone) { zone = now; zoneUntil = Time.time + 4; }
        if (game.hands.Held != shown) { shown = game.hands.Held; nameUntil = Time.time + 2; }
        for (int i = notes.Count - 1; i >= 0; i--) if (Time.time > notes[i].until) notes.RemoveAt(i);
    }

    void OnGUI() {
        GameManager game = GameManager.Instance;
        Ui.Begin();
        if (game.view == View.Loading) { DrawLoading(game); return; }
        DrawHurt(game);
        if (game.view == View.Play) DrawMiddle(game);
        if (game.view == View.Dead || game.view == View.Pause) return;
        DrawBar(game);
        DrawTop(game);
        DrawNotes();
        DrawBoss();
        if (info) DrawInfo(game);
    }

    void DrawLoading(GameManager game) {
        Ui.Fill(new Rect(0, 0, Ui.width, Ui.height), new Color(0.1f, 0.11f, 0.14f));
        Ui.Label(new Rect(0, Ui.height / 2 - 24, Ui.width, 12), "The world is being made ...", Ui.White, TextAnchor.UpperCenter);
        Ui.Fill(new Rect(Ui.width / 2 - 80, Ui.height / 2, 160, 6), new Color(0, 0, 0, 0.6f));
        Ui.Fill(new Rect(Ui.width / 2 - 79, Ui.height / 2 + 1, 158 * Mathf.Clamp01(game.world.progress / 0.4f), 4), Ui.Green);
    }

    void DrawHurt(GameManager game) {
        float red = 1 - (Time.time - game.health.hurtAt) / 0.6f;
        if (game.health.health <= 5 && GameManager.mode != GameMode.Creative) red = Mathf.Max(red, 0.35f + Mathf.Sin(Time.time * 4) * 0.12f);
        if (game.player.HeadInWater) Ui.Fill(new Rect(0, 0, Ui.width, Ui.height), new Color(0.1f, 0.25f, 0.6f, 0.35f));
        if (red <= 0) return;
        GUI.color = new Color(1, 1, 1, red);
        GUI.DrawTexture(new Rect(0, 0, Ui.width, Ui.height), Ui.Picture("Hurt"));
        GUI.color = Color.white;
    }

    void DrawMiddle(GameManager game) {
        float x = Mathf.Floor(Ui.width / 2), y = Mathf.Floor(Ui.height / 2);
        if (game.hands.Aiming && game.hands.Held.gun.zoom >= 3) {
            // A scope: everything around it is dark.
            float r = Ui.height * 0.42f;
            Color dark = new Color(0, 0, 0, 0.94f);
            Ui.Fill(new Rect(0, 0, x - r, Ui.height), dark); Ui.Fill(new Rect(x + r, 0, x - r + 1, Ui.height), dark);
            Ui.Fill(new Rect(x - r, 0, r * 2, y - r), dark); Ui.Fill(new Rect(x - r, y + r, r * 2, y - r + 1), dark);
            Ui.Fill(new Rect(x - r, y, r * 2, 1), new Color(0, 0, 0, 0.8f)); Ui.Fill(new Rect(x, y - r, 1, r * 2), new Color(0, 0, 0, 0.8f));
        } else if (!game.hands.Aiming) Ui.Draw("Crosshair", x - 4, y - 4);
        if (Time.time < hitUntil) Ui.Draw("HitMark", x - 3, y - 3);
        if (game.hands.Reloading > 0) {
            Ui.Fill(new Rect(x - 16, y + 12, 32, 3), new Color(0, 0, 0, 0.6f));
            Ui.Fill(new Rect(x - 16, y + 12, 32 * game.hands.Reloading, 3), Ui.Yellow);
        }
    }

    void DrawBar(GameManager game) {
        float x = Mathf.Floor(Ui.width / 2 - Inventory.Bar * Ui.SlotSize / 2f), y = Mathf.Floor(Ui.height) - Ui.SlotSize - 4;
        if (game.view == View.Play) {                                // the open bag shows the bar itself
            for (int i = 0; i < Inventory.Bar; i++) Ui.Slot(x + i * Ui.SlotSize, y, game.bag.slots[i], false);
            Ui.Draw("SlotChosen", x + game.hands.chosen * Ui.SlotSize - 2, y - 2);
        }

        Item held = game.hands.Held;
        if (held != null && held.gun != null) {
            string ammo = game.hands.Slot.loaded + " / " + (GameManager.mode == GameMode.Creative ? "∞" : game.bag.Count(Items.Find(held.gun.ammo)).ToString());
            Ui.Label(new Rect(x + 188, y + 6, 100, 16), ammo, game.hands.Slot.loaded > 0 ? Ui.White : Ui.Red, TextAnchor.UpperLeft, 8);
        }
        if (held != null && Time.time < nameUntil) Ui.Label(new Rect(0, y - 26, Ui.width, 12), held.name, Ui.White, TextAnchor.UpperCenter);
        if (GameManager.mode == GameMode.Creative) return;

        for (int i = 0; i < 10; i++) {
            int points = game.health.health - i * 2;
            Ui.Draw(points >= 2 ? "Heart" : points == 1 ? "HeartHalf" : "HeartEmpty", x + i * 8, y - 11);
        }
        if (game.health.air < PlayerHealth.Breath) for (int i = 0; i < Mathf.CeilToInt(game.health.air); i++) Ui.Draw("Bubble", x + 172 - i * 8, y - 11);
    }

    void DrawTop(GameManager game) {
        Vector3 p = game.player.transform.position;
        int far = (int)new Vector2(p.x, p.z).magnitude;
        Ui.Label(new Rect(Ui.width - 208, 6, 200, 12), "Day " + game.sky.day + "  " + game.sky.Clock, game.sky.IsNight ? new Color(0.7f, 0.78f, 1) : Ui.White, TextAnchor.UpperRight);
        Ui.Label(new Rect(Ui.width - 208, 17, 200, 12), zone + "  " + far + " m", Ui.Grey, TextAnchor.UpperRight);
        if (GameManager.mode == GameMode.Endurance) Ui.Label(new Rect(Ui.width - 208, 28, 200, 12), "Farthest " + (int)game.farthest + " m", Ui.Yellow, TextAnchor.UpperRight);

        // Which way is home, and which way does the player look?
        float yaw = Mathf.Repeat(game.player.yaw, 360);
        string[] names = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" };
        Ui.Label(new Rect(0, 6, Ui.width, 12), names[Mathf.RoundToInt(yaw / 45) % 8], Ui.Grey, TextAnchor.UpperCenter);

        string goal = Goals.Instance.Text;
        if (goal != "") Ui.Label(new Rect(8, 6, 190, 40), goal, Ui.Yellow);

        if (Time.time >= zoneUntil) return;
        float fade = Mathf.Clamp01(zoneUntil - Time.time);
        Ui.Label(new Rect(0, Ui.height * 0.2f, Ui.width, 24), zone, new Color(1, 1, 1, fade), TextAnchor.UpperCenter, 16);
    }

    void DrawNotes() {
        float y = Ui.height * 0.66f;
        foreach (Note n in notes) { Ui.Label(new Rect(0, y, Ui.width, 12), n.text, new Color(1, 1, 1, Mathf.Clamp01((n.until - Time.time) * 2)), TextAnchor.UpperCenter); y -= 12; }

        if (Time.time > pickedUntil) return;
        y = Ui.height - 40;
        Color c = new Color(1, 1, 1, Mathf.Clamp01((pickedUntil - Time.time) * 2));
        foreach (KeyValuePair<string, int> p in picked) { Ui.Label(new Rect(8, y, 200, 12), "+" + p.Value + " " + p.Key, c); y -= 11; }
    }

    void DrawBoss() {
        Dragon d = Dragon.Instance;
        if (d == null || d.fullHealth == 0) return;
        float left = Mathf.Clamp01(d.health / (float)d.fullHealth), x = Mathf.Floor(Ui.width / 2 - 90);
        Ui.Label(new Rect(0, 20, Ui.width, 12), "Dragon", Ui.Red, TextAnchor.UpperCenter);
        Ui.Fill(new Rect(x, 32, 180, 6), new Color(0, 0, 0, 0.7f));
        Ui.Fill(new Rect(x + 1, 33, 178 * left, 4), new Color(0.8f, 0.15f, 0.2f));
    }

    // For those who want to know exactly. F3 shows and hides it.
    void DrawInfo(GameManager game) {
        Vector3 p = game.player.transform.position;
        Vector3Int at = Vector3Int.FloorToInt(p + Vector3.up * 0.1f);
        string text = Mathf.RoundToInt(rate) + " pictures a second\nPlace " + p.x.ToString("0.0") + " " + p.y.ToString("0.0") + " " + p.z.ToString("0.0")
            + "\nLight " + game.world.GetSkyLight(at) + " from the sky, " + game.world.GetBlockLight(at) + " from lamps\nCreatures " + Creature.All.Count + ", danger " + game.spawner.Danger.ToString("0.0")
            + "\nSeed " + game.world.seed + "\nWorld " + Mathf.RoundToInt(game.world.progress * 100) + "% there";
        Ui.Label(new Rect(8, 50, 260, 90), text, Ui.White);
    }
}
