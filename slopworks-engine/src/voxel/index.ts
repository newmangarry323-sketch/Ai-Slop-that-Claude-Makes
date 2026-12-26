// Worlds made of blocks.
import { component, Engine, F, publish, type System } from '../core/index';
import './blocks';
import { VoxelChunk } from './chunk';
import { VoxelGenerator } from './generator';
import { middle, VoxelHit, VoxelWorld } from './world';

/** Makes the world around the camera while one plays. */
class VoxelSystem implements System { constructor(private readonly engine: Engine) { } late() { for (const w of [...this.engine.scene.all(VoxelWorld)]) w._load(middle()); } }
Engine.parts.push(VoxelSystem);
component(VoxelWorld, {
  name: 'VoxelWorld', menu: 'Voxel/Voxel World', single: true, doc: 'A world of blocks. It is made around the camera by a script that extends VoxelGenerator, on the same object.', fields: [
    F.ref('blocks', 'BlockSet', { tooltip: 'The kinds of blocks it is made of.' }), F.int('viewDistance', { range: [1, 32], tooltip: 'How far one can see, in columns of 16 blocks. More takes more memory and a faster graphics card.' }), F.int('seed', { tooltip: 'The same number gives the same world.' }),
    F.bool('fadeAtEdge', { tooltip: 'Blocks fade into the sky where the world ends for now.' }), F.float('loadTime', { range: [0.5, 16], tooltip: 'So many milliseconds per frame go into new blocks. On a slow computer it becomes more by itself.' }), F.bool('previewInEditor', { tooltip: 'Shows the world in the Scene window as well, without playing.' }),
    F.enum('shadowCastingMode', 'ShadowCastingMode', ['Off', 'On', 'TwoSided', 'ShadowsOnly'], { header: 'Shadows' }),
  ],
});
for (const [name, cls] of Object.entries({ VoxelChunk, VoxelGenerator, VoxelHit })) publish(name, cls);

export * from './blocks'; export * from './chunk'; export * from './generator'; export * from './world';
