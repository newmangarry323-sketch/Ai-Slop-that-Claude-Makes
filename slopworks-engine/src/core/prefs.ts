// Values that are remembered after the game is closed: settings, high scores, saved worlds.
import { state } from './object';

/** Where they are kept. The browser's `localStorage` fits. */
export interface Store { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

export class Prefs {
  private values: Record<string, number | string> | null = null;
  private changed = false;
  /** `key`: one per game, so that games on the same website don't mix. */
  constructor(private readonly store: Store | null, private readonly key: string) { }
  private get all() { if (!this.values) { this.values = {}; try { Object.assign(this.values, JSON.parse(this.store?.getItem(this.key) ?? '{}')); } catch { /* damaged or not allowed: start empty */ } } return this.values; }
  get(key: string) { return Object.prototype.hasOwnProperty.call(this.all, key) ? this.all[key] : undefined; }
  set(key: string, v: number | string) { this.all[key] = v; this.changed = true; }
  remove(key: string) { delete this.all[key]; this.changed = true; }
  clear() { this.values = {}; this.changed = true; }
  /** Writes what changed. Returns false when there is no room. */
  save(): boolean { if (!this.changed) return true; this.changed = false; try { this.store?.setItem(this.key, JSON.stringify(this.all)); return true; } catch { return false; } }
}

const prefs = () => state.engine.prefs;
const number = (key: string, or: number) => { const v = prefs().get(key); return typeof v === 'number' ? v : or; };
export class PlayerPrefs {
  static GetInt(key: string, or = 0) { return Math.trunc(number(key, or)); }
  static GetFloat(key: string, or = 0) { return number(key, or); }
  static GetString(key: string, or = '') { const v = prefs().get(key); return typeof v === 'string' ? v : or; }
  static SetInt(key: string, v: number) { prefs().set(key, v); }
  static SetFloat(key: string, v: number) { prefs().set(key, v); }
  static SetString(key: string, v: string | null) { prefs().set(key, v ?? ''); }
  static HasKey(key: string) { return prefs().get(key) !== undefined; }
  static DeleteKey(key: string) { prefs().remove(key); }
  static DeleteAll() { prefs().clear(); }
  static Save() { if (!prefs().save()) state.engine.warn('There is no room left to save. The browser allows a few megabytes per website.'); }
}
