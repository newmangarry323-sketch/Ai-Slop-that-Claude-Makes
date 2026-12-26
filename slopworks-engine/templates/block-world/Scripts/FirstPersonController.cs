using UnityEngine;

// Walk with W A S D, look around with the mouse, jump with Space, run with Shift.
// Esc gives the mouse back, and a click into the game catches it again.
[RequireComponent(typeof(CharacterController))]
public class FirstPersonController : MonoBehaviour
{
    [Header("Metres per second")]
    public float walkSpeed = 4;
    public float runSpeed = 7;

    [Header("Jumping")]
    public float jumpHeight = 1.2f;
    public float gravity = 20;

    [Header("Looking around")]
    public float mouseSpeed = 2;
    public Transform head;

    [Header("How fast things move that get pushed")]
    public float pushSpeed = 2;

    CharacterController body;
    float upSpeed;      // metres per second: more than 0 goes up, less than 0 falls
    float pitch;        // how far down the head looks, in degrees

    void Start()
    {
        body = GetComponent<CharacterController>();
        Cursor.lockState = CursorLockMode.Locked;
    }

    void Update()
    {
        Look();
        Walk();
    }

    void Look()
    {
        // The whole body turns left and right, but only the head looks up and down.
        transform.Rotate(0, Input.GetAxis("Mouse X") * mouseSpeed, 0);
        pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * mouseSpeed, -89, 89);
        head.localRotation = Quaternion.Euler(pitch, 0, 0);
    }

    void Walk()
    {
        // Horizontal is A and D, Vertical is W and S. Both go from -1 to 1.
        Vector3 way = transform.right * Input.GetAxis("Horizontal") + transform.forward * Input.GetAxis("Vertical");
        way = Vector3.ClampMagnitude(way, 1);       // or else it would be faster to walk diagonally
        way *= Input.GetKey(KeyCode.LeftShift) ? runSpeed : walkSpeed;

        if (body.isGrounded)
        {
            upSpeed = -2;                           // keeps the feet on the ground on the way down a ramp
            if (Input.GetKey(KeyCode.Space)) upSpeed = Mathf.Sqrt(2 * gravity * jumpHeight);
        }
        upSpeed -= gravity * Time.deltaTime;
        way.y = upSpeed;

        // Time.deltaTime makes it the same speed on every computer, however many pictures it shows per second.
        body.Move(way * Time.deltaTime);
        if ((body.collisionFlags & CollisionFlags.Above) != 0) upSpeed = Mathf.Min(upSpeed, 0);
    }

    // Called when Move ran into something. Things with a Rigidbody get pushed.
    void OnControllerColliderHit(ControllerColliderHit hit)
    {
        Rigidbody thing = hit.collider.attachedRigidbody;
        if (thing == null || hit.moveDirection.y < -0.3f) return;       // can't be moved, or we stand on it
        thing.linearVelocity = new Vector3(hit.moveDirection.x, 0, hit.moveDirection.z) * pushSpeed;
    }
}
