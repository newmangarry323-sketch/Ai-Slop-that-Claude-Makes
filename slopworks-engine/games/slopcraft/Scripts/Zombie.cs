using UnityEngine;

// Walks to the player and hits. If there is no way in, it breaks whatever isn't made of stone.
// Runners and brutes are zombies with other numbers: look at their prefabs.
[RequireComponent(typeof(CharacterController))]
public class Zombie : Creature {
    [Header("Zombie")]
    public float speed = 2.3f;
    public int damage = 3;
    [Tooltip("Seconds between two hits.")] public float pause = 1.1f;
    [Tooltip("How far it sees the player.")] public float sight = 40;
    [Tooltip("Seconds until a plank breaks.")] public float bashing = 3.5f;
    [Tooltip("Whether stone can stop it.")] public bool breaksStone;
    public bool burnsByDay = true;
    public GameObject flames;

    CharacterController body;
    PathField paths;
    Transform torso, head, armRight, armLeft, legRight, legLeft;
    Vector3 velocity, pushed;
    float walked, nextHit, swing, nextSound, nextBurn, sidestep, sideSign = 1, fallen;
    Vector3Int bashed;
    float broken;

    public override Vector3 Middle => transform.position + Vector3.up * 1.1f * transform.localScale.y;
    public override float HeadHeight => transform.position.y + 1.36f * transform.localScale.y;

    protected override void Awake() {
        base.Awake();
        body = GetComponent<CharacterController>();
        torso = transform.Find("Body"); head = torso.Find("Head"); armRight = torso.Find("Arm right"); armLeft = torso.Find("Arm left");
        legRight = transform.Find("Leg right"); legLeft = transform.Find("Leg left");
        nextSound = Time.time + Random.Range(1f, 6f);
        walked = Random.value * 5;
    }
    protected override void Start() { base.Start(); paths = FindObjectOfType<PathField>(); }

    protected override void Update() {
        base.Update();
        if (dead) { FallOver(); return; }
        GameManager game = GameManager.Instance;
        Vector3 player = game.player.transform.position, way = player - transform.position;
        float distance = new Vector2(way.x, way.z).magnitude;
        if (distance > 70 || transform.position.y < -10) { Destroy(gameObject); return; }

        Vector3 wish = Vector3.zero;
        bool hunting = game.view != View.Dead && distance < sight;
        if (hunting) {
            bool close = distance < 1.5f && Mathf.Abs(way.y) < 1.7f && CanTouch(player);
            if (close) Hit(game); else wish = FindWay(player, way);
            // By day it waits in the dark, unless it stands in the sun already.
            if (burnsByDay && !InSun(game, transform.position) && InSun(game, transform.position + wish)) wish = Vector3.zero;
        }
        Walk(wish);
        Animate(hunting ? player + Vector3.up * 1.5f : head.position + transform.forward);
        Burn(game);

        if (Time.time > nextSound) {
            nextSound = Time.time + Random.Range(5f, 13f);
            if (distance < 30) Shout("Zombie", 0.7f);
        }
    }

    // --- hitting ----------------------------------------------------------------------------------------

    /// No wall between the zombie and the player.
    bool CanTouch(Vector3 player) {
        Vector3 from = transform.position + Vector3.up * 1.4f, to = player + Vector3.up * 1.3f - from;
        return !GameManager.Instance.world.Raycast(from, to.normalized, out VoxelHit wall, to.magnitude);
    }

    void Hit(GameManager game) {
        if (Time.time < nextHit) return;
        nextHit = Time.time + pause;
        swing = 1;
        game.health.Hurt(damage, transform.position, "A " + title.ToLower() + " got you.");
        game.player.Push((transform.forward + Vector3.up * 0.4f) * 5);
    }

    protected override void Pushed(Vector3 push) { pushed += push; }

    // --- walking ------------------------------------------------------------------------------------------

    /// Which way to go now. The field knows the way around walls; without one, it is straight ahead.
    Vector3 FindWay(Vector3 player, Vector3 way) {
        Vector3 to;
        if (paths.Next(transform.position, out to)) {
            Vector3 step = to - transform.position;
            if (step.y > 0.5f && body.isGrounded) Jump();
            step.y = 0;
            return step.normalized;
        }
        way.y = 0;
        way.Normalize();
        if ((body.collisionFlags & CollisionFlags.Sides) == 0) return way;

        // Something is in the way: over it, through it, or around it.
        VoxelWorld world = GameManager.Instance.world;
        Vector3Int feet = Vector3Int.FloorToInt(transform.position + way * 0.8f + Vector3.up * 0.1f);
        bool low = Solid(world, feet), high = Solid(world, feet + Vector3Int.up);
        if (low && !high && body.isGrounded && !Solid(world, feet + Vector3Int.up * 2)) { Jump(); return way; }
        Vector3Int target = high ? feet + Vector3Int.up : feet;
        if ((low || high) && CanBreak(world.blocks.Get(world.GetBlock(target)))) { Bash(target); return way; }
        // Around it: some time to one side, then to the other.
        sidestep -= Time.deltaTime;
        if (sidestep < 0) { sidestep = Random.Range(1f, 3f); sideSign = -sideSign; }
        return (way * 0.3f + new Vector3(way.z, 0, -way.x) * sideSign).normalized;
    }

    static bool Solid(VoxelWorld world, Vector3Int at) => world.blocks.Get(world.GetBlock(at)).solid;
    bool CanBreak(BlockType b) => b.hardness < 5 && (breaksStone || !b.tool.StartsWith("Pickaxe"));

    void Bash(Vector3Int at) {
        if (at != bashed) { bashed = at; broken = 0; }
        BlockType b = GameManager.Instance.world.blocks.Get(GameManager.Instance.world.GetBlock(at));
        broken += Time.deltaTime / (bashing * Mathf.Max(0.3f, b.hardness / 2));
        if (Time.time > nextHit) {
            nextHit = Time.time + 0.6f; swing = 1;
            Sfx.PlayAt(Blocks.Sound(b), Breaking.Middle(at));
            Effects.Dust(b, Breaking.Middle(at), 5);
        }
        if (broken >= 1) { broken = 0; Breaking.Break(at, true); }
    }

    void Jump() { velocity.y = 8.2f; }

    void Walk(Vector3 wish) {
        float dt = Time.deltaTime;
        VoxelWorld world = GameManager.Instance.world;
        bool swims = world.blocks.Get(world.GetBlock(Vector3Int.FloorToInt(transform.position + Vector3.up * 0.7f))).liquid;
        if (wish != Vector3.zero) transform.rotation = Quaternion.RotateTowards(transform.rotation, Quaternion.LookRotation(wish), 420 * dt);
        if (swims) velocity.y = Mathf.MoveTowards(velocity.y, 1.6f, 20 * dt);
        else if (body.isGrounded && velocity.y < 0) velocity.y = -2;
        else velocity.y -= 28 * dt;
        pushed = Vector3.Lerp(pushed, Vector3.zero, Mathf.Min(1, 7 * dt));
        Vector3 flat = wish * speed * (swims ? 0.6f : 1);
        body.Move((flat + pushed + Vector3.up * velocity.y) * dt);
        walked += flat.magnitude * dt;
    }

    // --- looks ----------------------------------------------------------------------------------------------

    void Animate(Vector3 lookAt) {
        float step = Mathf.Sin(walked * 3.4f) * 32, t = Time.time * 1.7f + walked * 0.1f;
        legRight.localRotation = Quaternion.Euler(step, 0, 0);
        legLeft.localRotation = Quaternion.Euler(-step, 0, 0);
        swing = Mathf.MoveTowards(swing, 0, Time.deltaTime * 2.6f);
        float arms = -82 + Mathf.Sin(swing * Mathf.PI) * 60;
        armRight.localRotation = Quaternion.Euler(arms + Mathf.Sin(t) * 5, 0, Mathf.Sin(t * 0.7f) * 4);
        armLeft.localRotation = Quaternion.Euler(arms - Mathf.Sin(t) * 5, 0, -Mathf.Sin(t * 0.7f) * 4);
        torso.localRotation = Quaternion.Euler(4 + Mathf.Sin(t * 0.8f) * 2, Mathf.Sin(walked * 3.4f) * 5, 0);
        Vector3 to = Quaternion.Inverse(torso.rotation) * (lookAt - head.position);
        float yaw = Mathf.Clamp(Mathf.Atan2(to.x, to.z) * Mathf.Rad2Deg, -60, 60), pitch = Mathf.Clamp(-Mathf.Atan2(to.y, new Vector2(to.x, to.z).magnitude) * Mathf.Rad2Deg, -40, 40);
        head.localRotation = Quaternion.Slerp(head.localRotation, Quaternion.Euler(pitch, yaw, 0), Mathf.Min(1, Time.deltaTime * 8));
    }

    static bool InSun(GameManager game, Vector3 feet) => game.sky.Daylight > 0.6f && game.world.GetSkyLight(Vector3Int.FloorToInt(feet + Vector3.up * 1.2f)) >= 13;

    // The sun is not good for them.
    void Burn(GameManager game) {
        if (!burnsByDay || Time.time < nextBurn) return;
        nextBurn = Time.time + 0.7f;
        bool burns = InSun(game, transform.position);
        flames.SetActive(burns);
        if (burns) Hurt(3, Vector3.zero);
    }

    protected override void Die() {
        Sfx.PlayAt("Zombie dies", Middle);
        body.enabled = false;
        flames.SetActive(false);
        DropLoot();
    }

    void FallOver() {
        fallen += Time.deltaTime;
        transform.Rotate(-90 * Time.deltaTime / 0.45f * (fallen < 0.45f ? 1 : 0), 0, 0);
        if (fallen < 0.9f) return;
        Effects.Create("Puff", transform.position + Vector3.up * 0.3f);
        Destroy(gameObject);
    }
}
