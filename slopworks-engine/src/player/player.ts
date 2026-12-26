// What runs in a finished game. See export.ts for the page around it.
import { connect } from '../csharp/host';
import { Engine, NoWebGL, Project, ready } from '../engine';
import type { GameData } from './export';
import { Stage } from './stage';

const box = document.getElementById('message')!, words = box.querySelector('span')!;
const say = (text: string) => { words.textContent = text; document.body.append(box); };
/** Where the browser keeps saved games. It can refuse, for example in private windows. */
function store(): Storage | null { try { return localStorage; } catch { return null; } }

async function run() {
  await ready; const data = JSON.parse(document.getElementById('game')!.textContent!) as GameData, engine = new Engine(new Project(data.project), { store: store() });
  // Mistakes in scripts can be read in the browser's console (F12).
  engine.on('log', l => console[l.level === 'log' ? 'log' : l.level === 'warning' ? 'warn' : 'error'](l.level === 'log' ? l.text : `${l.text}${l.file ? `\n  at ${l.file}:${l.line}` : ''}${l.stack ? `\n${l.stack}` : ''}`));
  connect(engine, data.program); await engine.project.prepare(); const stage = new Stage(document.body, engine, { whole: true });
  engine.on('quit', () => { stage.halt(); engine.stop(); stage.remove(); say('The game is over. Reload the page to play again.'); });
  document.addEventListener('visibilitychange', () => engine.tell('OnApplicationPause', document.hidden)); addEventListener('focus', () => engine.tell('OnApplicationFocus', true)); addEventListener('blur', () => engine.tell('OnApplicationFocus', false)); addEventListener('pagehide', () => engine.tell('OnApplicationQuit'));
  box.remove(); engine.start(data.scene); stage.run(); Object.assign(window, { game: engine, stage });
}
run().catch(e => { say(e instanceof NoWebGL ? e.message : `This game couldn't start.\n${e instanceof Error ? e.message : e}`); console.error(e); });
