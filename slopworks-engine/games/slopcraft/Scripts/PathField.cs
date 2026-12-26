using System.Collections;
using UnityEngine;

// Shows all creatures the way to the player.
//
// It works like water that spreads out from the player: the cells next to the player get the number 1, the cells
// next to those the number 2, and so on, as far as somebody can walk, jump one block up, or drop down three.
// Whoever wants to reach the player only has to go to a neighbour with a smaller number.
// One such field serves all creatures at once, however many there are.
public class PathField : MonoBehaviour {
    const int Wide = 48, High = 24;
    static readonly int[] sideX = { 1, -1, 0, 0 }, sideZ = { 0, 0, 1, -1 };

    [Tooltip("Cells that are looked at in one frame. Fewer is faster, but creatures notice later where the player went.")]
    public int cellsPerFrame = 220;

    // Two fields: one that is used, and one that is being filled.
    int[] steps = new int[Wide * Wide * High], next = new int[Wide * Wide * High];
    Vector3Int corner, nextCorner;
    readonly int[] queue = new int[Wide * Wide * High];
    VoxelWorld world;
    bool[] solid;

    void Start() {
        world = GameManager.Instance.world;
        solid = new bool[256];
        for (int i = 0; i < world.blocks.Count; i++) solid[i] = world.blocks.Get(i).solid;
        StartCoroutine(Work());
    }

    IEnumerator Work() {
        while (true) {
            if (Creature.All.Count > 0) yield return Spread();
            yield return new WaitForSeconds(0.25f);
        }
    }

    // Somebody can stand here: ground below, and room for two blocks.
    bool CanStand(int x, int y, int z) => !solid[world.GetBlock(x, y, z)] && !solid[world.GetBlock(x, y + 1, z)] && solid[world.GetBlock(x, y - 1, z)];

    IEnumerator Spread() {
        Vector3Int start = Vector3Int.FloorToInt(GameManager.Instance.player.transform.position + Vector3.up * 0.1f);
        nextCorner = start - new Vector3Int(Wide / 2, High / 2, Wide / 2);
        System.Array.Clear(next, 0, next.Length);
        // A player in the air counts as standing on the ground below.
        for (int fall = 0; fall < 6 && !solid[world.GetBlock(start.x, start.y - 1, start.z)]; fall++) start.y--;

        int read = 0, write = 0, budget = cellsPerFrame;
        int first = Cell(start.x - nextCorner.x, start.y - nextCorner.y, start.z - nextCorner.z);
        next[first] = 1; queue[write++] = first;
        while (read < write) {
            if (--budget < 0) { yield return null; budget = cellsPerFrame; }
            int cell = queue[read++], y = cell % High, z = cell / High % Wide, x = cell / High / Wide;
            for (int side = 0; side < 4; side++) {
                int nx = x + sideX[side], nz = z + sideZ[side];
                if (nx < 0 || nz < 0 || nx >= Wide || nz >= Wide) continue;
                // The creature comes from there to here: so it may stand up to three higher, or one lower.
                for (int up = 3; up >= -1; up--) {
                    int ny = y + up;
                    if (ny < 1 || ny >= High - 1) continue;
                    int there = Cell(nx, ny, nz);
                    if (next[there] != 0 || !CanStand(nextCorner.x + nx, nextCorner.y + ny, nextCorner.z + nz)) continue;
                    // Room for the head of whoever drops down or jumps up.
                    int ox = nextCorner.x, oy = nextCorner.y, oz = nextCorner.z;
                    if (up > 0 && Blocked(ox + x, oy + y + 2, oz + z, up)) continue;
                    if (up < 0 && solid[world.GetBlock(ox + nx, oy + ny + 2, oz + nz)]) continue;
                    next[there] = next[cell] + 1;
                    queue[write++] = there;
                }
            }
        }
        int[] old = steps; steps = next; next = old;
        corner = nextCorner;
    }

    bool Blocked(int x, int y, int z, int count) {
        for (int i = 0; i < count; i++) if (solid[world.GetBlock(x, y + i, z)]) return true;
        return false;
    }

    static int Cell(int x, int y, int z) => (x * Wide + z) * High + y;
    int StepsAt(int x, int y, int z) => x < 0 || y < 0 || z < 0 || x >= Wide || y >= High || z >= Wide ? 0 : steps[Cell(x, y, z)];

    /// Finds the next place to go to. Says false where no way leads to the player.
    public bool Next(Vector3 from, out Vector3 to) {
        to = from;
        Vector3Int at = Vector3Int.FloorToInt(from + Vector3.up * 0.1f);
        int x = at.x - corner.x, y = at.y - corner.y, z = at.z - corner.z;
        int here = StepsAt(x, y, z);
        if (here == 0) here = StepsAt(x, --y, z);
        if (here == 0) return false;
        int best = here;
        for (int side = 0; side < 4; side++) for (int up = 1; up >= -3; up--) {
            int n = StepsAt(x + sideX[side], y + up, z + sideZ[side]);
            if (n == 0 || n >= best) continue;
            best = n;
            to = corner + new Vector3(x + sideX[side] + 0.5f, y + up, z + sideZ[side] + 0.5f);
        }
        return best < here || here == 1;
    }
}
