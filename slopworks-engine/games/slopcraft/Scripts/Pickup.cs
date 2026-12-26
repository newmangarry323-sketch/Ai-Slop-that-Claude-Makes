using UnityEngine;

// A thing that lies on the ground. It flies to the player who comes close, and goes into the bag.
public class Pickup : MonoBehaviour {
    public float reach = 2.5f;
    [Tooltip("Seconds until it is gone.")] public float lifetime = 300;
    public Transform model;

    Item item;
    int count, used, loaded;
    float age, wait;
    Rigidbody body;

    public static Pickup Create(Item item, int count, Vector3 where, int used = 0, int loaded = 0) {
        Pickup p = Effects.Create("Pickup", where).GetComponent<Pickup>();
        p.item = item; p.count = count; p.used = used; p.loaded = loaded; p.wait = 0.25f;
        ItemModels.Show(p.model.gameObject, item);
        p.model.localScale = Vector3.one * (ItemModels.IsCube(item) ? 0.28f : 0.5f);
        p.body = p.GetComponent<Rigidbody>();
        p.body.velocity = new Vector3(Random.Range(-1f, 1f), Random.Range(1.5f, 2.5f), Random.Range(-1f, 1f));
        return p;
    }

    /// Throws it away from the player, and leaves some time to walk away from it.
    public void Throw(Vector3 speed) { body.velocity = speed; wait = 1.5f; }

    void Update() {
        age += Time.deltaTime;
        if (age > lifetime || transform.position.y < -20) { Destroy(gameObject); return; }
        model.localRotation = Quaternion.Euler(0, age * 70, 0);
        model.localPosition = Vector3.up * (0.12f + Mathf.Sin(age * 2.5f) * 0.05f);

        GameManager game = GameManager.Instance;
        if (age < wait || game.view == View.Dead) return;
        Vector3 way = game.player.transform.position + Vector3.up * 0.8f - transform.position;
        if (way.magnitude > reach || !game.bag.HasRoom(item)) return;
        body.velocity = way.normalized * 9;
        if (way.magnitude > 0.9f) return;

        int left = game.bag.Add(item, count, used, loaded);
        if (left == count) return;
        Sfx.Play("Pick up", 0.6f);
        Hud.PickedUp(item, count - left);
        count = left;
        if (count == 0) Destroy(gameObject);
    }
}
