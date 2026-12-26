// A scene: the objects that exist right now, and quick lists of their components.
import type { Component, MonoBehaviour } from './component';
import type { Engine } from './engine';
import type { GameObject } from './gameobject';
import type { Cls } from './object';
import { SceneSettings } from './settings';

/** Messages that come every frame. Each has a list of the scripts that want it. */
export const LOOPS = ['FixedUpdate', 'Update', 'LateUpdate', 'OnGUI', 'OnDrawGizmos'] as const;
export type Loop = typeof LOOPS[number];

export class Scene {
  name = '';
  /** The asset it was loaded from. */
  _asset = '';
  /** Objects without a parent. */
  readonly roots: GameObject[] = [];
  readonly settings = new SceneSettings();
  /** The highest number given to an object in the file. */
  lastId = 0;
  readonly loops = Object.fromEntries(LOOPS.map(l => [l, [] as MonoBehaviour[]])) as Record<Loop, MonoBehaviour[]>;
  private readonly working = new Set<Component>();
  private readonly lists = new Map<Cls, Component[]>();
  constructor(readonly engine: Engine) { }

  get path() { return this.engine.project.record(this._asset)?.path ?? ''; }
  get buildIndex() { return this.engine.project.scenes().findIndex(r => r.id === this._asset); }
  get isLoaded() { return this.engine.scene === this; }
  get rootCount() { return this.roots.length; }
  GetRootGameObjects() { return [...this.roots]; }

  *objects(): Generator<GameObject> { for (const r of [...this.roots]) yield* r._tree(); }
  /** All working components of a class. The list stays up to date by itself: don't change it. */
  all<T extends Component>(C: Cls<T>): readonly T[] {
    let l = this.lists.get(C); if (!l) this.lists.set(C, l = [...this.working].filter(c => c instanceof C));
    return l as T[];
  }

  _root(g: GameObject, index = Infinity) { this.roots.splice(index, 0, g); g._enter(this); }
  _unroot(g: GameObject) { const i = this.roots.indexOf(g); if (i >= 0) this.roots.splice(i, 1); }
  _count(c: Component) {
    this.working.add(c); for (const [C, l] of this.lists) if (c instanceof C) l.push(c);
    if ('_awake' in c) for (const l of LOOPS) if (typeof (c as unknown as Record<string, unknown>)[l] === 'function') this.loops[l].push(c as MonoBehaviour);
  }
  _uncount(c: Component) {
    if (!this.working.delete(c)) return;
    const drop = (l: Component[]) => { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); };
    for (const [C, l] of this.lists) if (c instanceof C) drop(l);
    if ('_awake' in c) for (const l of LOOPS) drop(this.loops[l]);
  }
  /** Puts a prefab into the scene, still connected to its file. */
  place(prefab: string): GameObject { return this.engine.place(prefab, this); }
}
