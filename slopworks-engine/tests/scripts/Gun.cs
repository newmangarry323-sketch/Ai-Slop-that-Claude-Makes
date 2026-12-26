using UnityEngine;
using UnityEngine.Events;

public class Gun : MonoBehaviour
{
    public GunData data;
    public Camera view;
    public ParticleSystem flash;
    public GameObject impact;
    public LayerMask targets = ~0;
    public UnityEvent onShoot;
    public UnityEvent<int> onHit = new UnityEvent<int>();

    private float nextShot;
    private AudioSource sound;
    private int shots;

    void Awake()
    {
        if (!TryGetComponent(out sound)) sound = gameObject.AddComponent<AudioSource>();
        onHit.AddListener(damage => Debug.Log($"{data.title} did {damage} damage"));
    }

    void Update()
    {
        if (Input.GetMouseButton(0) && Time.time >= nextShot)
        {
            nextShot = Time.time + data.SecondsBetweenShots;
            Shoot();
        }
    }

    void Shoot()
    {
        shots++;
        if (flash) flash.Play();
        if (data.sound != null) sound.PlayOneShot(data.sound, 0.7f);
        onShoot.Invoke();

        RaycastHit hit;
        Ray ray = new Ray(view.transform.position, view.transform.forward);
        if (Physics.Raycast(ray, out hit, data.range, targets))
        {
            var enemy = hit.transform.GetComponent<Enemy>();
            if (enemy)
            {
                enemy.TakeDamage(data.damage);
                onHit.Invoke(data.damage);
            }
            hit.rigidbody?.AddForce(-hit.normal * 100f);
            if (impact)
            {
                GameObject hole = Instantiate(impact, hit.point, Quaternion.LookRotation(hit.normal)) as GameObject;
                Destroy(hole, 2f);
            }
        }
    }
}
