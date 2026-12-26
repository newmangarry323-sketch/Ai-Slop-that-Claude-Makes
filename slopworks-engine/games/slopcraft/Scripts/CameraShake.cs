using UnityEngine;

// Shakes the view when something bangs, and jerks it up when a gun is fired. It sits on the camera.
public class CameraShake : MonoBehaviour {
    static CameraShake instance;
    float strength;
    float kick;

    void Awake() { instance = this; }

    public static void Shake(float amount) { if (instance != null) instance.strength = Mathf.Clamp(Mathf.Max(instance.strength, amount), 0, 1); }
    public static void Kick(float degrees) { if (instance != null) instance.kick = Mathf.Min(instance.kick + degrees, 12); }

    void LateUpdate() {
        strength = Mathf.MoveTowards(strength, 0, Time.deltaTime * 1.6f);
        kick = Mathf.Lerp(kick, 0, Mathf.Min(1, Time.deltaTime * 11));
        // Three waves that never fit together look like shaking.
        float t = Time.time * 43, size = strength * strength * 9;
        transform.localRotation = Quaternion.Euler(-kick + Mathf.Sin(t) * size, Mathf.Sin(t * 1.31f + 1) * size, Mathf.Sin(t * 0.77f + 2) * size * 0.7f);
    }
}
