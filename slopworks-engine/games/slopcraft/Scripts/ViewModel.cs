using UnityEngine;

// The thing in the player's hand, as the player sees it. A camera of its own draws it, so that it never sticks in walls.
public class ViewModel : MonoBehaviour {
    public MeshRenderer model;          // shows the thing
    public GameObject arm;              // shows an empty hand
    public GameObject flash;            // the fire at the barrel of a gun
    public Transform muzzle;
    [Header("Where things are held")]
    public Vector3 blockPlace = new Vector3(0.52f, -0.42f, 0.95f);
    public Vector3 toolPlace = new Vector3(0.5f, -0.32f, 0.85f);
    public Vector3 gunPlace = new Vector3(0.34f, -0.27f, 0.72f);

    PlayerHands hands;
    PlayerController player;
    Item shown;
    bool first = true;
    float swing, kick, raise, flashUntil, aim, sights;
    Vector3 lastLook, lag;

    void Start() { hands = GameManager.Instance.hands; player = GameManager.Instance.player; }

    public void Swing() { swing = 1; }
    public void Fire() {
        kick = Mathf.Min(kick + 0.8f, 1.3f);
        flashUntil = Time.time + 0.05f;
        flash.transform.localRotation = Quaternion.Euler(0, 0, Random.value * 360);
    }

    void LateUpdate() {
        Item item = hands.Held;
        if (item != shown || first) { shown = item; first = false; raise = 1; Take(item); }
        float dt = Time.deltaTime;
        swing = Mathf.MoveTowards(swing, 0, dt * 4.5f);
        kick = Mathf.Lerp(kick, 0, Mathf.Min(1, dt * 12));
        raise = Mathf.MoveTowards(raise, 0, dt * 5);
        aim = Mathf.MoveTowards(aim, hands.Aiming ? 1 : 0, dt * 7);
        flash.SetActive(Time.time < flashUntil);

        Vector3 place; Vector3 turn;
        bool gun = item != null && item.kind == ItemKind.Gun;
        if (gun) {
            // Aiming: the upper edge of the gun comes right below the middle of the screen. Through a scope one doesn't see the gun at all.
            place = Vector3.Lerp(gunPlace, new Vector3(0, -sights - 0.015f, 0.55f), aim); turn = Vector3.zero;
            model.gameObject.SetActive(!(aim > 0.8f && item.gun.zoom >= 3));
        }
        else if (item != null && item.kind == ItemKind.Tool) { place = toolPlace; turn = Vector3.zero; }
        else { place = blockPlace; turn = Vector3.zero; }

        // Digging and hitting: down and to the middle in an arc. Shooting: back and up.
        float arc = Mathf.Sin(swing * Mathf.PI);
        place += new Vector3(-0.22f * arc, -0.1f * arc + Mathf.Sin(swing * swing * Mathf.PI) * 0.12f, 0.18f * arc);
        turn += new Vector3(48 * arc, -18 * arc, 12 * arc);
        place += new Vector3(0, 0.03f * kick, -0.11f * kick);
        turn += new Vector3(-9 * kick, 0, 0);
        place += Vector3.down * raise * raise * 0.5f;
        if (hands.Reloading > 0) { float r = Mathf.Sin(hands.Reloading * Mathf.PI); place += Vector3.down * r * 0.18f; turn += new Vector3(24 * r, 0, 30 * r); }

        // Lags a little behind when the player turns, and rocks while walking.
        Vector3 look = new Vector3(Mathf.DeltaAngle(lastLook.x, player.pitch), Mathf.DeltaAngle(lastLook.y, player.yaw), 0);
        lastLook = new Vector3(player.pitch, player.yaw, 0);
        lag = Vector3.Lerp(lag, Vector3.ClampMagnitude(look / Mathf.Max(dt, 0.001f), 400) * 0.01f, Mathf.Min(1, dt * 9));
        turn += new Vector3(lag.x, lag.y, 0) * (1 - aim * 0.7f);
        Vector3 step = player.view.transform.localPosition;
        place += new Vector3(step.x * 0.5f, step.y * 0.6f, 0) * (1 - aim);

        transform.localPosition = place;
        transform.localRotation = Quaternion.Euler(turn);
    }

    /// Shows another thing, turned the way it is held.
    void Take(Item item) {
        arm.SetActive(item == null);
        model.gameObject.SetActive(item != null);
        if (item == null) return;
        ItemModels.Show(model.gameObject, item);
        Transform t = model.transform;
        t.localPosition = Vector3.zero;
        if (ItemModels.IsCube(item)) { t.localScale = Vector3.one * 0.36f; t.localRotation = Quaternion.Euler(-9, 62, 0); }
        else if (item.kind == ItemKind.Gun) {
            // The pictures show guns from the side, pointing to the right: turned like this, they point ahead.
            float size = item.name == "Pistol" ? 0.42f : 0.72f;
            t.localScale = new Vector3(size, size, size * 1.6f);
            t.localRotation = Quaternion.Euler(0, -90, 0);
            muzzle.localPosition = new Vector3(0, size * 0.17f, size * 0.5f);
            sights = ItemModels.TopOf(item) * size;
        } else if (item.kind == ItemKind.Tool) {
            // In the pictures, the handle is at the bottom left. Seen from behind, the head leans forward and to the middle.
            t.localScale = Vector3.one * 0.72f;
            t.localRotation = Quaternion.Euler(0, -128, 0);
        }
        else {
            t.localScale = Vector3.one * 0.42f;
            t.localRotation = Quaternion.Euler(0, -24, 0);
            // Torches and flowers are small, and stand at the bottom of their pictures.
            if (item.kind == ItemKind.Block) { t.localScale = Vector3.one * 0.6f; t.localPosition = Vector3.up * 0.16f; }
        }
    }
}
