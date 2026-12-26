// What a generator gets to fill: a column of 16 × 16 × 128 blocks.
import { Obj } from '../csharp/runtime';
import { core } from '../wasm';
import type { BlockSet } from './blocks';

export const WIDE = 16, HIGH = 128, ALL = WIDE * WIDE * HIGH;
export class VoxelChunk extends Obj {
  private view: Uint8Array;
  /** `at`: where its blocks are in the core's memory. Without: it has blocks of its own, for trying things out. */
  constructor(private readonly world: { blocks: BlockSet | null } | null, readonly x: number, readonly z: number, private readonly at = 0) { super(); this.view = at ? new Uint8Array(0) : new Uint8Array(ALL); }
  /** Its first corner, in blocks. */
  get worldX() { return this.x * WIDE; }
  get worldZ() { return this.z * WIDE; }
  get height() { return HIGH; }
  /** All its blocks: see Index for their order. Faster than SetBlock. */
  get blocks(): Uint8Array { if (!this.view.length) this.view = new Uint8Array(core.memory.buffer, this.at, ALL); return this.view; } // the memory moves when it grows
  /** Blocks that are on top of each other are next to each other. */
  Index(x: number, y: number, z: number) { return x << 11 | z << 7 | y; }
  GetBlock(x: number, y: number, z: number): number { return x >= 0 && z >= 0 && y >= 0 && x < WIDE && z < WIDE && y < HIGH ? this.blocks[x << 11 | z << 7 | y] : 0; }
  /** Places outside of this column are left alone, so that a tree can reach over the edge: the next column has to plant it as well. */
  SetBlock(x: number, y: number, z: number, block: number) { if (x >= 0 && z >= 0 && y >= 0 && x < WIDE && z < WIDE && y < HIGH) this.blocks[x << 11 | z << 7 | y] = this.world?.blocks?._check(block) ?? block; }
  /** Fills a box with blocks. The second corner isn't part of it. */
  Fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, block: number) {
    this.world?.blocks?._check(block); const b = this.blocks, low = Math.max(0, y0), high = Math.min(HIGH, y1); if (low >= high) return;
    for (let x = Math.max(0, x0); x < Math.min(WIDE, x1); x++) for (let z = Math.max(0, z0); z < Math.min(WIDE, z1); z++) { const i = x << 11 | z << 7; b.fill(block, i + low, i + high); }
  }
}
