using UnityEngine;

// Flies straight ahead and explodes at the first thing that it meets.
public class Fireball : MonoBehaviour {
    public float speed = 19;
    public float radius = 1.9f;
    public float lifetime = 6;
    [HideInInspector] public int damage = 9;

    void Update() {
        lifetime -= Time.deltaTime;
        if (lifetime < 0) { Destroy(gameObject); return; }
        float step = speed * Time.deltaTime;
        Vector3 player = GameManager.Instance.player.transform.position + Vector3.up;
        bool wall = GameManager.Instance.world.Raycast(transform.position, transform.forward, out VoxelHit hit, step + 0.2f, true);
        if (wall || Vector3.Distance(transform.position, player) < 1.3f) {
            Destroy(gameObject);
            Explosion.At(wall ? hit.point - transform.forward * 0.3f : transform.position, radius, damage);
            return;
        }
        transform.position += transform.forward * step;
    }
}
