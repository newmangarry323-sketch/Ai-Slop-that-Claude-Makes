// Prefabs in the editor: making one from an object, and what is different on one that was placed.
import { changesOf, type ObjectData, prefabData, toPrefab, writeWhole } from './files';
import type { Component } from './component';
import type { GameObject } from './gameobject';
import { state } from './object';
import type { AssetRecord } from './project';
import { jsonText } from './values';

/** Makes a prefab from an object. The object stays where it is, and is the first one of that kind from then on. */
export function makePrefab(g: GameObject, path: string): AssetRecord {
  if (g._prefab) unpack(g); const r = state.engine.project.add(path, jsonText(toPrefab(g)));
  for (const x of g._tree()) { if (x !== g) x._instance ??= g; for (const c of x._components) c._instance ??= g; } g._prefab = r.id; return r;
}
/** Makes a placed prefab an object of its own, which no longer follows the file. */
export function unpack(g: GameObject) { for (const x of g._tree()) for (const o of [x, ...x._components]) if (o._instance === g) { o._instance = null; o._id = ''; } g._prefab = ''; }

/** The placed prefab that something belongs to: the outermost one. */
export function placedIn(g: GameObject): GameObject | null { let top: GameObject | null = g._prefab ? g : null; for (let x = g._instance; x; x = x._instance) top = x; return top; }
/** Is anything different from the prefab, apart from its name and its place? */
export const hasChanges = (g: GameObject): boolean => [...g._tree()].some(x => [x, ...x._components].some(o => Object.keys(changesOf(o, g)).some(k => o !== g || !['$name', '$position', '$rotation'].includes(k))));
export const isChanged = (c: Component, field: string): boolean => field in changesOf(c);
/** What the prefab would say if it were like this one. Null if it is missing. */
export function prefabWith(g: GameObject): ObjectData | null { const base = prefabData(state.engine, g._prefab); return base && { ...writeWhole(g, base.id), name: base.name, position: base.position ?? [0, 0, 0], rotation: base.rotation ?? [0, 0, 0] }; }
