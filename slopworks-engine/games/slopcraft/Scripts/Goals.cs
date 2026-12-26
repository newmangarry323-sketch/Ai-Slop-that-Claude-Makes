using System;
using UnityEngine;

// The line at the top of the screen that says what to do next. It leads through the first days.
public class Goals : MonoBehaviour {
    public static Goals Instance;
    public static int dragonsSlain;

    class Goal {
        public string text;
        public Func<bool> done;
        public Goal(string text, Func<bool> done) { this.text = text; this.done = done; }
    }

    Goal[] goals;
    float next;

    /// Which goal it is now. Saved with the world.
    public int Number { get; set; }

    public string Text {
        get {
            if (GameManager.mode == GameMode.Creative) return "";
            if (GameManager.mode == GameMode.Endurance) return "Go as far as you can. You have one life.";
            return Number < goals.Length ? goals[Number].text : "";
        }
    }

    void Awake() {
        Instance = this;
        dragonsSlain = 0;
        goals = new Goal[] {
            new Goal("Chop down a tree: hold the left mouse button on its trunk.", () => Has("Log") || Has("Planks")),
            new Goal("Press E. Make planks, then sticks, then a wooden pickaxe.", () => Has("Wooden pickaxe") || Has("Stone pickaxe") || Has("Iron pickaxe")),
            new Goal("Dig into a hill with the pickaxe, and make a stone pickaxe.", () => Has("Stone pickaxe") || Has("Iron pickaxe")),
            new Goal("Find coal in the rock and make torches. Zombies come out of the dark.", () => Has("Torch")),
            new Goal("Build walls of stone before the night. Zombies break wood and earth.", () => GameManager.Instance.sky.IsNight || GameManager.Instance.sky.day > 1),
            new Goal("Dig for iron ore. In the bag, coal turns it into iron.", () => Has("Iron")),
            new Goal("Make a pistol and bullets.", () => Has("Pistol") && Has("Bullets")),
            new Goal("Walk to the desert, more than 220 m from the start.", () => Zones.At(Position.x, Position.z).danger >= 1),
            new Goal("Look for gold deep in the ground, and make a rifle.", () => Has("Rifle")),
            new Goal("Crystals grow near the lava. They make the best tools.", () => Has("Crystal")),
            new Goal("Slay the dragon. It comes in the third night.", () => dragonsSlain > 0),
            new Goal("Reach the scorched land, 1050 m from the start.", () => Zones.At(Position.x, Position.z).danger >= 5),
        };
    }

    static bool Has(string item) => GameManager.Instance.bag.Count(Items.Find(item)) > 0;
    static Vector3 Position => GameManager.Instance.player.transform.position;

    public static void Killed(Creature c) { if (c is Dragon) dragonsSlain++; }

    void Update() {
        if (GameManager.mode != GameMode.Survival || GameManager.Instance.view == View.Loading || Time.time < next || Number >= goals.Length) return;
        next = Time.time + 0.7f;
        if (!goals[Number].done()) return;
        Number++;
        Sfx.Play("Goal", 0.7f);
        if (Number == goals.Length) Hud.Say("You have seen it all. Now build something nobody has built before.", 10);
    }
}
