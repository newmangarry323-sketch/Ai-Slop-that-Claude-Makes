using UnityEngine;

[CreateAssetMenu(fileName = "New Gun", menuName = "Game/Gun")]
public class GunData : ScriptableObject
{
    public string title = "Pistol";
    public int damage = 10;
    public float range = 50f;
    public float fireRate = 4f;
    public AudioClip sound;
    [TextArea] public string description;

    public float SecondsBetweenShots { get { return 1f / fireRate; } }
}
