// Where the editor begins.
import { NoWebGL, ready } from '../engine';
import { App } from './app';
import { h } from './dom';
import { browserShelf, memoryShelf } from './store';

const page = h('div', { id: 'app' }), stop = (...text: string[]) => { page.replaceChildren(h('main', { class: 'stop' }, h('h1', {}, text[0]), text.slice(1).map(t => h('p', {}, t)))); };
/** Notes for the last moment before the page goes away. Some browsers don't allow any. */
function notes(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> { try { localStorage.setItem('slopworks:try', '1'); localStorage.removeItem('slopworks:try'); return localStorage; } catch { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: () => { throw new Error('no notes'); }, removeItem: k => { m.delete(k); } }; } }

async function run() {
  document.body.append(page); const test = document.createElement('canvas').getContext('webgl2'); if (!test) { stop('3D pictures aren’t possible here', 'The editor needs WebGL 2. Every current browser has it, but it can be switched off, or the graphics driver is too old.', 'Update the browser and the graphics driver, or try another browser. In the browser’s settings, “hardware acceleration” or “graphics acceleration” has to be on.'); return; } test.getExtension('WEBGL_lose_context')?.loseContext();
  await ready; let lasting = true; const shelf = await browserShelf().catch(e => { console.warn(e); lasting = false; return memoryShelf(); }), app = new App(page, shelf, notes(), lasting); Object.assign(window, { editor: app }); await app.go();
}
run().catch(e => { console.error(e); stop('The editor couldn’t start', e instanceof NoWebGL ? e.message : String(e instanceof Error ? e.message : e)); });
