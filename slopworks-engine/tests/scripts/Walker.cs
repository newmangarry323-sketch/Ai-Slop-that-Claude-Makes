using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[RequireComponent(typeof(CharacterController))]
[AddComponentMenu("Player/Walker")]
public class Walker : MonoBehaviour
{
    [Header("Moving")]
    [Tooltip("Metres per second")]
    public float speed = 6f;
    [SerializeField] private float jumpHeight = 1.2f;
    [SerializeField, Range(-30f, 0f)] private float gravity = -20f;

    [Header("Ground")]
    public Transform feet;
    public LayerMask ground;
    [HideInInspector] public int jumps;

    private CharacterController controller;
    private Vector3 velocity;
    private bool grounded;

    // Start is called before the first frame update
    void Start()
    {
        controller = GetComponent<CharacterController>();
        Cursor.lockState = CursorLockMode.Locked;
    }

    // Update is called once per frame
    void Update()
    {
        grounded = Physics.CheckSphere(feet.position, 0.3f, ground);
        if (grounded && velocity.y < 0)
            velocity.y = -2f;

        float x = Input.GetAxis("Horizontal");
        float z = Input.GetAxis("Vertical");
        Vector3 move = transform.right * x + transform.forward * z;
        if (move.magnitude > 1) move.Normalize();
        controller.Move(move * speed * Time.deltaTime);

        if (Input.GetButtonDown("Jump") && grounded)
        {
            velocity.y = Mathf.Sqrt(jumpHeight * -2f * gravity);
            jumps++;
        }

        velocity.y += gravity * Time.deltaTime;
        controller.Move(velocity * Time.deltaTime);
    }

    void OnControllerColliderHit(ControllerColliderHit hit)
    {
        Rigidbody body = hit.collider.attachedRigidbody;
        if (body == null || body.isKinematic) return;
        if (hit.moveDirection.y < -0.3f) return;
        Vector3 push = new Vector3(hit.moveDirection.x, 0, hit.moveDirection.z);
        body.velocity = push * 2f;
    }
}
