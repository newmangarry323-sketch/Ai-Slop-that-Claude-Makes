// Turns a project into a finished game: one web page that needs nothing else, not even the internet.
import type { Project, ProjectFile } from '../core/index';
import type { Program } from '../csharp/host';
import type { Result } from '../csharp/index';

/** What the page carries besides the engine. player.ts reads it. */
export interface GameData { project: ProjectFile; program: Program; /** The first scene. */ scene: string }

const SPECIAL: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const plain = (s: string) => s.replace(/[&<>"]/g, c => SPECIAL[c]);
/** A script in a web page ends at the first `</script`, even inside a text. */
export const inside = (js: string) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
/** The little cube on the tab. */
export const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="#7cc44f" d="M8 1l6 3-6 3-6-3z"/><path fill="#8a5a3a" d="M2 4l6 3v8l-6-3z"/><path fill="#6b4329" d="M14 4L8 7v8l6-3z"/></svg>')}`;

/** `player`: the code made from player.ts. Throws if the game isn't ready, and says why. */
export function gamePage(project: Project, built: Result, player: string): string {
  const mistakes = built.diagnostics.filter(d => d.severity === 'error'); if (mistakes.length) throw new Error(mistakes.map(d => `${d.file}:${d.line} ${d.message}`).join('\n'));
  const scene = project.scenes()[0]; if (!scene) throw new Error('There is no scene yet that the game could start with.');
  const file = project.toJSON(), data: GameData = { project: { ...file, assets: file.assets.filter(a => !a.path.endsWith('.cs')) }, program: { scripts: built.scripts, types: built.types }, scene: scene.id }, title = plain(project.settings.title);
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="icon" href="${ICON}">
<style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #0b0d12; color: #dfe5f0; font: 16px system-ui, sans-serif }
#message { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; gap: 12px; padding: 24px; white-space: pre-line }
#message b { font-size: 28px; font-weight: 600 }
</style>
<body><div id="message"><b>${title}</b><span>Loading…</span></div>
<script type="application/json" id="game">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>${inside(player)}</script>
</body>
</html>
`;
}
