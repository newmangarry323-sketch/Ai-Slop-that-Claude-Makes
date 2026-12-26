using System.Collections.Generic;
using UnityEngine;

// The look of everything on the screen: one font, one set of pictures, one scale.
//
// Every OnGUI starts with Ui.Begin(). After that, all numbers are "dots": the size of one pixel of the pictures.
// Depending on the size of the window, a dot is one, two, three ... real pixels wide.
public static class Ui {
    /// The size of the screen in dots.
    public static float width, height;
    public static readonly Color White = new Color(1, 1, 1), Grey = new Color(0.66f, 0.69f, 0.76f), Yellow = new Color(1, 0.88f, 0.4f), Red = new Color(1, 0.42f, 0.36f), Green = new Color(0.6f, 0.95f, 0.5f);

    static readonly Dictionary<string, Texture2D> pictures = new Dictionary<string, Texture2D>();
    static Font font;
    static GUIStyle text, button, panel, line, thumb, field;

    public static void Begin() {
        if (font == null) Load();
        float scale = Mathf.Max(1, Mathf.Floor(Mathf.Min(Screen.width / 600f, Screen.height / 340f)));
        GUI.matrix = Matrix4x4.Scale(new Vector3(scale, scale, 1));
        width = Screen.width / scale;
        height = Screen.height / scale;
        GUI.color = Color.white;
    }

    static void Load() {
        font = Resources.Load<Font>("Fonts/Slop");
        text = new GUIStyle { font = font, fontSize = 8, wordWrap = true, richText = false };
        button = Framed("Button", 3);
        button.hover.background = Picture("ButtonHover"); button.hover.textColor = Color.white;
        button.active.background = Picture("ButtonPressed"); button.active.textColor = Yellow;
        panel = Framed("Panel", 3);
        line = Framed("ButtonPressed", 3);
        thumb = Framed("ButtonHover", 3);
        field = Framed("ButtonPressed", 3);
        field.alignment = TextAnchor.MiddleLeft;
        field.padding = new RectOffset(6, 6, 0, 0);
    }

    static GUIStyle Framed(string picture, int edge) {
        GUIStyle s = new GUIStyle { font = font, fontSize = 8, alignment = TextAnchor.MiddleCenter, border = new RectOffset(edge, edge, edge, edge) };
        s.normal.background = Picture(picture);
        s.normal.textColor = Color.white;
        return s;
    }

    public static Texture2D Picture(string name) {
        if (!pictures.TryGetValue(name, out Texture2D p)) pictures[name] = p = Resources.Load<Texture2D>("Menus/" + name);
        return p;
    }

    // --- parts of screens ------------------------------------------------------------------------------

    public static void Label(Rect where, string words, Color color, TextAnchor align = TextAnchor.UpperLeft, int size = 8) {
        text.alignment = align;
        text.fontSize = size;
        text.normal.textColor = new Color(0, 0, 0, color.a * 0.75f);
        GUI.Label(new Rect(where.x + size / 8, where.y + size / 8, where.width, where.height), words, text);
        text.normal.textColor = color;
        GUI.Label(where, words, text);
    }

    /// How wide a line of text is, in dots.
    public static float WidthOf(string words) { text.fontSize = 8; return text.CalcSize(new GUIContent(words)).x; }

    public static bool Button(Rect where, string words) {
        if (!GUI.Button(where, words, button)) return false;
        Sfx.Play("Click", 0.5f);
        return true;
    }

    public static void Panel(Rect where) { GUI.Box(where, "", panel); }
    public static void Draw(string picture, float x, float y) { Texture2D p = Picture(picture); GUI.DrawTexture(new Rect(x, y, p.width, p.height), p); }

    /// A box in one colour.
    public static void Fill(Rect where, Color color) {
        GUI.color = color;
        GUI.DrawTexture(where, Texture2D.whiteTexture);
        GUI.color = Color.white;
    }

    public static string Field(Rect where, string words, int longest) => GUI.TextField(where, words, longest, field);

    /// A line with a handle, its name on the left and its value on the right.
    public static float Slider(float x, ref float y, string name, float value, float from, float to, string shown) {
        Label(new Rect(x, y, 92, 14), name, White, TextAnchor.MiddleLeft);
        value = GUI.HorizontalSlider(new Rect(x + 94, y + 1, 110, 12), value, from, to, line, thumb);
        Label(new Rect(x + 210, y, 50, 14), shown, Grey, TextAnchor.MiddleLeft);
        y += 19;
        return value;
    }

    // --- things in slots ----------------------------------------------------------------------------------

    public const int SlotSize = 20;

    /// A slot of the bag with what is in it. x and y: its upper left corner.
    public static void Slot(float x, float y, Stack stack, bool bright) {
        Draw(bright ? "SlotHover" : "Slot", x, y);
        Things(x + 2, y + 2, stack);
    }

    /// The icon, the number, and a bar that shows how worn a tool is.
    public static void Things(float x, float y, Stack stack) {
        if (stack.item == null) return;
        GUI.DrawTexture(new Rect(x, y, 16, 16), ItemModels.IconOf(stack.item));
        if (stack.count > 1) Label(new Rect(x - 6, y + 8, 24, 10), stack.count.ToString(), White, TextAnchor.LowerRight);
        if (stack.item.gun != null) Label(new Rect(x - 6, y + 8, 24, 10), stack.loaded.ToString(), stack.loaded > 0 ? Yellow : Red, TextAnchor.LowerRight);
        if (stack.used == 0 || stack.item.uses == 0) return;
        float left = 1 - stack.used / (float)stack.item.uses;
        Fill(new Rect(x + 1, y + 14, 14, 2), new Color(0, 0, 0, 0.8f));
        Fill(new Rect(x + 1, y + 14, Mathf.Ceil(14 * left), 1), Color.Lerp(Red, Green, left));
    }

    // --- pages that the title and the pause menu both have --------------------------------------------------

    public static void Options(Rect where) {
        Panel(where);
        float x = where.x + 14, y = where.y + 12;
        Label(new Rect(where.x, y, where.width, 12), "Options", Yellow, TextAnchor.UpperCenter); y += 18;
        Settings.Mouse = Slider(x, ref y, "Mouse speed", Settings.Mouse, 0.2f, 3, Mathf.RoundToInt(Settings.Mouse * 100) + "%");
        Settings.Volume = Slider(x, ref y, "Volume", Settings.Volume, 0, 1, Mathf.RoundToInt(Settings.Volume * 100) + "%");
        Settings.FieldOfView = Slider(x, ref y, "Field of view", Settings.FieldOfView, 50, 100, Mathf.RoundToInt(Settings.FieldOfView) + "°");
        Settings.View = Mathf.RoundToInt(Slider(x, ref y, "View distance", Settings.View, 3, 16, Settings.View * 16 + " m"));
        Label(new Rect(x, y, 92, 14), "Picture quality", White, TextAnchor.MiddleLeft);
        string[] names = QualitySettings.names;
        if (Button(new Rect(x + 94, y - 1, 110, 16), names[QualitySettings.GetQualityLevel()])) Settings.Quality = (QualitySettings.GetQualityLevel() + 1) % names.Length;
    }

    static readonly string[] keys = {
        "W A S D", "Walk", "Mouse", "Look around", "Space", "Jump, swim up", "Left Shift", "Run", "C", "Sneak: don't fall off edges",
        "Left button", "Dig, hit, shoot", "Right button", "Build, use, aim", "1 to 9, wheel", "Choose what to hold", "E", "Open the bag, make things", "R", "Reload", "Q", "Throw one away", "Esc or P", "Pause", "F3", "Show where you are",
    };
    public static void Keys(Rect where) {
        Panel(where);
        Label(new Rect(where.x, where.y + 12, where.width, 12), "Keys", Yellow, TextAnchor.UpperCenter);
        for (int i = 0; i < keys.Length; i += 2) {
            float y = where.y + 28 + i * 6;
            Label(new Rect(where.x + 14, y, 80, 12), keys[i], Yellow);
            Label(new Rect(where.x + 96, y, where.width - 104, 12), keys[i + 1], White);
        }
    }
}
