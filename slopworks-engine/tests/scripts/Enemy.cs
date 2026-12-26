using System;
using UnityEngine;
using Random = UnityEngine.Random;

public class Enemy : MonoBehaviour
{
    public enum State { Idle, Chasing, Dead }

    public static event Action<Enemy> Died;

    public float speed = 2f;
    public float sight = 8f;
    public int health = 30;
    public State state = State.Idle;

    private Transform player;
    private Renderer look;

    void Start()
    {
        player = GameObject.FindGameObjectWithTag("Player")?.transform;
        look = GetComponentInChildren<Renderer>();
    }

    void Update()
    {
        if (state == State.Dead || player == null) return;
        float distance = Vector3.Distance(transform.position, player.position);
        state = distance < sight ? State.Chasing : State.Idle;
        switch (state)
        {
            case State.Chasing:
                Vector3 direction = (player.position - transform.position).normalized;
                transform.position = Vector3.MoveTowards(transform.position, player.position, speed * Time.deltaTime);
                transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(direction), 10f * Time.deltaTime);
                break;
            case State.Idle:
                transform.Rotate(0, 45 * Time.deltaTime, 0, Space.World);
                break;
        }
    }

    public void TakeDamage(int amount)
    {
        health -= amount;
        look.material.color = Color.Lerp(Color.red, Color.white, health / 30f);
        if (health <= 0 && state != State.Dead)
        {
            state = State.Dead;
            Died?.Invoke(this);
            Destroy(gameObject, 0.5f);
        }
    }

    void OnDestroy() { Debug.Log(name + " is gone"); }
}
