// The start screen: new projects, the ones that are there, and samples to look into.
import type { App } from './app';
import { ask, clear, h, iconButton, menu, toast } from './dom';
import { icon } from './icons';
import { STARTS } from './pack';
import type { Saved } from './store';

/** Letters as rows of cubes, from the top: # is a cube. */
const LETTERS: Record<string, string> = { S: '###/#../###/..#/###', L: '#../#../#../#../###', O: '###/#.#/#.#/#.#/###', P: '###/#.#/###/#../#..', W: '#...#/#...#/#.#.#/#.#.#/#####', R: '###/#.#/##./#.#/#.#', K: '#.#/#.#/##./#.#/#.#' };
/** The name of the engine, built from cubes. */
export function wordmark(word: string): SVGSVGElement {
  const S = 10, D = 4, cubes: [number, number][] = []; let x = 0; for (const l of word) { const rows = LETTERS[l].split('/'); rows.forEach((r, y) => [...r].forEach((c, i) => { if (c === '#') cubes.push([x + i, y]); })); x += rows[0].length + 1; }
  const has = new Set(cubes.map(c => c.join())), w = (x - 1) * S + D, hi = 5 * S + D, all = cubes.sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([c, r]) => {
    const l = c * S, t = r * S + D, top = !has.has(`${c},${r - 1}`), right = !has.has(`${c + 1},${r}`); return `<path class="front${(c * 7 + r * 5) % 4 === 0 ? ' b' : ''}" d="M${l} ${t}h${S}v${S}h-${S}z"/>${top ? `<path class="top" d="M${l} ${t}l${D}-${D}h${S}l-${D} ${D}z"/>` : ''}${right ? `<path class="side" d="M${l + S} ${t}l${D}-${D}v${S}l-${D} ${D}z"/>` : ''}`;
  }).join(''); const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${hi}`); s.setAttribute('class', 'wordmark'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', word[0] + word.slice(1).toLowerCase()); s.innerHTML = all; return s;
}
/** How long ago something was, in words. */
export function ago(time: number, now = Date.now()): string {
  const s = Math.max(0, (now - time) / 1000), n = (k: number, one: string) => { const v = Math.floor(s / k); return `${v} ${one}${v === 1 ? '' : 's'} ago`; }; return s < 60 ? 'just now' : s < 3600 ? n(60, 'minute') : s < 86400 ? n(3600, 'hour') : s < 86400 * 30 ? n(86400, 'day') : new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

export class Home {
  readonly el: HTMLElement; private readonly own = h('ul', { class: 'projects' }); private readonly part: HTMLElement;
  private readonly file = h('input', { type: 'file', accept: '.json', hidden: true, 'aria-label': 'Project file', onchange: () => { const f = this.file.files?.[0]; this.file.value = ''; if (f) void this.app.importFile(f); } });
  constructor(private readonly app: App) {
    const start = (id: string, name: string, about: string, look: Node, f: (e: HTMLElement) => void) => { const b = h('button', { type: 'button', class: 'start', title: about, onclick: () => { f(b); } }, h('span', { class: 'look' }, look), h('span', { class: 'what' }, name), h('span', { class: 'about' }, about)); b.dataset.start = id; return b; };
    const fresh = (id: string, name: string, about: string, look: Node) => start(id, name, about, look, () => ask(id ? `New project: ${name.toLowerCase()}` : 'New project', 'My game', 'Create', n => { void this.busy(app.create(id, n)); }));
    this.part = h('section', { 'aria-label': 'Your projects' }, h('h2', {}, 'Your projects'), this.own);
    this.el = h('main', { class: 'home' }, h('header', {}, h('h1', { 'aria-label': 'Slopworks Engine' }, wordmark('SLOPWORKS')), h('p', {}, 'Make 3D games with C# scripts, right here in the browser.'), h('button', { type: 'button', class: 'plain', onclick: () => this.file.click() }, icon('folder'), 'Open project file…'), this.file),
      !app.lasting && h('p', { class: 'warning', role: 'alert' }, icon('warning'), 'This browser doesn’t let the page save anything. Projects are gone when you close it, unless you save them as files: File, Save a copy as a file.'),
      h('div', { class: 'fresh' }, h('section', { 'aria-label': 'New project' }, h('h2', {}, 'New project'), h('div', { class: 'starts' }, fresh('', 'Empty', 'A camera and a sun. The rest is up to you.', icon('plus')), STARTS.filter(s => s.kind === 'template').map(s => fresh(s.id, s.name, s.about, picture(s.picture))))),
      h('section', { 'aria-label': 'Samples' }, h('h2', {}, 'Samples'), h('div', { class: 'starts' }, STARTS.filter(s => s.kind === 'sample').map(s => start(s.id, s.name, s.about, picture(s.picture), b => { b.setAttribute('aria-busy', 'true'); void this.busy(app.create(s.id)).finally(() => b.removeAttribute('aria-busy')); }))))), this.part);
  }
  /** Says so if something goes wrong. */
  private async busy(p: Promise<unknown>) { try { await p; } catch (e) { toast(`That didn’t work. ${e instanceof Error ? e.message : e}`, { bad: true }); } }
  /** The projects that are kept in this browser, the newest first. */
  async update() { const all = (await this.app.shelf.projects()).sort((a, b) => b.changed - a.changed); clear(this.own); this.part.hidden = !all.length; this.el.classList.toggle('known', all.length > 0); for (const p of all) this.own.append(this.project(p)); }
  private project(p: Saved) {
    const { app } = this, more = iconButton('more', `More about ${p.name}`, () => menu(more, [{ text: 'Open', do: () => app.open(p.id) }, { text: 'Rename…', do: () => ask('Rename project', p.name, 'Rename', n => void this.busy(app.rename(p, n))) }, { text: 'Duplicate', do: () => void this.busy(app.copy(p)) }, { text: 'Save a copy as a file', do: () => void this.busy(app.export(p.id)) }, '-', { text: 'Delete', bad: true, do: () => void this.busy(app.remove(p)) }]));
    return h('li', { oncontextmenu: (e: Event) => { e.preventDefault(); more.click(); } }, h('button', { type: 'button', class: 'project', onclick: () => app.open(p.id) }, h('span', { class: 'look' }, p.picture ? h('img', { src: p.picture, alt: '' }) : icon('scene')), h('span', { class: 'what' }, p.name), h('span', { class: 'about' }, `Changed ${ago(p.changed)}`)), more);
  }
}
const picture = (src: string): Node => src ? h('img', { src, alt: '' }) : icon('scene');
