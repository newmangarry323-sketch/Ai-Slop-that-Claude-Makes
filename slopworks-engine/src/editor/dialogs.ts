// Windows in front of the editor: building the game, the project's settings, shortcuts, and what this is.
import { type AssetRecord, plainName } from '../engine';
import { gamePage } from '../player/export';
import { type Child, dialog, h, iconButton, keys, say, toast } from './dom';
import type { Editor } from './editor';
import { save } from './files';
import { icon } from './icons';
import { playerCode } from './pack';

export const VERSION = '1.0';
const text = (value: string, more: object = {}) => h('input', { type: 'text', value, spellcheck: 'false', autocomplete: 'off', ...more }), row = (name: string, e: HTMLElement, tip = '') => h('label', { class: 'row', title: tip }, h('span', {}, name), e), size = (n: number) => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;

/** The scenes that are in the finished game, in their order. */
function sceneList(ed: Editor, start: string[]) {
  let list: { r: AssetRecord; on: boolean }[] = [...start.map(id => ed.project.record(id)).filter(r => !!r).map(r => ({ r, on: true })), ...ed.project.all().filter(r => r.path.endsWith('.scene') && !start.includes(r.id)).map(r => ({ r, on: false }))]; const el = h('ol', { class: 'scenes', 'aria-label': 'Scenes' });
  const draw = () => el.replaceChildren(...list.map((s, i) => { const name = plainName(s.r.path), first = list.find(x => x.on) === s, on = h('input', { type: 'checkbox', checked: s.on, 'aria-label': `${name} is in the game`, onchange: () => { s.on = on.checked; draw(); } }), go = (by: number) => { list = list.filter(x => x !== s); list.splice(i + by, 0, s); draw(); }; return h('li', {}, h('label', {}, on, icon('scene'), name), first && h('span', { class: 'more' }, 'The game starts here'), iconButton('back', `Move ${name} up`, () => go(-1), { class: 'tool up', disabled: i === 0 }), iconButton('back', `Move ${name} down`, () => go(1), { class: 'tool down', disabled: i === list.length - 1 })); })); draw();
  return { el, get: () => list.filter(s => s.on).map(s => s.r.id) };
}

/** Makes the finished game. */
export function buildDialog(ed: Editor) {
  if (ed.playing) ed.stop(); if (!ed.compile()) { toast('There are mistakes in the scripts. The Console shows them. A game can be built when they are gone.', { bad: true, about: 'scripts' }); return; }
  const s = ed.project.settings, title = text(s.title, { 'aria-label': 'Title', required: true }), author = text(s.author, { 'aria-label': 'Author' }), version = text(s.version, { 'aria-label': 'Version' }), scenes = sceneList(ed, s.scenes), note = h('p', { class: 'note', role: 'status' }, 'The game becomes one web page. It runs without the internet, and you can send it to anyone.');
  const make = async () => {
    const list = scenes.get(); if (!title.value.trim()) { say(note, 'The game needs a title.'); title.focus(); return null; } if (!list.length) { say(note, 'Choose at least one scene.'); return null; }
    ed.change('Build settings', () => { Object.assign(ed.project.settings, { title: title.value.trim(), author: author.value.trim(), version: version.value.trim(), scenes: list }); }); say(note, 'Building…'); try { return gamePage(ed.project, { diagnostics: ed.problems, ...ed.built }, await playerCode()); } catch (e) { say(note, (e as Error).message); return null; }
  };
  dialog('Build the game', [row('Title', title), row('Author', author), row('Version', version), h('div', { class: 'block' }, h('span', {}, 'Scenes'), scenes.el), note], [
    { text: 'Build and play', do: async () => { const w = open('', '_blank'), page = await make(); if (!page) { w?.close(); return false; } const url = URL.createObjectURL(new Blob([page], { type: 'text/html' })); if (w) w.location.href = url; else { say(note, 'The browser stopped the new window. Allow windows for this page, or use “Build”.'); return false; } return true; } },
    { text: 'Build', main: true, do: async () => { const page = await make(); if (!page) return false; const name = `${ed.project.settings.title.replace(/[/\\:*?"<>|]/g, ' ').trim()}.html`; save(name, page, 'text/html'); toast(`“${name}” is ready, ${size(new Blob([page]).size)}. Your browser puts it where downloads go.`); return true; } },
  ]);
}

/** Lines of text that can be added to and taken away from. */
function names(label: string, start: string[], fixed: (i: number) => boolean, most = Infinity) {
  let list = [...start]; const el = h('div', { class: 'names', role: 'group', 'aria-label': label }), draw = (focus = -1) => { el.replaceChildren(...list.map((t, i) => h('div', {}, h('span', { class: 'n' }, String(i)), text(t, { 'aria-label': `${label} ${i}`, disabled: fixed(i), onchange: (e: Event) => { list[i] = (e.target as HTMLInputElement).value.trim(); } }), !fixed(i) && iconButton('close', `Remove ${label.toLowerCase()} ${i}`, () => { if (most < Infinity && i < list.length - 1) list[i] = ''; else list.splice(i, 1); draw(); }))), list.length < most ? h('button', { type: 'button', class: 'small', onclick: () => { list.push(''); draw(list.length - 1); } }, icon('plus'), `Add ${label.toLowerCase()}`) : ''); if (focus >= 0) el.querySelectorAll('input')[focus]?.focus(); }; draw();
  return { el, get: () => list };
}
export function settingsDialog(ed: Editor, renamed: () => void) {
  const { project } = ed, s = project.settings, title = text(s.title, { 'aria-label': 'Title' }), author = text(s.author, { 'aria-label': 'Author' }), version = text(s.version, { 'aria-label': 'Version' }), pull = (s.gravity ?? [0, -9.81, 0]).map((n, i) => text(String(n), { 'aria-label': `Gravity ${'XYZ'[i]}`, inputmode: 'decimal' })), tags = names('Tag', s.tags, i => i < 6), layers = names('Layer', s.layers, i => i < 6, 32);
  dialog('Project settings', [row('Title', title, 'What the finished game is called'), row('Author', author), row('Version', version), h('div', { class: 'row' }, h('span', {}, 'Gravity'), h('div', { class: 'three' }, pull)), h('div', { class: 'columns' }, h('div', { class: 'block' }, h('span', {}, 'Tags'), h('p', {}, 'Names for kinds of objects. Scripts find them with GameObject.FindWithTag.'), tags.el), h('div', { class: 'block' }, h('span', {}, 'Layers'), h('p', {}, 'Groups for cameras, lights and rays. An object is in exactly one.'), layers.el))], [
    { text: 'Cancel' }, { text: 'Save', main: true, do: () => {
      const was = s.title, now = title.value.trim() || was; ed.change('Project settings', () => { Object.assign(project.settings, { title: now, author: author.value.trim(), version: version.value.trim(), tags: [...new Set(tags.get().filter(t => t))], layers: trimmed(layers.get()), gravity: pull.map((p, i) => { const n = Number(p.value.replace(',', '.')); return Number.isFinite(n) && p.value.trim() ? n : s.gravity?.[i] ?? 0; }) }); }); if (project.name === was && now !== was) { project.name = now; renamed(); }
    } },
  ], { wide: true });
}
const trimmed = (list: string[]) => { const out = [...list]; while (out.length > 6 && !out.at(-1)) out.pop(); return out; };

const SHORTCUTS: [string, [string, string][]][] = [
  ['Playing', [['Ctrl+P', 'Start or stop the game'], ['Ctrl+Shift+P', 'Pause'], ['Ctrl+Alt+P', 'One picture further'], ['Esc', 'Get the mouse back from the game']]],
  ['Scene window', [['Q W E R', 'Look around, move, turn, change the size'], ['F', 'Go to what is selected'], ['Right mouse button', 'Look around. With W A S D and Q E: fly, Shift is faster'], ['Middle mouse button', 'Move sideways'], ['Alt and left button', 'Turn around the middle'], ['Mouse wheel', 'Closer or farther away'], ['Ctrl while pulling', 'In whole steps']]],
  ['Everything', [['Ctrl+Z', 'Undo'], ['Ctrl+Y', 'Redo'], ['Ctrl+D', 'Duplicate'], ['Ctrl+C', 'Copy'], ['Ctrl+X', 'Cut'], ['Ctrl+V', 'Paste'], ['Del', 'Delete'], ['F2', 'Rename'], ['Ctrl+Shift+N', 'New empty object'], ['Ctrl+S', 'Save now. It also happens by itself'], ['Ctrl+B', 'Build the game']]],
  ['Code', [['Ctrl+Space', 'Suggestions'], ['F1', 'What the word under the cursor means'], ['Ctrl+F', 'Find'], ['Ctrl+H', 'Find and replace'], ['Ctrl+/', 'Turn lines into a note, or back'], ['Alt+↑ ↓', 'Move lines'], ['Ctrl+D', 'Repeat the line'], ['Tab', 'Move lines to the right, with Shift to the left']]],
];
export function shortcutsDialog() { dialog('Keyboard shortcuts', h('div', { class: 'columns shortcuts' }, SHORTCUTS.map(([name, all]) => h('section', {}, h('h3', {}, name), h('dl', {}, all.map(([k, what]) => [h('dt', {}, h('kbd', {}, keys(k))), h('dd', {}, what)]))))), [{ text: 'Close', main: true }], { wide: true }); }
export function aboutDialog() { const p = (...c: Child[]) => h('p', {}, ...c); dialog('About Slopworks Engine', [p(`Version ${VERSION}. A game engine and editor in one web page, with C# scripts that are compiled right here.`), p('It uses no other libraries. Physics, noise and the block world are written in Rust and run as WebAssembly, the rest is TypeScript.'), p('Everything stays on this computer: the editor never sends anything anywhere. Projects are kept in this browser, so save the important ones as files too.'), p('Free for everything, without any conditions (Unlicense).')], [{ text: 'Close', main: true }]); }
