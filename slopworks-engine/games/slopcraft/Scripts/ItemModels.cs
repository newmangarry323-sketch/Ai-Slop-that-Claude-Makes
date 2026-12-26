using System.Collections.Generic;
using UnityEngine;

// Turns pictures into things: icons for the screen, and small models for the hand and for the ground.
// Blocks become cubes. Everything else is cut out of its flat picture and gets a thickness.
public static class ItemModels {
    static readonly Dictionary<string, Texture2D> icons = new Dictionary<string, Texture2D>();
    static readonly Dictionary<string, Mesh> meshes = new Dictionary<string, Mesh>();
    static readonly Dictionary<string, Material> materials = new Dictionary<string, Material>();

    static BlockType BlockOf(Item item) => GameManager.Instance.world.blocks.Get(item.block);
    public static bool IsCube(Item item) => item.kind == ItemKind.Block && BlockOf(item).shape == BlockShape.Cube;

    /// The flat picture of a thing that isn't a cube.
    static Texture2D Picture(Item item) => item.kind == ItemKind.Block ? BlockOf(item).Picture(Vector3Int.forward) : Resources.Load<Texture2D>("Items/" + item.name);

    /// Puts the model of a thing onto an object that has a MeshFilter and a MeshRenderer.
    public static void Show(GameObject where, Item item) {
        where.GetComponent<MeshFilter>().sharedMesh = MeshOf(item);
        where.GetComponent<MeshRenderer>().sharedMaterial = MaterialOf(item);
    }

    // --- icons -------------------------------------------------------------------------------------

    public static Texture2D IconOf(Item item) {
        if (icons.TryGetValue(item.name, out Texture2D icon)) return icon;
        icon = IsCube(item) ? DrawCube(BlockOf(item)) : Picture(item);
        icons[item.name] = icon;
        return icon;
    }

    // A cube seen from above and from the front: a diamond on top, and two leaning sides.
    static Texture2D DrawCube(BlockType b) {
        const int Size = 32;
        Texture2D icon = new Texture2D(Size, Size);
        icon.filterMode = FilterMode.Point;
        Texture2D top = b.Picture(Vector3Int.up), side = b.Picture(Vector3Int.forward);
        for (int x = 0; x < Size; x++) for (int y = 0; y < Size; y++) {
            float px = x + 0.5f, py = y + 0.5f;
            Color c = Color.clear;
            float across = (px - 16) / 14, down = (31 - py) / 7;
            float a = (down + across) / 2, d = (down - across) / 2;
            if (a >= 0 && a < 1 && d >= 0 && d < 1) c = Sample(top, a, 1 - d, 1);
            else if (px >= 2 && px < 16) { float s = (px - 2) / 14, t = (24 - 7 * s - py) / 16; if (t >= 0 && t < 1) c = Sample(side, s, 1 - t, 0.78f); }
            else if (px >= 16 && px < 30) { float s = (px - 16) / 14, t = (17 + 7 * s - py) / 16; if (t >= 0 && t < 1) c = Sample(side, s, 1 - t, 0.58f); }
            icon.SetPixel(x, y, c);
        }
        icon.Apply();
        return icon;
    }

    static Color Sample(Texture2D picture, float u, float v, float light) {
        Color c = picture.GetPixel(Mathf.Clamp((int)(u * picture.width), 0, picture.width - 1), Mathf.Clamp((int)(v * picture.height), 0, picture.height - 1));
        return new Color(c.r * light, c.g * light, c.b * light, c.a);
    }

    // --- models ---------------------------------------------------------------------------------------

    static Material MaterialOf(Item item) {
        if (materials.TryGetValue(item.name, out Material m)) return m;
        m = new Material();
        m.smoothness = 0;
        m.mode = RenderMode.Cutout;
        if (IsCube(item)) {
            BlockType b = BlockOf(item);
            m.mainTexture = JoinSides(b);
            m.mode = b.render == BlockRender.Transparent ? RenderMode.Transparent : b.render == BlockRender.Cutout ? RenderMode.Cutout : RenderMode.Opaque;
            if (b.light > 0) { m.emissionMap = m.mainTexture; m.emission = Color.white; m.emissionIntensity = b.light / 15f; }
        } else m.mainTexture = Picture(item);
        materials[item.name] = m;
        return m;
    }

    /// The pictures of the side, the top and the bottom next to each other in one picture.
    static Texture2D JoinSides(BlockType b) {
        Texture2D side = b.Picture(Vector3Int.forward), top = b.Picture(Vector3Int.up), bottom = b.Picture(Vector3Int.down);
        int n = side.width;
        Texture2D all = new Texture2D(n * 3, n);
        all.filterMode = FilterMode.Point;
        for (int x = 0; x < n; x++) for (int y = 0; y < n; y++) {
            all.SetPixel(x, y, side.GetPixel(x, y));
            all.SetPixel(n + x, y, top.GetPixel(x, y));
            all.SetPixel(2 * n + x, y, bottom.GetPixel(x, y));
        }
        all.Apply();
        return all;
    }

    static Mesh MeshOf(Item item) {
        string key = IsCube(item) ? "cube" : item.name;
        if (meshes.TryGetValue(key, out Mesh mesh)) return mesh;
        Builder build = new Builder();
        if (IsCube(item)) {
            Vector3 r = Vector3.right * 0.5f, u = Vector3.up * 0.5f, f = Vector3.forward * 0.5f;
            build.Face(-f, r, u, 0, 0, 1 / 3f, 1); build.Face(f, -r, u, 0, 0, 1 / 3f, 1); build.Face(-r, -f, u, 0, 0, 1 / 3f, 1); build.Face(r, f, u, 0, 0, 1 / 3f, 1);
            build.Face(u, r, f, 1 / 3f, 0, 1 / 3f, 1); build.Face(-u, r, -f, 2 / 3f, 0, 1 / 3f, 1);
        } else CutOut(build, Picture(item));
        mesh = build.Finish();
        meshes[key] = mesh;
        return mesh;
    }

    // The picture in front and behind, and a small face wherever the picture ends.
    static void CutOut(Builder build, Texture2D picture) {
        int w = picture.width, h = picture.height;
        float thick = 0.5f / 16;
        build.Face(Vector3.back * thick, Vector3.right * 0.5f, Vector3.up * 0.5f, 0, 0, 1, 1);
        build.Face(Vector3.forward * thick, Vector3.left * 0.5f, Vector3.up * 0.5f, 1, 0, -1, 1);
        Vector3 side = Vector3.right * (0.5f / w), up = Vector3.up * (0.5f / h), back = Vector3.forward * thick;
        for (int x = 0; x < w; x++) for (int y = 0; y < h; y++) {
            if (!Filled(picture, x, y)) continue;
            Vector3 middle = new Vector3((x + 0.5f) / w - 0.5f, (y + 0.5f) / h - 0.5f, 0);
            float u = (x + 0.25f) / w, v = (y + 0.25f) / h, du = 0.5f / w, dv = 0.5f / h;
            if (!Filled(picture, x - 1, y)) build.Face(middle - side, -back, up, u, v, du, dv);
            if (!Filled(picture, x + 1, y)) build.Face(middle + side, back, up, u, v, du, dv);
            if (!Filled(picture, x, y + 1)) build.Face(middle + up, side, back, u, v, du, dv);
            if (!Filled(picture, x, y - 1)) build.Face(middle - up, side, -back, u, v, du, dv);
        }
    }
    /// How far the highest point of a flat model is above its middle. The whole picture is 1 high.
    public static float TopOf(Item item) {
        Texture2D p = Picture(item);
        for (int y = p.height - 1; y > 0; y--) for (int x = 0; x < p.width; x++) if (Filled(p, x, y)) return (y + 1f) / p.height - 0.5f;
        return 0;
    }
    static bool Filled(Texture2D p, int x, int y) => x >= 0 && y >= 0 && x < p.width && y < p.height && p.GetPixel(x, y).a > 0.5f;

    // Collects flat faces with four corners.
    class Builder {
        readonly List<Vector3> corners = new List<Vector3>();
        readonly List<Vector2> places = new List<Vector2>();
        readonly List<int> triangles = new List<int>();

        /// middle: of the face; right and up: from there to its edges; u, v, du, dv: the part of the picture that it shows.
        public void Face(Vector3 middle, Vector3 right, Vector3 up, float u, float v, float du, float dv) {
            int n = corners.Count;
            corners.Add(middle - right - up); corners.Add(middle - right + up); corners.Add(middle + right + up); corners.Add(middle + right - up);
            places.Add(new Vector2(u, v)); places.Add(new Vector2(u, v + dv)); places.Add(new Vector2(u + du, v + dv)); places.Add(new Vector2(u + du, v));
            foreach (int i in new int[] { 0, 1, 2, 0, 2, 3 }) triangles.Add(n + i);
        }

        public Mesh Finish() {
            Mesh mesh = new Mesh();
            mesh.SetVertices(corners);
            mesh.SetUVs(0, places);
            mesh.SetTriangles(triangles, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }
    }
}
