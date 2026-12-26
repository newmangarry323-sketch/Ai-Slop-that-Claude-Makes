using UnityEngine;

// Flies, bounces, and explodes a moment later.
public class Grenade : MonoBehaviour {
    public float fuse = 2.2f;
    public float radius = 2.6f;
    public int damage = 18;

    public static void Throw(Vector3 from, Vector3 speed) {
        GameObject thrown = Effects.Create("Grenade", from);
        ItemModels.Show(thrown, Items.Find("Grenade"));
        Rigidbody body = thrown.GetComponent<Rigidbody>();
        body.velocity = speed;
        body.angularVelocity = Random.insideUnitSphere * 9;
        Sfx.PlayAt("Swing", from);
    }

    void OnCollisionEnter(Collision c) { if (c.relativeVelocity.magnitude > 2) Sfx.PlayAt("Clink", transform.position, 0.5f); }

    void Update() {
        fuse -= Time.deltaTime;
        if (fuse > 0) return;
        Destroy(gameObject);
        Explosion.At(transform.position, radius, damage);
    }
}
