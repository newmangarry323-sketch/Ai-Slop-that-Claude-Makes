using UnityEngine;

// What the player does with the mouse: digging, building, hitting, throwing and healing. Guns are in PlayerGun.
public class PlayerHands : MonoBehaviour {
    [Tooltip("How far the arms reach, in metres.")] public float reach = 4.5f;
    [Tooltip("Seconds between two hits.")] public float hitPause = 0.4f;
    [Header("What it needs")]
    public Transform frame;                 // the lines around the block that is looked at
    public MeshRenderer cracks;
    public Texture2D[] crackPictures;
    public ViewModel model;
    [Tooltip("The layers on which somebody could stand.")] public LayerMask people;
    [Tooltip("The layer of the creatures.")] public LayerMask creatures;

    /// The slot of the bar that is in the hand, from 0 to 8.
    [HideInInspector] public int chosen;
    /// Set by PlayerGun: looking along the barrel; how far reloading is, from 0 to 1.
    [HideInInspector] public bool Aiming;
    [HideInInspector] public float Reloading;

    GameManager game;
    VoxelWorld world;
    Vector3Int digging;
    float dug, nextSound, nextDig, nextHit, nextUse, wheel;
    Item dugWith;

    public Stack Slot => game.bag.slots[chosen];
    public Item Held => Slot.item;
    static bool Creative => GameManager.mode == GameMode.Creative;

    void Awake() { game = GameManager.Instance ?? FindObjectOfType<GameManager>(); }
    void Start() { world = game.world; }

    public void Choose(int slot) { chosen = slot; dug = 0; }

    void Update() {
        bool playing = game.view == View.Play;
        if (playing) ChooseSlot();
        Transform eye = Camera.main.transform;
        VoxelHit hit = default;
        bool sees = playing && world.Raycast(eye.position, eye.forward, out hit, reach);
        bool gun = Held != null && Held.kind == ItemKind.Gun;
        frame.gameObject.SetActive(sees && !gun);
        if (sees) frame.position = Breaking.Middle(hit.position);

        bool digs = false;
        if (playing && !gun) {
            if (Input.GetMouseButton(0)) digs = UseLeft(eye, sees, hit);
            if (Input.GetMouseButtonDown(1) || Input.GetMouseButton(1) && Time.time > nextUse) UseRight(eye, sees, hit);
            if (Input.GetKeyDown(KeyCode.Q)) ThrowAway(eye);
        }
        if (!digs) dug = 0;
        cracks.gameObject.SetActive(digs && dug > 0.02f);
        if (digs && dug > 0) cracks.material.mainTexture = crackPictures[Mathf.Min((int)(dug * crackPictures.Length), crackPictures.Length - 1)];
    }

    void ChooseSlot() {
        for (int i = 0; i < Inventory.Bar; i++) if (Input.GetKeyDown(KeyCode.Alpha1 + i)) Choose(i);
        // Some mice send many small steps instead of whole notches.
        wheel += Input.mouseScrollDelta.y;
        if (Mathf.Abs(wheel) < 1) return;
        Choose((chosen + (wheel > 0 ? Inventory.Bar - 1 : 1)) % Inventory.Bar);
        wheel = 0;
    }

    // --- the left button: hitting and digging --------------------------------------------------------------

    /// Says whether a block is being dug.
    bool UseLeft(Transform eye, bool sees, VoxelHit hit) {
        if (Held != null && Held.kind == ItemKind.Throwable) { if (Input.GetMouseButtonDown(0)) ThrowGrenade(eye); return false; }
        if (Physics.Raycast(eye.position, eye.forward, out RaycastHit body, 3.3f, creatures) && (!sees || body.distance < hit.distance)) { HitCreature(body, eye.forward); return false; }
        if (!sees) { if (Input.GetMouseButtonDown(0)) model.Swing(); return false; }
        // After a block there is a short pause, so that one doesn't dig two by mistake. A new click doesn't wait.
        if (Time.time < nextDig && !Input.GetMouseButtonDown(0)) return true;

        BlockType b = world.blocks.Get(hit.block);
        // Another block or another tool means starting over. Whatever isn't a tool is as good as a bare hand.
        Item tool = Held != null && Held.kind == ItemKind.Tool ? Held : null;
        if (digging != hit.position || dugWith != tool) { digging = hit.position; dugWith = tool; dug = 0; }
        if (Time.time > nextSound) { nextSound = Time.time + 0.24f; model.Swing(); Sfx.PlayAt(Blocks.Sound(b), hit.point, 0.4f); Effects.Dust(b, hit.point, 2); }
        if (b.hardness >= Blocks.Forever) return false;
        float seconds = Creative ? 0 : Blocks.Seconds(b, Held);
        dug = seconds <= 0 ? 1 : dug + Time.deltaTime / seconds;
        if (dug < 1) return true;

        dug = 0;
        nextDig = Time.time + (Creative ? 0.22f : 0.12f);
        if (Breaking.Break(digging, !Creative && Blocks.Gives(b, Held)) && b.hardness > 0) Wear();
        return true;
    }

    void HitCreature(RaycastHit hit, Vector3 way) {
        if (Time.time < nextHit) return;
        nextHit = Time.time + hitPause;
        model.Swing();
        Creature c = hit.collider.GetComponentInParent<Creature>();
        if (c == null) return;
        int damage = Held != null ? Held.damage : 1;
        c.Hurt(hit.point.y > c.HeadHeight ? damage + damage / 2 : damage, new Vector3(way.x, 0.25f, way.z) * 6);
        Hud.HitMark();
        Sfx.PlayAt("Hit", hit.point);
        Wear();
    }

    /// Tools get worse with every use, until they break.
    void Wear() {
        if (Creative || Held == null || Held.kind != ItemKind.Tool) return;
        Slot.used++;
        if (Slot.used < Held.uses) return;
        Hud.Say("Your " + Held.name.ToLower() + " broke.", 3);
        Slot.Clear();
        Sfx.Play("Break tool");
    }

    // --- the right button: building and using ------------------------------------------------------------------

    void UseRight(Transform eye, bool sees, VoxelHit hit) {
        nextUse = Time.time + 0.22f;
        if (sees && world.blocks.Get(hit.block).name == "Blast charge") { BlastCharge.Light(hit.position, 3.5f); model.Swing(); return; }
        if (Held == null) return;
        if (Held.kind == ItemKind.Block && sees) Build(hit);
        else if (Held.kind == ItemKind.Medicine && game.health.health < PlayerHealth.Full) {
            game.health.Heal(6);
            UseUp();
            model.Swing();
            Sfx.Play("Heal");
            nextUse = Time.time + 0.8f;
        } else if (Held.kind == ItemKind.Throwable && Input.GetMouseButtonDown(1)) ThrowGrenade(eye);
    }

    void Build(VoxelHit hit) {
        BlockType b = world.blocks.Get(Held.block);
        // Grass and flowers make room. Everything else gets a neighbour.
        Vector3Int at = world.blocks.Get(hit.block).shape == BlockShape.Plant ? hit.position : hit.adjacent;
        BlockType old = world.blocks.Get(world.GetBlock(at));
        if (world.GetBlock(at) != 0 && !old.liquid && old.shape != BlockShape.Plant) return;
        if (b.shape != BlockShape.Cube && !world.blocks.Get(world.GetBlock(at + Vector3Int.down)).solid) { Hud.Say("It needs something to stand on.", 2); return; }
        if (b.solid && Physics.CheckBox(Breaking.Middle(at), Vector3.one * 0.49f, Quaternion.identity, people)) return;
        if (!world.SetBlock(at, Held.block)) return;
        Sfx.PlayAt(Blocks.Sound(b), Breaking.Middle(at), 0.8f);
        model.Swing();
        UseUp();
    }

    void UseUp() { if (!Creative) game.bag.Remove(chosen, 1); }

    void ThrowGrenade(Transform eye) {
        Grenade.Throw(eye.position + eye.forward * 0.4f, eye.forward * 15 + Vector3.up * 3);
        UseUp();
        model.Swing();
    }

    void ThrowAway(Transform eye) {
        if (Held == null) return;
        Pickup.Create(Held, 1, eye.position + eye.forward * 0.5f, Slot.used, Slot.loaded).Throw(eye.forward * 6 + Vector3.up * 2);
        game.bag.Remove(chosen, 1);
        model.Swing();
    }
}
