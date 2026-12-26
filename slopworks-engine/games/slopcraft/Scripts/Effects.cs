using System.Collections.Generic;
using UnityEngine;

// Dust, smoke, flames and the trails of bullets. Their prefabs are in Resources/Effects.
public static class Effects {
    static readonly Dictionary<string, GameObject> prefabs = new Dictionary<string, GameObject>();
    static readonly Dictionary<string, Material> dust = new Dictionary<string, Material>();

    static GameObject Find(string name) {
        if (!prefabs.TryGetValue(name, out GameObject p) || p == null) prefabs[name] = p = Resources.Load<GameObject>("Effects/" + name);
        return p;
    }

    /// Puts an effect into the world. The prefabs remove themselves when they are over.
    public static GameObject Create(string name, Vector3 where) => Create(name, where, Quaternion.identity);
    public static GameObject Create(string name, Vector3 where, Quaternion rotation) => Object.Instantiate(Find(name), where, rotation);

    /// Crumbs in the colours of a block.
    public static void Dust(BlockType b, Vector3 where, int count) {
        ParticleSystem p = Create("Dust", where).GetComponent<ParticleSystem>();
        p.sharedMaterial = DustOf(b);
        p.Emit(count);
    }

    static Material DustOf(BlockType b) {
        if (dust.TryGetValue(b.name, out Material m)) return m;
        m = new Material();
        m.mode = RenderMode.Cutout;
        m.smoothness = 0;
        m.mainTexture = b.Picture(Vector3Int.forward);
        dust[b.name] = m;
        return m;
    }

    /// The bright line that a bullet leaves behind.
    public static void Trail(Vector3 from, Vector3 to, bool beam) {
        float length = Vector3.Distance(from, to);
        if (length < 1) return;
        GameObject line = Create(beam ? "Beam" : "Trail", (from + to) / 2, Quaternion.LookRotation(to - from));
        Vector3 size = line.transform.localScale;
        line.transform.localScale = new Vector3(size.x, size.y, length);
    }
}
