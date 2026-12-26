using UnityEngine;

// Walking, jumping, swimming, flying and looking around.
[RequireComponent(typeof(CharacterController))]
public class PlayerController : MonoBehaviour {
    [Header("Metres per second")]
    public float walkSpeed = 4.3f;
    public float sprintSpeed = 5.6f;
    public float sneakSpeed = 1.4f;
    public float swimSpeed = 2.4f;
    public float flySpeed = 11;
    [Header("Jumping and falling")]
    public float jumpHeight = 1.25f;
    public float gravity = 28;
    [Header("What it needs")]
    public Transform head;
    public Camera view;

    [HideInInspector] public bool flying;
    [HideInInspector] public float yaw, pitch;
    /// How much larger things look. Guns change it.
    [HideInInspector] public float zoom = 1;

    CharacterController body;
    VoxelWorld world;
    Vector3 speed;
    float peak;             // the highest point since the feet left the ground
    float walked, bob;      // for the sound of steps, and for the head that moves with them
    float lastJump = -10;
    bool wasInWater;

    public bool InWater { get; private set; }
    public bool HeadInWater { get; private set; }
    public bool Sneaking { get; private set; }

    void Awake() { body = GetComponent<CharacterController>(); }
    void Start() { world = GameManager.Instance.world; }

    public void Teleport(Vector3 to) { transform.position = to; speed = Vector3.zero; peak = to.y; }
    public void Look(float yaw, float pitch) { this.yaw = yaw; this.pitch = Mathf.Clamp(pitch, -89, 89); Turn(); }
    /// Throws the player, for example by an explosion.
    public void Push(Vector3 push) { speed += push; }

    void Turn() {
        transform.rotation = Quaternion.Euler(0, yaw, 0);
        head.localRotation = Quaternion.Euler(pitch, 0, 0);
    }

    void Update() {
        View now = GameManager.Instance.view;
        if (now == View.Loading || now == View.Pause) return;
        bool playing = now == View.Play;

        if (playing) {
            // 0.05 of 'Mouse X' is one pixel, so this is an eighth of a degree for each.
            float turn = 2.5f * Settings.Mouse / zoom;
            Look(yaw + Input.GetAxisRaw("Mouse X") * turn, pitch - Input.GetAxisRaw("Mouse Y") * turn);
        }

        Vector3 feet = transform.position;
        InWater = IsWater(feet + Vector3.up * 0.4f);
        HeadInWater = IsWater(view.transform.position);
        if (InWater && !wasInWater && speed.y < -4) Sfx.PlayAt("Splash", feet);
        wasInWater = InWater;

        Vector3 wish = Vector3.zero;
        if (playing) wish = Vector3.ClampMagnitude(transform.right * Input.GetAxisRaw("Horizontal") + transform.forward * Input.GetAxisRaw("Vertical"), 1);
        bool jump = playing && Input.GetKey(KeyCode.Space), down = playing && Input.GetKey(KeyCode.C);
        bool sprint = playing && Input.GetKey(KeyCode.LeftShift) && Input.GetAxisRaw("Vertical") > 0;
        if (GameManager.mode == GameMode.Creative && playing && Input.GetKeyDown(KeyCode.Space)) {
            if (Time.time - lastJump < 0.3f) { flying = !flying; lastJump = -10; } else lastJump = Time.time;
        }

        if (flying) Fly(wish, jump, down, sprint);
        else if (InWater) Swim(wish, jump, down);
        else Walk(wish, jump, down, sprint);

        float zoomed = Settings.FieldOfView / zoom + (sprint && wish != Vector3.zero ? 5 : 0);
        view.fieldOfView = Mathf.Lerp(view.fieldOfView, zoomed, Time.deltaTime * 12);
    }

    bool IsWater(Vector3 at) => world.blocks.Get(world.GetBlock(Vector3Int.FloorToInt(at))).name == "Water";

    void Walk(Vector3 wish, bool jump, bool sneak, bool sprint) {
        float dt = Time.deltaTime;
        bool ground = body.isGrounded;
        Sneaking = sneak && ground;
        wish *= Sneaking ? sneakSpeed : sprint ? sprintSpeed : walkSpeed;
        if (GameManager.Instance.hands.Aiming) wish *= 0.6f;

        // On the ground one stops at once; in the air it takes longer to change direction.
        Vector3 flat = Vector3.MoveTowards(new Vector3(speed.x, 0, speed.z), wish, (ground ? 70 : 14) * dt);
        float before = speed.y;
        if (ground) {
            before = -2;                                                            // stay on the ground when it goes down
            if (jump) { before = Mathf.Sqrt(2 * gravity * jumpHeight); ground = false; }
        }
        float after = Mathf.Max(before - gravity * dt, -55);
        speed = new Vector3(flat.x, after, flat.z);
        Vector3 step = new Vector3(flat.x, (before + after) / 2, flat.z) * dt;
        if (Sneaking) step = StayOnEdge(step);

        float from = transform.position.y;
        Vector3 start = transform.position;
        CollisionFlags hit = body.Move(step);
        if ((hit & CollisionFlags.Above) != 0) speed.y = Mathf.Min(speed.y, 0);
        if ((hit & CollisionFlags.Sides) != 0) { Vector3 real = (transform.position - start) / Mathf.Max(dt, 0.0001f); speed.x = real.x; speed.z = real.z; }

        if (body.isGrounded) {
            float fall = peak - transform.position.y;
            if (fall > 0.6f) Sfx.PlayAt(GroundSound(), transform.position, Mathf.Min(1, 0.4f + fall / 8));
            if (fall > 3.4f) GameManager.Instance.health.Hurt(Mathf.RoundToInt(fall - 3), Vector3.zero, "You fell from too high up.");
            peak = transform.position.y;
            Steps((transform.position - start).magnitude);
        } else peak = Mathf.Max(peak, transform.position.y, from);
    }

    /// Shortens a step so that the player doesn't walk off the edge of a block.
    Vector3 StayOnEdge(Vector3 step) {
        if (!HasGround(new Vector3(step.x, 0, 0))) step.x = 0;
        if (!HasGround(new Vector3(step.x, 0, step.z))) step.z = 0;
        return step;
    }
    bool HasGround(Vector3 offset) => Physics.CheckBox(transform.position + offset + Vector3.down * 0.25f, new Vector3(body.radius * 0.8f, 0.2f, body.radius * 0.8f), Quaternion.identity, 1);

    void Swim(Vector3 wish, bool up, bool down) {
        float dt = Time.deltaTime;
        Sneaking = false;
        wish *= swimSpeed;
        // At the surface a stroke is strong enough to climb onto the shore.
        float rise = up ? (HeadInWater ? 3.2f : 5.5f) : down ? -3.5f : -1.2f;
        speed = Vector3.Lerp(speed, new Vector3(wish.x, rise, wish.z), Mathf.Min(1, 6 * dt));
        body.Move(speed * dt);
        peak = transform.position.y;
    }

    void Fly(Vector3 wish, bool up, bool down, bool fast) {
        wish = wish * flySpeed * (fast ? 2 : 1) + Vector3.up * ((up ? 1 : 0) - (down ? 1 : 0)) * flySpeed * 0.7f;
        speed = Vector3.Lerp(speed, wish, Mathf.Min(1, 9 * Time.deltaTime));
        body.Move(speed * Time.deltaTime);
        peak = transform.position.y;
        if (body.isGrounded && down) flying = false;
    }

    void Steps(float distance) {
        distance = Mathf.Min(distance, 1);
        walked += distance;
        bob += distance * 1.9f;
        float size = Mathf.Clamp01(distance / Mathf.Max(Time.deltaTime, 0.0001f) / walkSpeed) * 0.045f;
        Vector3 at = new Vector3(Mathf.Sin(bob) * size, -Mathf.Abs(Mathf.Cos(bob)) * size, 0);
        view.transform.localPosition = Vector3.Lerp(view.transform.localPosition, at, Mathf.Min(1, Time.deltaTime * 14));
        if (walked < 1.7f) return;
        walked = 0;
        if (!Sneaking) Sfx.PlayAt(GroundSound(), transform.position, 0.35f);
    }

    string GroundSound() => Blocks.Sound(world.blocks.Get(world.GetBlock(Vector3Int.FloorToInt(transform.position + Vector3.down * 0.3f))));
}
