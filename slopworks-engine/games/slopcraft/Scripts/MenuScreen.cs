using UnityEngine;

// The pause menu, and the screen after death.
public class MenuScreen : MonoBehaviour {
    string page = "";

    void OnGUI() {
        GameManager game = GameManager.Instance;
        if (game.view != View.Pause) page = "";
        if (game.view == View.Pause) DrawPause(game);
        if (game.view == View.Dead) DrawDeath(game);
    }

    void DrawPause(GameManager game) {
        Ui.Begin();
        Ui.Fill(new Rect(0, 0, Ui.width, Ui.height), new Color(0.04f, 0.05f, 0.08f, 0.66f));
        float x = Mathf.Floor(Ui.width / 2), y = Mathf.Floor(Ui.height / 2);
        if (page != "") {
            Rect r = new Rect(x - 140, y - 100, 280, page == "Keys" ? 190 : 140);
            if (page == "Keys") Ui.Keys(r); else Ui.Options(r);
            if (Ui.Button(new Rect(x - 60, r.y + r.height + 8, 120, 18), "Back")) { page = ""; game.world.viewDistance = Settings.View; }
            return;
        }
        Ui.Label(new Rect(0, y - 84, Ui.width, 20), "Pause", Ui.White, TextAnchor.UpperCenter, 16);
        y -= 54;
        if (Ui.Button(new Rect(x - 75, y, 150, 18), "Go on")) game.SetView(View.Play);
        if (Ui.Button(new Rect(x - 75, y + 22, 150, 18), "Options")) page = "Options";
        if (Ui.Button(new Rect(x - 75, y + 44, 150, 18), "Keys")) page = "Keys";
        y += 66;
        if (GameManager.mode == GameMode.Creative) {
            if (Ui.Button(new Rect(x - 75, y, 150, 18), "Creatures: " + (MobSpawner.creativeCreatures ? "on" : "off"))) MobSpawner.creativeCreatures = !MobSpawner.creativeCreatures;
            if (Ui.Button(new Rect(x - 75, y + 22, 150, 18), game.sky.IsNight ? "Make it day" : "Make it night")) game.sky.time = game.sky.IsNight ? 0.3f : 0.8f;
            y += 44;
        }
        if (Ui.Button(new Rect(x - 75, y, 150, 18), GameManager.mode == GameMode.Endurance ? "Give up" : "Save and quit")) game.Leave();
        Ui.Label(new Rect(0, y + 28, Ui.width, 12), "Seed " + game.world.seed, Ui.Grey, TextAnchor.UpperCenter);
    }

    void DrawDeath(GameManager game) {
        Ui.Begin();
        Ui.Fill(new Rect(0, 0, Ui.width, Ui.height), new Color(0.25f, 0.02f, 0.03f, 0.6f));
        float x = Mathf.Floor(Ui.width / 2), y = Mathf.Floor(Ui.height / 2);
        bool over = GameManager.mode == GameMode.Endurance;
        Ui.Label(new Rect(0, y - 70, Ui.width, 20), over ? "Game over" : "You died", Ui.White, TextAnchor.UpperCenter, 16);
        Ui.Label(new Rect(0, y - 44, Ui.width, 12), game.cause, Ui.Grey, TextAnchor.UpperCenter);
        if (over) {
            Ui.Label(new Rect(0, y - 22, Ui.width, 12), "You came " + (int)game.farthest + " m far and lived until day " + game.sky.day + ".", Ui.White, TextAnchor.UpperCenter);
            Ui.Label(new Rect(0, y - 8, Ui.width, 12), game.isRecord ? "That is a new record!" : "Your record: " + PlayerPrefs.GetInt("Best distance") + " m, day " + PlayerPrefs.GetInt("Best days") + ".", Ui.Yellow, TextAnchor.UpperCenter);
        } else Ui.Label(new Rect(0, y - 16, Ui.width, 12), "Your things are still in your bag.", Ui.White, TextAnchor.UpperCenter);
        if (Ui.Button(new Rect(x - 75, y + 14, 150, 18), over ? "To the title" : "Back to the start")) game.AfterDeath();
        Ui.Label(new Rect(0, y + 38, Ui.width, 12), "or press Enter", Ui.Grey, TextAnchor.UpperCenter);
    }
}
