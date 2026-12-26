using UnityEngine;

// What the player chose under Options. Kept when the game is closed.
public static class Settings {
    public static float Mouse { get => PlayerPrefs.GetFloat("Mouse", 1); set => PlayerPrefs.SetFloat("Mouse", value); }
    public static float Volume { get => PlayerPrefs.GetFloat("Volume", 0.8f); set { PlayerPrefs.SetFloat("Volume", value); AudioListener.volume = value; } }
    public static int View { get => PlayerPrefs.GetInt("View", 8); set => PlayerPrefs.SetInt("View", value); }
    public static float FieldOfView { get => PlayerPrefs.GetFloat("Field of view", 72); set => PlayerPrefs.SetFloat("Field of view", value); }
    public static int Quality { get => PlayerPrefs.GetInt("Quality", 2); set { PlayerPrefs.SetInt("Quality", value); QualitySettings.SetQualityLevel(value); } }

    /// Called when a scene starts.
    public static void Apply() {
        AudioListener.volume = Volume;
        // Without a choice of the player, the engine's own quality stays.
        if (PlayerPrefs.HasKey("Quality")) QualitySettings.SetQualityLevel(Quality);
    }
}
