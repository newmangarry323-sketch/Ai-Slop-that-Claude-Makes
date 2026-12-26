using UnityEngine;

// A blast charge whose fuse is burning. It takes the place of the block, blinks, and explodes.
public class BlastCharge : MonoBehaviour {
    public float radius = 3.6f;
    public int damage = 26;
    [HideInInspector] public float fuse = 4;

    Material look;

    /// Lights the charge at this place in the world.
    public static void Light(Vector3Int at, float fuse) {
        if (!GameManager.Instance.world.SetBlock(at, 0)) return;
        Effects.Create("Lit charge", Breaking.Middle(at)).GetComponent<BlastCharge>().fuse = fuse;
        Sfx.PlayAt("Fuse", Breaking.Middle(at));
    }

    void Start() {
        ItemModels.Show(gameObject, Items.Find("Blast charge"));
        look = GetComponent<Renderer>().material;
        look.emission = Color.white;
        GetComponent<Rigidbody>().velocity = Vector3.up * 2;
    }

    void Update() {
        fuse -= Time.deltaTime;
        look.emissionIntensity = fuse % 0.4f > 0.2f ? 0.8f : 0;
        if (fuse > 0) return;
        Destroy(gameObject);
        Explosion.At(transform.position, radius, damage);
    }
}
