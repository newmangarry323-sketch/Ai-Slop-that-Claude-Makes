// A project as a folder of files, which is how the games in games/ are kept. The editor uses one file for everything instead.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fromBase64, isText, type ProjectFile, toBase64 } from '../src/core/project';
import { jsonText } from '../src/core/values';

/** What stands in project.json. `files`: only those with an id that isn't simply their path, or with import settings. */
type Head = Omit<ProjectFile, 'assets'> & { files?: Record<string, { id?: string; meta?: ProjectFile['assets'][number]['meta'] }> };

function head(folder: string): Head {
  const file = join(folder, 'project.json'); if (!existsSync(file)) throw new Error(`${folder} has no project.json, so it isn't a project.`);
  try { return JSON.parse(readFileSync(file, 'utf8')) as Head; } catch (e) { throw new Error(`${file} is damaged: ${(e as Error).message}`); }
}
/** Notes for people, such as README.md at the top, don't belong to the game. */
const ours = (path: string) => path !== 'project.json' && path !== 'README.md' && !path.split('/').some(p => p.startsWith('.'));
const list = (folder: string) => (readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => relative(folder, join(f.parentPath, f.name)).replaceAll('\\', '/'))).filter(ours).sort();

export function readFolder(folder: string): ProjectFile {
  const { files = {}, ...rest } = head(folder);
  return { ...rest, assets: list(folder).map(path => { const own = files[path], b = readFileSync(join(folder, path)); return { id: own?.id ?? path, path, ...own?.meta ? { meta: own.meta } : {}, ...isText(path) ? { text: b.toString('utf8').replaceAll('\r\n', '\n') } : { base64: toBase64(b) } }; }) };
}
/** Files that are in the folder but no longer in the project are deleted. Returns what was written. */
export function writeFolder(folder: string, p: ProjectFile): string[] {
  const { assets, ...rest } = p, paths = new Set(assets.map(a => a.path)), files: NonNullable<Head['files']> = {}; mkdirSync(folder, { recursive: true });
  for (const old of list(folder)) if (!paths.has(old)) rmSync(join(folder, old));
  for (const a of assets) { const to = join(folder, a.path); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, a.base64 !== undefined ? fromBase64(a.base64) : a.text ?? ''); if (a.id !== a.path || a.meta) files[a.path] = { ...a.id !== a.path ? { id: a.id } : {}, ...a.meta ? { meta: a.meta } : {} }; }
  writeFileSync(join(folder, 'project.json'), jsonText({ ...rest, ...Object.keys(files).length ? { files } : {} })); return ['project.json', ...paths];
}
