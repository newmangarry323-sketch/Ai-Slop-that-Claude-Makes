// Undo and redo. A step remembers how things were before and after it, so it can be taken back whatever it was.
import type { AssetRecord, SceneData } from '../core/index';

/** One file of the project, before and after. `null`: it wasn't there. */
export interface FileChange { id: string; before: AssetRecord | null; after: AssetRecord | null }
export interface Step {
  /** What was done, for the menu: 'Move'. */
  name: string;
  scene?: [before: SceneData, after: SceneData]; files?: FileChange[];
  /** What was selected before and after it. */
  picked?: [string[], string[]];
  /** Steps with the same key, one right after the other, become one: like typing a number, digit by digit. */
  key?: string;
}

export class History {
  done: Step[] = []; undone: Step[] = [];
  private open = false;
  constructor(private readonly most = 200) { }

  /** What undo would take back, and what redo would do again. */
  get next(): Step | undefined { return this.done[this.done.length - 1]; }
  get again(): Step | undefined { return this.undone[this.undone.length - 1]; }

  push(s: Step) {
    const last = this.next, together = this.open && !!s.key && last?.key === s.key && !this.undone.length; this.undone = []; this.open = !!s.key;
    if (!together) { this.done.push(s); if (this.done.length > this.most) this.done.shift(); return; }
    if (s.scene) last!.scene = [last!.scene?.[0] ?? s.scene[0], s.scene[1]]; if (s.picked) last!.picked = [last!.picked?.[0] ?? s.picked[0], s.picked[1]];
    for (const f of s.files ?? []) { const old = (last!.files ??= []).find(o => o.id === f.id); if (old) old.after = f.after; else last!.files!.push(f); }
  }
  /** What comes next is a step of its own, even with the same key. */
  seal() { this.open = false; }
  undo(): Step | null { this.open = false; const s = this.done.pop(); if (!s) return null; this.undone.push(s); return s; }
  redo(): Step | null { this.open = false; const s = this.undone.pop(); if (!s) return null; this.done.push(s); return s; }
}
