// The editor as a whole: the start screen, or the project that is open. The address says which: #project=<id>.
import { newId, Project, type ProjectFile, type Store } from '../engine';
import { clear, dialog, toast } from './dom';
import { save } from './files';
import { Home } from './home';
import { STARTS, startOf } from './pack';
import { emptyProject } from './start';
import { load, type Saved, type Shelf } from './store';
import { Workspace } from './workspace';

export const END = '.slopworks.json';
const fileName = (name: string) => name.replace(/[/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim() || 'Project';

export class App {
  workspace: Workspace | null = null; private home: Home | null = null; private busy: Promise<void> = Promise.resolve();
  /** `lasting`: false if everything is gone when the page is closed, because the browser doesn't let it save anything. */
  constructor(readonly root: HTMLElement, readonly shelf: Shelf, readonly notes: Store, readonly lasting: boolean) {
    addEventListener('hashchange', () => void this.go()); addEventListener('beforeunload', e => { if (this.workspace && !this.workspace.away() || !lasting && this.workspace) e.preventDefault(); }); addEventListener('pagehide', () => this.workspace?.away());
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.workspace?.saver.flush(); });
    // Files from the computer can be dropped anywhere.
    addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }); addEventListener('drop', e => { const all = [...e.dataTransfer?.files ?? []]; if (!all.length) return; e.preventDefault(); const projects = all.filter(f => f.name.endsWith(END)), rest = all.filter(f => !projects.includes(f)); for (const f of projects) void this.importFile(f); if (rest.length) if (this.workspace) void this.workspace.files.import(rest); else toast('Open a project first. Then drop the files into it.'); });
  }

  /** Follows the address. One step after the other. */
  go(): Promise<void> { return this.busy = this.busy.then(() => this.follow()).catch(e => { console.error(e); toast(`That didn’t work: ${e instanceof Error ? e.message : e}`, { bad: true }); }); }
  private async follow() {
    const id = new URLSearchParams(location.hash.slice(1)).get('project'), now = this.workspace; if (now && now.saver.info.id === id || !now && !id && this.home) return; if (now && !await now.leave()) { history.replaceState(null, '', `#project=${now.saver.info.id}`); return; }
    const found = id ? await load(this.shelf, this.notes, id) : null; if (now) { now.close(); this.workspace = null; } if (id && !found) { toast('This project isn’t in this browser. It may have been deleted, or it is in another one.', { bad: true }); history.replaceState(null, '', location.pathname + location.search); }
    clear(this.root); this.home = null; if (!found) { document.title = 'Slopworks Engine'; this.home = new Home(this); this.root.append(this.home.el); await this.home.update(); return; } await found.project.prepare(); this.workspace = new Workspace(this, found); this.workspace.begin();
  }
  /** Shows a project. */
  open(id: string) { location.hash = `project=${id}`; }
  /** For the Windows program: may the window be closed? Saves what is left, and asks if that isn't possible. */
  async quit(): Promise<boolean> { return !this.workspace || this.workspace.leave(); }
  close() { history.pushState(null, '', location.pathname + location.search); void this.go(); }

  // --- projects ------------------------------------------------------------------------------------------------

  /** Another name if there already is a project with this one. */
  private async free(name: string): Promise<string> { const taken = new Set((await this.shelf.projects()).map(p => p.name)); if (!taken.has(name)) return name; let n = 2; while (taken.has(`${name} ${n}`)) n++; return `${name} ${n}`; }
  /** Keeps a project in the browser, and gives back what is known about it. */
  async add(project: Project, more: Partial<Saved> = {}): Promise<Saved> { const info: Saved = { id: newId(), name: project.name, settings: project.settings, changed: Date.now(), ...more }; await this.shelf.write({ project: info, files: project.all(), gone: [] }); void navigator.storage?.persist?.().catch(() => { }); return info; }
  /** A new project from a template, a sample, or nothing. */
  async create(from: string, name?: string) { const start = STARTS.find(s => s.id === from), project = start ? new Project(await startOf(from)) : emptyProject(name ?? 'My game'), called = await this.free(name ?? start?.name ?? 'My game'); project.name = called; if (name) project.settings.title = name; this.open((await this.add(project)).id); }
  async importFile(file: File) {
    let project: Project; try { project = new Project(JSON.parse(await file.text()) as ProjectFile); } catch (e) { toast(`“${file.name}” can’t be opened. ${e instanceof SyntaxError ? 'It is damaged, or it isn’t a project at all.' : (e as Error).message} ${this.workspace ? 'The project that is open here wasn’t touched.' : ''}`.trim(), { bad: true }); return; }
    project.name = await this.free(project.name || file.name.slice(0, -END.length)); try { this.open((await this.add(project)).id); } catch (e) { toast(`“${project.name}” can’t be kept here. ${(e as Error).message}`, { bad: true }); }
  }
  /** A project as one file, to keep it or to give it to someone. */
  async export(id: string) { const project = this.workspace?.saver.info.id === id ? this.workspace.ed.project : (await load(this.shelf, this.notes, id))?.project; if (project) save(`${fileName(project.name)}${END}`, JSON.stringify(project.toJSON(), null, 1), 'application/json'); }
  async rename(p: Saved, name: string) { if (!name.trim() || name === p.name) return; if (p.settings.title === p.name) p.settings.title = name; p.name = name; await this.shelf.write({ project: p, files: [], gone: [] }); await this.home?.update(); }
  async copy(p: Saved) { await this.shelf.write({ project: { ...p, id: newId(), name: await this.free(p.name), changed: Date.now() }, files: await this.shelf.read(p.id), gone: [] }); await this.home?.update(); }
  async remove(p: Saved) { const files = await this.shelf.read(p.id); await this.shelf.remove(p.id); await this.home?.update(); toast(`Deleted “${p.name}”.`, { button: 'Undo', do: () => void this.shelf.write({ project: p, files, gone: [] }).then(() => this.home?.update()) }); }

  /** Asks what to do when a project can't be saved. True: go on without it. */
  unsaved(w: Workspace): Promise<boolean> { return new Promise(ok => dialog(`“${w.ed.project.name}” couldn’t be saved`, [w.saver.error || 'The browser didn’t say why.'], [{ text: 'Save it as a file', main: true, do: () => { void this.export(w.saver.info.id); ok(false); } }, { text: 'Leave without saving', bad: true, do: () => ok(true) }, { text: 'Stay here', do: () => ok(false) }], { done: () => ok(false) })); }
  get ed() { return this.workspace?.ed; }
  get viewport() { return this.workspace?.viewport; }
}
