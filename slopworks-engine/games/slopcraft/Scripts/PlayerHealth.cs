using UnityEngine;

// Twenty points, shown as ten hearts. They come back when nothing hurt the player for a while.
public class PlayerHealth : MonoBehaviour {
    public const int Full = 20;
    public const float Breath = 10;      // seconds under water

    public int health = Full;
    [Tooltip("Seconds without harm until health comes back.")] public float rest = 6;
    [Tooltip("Seconds for each point.")] public float pace = 1.2f;

    [HideInInspector] public float air = Breath;
    /// When it hurt last, and from where. The screen turns red then.
    [HideInInspector] public float hurtAt = -100;
    [HideInInspector] public Vector3 hurtFrom;

    float next, safeUntil;
    PlayerController player;
    VoxelWorld world;

    void Start() { player = GetComponent<PlayerController>(); world = GameManager.Instance.world; }

    public void Restore() { health = Full; air = Breath; safeUntil = Time.time + 2; hurtAt = -100; }
    public void Heal(int points) { health = Mathf.Min(Full, health + points); }

    public void Hurt(int damage, Vector3 from, string cause) {
        if (GameManager.mode == GameMode.Creative || health <= 0 || damage <= 0 || Time.time < safeUntil) return;
        health = Mathf.Max(0, health - damage);
        hurtAt = Time.time; hurtFrom = from; next = Time.time + rest;
        CameraShake.Shake(0.12f + damage * 0.03f);
        if (health == 0) GameManager.Instance.PlayerDied(cause); else Sfx.Play("Hurt");
    }

    float nextHarm;
    void Update() {
        View view = GameManager.Instance.view;
        if (view != View.Play && view != View.Bag) return;

        if (health < Full && Time.time > next) { health++; next = Time.time + pace; }

        air = player.HeadInWater ? air - Time.deltaTime : Mathf.Min(Breath, air + Time.deltaTime * 5);
        if (Time.time < nextHarm) return;
        nextHarm = Time.time + 0.5f;
        if (air <= 0) Hurt(1, Vector3.zero, "You ran out of air.");
        if (Touches("Lava", 0.05f)) Hurt(4, Vector3.zero, "Lava is hot.");
        if (Touches("Cactus", 0.36f)) Hurt(1, Vector3.zero, "That was a cactus.");
    }

    /// Whether this block is at the body or right next to it.
    bool Touches(string block, float around) {
        int wanted = world.blocks.Find(block);
        for (float y = 0.05f; y < 1.8f; y += 0.8f) for (int i = -1; i <= 1; i++) for (int k = -1; k <= 1; k++)
            if (world.GetBlock(Vector3Int.FloorToInt(transform.position + new Vector3(i * around, y, k * around))) == wanted) return true;
        return false;
    }
}
