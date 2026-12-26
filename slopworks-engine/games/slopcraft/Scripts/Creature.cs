using System.Collections.Generic;
using UnityEngine;

// What zombies and dragons have in common: health, getting hurt, a voice, and leaving something behind.
[RequireComponent(typeof(AudioSource))]
public abstract class Creature : MonoBehaviour {
    /// Everyone who is alive.
    public static readonly List<Creature> All = new List<Creature>();

    [Header("Creature")]
    public string title = "Zombie";
    public int health = 20;
    public string loot = "Zombie";
    public string hurtSound = "Zombie hurt";

    [HideInInspector] public int fullHealth;
    protected bool dead;
    Material look;
    AudioSource mouth;
    float redUntil = -1;

    /// The place to aim at.
    public virtual Vector3 Middle => transform.position + Vector3.up;
    /// Hits above this height hurt more.
    public virtual float HeadHeight => 100000;

    protected virtual void Awake() {
        mouth = GetComponent<AudioSource>();
        // All parts share one material, so that the whole creature can turn red at once.
        Renderer[] parts = GetComponentsInChildren<Renderer>();
        look = new Material(parts[0].sharedMaterial);
        foreach (Renderer part in parts) part.sharedMaterial = look;
    }
    protected virtual void Start() { fullHealth = health; }
    void OnEnable() { All.Add(this); }
    void OnDisable() { All.Remove(this); }

    protected virtual void Update() {
        if (redUntil > 0 && Time.time > redUntil) { look.color = Color.white; redUntil = -1; }
    }

    /// push: how hard it is thrown back, in metres per second.
    public void Hurt(int damage, Vector3 push) {
        if (dead) return;
        health -= damage;
        look.color = new Color(1, 0.35f, 0.3f);
        redUntil = Time.time + 0.14f;
        Pushed(push);
        if (health > 0) { Shout(hurtSound, 0.8f); return; }
        dead = true;
        All.Remove(this);
        Goals.Killed(this);
        Die();
    }

    /// Its AudioSource says how high its voice is, and how far away it can be heard.
    protected void Shout(string sound, float volume = 1) { Sfx.PlayFrom(mouth, sound, volume); }

    /// Leaves its things on the ground.
    protected void DropLoot() { foreach (Drop d in Loot.Roll(loot)) Pickup.Create(d.item, d.count, Middle); }

    protected virtual void Pushed(Vector3 push) { }
    protected abstract void Die();
}
