using System.Collections.Generic;
using UnityEngine;

// Plays the sounds of Resources/Sounds by their names.
public static class Sfx {
    static readonly Dictionary<string, AudioClip> clips = new Dictionary<string, AudioClip>();
    static AudioSource speaker;

    static AudioClip Find(string name) {
        if (clips.TryGetValue(name, out AudioClip clip)) return clip;
        clip = Resources.Load<AudioClip>("Sounds/" + name);
        if (clip == null) Debug.LogWarning("There is no sound called '" + name + "' in Resources/Sounds.");
        clips[name] = clip;
        return clip;
    }

    /// For sounds that belong to the player or to the menus: just as loud from everywhere.
    public static void Play(string name, float volume = 1) {
        AudioClip clip = Find(name);
        if (clip == null) return;
        if (speaker == null) speaker = new GameObject("Speaker").AddComponent<AudioSource>();
        speaker.PlayOneShot(clip, volume);
    }

    /// For sounds that come from a place in the world.
    public static void PlayAt(string name, Vector3 where, float volume = 1) {
        AudioClip clip = Find(name);
        if (clip != null) AudioSource.PlayClipAtPoint(clip, where, volume);
    }

    /// For sounds of somebody with a voice of their own: high or low, as it is set in their AudioSource.
    public static void PlayFrom(AudioSource mouth, string name, float volume = 1) {
        AudioClip clip = Find(name);
        if (clip != null) mouth.PlayOneShot(clip, volume);
    }
}
