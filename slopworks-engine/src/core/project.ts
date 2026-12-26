// A project: its files, and the things they turn into (pictures, materials, prefabs…).
import type { EngineObject } from './object';
import type { Json } from './values';

export interface AssetRecord { id: string; path: string; /** What is in the file: text, or bytes for pictures and sounds. */ text?: string; bytes?: Uint8Array; /** Import settings. */ meta?: Record<string, Json> }
export interface ProjectSettings {
  /** What the game is called. */
  title: string; author: string; version: string;
  /** The scenes in a build, by id. The game starts with the first. */
  scenes: string[];
  tags: string[]; layers: string[];
  gravity: [number, number, number];
  /** Folders, also those without a file in them. */
  folders?: string[];
}
/** A whole project in one piece, the way it is saved and put into a finished game. */
export interface ProjectFile { format: 1; name: string; settings: ProjectSettings; assets: { id: string; path: string; text?: string; base64?: string; meta?: Record<string, Json> }[] }

/** What the engine can do with files of one kind. */
export interface AssetKind {
  /** The class of what comes out, by the name scripts use. */
  type: string;
  /** File name endings, with the dot. */
  ends: string[];
  /** Makes the object. It has to call `known` before it asks for other assets, because those may point back. */
  load(r: AssetRecord, p: Project, known: (o: EngineObject) => void): void;
  /** For things that take a moment, like unpacking a picture. Runs before anything is loaded. */
  prepare?(r: AssetRecord, p: Project): Promise<void>;
  /** Scripts can't change these, so one copy lasts for as long as the project is open. */
  lasting?: boolean;
}
const kinds: AssetKind[] = [];
export function assetKind(k: AssetKind) { kinds.push(k); }
export const kindOf = (path: string): AssetKind | null => kinds.find(k => k.ends.some(e => path.toLowerCase().endsWith(e))) ?? null;

const TEXT = ['.cs', '.scene', '.prefab', '.asset', '.mat', '.physmat', '.sound', '.blocks', '.obj', '.txt', '.json', '.csv', '.md'];
/** Is what's in this file text? Everything else is kept as bytes. */
export const isText = (path: string) => TEXT.some(e => path.toLowerCase().endsWith(e));

const builtins = new Map<string, { make(): EngineObject; lasting: boolean }>();
/** Something every project has, like the cube. Its id starts with `builtin:`. `lasting`: scripts can't change it. */
export function builtin(name: string, make: () => EngineObject, lasting = false) { builtins.set('builtin:' + name, { make, lasting }); }
export const builtinIds = () => [...builtins.keys()];

export const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
/** `Prefabs/Coin.prefab` is called Coin. */
export const plainName = (path: string) => { const f = fileName(path), dot = f.lastIndexOf('.'); return dot > 0 ? f.slice(0, dot) : f; };
export const LAYERS = ['Default', 'TransparentFX', 'Ignore Raycast', '', 'Water', 'UI'];
const defaults = (): ProjectSettings => ({ title: 'My game', author: '', version: '1.0', scenes: [], tags: ['Untagged', 'Player', 'Enemy', 'MainCamera', 'Respawn', 'Finish'], layers: [...LAYERS], gravity: [0, -9.81, 0] });

export class Project {
  name = 'My game';
  settings = defaults();
  private readonly files = new Map<string, AssetRecord>();
  private readonly loaded = new Map<string, EngineObject | null>();
  /** Told about every change of a file. */
  changed: (r: AssetRecord, what: 'added' | 'written' | 'moved' | 'removed') => void = () => { };

  constructor(from?: ProjectFile) {
    if (!from) return;
    if (from.format !== 1 || !Array.isArray(from.assets)) throw new Error('This is not a Slopworks project, or it was made by a newer version.');
    this.name = from.name; this.settings = { ...defaults(), ...from.settings };
    for (const a of from.assets) this.files.set(a.id, { id: a.id, path: a.path, ...a.meta ? { meta: a.meta } : {}, ...a.base64 !== undefined ? { bytes: fromBase64(a.base64) } : { text: a.text ?? '' } });
  }
  toJSON(): ProjectFile {
    return { format: 1, name: this.name, settings: this.settings, assets: this.all().map(r => ({ id: r.id, path: r.path, ...r.meta ? { meta: r.meta } : {}, ...r.bytes ? { base64: toBase64(r.bytes) } : { text: r.text ?? '' } })) };
  }

  // --- files ------------------------------------------------------------------------------

  all(): AssetRecord[] { return [...this.files.values()].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0); }
  record(id: string) { return this.files.get(id); }
  at(path: string) { for (const r of this.files.values()) if (r.path === path) return r; return undefined; }
  /** Adds a number to the name if there already is a file there. */
  free(path: string): string { if (!this.at(path)) return path; const dot = path.lastIndexOf('.'), end = dot > path.lastIndexOf('/') ? path.slice(dot) : '', start = path.slice(0, path.length - end.length); for (let n = 1; ; n++) { const p = `${start} ${n}${end}`; if (!this.at(p)) return p; } }
  add(path: string, content: string | Uint8Array, id = newId(), meta?: AssetRecord['meta']): AssetRecord {
    const r: AssetRecord = { id, path: this.free(path), ...typeof content === 'string' ? { text: content } : { bytes: content }, ...meta ? { meta } : {} };
    this.files.set(id, r); this.loaded.delete(id); this.changed(r, 'added'); return r;
  }
  /** `keep`: what was loaded from the file already has these changes. */
  write(id: string, content: string | Uint8Array, keep = false) {
    const r = this.files.get(id); if (!r) return; if (typeof content === 'string') r.text = content; else r.bytes = content;
    if (!keep) this.drop(id); this.changed(r, 'written');
  }
  move(id: string, path: string) { const r = this.files.get(id); if (!r || r.path === path) return; r.path = this.free(path); const o = this.loaded.get(id); if (o) o._name = plainName(r.path); this.changed(r, 'moved'); }
  remove(id: string) { const r = this.files.get(id); if (!r) return; this.files.delete(id); this.drop(id); this.changed(r, 'removed'); }
  /** Puts a file in as it is here, whether it was there before or not. */
  put(r: AssetRecord) { const had = this.files.has(r.id); this.drop(r.id); this.files.set(r.id, { ...r }); this.changed(this.files.get(r.id)!, had ? 'written' : 'added'); }
  /** What was made from these files is made again when it is needed next. */
  renew(ids: Iterable<string>) { for (const id of ids) this.drop(id); }
  scenes(): AssetRecord[] { const listed = this.settings.scenes.map(id => this.files.get(id)).filter((r): r is AssetRecord => !!r); return [...listed, ...this.all().filter(r => r.path.endsWith('.scene') && !listed.includes(r))]; }
  scripts(): AssetRecord[] { return this.all().filter(r => r.path.endsWith('.cs')); }

  // --- what is in them -----------------------------------------------------------------------

  /** Gets slow files ready: pictures, sounds, models. */
  async prepare() { await Promise.all(this.all().map(r => kindOf(r.path)?.prepare?.(r, this))); }
  /** Something inside a file, such as one of the meshes of a model. Its id is that of the file, with the name behind a #. */
  addPart(id: string, name: string, o: EngineObject) { o._asset = `${id}#${name}`; this.loaded.set(o._asset, o); }
  /** What was found inside a file, such as the meshes of a model, with its name. */
  parts(id: string): [name: string, part: EngineObject][] { this.get(id); return [...this.loaded].filter(([k, o]) => o && k.startsWith(id + '#')).map(([k, o]) => [k.slice(id.length + 1), o!]); }
  /** The object a file stands for. The same one every time. */
  get(id: string): EngineObject | null {
    const hash = id.indexOf('#'); if (hash > 0) { const have = this.loaded.get(id); if (have && !have._dead) return have; this.loaded.delete(id.slice(0, hash)); this.get(id.slice(0, hash)); return this.loaded.get(id) ?? null; }
    const have = this.loaded.get(id); if (have !== undefined && !have?._dead) return have;
    const known = (o: EngineObject) => { o._asset = id; this.loaded.set(id, o); }, make = builtins.get(id), r = this.files.get(id);
    this.loaded.set(id, null);
    if (make) { const o = make.make(); o._name ||= id.slice(8); known(o); } else if (r) kindOf(r.path)?.load(r, this, o => { o._name = plainName(r.path); known(o); });
    return this.loaded.get(id) ?? null;
  }
  /** Finds one by path: inside a folder called Resources, or from the top of the project. The ending can be left out. */
  find(path: string, fits: (o: EngineObject) => boolean): EngineObject | null {
    const want = path.toLowerCase(), here = (p: string) => { const s = p.toLowerCase(), bare = s.replace(/\.[^./]*$/, ''); return [s, bare].some(x => x === want || x.endsWith('resources/' + want)); };
    for (const r of this.all()) if (here(r.path)) { const o = this.get(r.id); if (o && fits(o)) return o; }
    return null;
  }
  /** Forgets everything scripts may have changed, so that the next play starts from the files. */
  forget() { for (const [id, o] of [...this.loaded]) { const r = this.files.get(id.replace(/#.*/, '')); if (!o || !(r ? kindOf(r.path)?.lasting : builtins.get(id)?.lasting)) this.drop(id); } }
  private drop(id: string) { for (const k of [id, ...[...this.loaded.keys()].filter(k => k.startsWith(id + '#'))]) { const o = this.loaded.get(k); this.loaded.delete(k); o?._dispose(); } }
}

/** Ids are random, so that projects can be mixed without mixing up their files. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('');

export function toBase64(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
export function fromBase64(s: string): Uint8Array { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }
