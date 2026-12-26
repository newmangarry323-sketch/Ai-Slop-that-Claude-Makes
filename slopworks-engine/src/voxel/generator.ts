import { MonoBehaviour } from '../core/index';
import type { VoxelChunk } from './chunk';

/** Base class for scripts that make a block world. Put it on the same object as the VoxelWorld. */
export class VoxelGenerator extends MonoBehaviour {
  /** Before the first column. Set up your noise here. */
  Begin(_seed: number) { }
  /** Fills one column of blocks. It has to give the same result whenever it is asked for the same column. */
  Generate(_chunk: VoxelChunk) { }
}
