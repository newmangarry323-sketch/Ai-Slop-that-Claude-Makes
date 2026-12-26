using UnityEngine;

// The dragon comes at night. It circles above the player, spits fire, and every now and then it dives down to bite.
public class Dragon : Creature {
    enum State { Circling, Diving, Rising, Leaving }

    [Header("Dragon")]
    public float speed = 13;
    public float circle = 24;           // metres around the player
    public float above = 17;            // metres over the player
    public int biteDamage = 7;
    public int fireDamage = 9;
    [Tooltip("Seconds between two fireballs.")] public float firePause = 3.2f;
    [Tooltip("Seconds between two dives.")] public float divePause = 16;
    public GameObject fireball;

    public static Dragon Instance;

    State state = State.Circling;
    Transform neck, neck2, head, jaw, tail, tail2, tail3, wingRight, wingLeft, tipRight, tipLeft;
    Vector3 velocity;
    float side = 1, nextFire, nextDive, flap, jawOpen, fall, nextRoar;
    bool bitten;

    public override Vector3 Middle => transform.position;

    protected override void Awake() {
        base.Awake();
        Instance = this;
        Transform body = transform.Find("Body");
        neck = body.Find("Neck"); neck2 = neck.Find("Neck 2"); head = neck2.Find("Head"); jaw = head.Find("Jaw");
        tail = body.Find("Tail"); tail2 = tail.Find("Tail 2"); tail3 = tail2.Find("Tail 3");
        wingRight = body.Find("Wing right"); wingLeft = body.Find("Wing left");
        tipRight = wingRight.Find("Wing tip"); tipLeft = wingLeft.Find("Wing tip");
    }

    protected override void Start() {
        base.Start();
        nextFire = Time.time + 5;
        nextDive = Time.time + divePause;
        Shout("Dragon");
    }

    protected override void Update() {
        base.Update();
        GameManager game = GameManager.Instance;
        Vector3 player = game.player.transform.position + Vector3.up * 1.2f;
        if (dead) { FallDown(game); return; }
        if (state != State.Leaving && (!game.sky.IsNight || game.view == View.Dead)) state = State.Leaving;

        Vector3 way = player - transform.position, goal = transform.position + transform.forward * 10;
        float flat = new Vector2(way.x, way.z).magnitude, pace = speed;
        switch (state) {
            case State.Circling:
                goal = Circle(player);
                if (Time.time > nextFire && flat < 60) Spit(player);
                if (Time.time > nextDive) { state = State.Diving; bitten = false; Shout("Dragon"); }
                break;
            case State.Diving:
                goal = player;
                pace = speed * 1.5f;
                jawOpen = 1;
                if (way.magnitude < 3.4f && !bitten) Bite(game);
                if (bitten || way.magnitude < 2 || Blocked()) state = State.Rising;
                break;
            case State.Rising:
                goal = transform.position + new Vector3(transform.forward.x, 0, transform.forward.z).normalized * 10 + Vector3.up * 9;
                if (transform.position.y > player.y + above * 0.8f) { state = State.Circling; nextDive = Time.time + divePause * Random.Range(0.7f, 1.3f); }
                break;
            case State.Leaving:
                goal = transform.position - new Vector3(way.x, -way.magnitude * 0.6f, way.z);
                if (way.magnitude > 90) Destroy(gameObject);
                break;
        }
        Fly(game, goal, pace);
        Animate(player);
    }

    // --- flying ---------------------------------------------------------------------------------------------

    /// A point a little further on the circle around the player.
    Vector3 Circle(Vector3 player) {
        Vector3 away = transform.position - player;
        float angle = Mathf.Atan2(away.z, away.x) + side * 0.5f;
        return player + new Vector3(Mathf.Cos(angle) * circle, above + Mathf.Sin(Time.time * 0.6f) * 3, Mathf.Sin(angle) * circle);
    }

    bool Blocked() => GameManager.Instance.world.Raycast(transform.position, transform.forward, out VoxelHit wall, 2.5f);

    void Fly(GameManager game, Vector3 goal, float pace) {
        float dt = Time.deltaTime;
        velocity = Vector3.Lerp(velocity, (goal - transform.position).normalized * pace, Mathf.Min(1, dt * 1.7f));
        transform.position += velocity * dt;
        // Never into the ground.
        float ground = game.world.GetHeight(Mathf.FloorToInt(transform.position.x), Mathf.FloorToInt(transform.position.z)) + (state == State.Diving ? 1.2f : 4);
        if (transform.position.y < ground) transform.position = new Vector3(transform.position.x, Mathf.Lerp(transform.position.y, ground, Mathf.Min(1, dt * 6)), transform.position.z);

        // Leans into the curve like a plane.
        float turn = Vector3.SignedAngle(transform.forward, new Vector3(velocity.x, 0, velocity.z), Vector3.up);
        Quaternion look = Quaternion.LookRotation(velocity) * Quaternion.Euler(0, 0, Mathf.Clamp(-turn * 1.6f, -45, 45));
        transform.rotation = Quaternion.Slerp(transform.rotation, look, Mathf.Min(1, dt * 3));
        // It flaps when it climbs, and glides when it dives.
        flap += dt * (state == State.Diving ? 2 : 6 + velocity.y * 0.5f);
    }

    protected override void Pushed(Vector3 push) { velocity += push * 0.4f; }

    // --- attacking ----------------------------------------------------------------------------------------------

    void Spit(Vector3 player) {
        nextFire = Time.time + firePause * Random.Range(0.8f, 1.3f);
        jawOpen = 1;
        Vector3 mouth = head.position + head.forward * 1.2f;
        GameObject ball = Instantiate(fireball, mouth, Quaternion.LookRotation(player - mouth));
        ball.GetComponent<Fireball>().damage = fireDamage;
        Sfx.PlayAt("Fireball", mouth);
    }

    void Bite(GameManager game) {
        bitten = true;
        game.health.Hurt(biteDamage, transform.position, "The dragon bit you.");
        game.player.Push((transform.forward + Vector3.up) * 7);
        Sfx.PlayAt("Bite", transform.position);
    }

    // --- looks ----------------------------------------------------------------------------------------------------

    void Animate(Vector3 player) {
        float dt = Time.deltaTime, wing = Mathf.Sin(flap) * (state == State.Diving ? 8 : 32);
        wingRight.localRotation = Quaternion.Euler(0, 0, wing + 6);
        wingLeft.localRotation = Quaternion.Euler(0, 0, -wing - 6);
        float tip = Mathf.Sin(flap - 0.9f) * (state == State.Diving ? 6 : 34);
        tipRight.localRotation = Quaternion.Euler(0, 0, tip);
        tipLeft.localRotation = Quaternion.Euler(0, 0, -tip);
        float t = Time.time * 1.8f;
        tail.localRotation = Quaternion.Euler(Mathf.Sin(t) * 6, Mathf.Sin(t * 0.8f) * 12, 0);
        tail2.localRotation = Quaternion.Euler(Mathf.Sin(t - 0.7f) * 8, Mathf.Sin(t * 0.8f - 0.7f) * 16, 0);
        tail3.localRotation = Quaternion.Euler(Mathf.Sin(t - 1.4f) * 10, Mathf.Sin(t * 0.8f - 1.4f) * 20, 0);
        // The neck bends towards the player in three small steps.
        Vector3 to = Quaternion.Inverse(transform.rotation) * (player - head.position);
        float yaw = Mathf.Clamp(Mathf.Atan2(to.x, to.z) * Mathf.Rad2Deg, -100, 100) / 3, pitch = Mathf.Clamp(-Mathf.Atan2(to.y, new Vector2(to.x, to.z).magnitude) * Mathf.Rad2Deg, -60, 75) / 3;
        Quaternion bend = Quaternion.Euler(pitch, yaw, 0);
        foreach (Transform part in new Transform[] { neck, neck2, head }) part.localRotation = Quaternion.Slerp(part.localRotation, bend, Mathf.Min(1, dt * 4));
        jawOpen = Mathf.MoveTowards(jawOpen, 0, dt * 1.4f);
        jaw.localRotation = Quaternion.Euler(jawOpen * 32, 0, 0);
        if (Time.time > nextRoar) { nextRoar = Time.time + Random.Range(9f, 18f); jawOpen = 1; Shout("Dragon"); }
    }

    // --- the end ----------------------------------------------------------------------------------------------------

    protected override void Die() {
        Sfx.PlayAt("Dragon dies", transform.position);
        Hud.Say("The dragon is falling!", 4);
    }

    void FallDown(GameManager game) {
        fall += Time.deltaTime;
        velocity += Vector3.down * 14 * Time.deltaTime;
        transform.position += velocity * Time.deltaTime;
        transform.Rotate(40 * Time.deltaTime, 0, 120 * Time.deltaTime);
        int ground = game.world.GetHeight(Mathf.FloorToInt(transform.position.x), Mathf.FloorToInt(transform.position.z));
        if (transform.position.y > ground + 1 && fall < 8) return;
        transform.position = new Vector3(transform.position.x, ground + 1.5f, transform.position.z);
        for (int i = 0; i < 5; i++) Effects.Create("Puff", transform.position + Random.insideUnitSphere * 3);
        Sfx.PlayAt("Explosion", transform.position, 0.6f);
        CameraShake.Shake(0.5f);
        DropLoot();
        Destroy(gameObject);
    }
}
