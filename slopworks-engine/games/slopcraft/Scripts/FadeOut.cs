using UnityEngine;

// Lets something shrink or go dark, and then removes it.
public class FadeOut : MonoBehaviour {
    public float seconds = 0.1f;
    public bool shrink = true;

    float age;
    Vector3 size;
    Light glow;
    float brightness;

    void Start() {
        size = transform.localScale;
        glow = GetComponent<Light>();
        if (glow != null) brightness = glow.intensity;
    }

    void Update() {
        age += Time.deltaTime;
        float left = 1 - age / seconds;
        if (left <= 0) { Destroy(gameObject); return; }
        if (shrink) transform.localScale = new Vector3(size.x * left, size.y * left, size.z);
        if (glow != null) glow.intensity = brightness * left;
    }
}
