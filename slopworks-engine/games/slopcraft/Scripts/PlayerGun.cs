using UnityEngine;

// Aiming, shooting and reloading, for whatever gun is in the hand. What makes guns different is in Items.cs.
public class PlayerGun : MonoBehaviour {
    public float range = 150;
    [Tooltip("The layers that bullets can hit.")] public LayerMask targets;

    PlayerHands hands;
    PlayerController player;
    GameManager game;
    float nextShot, reload;     // reload: seconds that are left, 0 when not reloading
    Stack reloading;

    void Start() { game = GameManager.Instance; hands = game.hands; player = game.player; }

    void Update() {
        Gun gun = game.view == View.Play && hands.Held != null ? hands.Held.gun : null;
        if (gun == null || reloading != null && reloading != hands.Slot) { reloading = null; reload = 0; }
        hands.Aiming = gun != null && reload <= 0 && Input.GetMouseButton(1);
        hands.Reloading = reload > 0 ? 1 - reload / gun.reload : 0;
        player.zoom = Mathf.Lerp(player.zoom, hands.Aiming ? gun.zoom : 1, Mathf.Min(1, Time.deltaTime * 14));
        if (gun == null) return;

        Stack slot = hands.Slot;
        if (reload > 0) { reload -= Time.deltaTime; if (reload <= 0) Load(slot, gun); return; }
        if (Input.GetKeyDown(KeyCode.R)) { StartReload(slot, gun); return; }

        bool pressed = Input.GetMouseButtonDown(0);
        if (slot.loaded == 0) {
            // An empty gun is loaded by itself, if there is something to load.
            if (StartReload(slot, gun) || !pressed) return;
            Sfx.Play("Empty");
            Hud.Say("No " + gun.ammo.ToLower() + " left. Press E to make some.", 2.5f);
            return;
        }
        if ((gun.automatic ? Input.GetMouseButton(0) : pressed) && Time.time >= nextShot) Shoot(slot, gun);
    }

    // --- reloading -----------------------------------------------------------------------------------------

    int Ammo(Gun gun) => GameManager.mode == GameMode.Creative ? 1000 : game.bag.Count(Items.Find(gun.ammo));

    bool StartReload(Stack slot, Gun gun) {
        if (slot.loaded >= gun.clip || Ammo(gun) == 0) return false;
        reload = gun.reload;
        reloading = slot;
        Sfx.Play("Reload");
        return true;
    }

    void Load(Stack slot, Gun gun) {
        reload = 0; reloading = null;
        int count = Mathf.Min(gun.clip - slot.loaded, Ammo(gun));
        if (GameManager.mode != GameMode.Creative) game.bag.Take(Items.Find(gun.ammo), count);
        slot.loaded += count;
    }

    // --- shooting ---------------------------------------------------------------------------------------------

    void Shoot(Stack slot, Gun gun) {
        nextShot = Time.time + 1 / gun.shotsPerSecond;
        slot.loaded--;
        Sfx.Play(gun.sound);
        CameraShake.Kick(gun.kick);
        hands.model.Fire();

        Transform eye = Camera.main.transform;
        float spread = gun.spread * (hands.Aiming ? 0.4f : 1);
        for (int i = 0; i < gun.bullets; i++) {
            Vector2 off = Random.insideUnitCircle * spread;
            Vector3 way = eye.rotation * Quaternion.Euler(off.x, off.y, 0) * Vector3.forward, end = eye.position + way * range;
            if (Physics.Raycast(eye.position, way, out RaycastHit hit, range, targets)) { end = hit.point; Hit(hit, way); }
            Effects.Trail(hands.model.muzzle.position, end, gun.beam);
        }
    }

    void Hit(RaycastHit hit, Vector3 way) {
        int damage = hands.Held.damage;
        Creature c = hit.collider.GetComponentInParent<Creature>();
        if (c != null) {
            bool head = hit.point.y > c.HeadHeight;
            c.Hurt(head ? damage * 2 : damage, new Vector3(way.x, 0.1f, way.z) * Mathf.Min(6, damage * 0.5f));
            Hud.HitMark();
            Effects.Create("Splat", hit.point);
            return;
        }
        BlockType b = game.world.blocks.Get(game.world.GetBlock(hit.block));
        if (b.name == "Blast charge") BlastCharge.Light(hit.block, 0.2f);
        else if (b.name == "Glass") Breaking.Break(hit.block, false);
        else { Effects.Dust(b, hit.point, 4); Sfx.PlayAt("Impact", hit.point, 0.4f); }
    }
}
