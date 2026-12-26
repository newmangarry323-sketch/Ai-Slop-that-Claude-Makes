using System.Collections.Generic;

// What is in one slot of the bag.
public class Stack {
    public Item item;       // null: the slot is empty
    public int count;
    public int used;        // tools: how often it was used
    public int loaded;      // guns: how many shots are in it

    public void Set(Item item, int count, int used = 0, int loaded = 0) { this.item = item; this.count = count; this.used = used; this.loaded = loaded; }
    public void Clear() { Set(null, 0); }

    /// Two slots change their contents. If both hold the same thing, it goes into this one as far as it fits.
    public void Swap(Stack other) {
        if (item != null && item == other.item && item.stack > 1) {
            int moves = System.Math.Min(other.count, item.stack - count);
            count += moves; other.count -= moves;
            if (other.count == 0) other.Clear();
            return;
        }
        Item i = item; int c = count, u = used, l = loaded;
        Set(other.item, other.count, other.used, other.loaded);
        other.Set(i, c, u, l);
    }
}

// The bag of the player. The first nine slots are the bar at the bottom of the screen.
public class Inventory {
    public const int Bar = 9, Size = 36;
    public readonly Stack[] slots = new Stack[Size];

    public Inventory() { for (int i = 0; i < Size; i++) slots[i] = new Stack(); }

    /// Puts things into the bag, first to others of their kind. Returns how many did not fit.
    public int Add(Item item, int count = 1, int used = 0, int loaded = 0) {
        foreach (Stack s in slots) {
            if (count == 0 || item.stack == 1) break;
            if (s.item != item) continue;
            int fits = System.Math.Min(count, item.stack - s.count);
            s.count += fits; count -= fits;
        }
        foreach (Stack s in slots) {
            if (count == 0) break;
            if (s.item != null) continue;
            int fits = System.Math.Min(count, item.stack);
            s.Set(item, fits, used, loaded); count -= fits;
        }
        return count;
    }

    public bool HasRoom(Item item) {
        foreach (Stack s in slots) if (s.item == null || s.item == item && s.count < item.stack) return true;
        return false;
    }

    public int Count(Item item) {
        int n = 0;
        foreach (Stack s in slots) if (s.item == item) n += s.count;
        return n;
    }

    /// Takes things out, or nothing at all if there are too few.
    public bool Take(Item item, int count) {
        if (Count(item) < count) return false;
        for (int i = Size - 1; i >= 0 && count > 0; i--) {
            if (slots[i].item != item) continue;
            int takes = System.Math.Min(count, slots[i].count);
            Remove(i, takes); count -= takes;
        }
        return true;
    }

    public void Remove(int slot, int count) {
        slots[slot].count -= count;
        if (slots[slot].count <= 0) slots[slot].Clear();
    }

    // --- saving: "0:Iron axe:1:12:0;3:Torch:7:0:0" ---

    public string Save() {
        List<string> parts = new List<string>();
        for (int i = 0; i < Size; i++) {
            Stack s = slots[i];
            if (s.item != null) parts.Add(i + ":" + s.item.name + ":" + s.count + ":" + s.used + ":" + s.loaded);
        }
        return string.Join(";", parts);
    }

    public void Load(string text) {
        foreach (Stack s in slots) s.Clear();
        foreach (string part in text.Split(';')) {
            string[] p = part.Split(':');
            if (p.Length != 5 || !int.TryParse(p[0], out int i) || i < 0 || i >= Size || !int.TryParse(p[2], out int count) || !int.TryParse(p[3], out int used) || !int.TryParse(p[4], out int loaded)) continue;
            // Something that was in the game when the world was saved, and isn't any more, is left out.
            Item item = Items.All.Find(x => x.name == p[1]);
            if (item != null && count > 0) slots[i].Set(item, count, used, loaded);
        }
    }
}
