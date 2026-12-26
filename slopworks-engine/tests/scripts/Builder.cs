using Slopworks;

/// <summary>Breaks and places blocks, as in a block game.</summary>
public class Builder : MonoBehaviour
{
    public VoxelWorld world;
    public float reach = 6;
    public int block = 1;
    public string last = "";

    void Update()
    {
        if (!world.IsReady(transform.position)) return;
        if (!world.Raycast(transform.position, transform.forward, out VoxelHit hit, reach)) { last = "nothing"; return; }
        BlockType type = world.blocks.Get(hit.block);
        last = type.name + " " + hit.position + " " + hit.normal + " " + hit.distance.ToString("0.0");
        if (Input.GetMouseButtonDown(0)) world.SetBlock(hit.position, 0);
        else if (Input.GetMouseButtonDown(1)) world.SetBlock(hit.adjacent, block);
    }
}
