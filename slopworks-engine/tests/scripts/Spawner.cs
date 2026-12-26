using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

public class Spawner : MonoBehaviour
{
    public GameObject prefab;
    public float interval = 0.5f;
    public int most = 5;
    [Space(10)]
    public Vector3 area = new Vector3(4, 0, 4);

    private readonly List<GameObject> alive = new List<GameObject>();
    public int Alive => alive.Count(g => g != null);

    void Start()
    {
        StartCoroutine(Spawn());
        InvokeRepeating("Clean", 1f, 1f);
        Invoke(nameof(Hello), 0.25f);
    }

    IEnumerator Spawn()
    {
        yield return new WaitForSeconds(interval);
        while (true)
        {
            if (Alive < most)
            {
                Vector3 place = transform.position + new Vector3(Random.Range(-area.x, area.x), 0, Random.Range(-area.z, area.z));
                GameObject clone = Instantiate(prefab, place, Quaternion.Euler(0, Random.Range(0, 360), 0));
                clone.name = $"Enemy {alive.Count + 1}";
                clone.transform.SetParent(transform);
                alive.Add(clone);
            }
            yield return new WaitForSeconds(interval);
        }
    }

    void Clean()
    {
        alive.RemoveAll(g => g == null);
    }

    void Hello() { Debug.Log("Watch out!"); }

    public void DestroyAll()
    {
        foreach (Transform child in transform)
            Destroy(child.gameObject);
        StopAllCoroutines();
        CancelInvoke();
    }
}
