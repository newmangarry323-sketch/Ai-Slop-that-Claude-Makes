using UnityEngine;

// Looks on the title screen how fast this computer draws. Where the picture stutters, it becomes simpler, one step after the other.
public class SpeedCheck : MonoBehaviour {
    public VoxelWorld world;
    public float wanted = 26;           // pictures per second

    float time;
    int pictures;
    int slow;

    void Update() {
        // In the first moments everything is slower, and a window that nobody looks at is hardly drawn at all.
        if (Time.timeSinceLevelLoad < 1 || !Application.isFocused) return;
        time += Time.unscaledDeltaTime;
        pictures++;
        if (Time.unscaledDeltaTime > 1 / wanted) slow++;
        if (time < 1.5f || pictures < 4) return;
        // One long picture says nothing. It has to be more than half of them.
        if (slow * 2 > pictures) {
            Settings.Simplify();
            world.viewDistance = Mathf.Min(world.viewDistance, Settings.View);
        }
        time = 0;
        pictures = 0;
        slow = 0;
    }
}
