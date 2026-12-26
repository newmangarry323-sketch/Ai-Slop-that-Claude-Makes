using UnityEngine;

// What the player chose under Options. Kept when the game is closed.
public static class Settings {
    static int usualView = 8;           // in columns of 16 m, as long as the player hasn't chosen

    public static float Mouse { get => PlayerPrefs.GetFloat("Mouse", 1); set => PlayerPrefs.SetFloat("Mouse", value); }
    public static float Volume { get => PlayerPrefs.GetFloat("Volume", 0.8f); set { PlayerPrefs.SetFloat("Volume", value); AudioListener.volume = value; } }
    public static int View { get => PlayerPrefs.GetInt("View", usualView); set { if (value != View) PlayerPrefs.SetInt("View", value); } }
    public static float FieldOfView { get => PlayerPrefs.GetFloat("Field of view", 72); set => PlayerPrefs.SetFloat("Field of view", value); }
    public static int Quality { get => PlayerPrefs.GetInt("Quality", 2); set { PlayerPrefs.SetInt("Quality", value); QualitySettings.SetQualityLevel(value); } }

    /// Called when a scene starts.
    public static void Apply() {
        AudioListener.volume = Volume;
        // Without a choice of the player, the engine's own quality stays.
        if (PlayerPrefs.HasKey("Quality")) QualitySettings.SetQualityLevel(Quality);
    }

    /// For slow computers: a simpler picture, or a shorter view if it can't be simpler. What the player chose stays.
    public static void Simplify() {
        int quality = QualitySettings.GetQualityLevel();
        if (quality > 0 && !PlayerPrefs.HasKey("Quality")) QualitySettings.SetQualityLevel(quality - 1);
        else usualView = Mathf.Max(4, usualView - 2);
    }
}
