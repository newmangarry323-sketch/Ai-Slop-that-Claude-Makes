// The tools that build.mjs uses. See there for what they do.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { font, letters } from './font';
import { models, skins } from './models';
import { Picture, toPng } from './png';
import { items, menus } from './sprites';
import { BLOCKS, cracks, effects, grid } from './textures';
export { Project } from '../src/engine';
export { compileProject } from '../src/csharp/host';
export { gamePage } from '../src/player/export';
export { editorPage } from '../src/editor/page';
export { readFolder, writeFolder } from './folder';

type Art = Record<string, Picture | Uint8Array>;
/** Every picture, model and font of Slopcraft Z, by its path. */
function slopcraft(): Art {
  const out: Record<string, Picture | Uint8Array> = {}, all = (folder: string, p: Record<string, Picture>) => { for (const [n, x] of Object.entries(p)) out[`${folder}/${n}.png`] = x; };
  all('Textures/Blocks', Object.fromEntries(Object.entries(BLOCKS).map(([n, draw]) => [n, draw()]))); all('Resources/Items', items()); all('Resources/Menus', menus(letters)); all('Textures/Creatures', skins()); all('Textures/Effects', effects());
  cracks().forEach((p, i) => { out[`Textures/Cracks/Crack ${i}.png`] = p; }); for (const [n, m] of Object.entries(models())) out[`Models/${n}.glb`] = m; out['Resources/Fonts/Slop.ttf'] = font('Slop'); return out;
}
const some = (...names: string[]): Art => Object.fromEntries(names.map(n => [`Textures/${n}.png`, BLOCKS[n]()]));
const DRAWN: Record<string, () => Art> = {
  'games/slopcraft': slopcraft, 'templates/first-person': () => ({ 'Textures/Grid.png': grid(), ...some('Crate') }),
  'templates/block-world': () => some('GrassTop', 'GrassSide', 'Dirt', 'Stone', 'Sand', 'Log', 'LogTop', 'Leaves', 'Planks', 'Glass', 'StoneBricks', 'Lamp'),
};
/** Everything in a project that is drawn by these tools. */
export const art = (project: string): Art => DRAWN[project]?.() ?? {};
export function drawAll(root: string): number { return Object.keys(DRAWN).reduce((n, project) => n + drawInto(join(root, project), art(project)), 0); }
function drawInto(folder: string, art: Art): number {
  const all = Object.entries(art); for (const [path, x] of all) { const to = join(folder, path); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, x instanceof Picture ? toPng(x) : x); } return all.length;
}
