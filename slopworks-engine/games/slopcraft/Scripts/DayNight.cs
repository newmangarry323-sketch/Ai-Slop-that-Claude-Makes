using UnityEngine;

// Lets time pass, moves the sun and the moon, and colours the light. It sits on the sun.
public class DayNight : MonoBehaviour {
    [Tooltip("Seconds from one midnight to the next.")]
    public float dayLength = 600;
    [Range(0, 1), Tooltip("0 is midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset.")]
    public float time = 0.3f;
    public int day = 1;
    public Light moon;

    Light sun;
    Color tint = Color.white;
    float haze, inCave;

    public bool IsNight => time > 0.77f || time < 0.22f;
    /// 1 by day, 0 at night, and in between at dawn and dusk.
    public float Daylight => Mathf.Clamp01((Mathf.Sin((time - 0.25f) * 2 * Mathf.PI) + 0.1f) / 0.3f);
    public string Clock { get { int minutes = (int)(time * 24 * 60); return (minutes / 60).ToString("00") + ":" + (minutes % 60).ToString("00"); } }

    void Awake() { sun = GetComponent<Light>(); }
    void Start() { RenderSettings.sun = sun; }

    void Update() {
        time += Time.deltaTime / dayLength;
        if (time >= 1) { time -= 1; day++; }

        float light = Daylight;
        transform.rotation = Quaternion.Euler((time - 0.25f) * 360, -30, 0);
        moon.transform.rotation = Quaternion.Euler((time - 0.75f) * 360, -30, 0);
        sun.intensity = 1.35f * light;
        sun.color = Color.Lerp(new Color(1, 0.62f, 0.36f), new Color(1, 0.97f, 0.9f), light * light);     // low sun is orange
        moon.intensity = 0.28f * (1 - light);

        // Each zone has its own air. It changes slowly, so that nobody sees where the border is.
        if (Camera.main == null) return;
        Vector3 eye = Camera.main.transform.position;
        Zone zone = Zones.At(eye.x, eye.z);
        float step = Time.deltaTime * 0.4f;
        tint = Color.Lerp(tint, zone.sky, step); haze = Mathf.Lerp(haze, zone.haze, step);
        RenderSettings.skyTop = new Color(0.22f, 0.42f, 0.78f) * tint;
        RenderSettings.skyHorizon = new Color(0.66f, 0.79f, 0.92f) * tint;
        // Haze has the colour of the sky. That would look wrong in a cave.
        float open = GameManager.Instance.world.GetSkyLight(Vector3Int.FloorToInt(eye)) / 15f;
        inCave = Mathf.MoveTowards(inCave, Mathf.Clamp01(1 - open * 2), Time.deltaTime * 1.5f);
        RenderSettings.fogDensity = (0.0015f + haze * 0.009f) * (1 - inCave);
        RenderSettings.ambientIntensity = Mathf.Lerp(2.2f, 1.05f, light);
    }
}
