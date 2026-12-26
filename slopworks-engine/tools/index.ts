// The tools that build.mjs uses. See there for what they do.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { font, letters } from './font';
import { models, skins } from './models';
import { Picture, toPng } from './png';
import { items, menus } from './sprites';
import { BLOCKS, cracks, effects } from './textures';
export { Project } from '../src/engine';
export { compileProject } from '../src/csharp/host';
export { gamePage } from '../src/player/export';
export { readFolder, writeFolder } from './folder';

/** Every picture, model and font of Slopcraft Z, by its path. */
export function art(): Record<string, Picture | Uint8Array> {
  const out: Record<string, Picture | Uint8Array> = {}, all = (folder: string, p: Record<string, Picture>) => { for (const [n, x] of Object.entries(p)) out[`${folder}/${n}.png`] = x; };
  all('Textures/Blocks', Object.fromEntries(Object.entries(BLOCKS).map(([n, draw]) => [n, draw()]))); all('Resources/Items', items()); all('Resources/Menus', menus(letters)); all('Textures/Creatures', skins()); all('Textures/Effects', effects());
  cracks().forEach((p, i) => { out[`Textures/Cracks/Crack ${i}.png`] = p; }); for (const [n, m] of Object.entries(models())) out[`Models/${n}.glb`] = m; out['Resources/Fonts/Slop.ttf'] = font('Slop'); return out;
}
export function drawAll(folder: string): number {
  const all = Object.entries(art()); for (const [path, x] of all) { const to = join(folder, path); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, x instanceof Picture ? toPng(x) : x); } return all.length;
}
