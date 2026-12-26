// What the build packed into this page: templates and samples to begin with, and the player that every finished game carries.
import packedPlayer from 'packed:player';
import packedProjects from 'packed:projects';
import { fromBase64, type ProjectFile } from '../engine';

const open = (s: string) => new Response(new Blob([fromBase64(s).slice()]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
export const STARTS = packedProjects.map(({ data: _, ...p }) => p);
export const startOf = async (id: string) => JSON.parse(await open(packedProjects.find(p => p.id === id)!.data)) as ProjectFile;
let code: Promise<string> | null = null;
export const playerCode = () => code ??= open(packedPlayer);
