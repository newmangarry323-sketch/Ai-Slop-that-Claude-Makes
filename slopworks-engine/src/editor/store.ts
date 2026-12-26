// Where projects are kept: in the browser's own database, on this computer. Every change saves itself a moment later.
import { type AssetRecord, fromBase64, type Json, Project, type ProjectSettings, type Store, toBase64 } from '../core/index';

/** What is known about a project without opening it. */
export interface Saved {
  id: string; name: string; settings: ProjectSettings;
  /** When something in it was changed last. */
  changed: number;
  /** A small picture for the list of projects. */
  picture?: string;
  /** How the editor was left: the open scene, the camera, the tabs. */
  view?: Json;
}
export interface Changes { project: Saved; files: AssetRecord[]; gone: string[] }
/** A place for projects. */
export interface Shelf {
  projects(): Promise<Saved[]>;
  read(project: string): Promise<AssetRecord[]>;
  /** Writes all of it, or nothing. */
  write(c: Changes): Promise<void>;
  remove(project: string): Promise<void>;
}

/** Only until the page is closed. For browsers that don't let the page save anything. */
export function memoryShelf(): Shelf {
  const all = new Map<string, Saved>(), files = new Map<string, Map<string, AssetRecord>>();
  return {
    projects: async () => [...all.values()], read: async id => [...files.get(id)?.values() ?? []].map(r => ({ ...r })), remove: async id => { all.delete(id); files.delete(id); },
    write: async c => { all.set(c.project.id, structuredClone(c.project)); const f = files.get(c.project.id) ?? new Map<string, AssetRecord>(); files.set(c.project.id, f); for (const r of c.files) f.set(r.id, { ...r }); for (const id of c.gone) f.delete(id); },
  };
}

/** The browser's database. It is there again the next time, also without the internet. */
export async function browserShelf(): Promise<Shelf> {
  const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), open = indexedDB.open('slopworks', 1);
  open.onupgradeneeded = () => { open.result.createObjectStore('projects', { keyPath: 'id' }); open.result.createObjectStore('files'); };
  const db = await wait(open), range = (id: string) => IDBKeyRange.bound(id + '/', id + '0', false, true); // 0 comes right after / in the alphabet
  const change = (f: (projects: IDBObjectStore, files: IDBObjectStore) => void) => new Promise<void>((ok, no) => {
    const t = db.transaction(['projects', 'files'], 'readwrite'), failed = () => no(new Error(t.error?.name === 'QuotaExceededError' ? 'The browser has no room left for it. Delete projects that you don’t need, or make room on the disk.' : t.error?.message ?? 'The browser stopped it.'));
    t.oncomplete = () => ok(); t.onerror = failed; t.onabort = failed; f(t.objectStore('projects'), t.objectStore('files'));
  });
  return {
    projects: () => wait(db.transaction('projects').objectStore('projects').getAll() as IDBRequest<Saved[]>), read: id => wait(db.transaction('files').objectStore('files').getAll(range(id)) as IDBRequest<AssetRecord[]>),
    write: c => change((projects, files) => { projects.put(c.project); for (const r of c.files) files.put(r, `${c.project.id}/${r.id}`); for (const id of c.gone) files.delete(`${c.project.id}/${id}`); }), remove: id => change((projects, files) => { projects.delete(id); files.delete(range(id)); }),
  };
}

// The database needs a moment to write, and a page that is being closed doesn't get one. So the last changes are noted in a second place that takes them at once.
const noteOf = (id: string) => 'slopworks:unsaved:' + id;
interface Note { project: Saved; files: (Omit<AssetRecord, 'bytes'> & { base64?: string })[]; gone: string[] }

/** Opens a project. If the page was closed before everything was saved, the rest is in the notes and is put in. */
export async function load(shelf: Shelf, notes: Store, id: string): Promise<{ info: Saved; project: Project } | null> {
  let info = (await shelf.projects()).find(p => p.id === id); if (!info) return null; const files = new Map((await shelf.read(id)).map(r => [r.id, r])); let note: Note | null = null;
  try { const n = JSON.parse(notes.getItem(noteOf(id)) ?? 'null') as Note | null; if (n && Array.isArray(n.files) && Array.isArray(n.gone) && n.project?.id === id) note = n; } catch { /* not readable, so it's of no use */ }
  if (note) { const c: Changes = { project: note.project, files: note.files.map(({ base64, ...r }) => base64 === undefined ? r : { ...r, bytes: fromBase64(base64) }), gone: note.gone }; for (const r of c.files) files.set(r.id, r); for (const g of c.gone) files.delete(g); info = c.project; await shelf.write(c); }
  notes.removeItem(noteOf(id)); const project = new Project({ format: 1, name: info.name, settings: info.settings, assets: [] }); for (const r of files.values()) if (r.bytes || r.text !== undefined) project.add(r.path, r.bytes ?? r.text!, r.id, r.meta); return { info, project };
}

export type SaveState = 'saved' | 'waiting' | 'saving' | 'failed';
/** Watches a project and saves what changes. */
export class Saver {
  state: SaveState = 'saved'; error = '';
  /** Told when the state changes. */
  changed: () => void = () => { };
  private files = new Set<string>(); private gone = new Set<string>(); private main = false; private view = false; private noted = false; private timer: ReturnType<typeof setTimeout> | undefined;
  private busy: { files: Set<string>; gone: Set<string>; done: Promise<void> } | null = null;
  constructor(private readonly shelf: Shelf, private readonly notes: Store, private readonly project: Project, readonly info: Saved, private readonly delay = 350) {
    project.changed = (r, what) => { if (what === 'removed') { this.files.delete(r.id); this.gone.add(r.id); } else { this.files.add(r.id); this.gone.delete(r.id); } this.touch(); };
  }

  /** The name, the settings or the picture of the project changed. */
  touch() { this.main = true; if (!this.busy) this.set('waiting'); this.plan(this.delay); }
  /** Remembers how the editor looks. That's no change of the project. */
  note(view: Json) { if (JSON.stringify(view) === JSON.stringify(this.info.view)) return; this.info.view = view; this.view = true; if (!this.main) this.plan(this.delay * 4); }
  private set(s: SaveState) { if (s === this.state) return; this.state = s; this.changed(); }
  private plan(ms: number) { clearTimeout(this.timer); this.timer = setTimeout(() => void this.flush(), ms); }

  /** Saves now. Comes back when everything is saved, or when that failed. */
  async flush(): Promise<void> {
    clearTimeout(this.timer); while (this.busy) await this.busy.done; if (!this.main && !this.view) return;
    const { files, gone, main } = this; this.files = new Set(); this.gone = new Set(); this.main = this.view = false; if (main) { this.info.changed = Date.now(); this.set('saving'); }
    const work = this.shelf.write({ project: this.about(), files: [...files].map(id => this.project.record(id)).filter(r => !!r).map(r => ({ ...r })), gone: [...gone] }).then(() => {
      this.busy = null; this.error = ''; if (this.noted) { this.noted = false; this.notes.removeItem(noteOf(this.info.id)); }
      if (this.main) { this.set('waiting'); this.plan(this.delay); } else this.set('saved');
    }, (e: Error) => {
      // Everything is still to do, except for what changed again since then.
      this.busy = null; this.error = e.message; this.main ||= main; this.view = true; for (const id of files) if (!this.gone.has(id)) this.files.add(id); for (const id of gone) if (!this.files.has(id)) this.gone.add(id); this.set('failed'); this.plan(5000);
    });
    this.busy = { files, gone, done: work }; await work;
  }
  private about(): Saved { const { info: i, project: p } = this; return { ...i, name: p.name, settings: structuredClone(p.settings) }; }

  /** The page is going away. Notes what isn't saved yet, and says whether that worked. If not, the page has to ask before it closes. */
  leave(): boolean {
    if (!this.main && !this.view && !this.busy) return true; const files = new Set([...this.busy?.files ?? [], ...this.files]), gone = new Set([...this.busy?.gone ?? [], ...this.gone]);
    const n: Note = { project: this.about(), files: [...files].map(id => this.project.record(id)).filter(r => !!r).map(({ bytes, ...r }) => bytes ? { ...r, base64: toBase64(bytes) } : r), gone: [...gone].filter(id => !this.project.record(id)) };
    try { this.notes.setItem(noteOf(this.info.id), JSON.stringify(n)); this.noted = true; return true; } catch { return !this.main && !this.busy; }
  }
  /** Stops watching. */
  end() { clearTimeout(this.timer); this.project.changed = () => { }; this.changed = () => { }; this.main = this.view = false; }
}
