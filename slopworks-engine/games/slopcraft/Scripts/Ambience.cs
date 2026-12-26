using UnityEngine;

// Wind above the ground, crickets at night, and a deep hum in caves.
public class Ambience : MonoBehaviour {
    public AudioSource wind;
    public AudioSource night;
    public AudioSource cave;

    void Update() {
        GameManager game = GameManager.Instance;
        if (game.view == View.Loading) return;
        Vector3 eye = Camera.main.transform.position;
        float open = game.world.GetSkyLight(Vector3Int.FloorToInt(eye)) / 15f;
        float step = Time.deltaTime * 0.5f, dark = 1 - game.sky.Daylight;
        bool meadow = Zones.At(eye.x, eye.z).danger < 1;
        wind.volume = Mathf.MoveTowards(wind.volume, open * (0.1f + Mathf.Clamp01((eye.y - 55) / 40) * 0.4f), step);
        night.volume = Mathf.MoveTowards(night.volume, meadow ? open * dark * 0.16f : 0, step);
        cave.volume = Mathf.MoveTowards(cave.volume, (1 - open) * (eye.y < 60 ? 0.35f : 0), step);
    }
}
