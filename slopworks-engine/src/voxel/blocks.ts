// Which kinds of blocks a block world is made of.
import { assetKind, describe, EngineObject, F, type Json, publish, readFields, state } from '../core/index';
import type { FieldType } from '../csharp/compiler';
import { fail, ArgumentException } from '../csharp/lib/exceptions';
import { Obj } from '../csharp/runtime';
import type { Vector3Int } from '../math/index';
import type { Texture2D } from '../render/index';

/** One kind of block. Its number is its place in the block set. */
export class BlockType extends Obj {
  name = 'Block';
  /** 0 a cube, 1 a plant (two pictures that cross), 2 a torch (the middle of its picture, 2 pixels wide and 10 high). */
  shape = 0;
  /** 0 solid colour, 1 with holes, 2 see-through. */
  render = 0;
  /** Pictures for the top, the sides and the bottom. An empty one is taken from the others. */
  top: Texture2D | null = null; side: Texture2D | null = null; bottom: Texture2D | null = null;
  /** The top is turned at random, so that large areas don't look like a pattern. */
  turnTop = false;
  /** No faces between two of these, as with glass and water. */
  hideInside = false;
  /** Stops people and things. */
  solid = true;
  /** Its surface is a little lower, it moves, and rays go through it. */
  liquid = false;
  /** Light that it gives, from 0 to 15. */
  light = 0;
  /** Light that is lost in it, from 0 to 15. Solid cubes stop all light. */
  lightLoss = 0;
  // What these mean is up to the game's scripts.
  hardness = 1; tool = ''; drop = '';
  /** What can be seen on this side: `block.Picture(hit.normal)`. */
  Picture(side: Vector3Int): Texture2D | null { return this._picture(side.y > 0 ? 'top' : side.y < 0 ? 'bottom' : 'side'); }
  /** Takes over what this one doesn't have a picture for. */
  _picture(where: 'top' | 'side' | 'bottom'): Texture2D | null { const order = { top: [this.top, this.side, this.bottom], side: [this.side, this.top, this.bottom], bottom: [this.bottom, this.side, this.top] }[where]; return order.find(t => t && !t._dead) ?? null; }
}
publish('BlockType', BlockType);
const air = () => Object.assign(new BlockType(), { name: 'Air', solid: false });

export class BlockSet extends EngineObject {
  /** Number 0 is air: whatever it says there, it can't be seen or touched. */
  blocks: BlockType[] = [air()];
  /** Goes up when something changed. */
  _version = 1;
  get Count() { return this.blocks.length; }
  /** The number of a block, or -1 if there is none with this name. */
  Find(name: string): number { return this.blocks.findIndex(b => b.name === name); }
  Get(id: number): BlockType | null { return this.blocks[id] ?? null; }
  /** Shows what a script changed in `blocks`. */
  Apply() { this._version++; }
  _check(id: number): number { if (!(id >= 0 && id < this.blocks.length && Number.isInteger(id))) fail(ArgumentException, `There is no block number ${id} in '${this.name}'. It has numbers 0 to ${this.blocks.length - 1}.`); return id; }
  override _copy() { const s = new BlockSet(); s.blocks = this.blocks.map(b => Object.assign(new BlockType(), b)); return s; }
}
publish('BlockSet', BlockSet);

const NAMES = { shape: ['Cube', 'Plant', 'Torch'], render: ['Opaque', 'Cutout', 'Transparent'] };
export const BLOCK_FIELDS = [
  F.string('name'), F.ref('top', 'Texture2D', { tooltip: 'Picture for the top. The others use it too if they have none.' }), F.ref('side', 'Texture2D'), F.ref('bottom', 'Texture2D'),
  F.enum('shape', 'BlockShape', NAMES.shape, { tooltip: 'A cube, two crossed pictures, or a torch: the middle of its picture, 2 pixels wide and 10 high.' }), F.enum('render', 'BlockRender', NAMES.render, { tooltip: 'Opaque hides what is behind it. Cutout has holes. Transparent can be seen through.' }),
  F.bool('turnTop', { tooltip: 'Turns the top at random, so that large areas don’t look like a pattern.' }), F.bool('hideInside', { tooltip: 'No faces between two of these, as with glass and water.' }),
  F.bool('solid', { tooltip: 'Stops people and things.' }), F.bool('liquid', { tooltip: 'Its surface is a little lower and moves. Rays go through it.' }),
  F.int('light', { range: [0, 15], tooltip: 'Light that it gives. It reaches this many blocks.' }), F.int('lightLoss', { range: [0, 15], tooltip: 'Light that is lost in it. Opaque cubes stop all light.' }),
  F.float('hardness', { header: 'For the game’s scripts', min: 0 }), F.string('tool'), F.string('drop'),
];
const BLOCK: FieldType = { k: 'object', name: 'BlockType', id: 'BlockType', fields: BLOCK_FIELDS };
describe(BlockSet, { name: 'BlockSet', id: 'BlockSet', cls: BlockSet, doc: 'The kinds of blocks of a block world.', fields: [F.list('blocks', BLOCK, () => new BlockType(), { tooltip: 'Number 0 is air.' })] });
assetKind({
  type: 'BlockSet', ends: ['.blocks'], load(r, _, known) {
    const s = new BlockSet(); known(s);
    try { const j = JSON.parse(r.text || '{}') as Record<string, Json>; if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('not a block set'); readFields(s, j); } catch { state.engine.warn(`'${r.path}' is damaged and can't be read.`); }
    if (!s.blocks.length) s.blocks.push(air()); if (s.blocks.length > 255) { state.engine.warn(`'${r.path}' has ${s.blocks.length} blocks. Only the first 255 can be used.`); s.blocks.length = 255; }
  },
});
