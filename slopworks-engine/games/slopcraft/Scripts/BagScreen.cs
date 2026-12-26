using UnityEngine;

// The open bag on the left, and everything that can be made on the right.
public class BagScreen : MonoBehaviour {
    readonly Stack held = new Stack();      // what hangs on the mouse
    Vector2 scroll;
    bool onlyPossible;
    bool wasOpen;

    void Update() {
        // What still hangs on the mouse when the bag is closed goes back into it.
        bool open = GameManager.Instance.view == View.Bag;
        if (wasOpen && !open && held.item != null) {
            int left = GameManager.Instance.bag.Add(held.item, held.count, held.used, held.loaded);
            if (left > 0) Throw(left);
            held.Clear();
        }
        wasOpen = open;
    }

    void Throw(int count) {
        Transform eye = Camera.main.transform;
        Pickup.Create(held.item, count, eye.position + eye.forward * 0.5f, held.used, held.loaded).Throw(eye.forward * 5 + Vector3.up * 2);
    }

    void OnGUI() {
        GameManager game = GameManager.Instance;
        if (game.view != View.Bag) return;
        Ui.Begin();
        Ui.Fill(new Rect(0, 0, Ui.width, Ui.height), new Color(0, 0, 0, 0.45f));
        float x = Mathf.Floor(Ui.width / 2 - 208), y = Mathf.Floor(Ui.height / 2 - 100);
        Stack tip = DrawBag(game, new Rect(x, y, 200, 128));
        DrawRecipes(game, new Rect(x + 208, y, 208, 200));
        if (GameManager.mode == GameMode.Creative) DrawEverything(game, new Rect(x, y + 134, 200, 66));
        else Ui.Label(new Rect(x + 4, y + 134, 196, 40), "Right click takes half. Shift and click moves a stack between the bag and the bar.", Ui.Grey);

        // Clicking beside the panels throws away what hangs on the mouse.
        Event e = Event.current;
        if (e.type == EventType.MouseDown && held.item != null && (e.mousePosition.x < x - 6 || e.mousePosition.x > x + 422 || e.mousePosition.y < y - 6 || e.mousePosition.y > y + 206)) { Throw(held.count); held.Clear(); e.Use(); }
        if (held.item != null) Ui.Things(e.mousePosition.x - 8, e.mousePosition.y - 8, held);
        else if (tip != null && tip.item != null) DrawTip(tip.item, tip, e.mousePosition);
    }

    // --- the slots -------------------------------------------------------------------------------------------

    /// Returns the slot under the mouse.
    Stack DrawBag(GameManager game, Rect r) {
        Ui.Panel(r);
        Ui.Label(new Rect(r.x + 10, r.y + 8, 100, 12), "Bag", Ui.Yellow);
        Stack over = null;
        Event e = Event.current;
        for (int i = 0; i < Inventory.Size; i++) {
            // The bar is the lowest row, a little apart.
            int row = i < Inventory.Bar ? 3 : i / 9 - 1;
            Rect place = new Rect(r.x + 10 + i % 9 * Ui.SlotSize, r.y + 21 + row * Ui.SlotSize + (row == 3 ? 5 : 0), Ui.SlotSize, Ui.SlotSize);
            Stack slot = game.bag.slots[i];
            bool here = place.Contains(e.mousePosition);
            Ui.Slot(place.x, place.y, slot, here);
            if (!here) continue;
            over = slot;
            if (e.type == EventType.MouseDown) { Click(game, i, slot, e); e.Use(); }
            for (int k = 0; k < Inventory.Bar; k++) if (e.type == EventType.KeyDown && e.keyCode == KeyCode.Alpha1 + k && game.bag.slots[k] != slot) { game.bag.slots[k].Swap(slot); Sfx.Play("Click", 0.3f); e.Use(); }
        }
        return over;
    }

    void Click(GameManager game, int index, Stack slot, Event e) {
        Sfx.Play("Click", 0.3f);
        if (e.shift && slot.item != null) { MoveOver(game, index, slot); return; }
        if (e.button == 1) {
            if (held.item == null && slot.item != null) {
                int half = (slot.count + 1) / 2;
                held.Set(slot.item, half, slot.used, slot.loaded);
                game.bag.Remove(index, half);
            } else if (held.item != null && (slot.item == null || slot.item == held.item && slot.count < slot.item.stack)) {
                if (slot.item == null) slot.Set(held.item, 1, held.used, held.loaded); else slot.count++;
                if (--held.count == 0) held.Clear();
            }
            return;
        }
        slot.Swap(held);
    }

    /// From the bar into the bag, or the other way round.
    static void MoveOver(GameManager game, int index, Stack slot) {
        int from = index < Inventory.Bar ? Inventory.Bar : 0, to = index < Inventory.Bar ? Inventory.Size : Inventory.Bar;
        for (int pass = 0; pass < 2; pass++) for (int i = from; i < to && slot.item != null; i++) {
            Stack other = game.bag.slots[i];
            if (pass == 0 ? other.item == slot.item && other.count < other.item.stack && other.item.stack > 1 : other.item == null) other.Swap(slot);
        }
    }

    static void DrawTip(Item item, Stack stack, Vector2 mouse) {
        string text = item.name;
        if (item.kind == ItemKind.Tool) text += "\n" + (item.uses - stack.used) + " of " + item.uses + " uses left" + (item.tool == "Machete" ? "\nHits for " + item.damage : "\nDigs " + item.speed + "x as fast");
        if (item.gun != null) text += "\n" + item.damage + (item.gun.bullets > 1 ? " x " + item.gun.bullets : "") + " damage, " + item.gun.clip + " shots\nNeeds " + item.gun.ammo.ToLower();
        if (item.kind == ItemKind.Medicine) text += "\nRight click heals three hearts";
        if (item.kind == ItemKind.Throwable) text += "\nLeft click throws it";
        if (item.name == "Blast charge") text += "\nPut it down, then right click it.\nThen run.";
        float wide = 0; string[] lines = text.Split('\n');
        foreach (string l in lines) wide = Mathf.Max(wide, Ui.WidthOf(l));
        Rect r = new Rect(Mathf.Min(mouse.x + 10, Ui.width - wide - 16), mouse.y - 6, wide + 14, lines.Length * 10 + 9);
        Ui.Panel(r);
        for (int i = 0; i < lines.Length; i++) Ui.Label(new Rect(r.x + 7, r.y + 5 + i * 10, wide + 10, 12), lines[i], i == 0 ? Ui.White : Ui.Grey);
    }

    // --- making things -----------------------------------------------------------------------------------------

    void DrawRecipes(GameManager game, Rect r) {
        Ui.Panel(r);
        Ui.Label(new Rect(r.x + 10, r.y + 8, 60, 12), "Make", Ui.Yellow);
        if (Ui.Button(new Rect(r.x + r.width - 104, r.y + 5, 96, 14), onlyPossible ? "Show everything" : "What I can make")) { onlyPossible = !onlyPossible; scroll = Vector2.zero; }

        const int High = 24;
        int count = 0;
        foreach (Recipe recipe in Recipes.All) if (!onlyPossible || recipe.CanMake(game.bag)) count++;
        Rect list = new Rect(r.x + 8, r.y + 22, r.width - 14, r.height - 30);
        scroll = GUI.BeginScrollView(list, scroll, new Rect(0, 0, list.width - 12, count * High));
        float y = 0;
        foreach (Recipe recipe in Recipes.All) {
            bool can = recipe.CanMake(game.bag);
            if (onlyPossible && !can) continue;
            if (y - scroll.y > -High && y - scroll.y < list.height) DrawRecipe(game, recipe, can, new Rect(0, y, list.width - 14, High - 2));
            y += High;
        }
        GUI.EndScrollView();
        if (count == 0) Ui.Label(new Rect(r.x + 16, r.y + 60, r.width - 32, 40), "Nothing yet. Chop down a tree first.", Ui.Grey, TextAnchor.UpperCenter);
    }

    static string Named(Item item, int count) => count > 1 ? item.name + " x" + count : item.name;

    void DrawRecipe(GameManager game, Recipe recipe, bool can, Rect r) {
        bool here = r.Contains(Event.current.mousePosition);
        Ui.Fill(r, here && can ? new Color(0.36f, 0.46f, 0.66f, 0.8f) : new Color(1, 1, 1, can ? 0.12f : 0.04f));
        GUI.color = new Color(1, 1, 1, can ? 1 : 0.45f);
        GUI.DrawTexture(new Rect(r.x + 3, r.y + 3, 16, 16), ItemModels.IconOf(recipe.item));
        GUI.color = Color.white;
        Ui.Label(new Rect(r.x + 24, r.y + 2, 150, 10), Named(recipe.item, recipe.count), can ? Ui.White : Ui.Grey);
        // What it needs; red is what is missing.
        float x = r.x + 24;
        foreach (Stack n in recipe.needs) {
            string words = Named(n.item, n.count);
            Ui.Label(new Rect(x, r.y + 12, 120, 10), words, game.bag.Count(n.item) >= n.count ? Ui.Grey : Ui.Red);
            x += Ui.WidthOf(words) + 7;
        }
        Event e = Event.current;
        if (!here || e.type != EventType.MouseDown) return;
        e.Use();
        if (!can) { Sfx.Play("Empty", 0.5f); return; }
        // Shift makes as many as possible.
        int made = 0;
        while (recipe.Make(game.bag)) { made++; if (!e.shift) break; }
        if (made > 0) Sfx.Play("Craft", 0.7f); else Hud.Say("Your bag is full.", 2);
    }

    // --- Creative: every thing there is ---------------------------------------------------------------------------

    Vector2 allScroll;
    void DrawEverything(GameManager game, Rect r) {
        Ui.Panel(r);
        Rect list = new Rect(r.x + 8, r.y + 6, r.width - 12, r.height - 12);
        int rows = (Items.All.Count + 8) / 9;
        allScroll = GUI.BeginScrollView(list, allScroll, new Rect(0, 0, list.width - 12, rows * Ui.SlotSize));
        Event e = Event.current;
        for (int i = 0; i < Items.All.Count; i++) {
            Item item = Items.All[i];
            Rect place = new Rect(i % 9 * (Ui.SlotSize - 0.2f), i / 9 * Ui.SlotSize, Ui.SlotSize, Ui.SlotSize);
            if (place.y - allScroll.y < -Ui.SlotSize || place.y - allScroll.y > list.height) continue;
            bool here = place.Contains(e.mousePosition);
            Ui.Draw(here ? "SlotHover" : "Slot", place.x, place.y);
            GUI.DrawTexture(new Rect(place.x + 2, place.y + 2, 16, 16), ItemModels.IconOf(item));
            if (here && e.type == EventType.MouseDown) { held.Set(item, e.shift ? item.stack : 1, 0, item.gun != null ? item.gun.clip : 0); Sfx.Play("Click", 0.3f); e.Use(); }
        }
        GUI.EndScrollView();
    }
}
