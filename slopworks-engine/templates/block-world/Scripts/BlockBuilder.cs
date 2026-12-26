using UnityEngine;
using UnityEngine.UI;

// The left mouse button takes a block away, the right one puts one there.
// The number keys and the mouse wheel choose which.
public class BlockBuilder : MonoBehaviour
{
    public VoxelWorld world;
    public Camera view;
    public float reach = 5;

    [Header("Blocks to build with, by their names in the block set")]
    public string[] choices;

    [Header("What shows them")]
    public Transform highlight;     // a glassy cube around the block that would be hit
    public Text label;

    int chosen;

    void Start()
    {
        // Stand on the ground, however high it is here.
        Vector3 p = transform.position;
        world.LoadNow(p, 1);
        p.y = world.GetHeight(Mathf.FloorToInt(p.x), Mathf.FloorToInt(p.z));
        transform.position = p;
        Choose(0);
    }

    void Update()
    {
        for (int i = 0; i < choices.Length; i++)
        {
            if (Input.GetKeyDown(KeyCode.Alpha1 + i)) Choose(i);
        }
        if (Input.mouseScrollDelta.y > 0) Choose(chosen - 1);
        if (Input.mouseScrollDelta.y < 0) Choose(chosen + 1);

        VoxelHit hit;
        bool found = world.Raycast(view.transform.position, view.transform.forward, out hit, reach);
        highlight.gameObject.SetActive(found);
        if (!found) return;

        // A block's position is its corner, so its middle is half a metre further.
        highlight.position = hit.position + Vector3.one * 0.5f;

        // Block 0 is air. hit.adjacent is the free place in front of the side one looks at.
        if (Input.GetMouseButtonDown(0)) world.SetBlock(hit.position, 0);
        if (Input.GetMouseButtonDown(1) && !IsMe(hit.adjacent))
        {
            world.SetBlock(hit.adjacent, world.blocks.Find(choices[chosen]));
        }
    }

    void Choose(int number)
    {
        chosen = (number + choices.Length) % choices.Length;      // after the last one comes the first
        label.text = (chosen + 1) + "  " + choices[chosen];
    }

    // Is this block where the player stands?
    bool IsMe(Vector3Int block)
    {
        Bounds me = GetComponent<CharacterController>().bounds;
        me.Expand(-0.05f);
        return me.Intersects(new Bounds(block + Vector3.one * 0.5f, Vector3.one));
    }
}
