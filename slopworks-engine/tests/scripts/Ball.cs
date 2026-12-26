using UnityEngine;
using UnityEngine.UI;

public class Ball : MonoBehaviour
{
    public float push = 10f;
    public Text countText;
    public GameObject winMessage;

    private Rigidbody rb;
    private int count = 0;

    void Awake()
    {
        rb = GetComponent<Rigidbody>();
        if (winMessage != null) winMessage.SetActive(false);
        ShowCount();
    }

    void FixedUpdate()
    {
        float moveHorizontal = Input.GetAxis("Horizontal");
        float moveVertical = Input.GetAxis("Vertical");
        rb.AddForce(new Vector3(moveHorizontal, 0.0f, moveVertical) * push);
        rb.AddForce(0, 0, push * Time.deltaTime, ForceMode.VelocityChange);
    }

    void OnTriggerEnter(Collider other)
    {
        if (other.gameObject.CompareTag("Coin"))
        {
            other.gameObject.SetActive(false);
            count = count + 1;
            ShowCount();
        }
    }

    void OnCollisionEnter(Collision collision)
    {
        foreach (ContactPoint contact in collision.contacts)
            Debug.DrawRay(contact.point, contact.normal, Color.white);
        if (collision.relativeVelocity.magnitude > 2)
            Debug.Log("Hit " + collision.gameObject.name + " at " + collision.contacts[0].point.y.ToString("F1"));
    }

    void ShowCount()
    {
        countText.text = "Count: " + count.ToString();
        if (count >= 2) winMessage.SetActive(true);
    }
}
