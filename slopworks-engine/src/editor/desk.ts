// What the windows of the editor need from each other, and the menus that more than one of them shows.
import { type EngineObject, type GameObject, hasChanges, placedIn, plainName } from '../engine';
import type { Items } from './dom';
import type { Editor } from './editor';
import { FILES } from './start';

export interface Desk {
  readonly ed: Editor;
  /** A small picture of an asset, if there is one. */
  picture(id: string): HTMLElement | null;
  /** Shows where something is: in the Hierarchy or in the Project window. */
  show(o: EngineObject): void;
  showFile(id: string): void;
  /** Opens a file: a script in a tab of its own, a scene or a prefab in the Scene window. */
  openFile(id: string, line?: number, column?: number): void;
  /** Turns the camera of the Scene window to what is selected. */
  frame(): void;
  /** Lets a new name be typed where the old one is. */
  renameObject(g: GameObject): void;
  renameFile(id: string): void;
  /** Asks for a name and makes a file. Without a folder it goes where such files usually are. */
  newFile(kind: string, folder?: string | null, done?: (id: string) => void): void;
  /** What a word of a script means. */
  explain(word: string): void;
}

/** Everything that can be put into a scene. */
export function thingItems({ ed }: Desk, parent: () => GameObject | null = () => null): Items {
  const all = ed.things(), item = (name: string) => ({ text: name, do: () => { ed.create(name, parent()); } }), of = (group: string) => all.filter(t => t.group === group).map(t => item(t.name));
  return [...of(''), '-', { text: 'Shapes', sub: of('Shapes') }, { text: 'Lights', sub: of('Lights') }, { text: 'On the screen', sub: of('On the screen') }, '-', ...of('Other')];
}
/** What can be done with the selected objects. */
export function objectItems(d: Desk): Items {
  const { ed } = d, { picked } = ed, one = picked.length === 1 ? picked[0] : null, any = picked.length > 0, placed = picked.filter(g => placedIn(g) === g), file = one && placedIn(one) ? ed.project.record(placedIn(one)!._prefab) : undefined;
  return [
    { text: 'Create', icon: 'plus', sub: thingItems(d, () => one) }, '-',
    { text: 'Rename', key: 'F2', off: !one, do: () => d.renameObject(one!) }, { text: 'Duplicate', key: 'Ctrl+D', off: !any, do: () => ed.duplicate() }, { text: 'Copy', key: 'Ctrl+C', off: !any, do: () => ed.copy() }, { text: 'Cut', key: 'Ctrl+X', off: !any, do: () => ed.cut() }, { text: 'Paste', key: 'Ctrl+V', do: () => ed.paste() }, { text: 'Delete', key: 'Del', off: !any, bad: true, do: () => ed.delete() }, '-',
    { text: 'Look at it', key: 'F', off: !any, do: () => d.frame() }, '-', ...file ? prefabItems(d, one!, file.path) : placed.length ? [{ text: 'Unpack', do: () => ed.unpackPrefab(placed) }] : [{ text: 'Make prefab', icon: 'prefab' as const, off: !any, do: () => { const made = ed.makePrefab(ed.picked); if (made) d.showFile(made[0].id); } }],
  ];
}
export function prefabItems(d: Desk, g: GameObject, path: string): Items {
  const { ed } = d, top = placedIn(g)!, changed = !ed.playing && hasChanges(top), name = plainName(path);
  return [{ text: 'Open prefab', icon: 'prefab', do: () => ed.open(top._prefab) }, { text: 'Show it in the project', do: () => d.showFile(top._prefab) }, { text: `Apply changes to ${name}`, off: !changed, do: () => ed.applyPrefab(top) }, { text: 'Go back to the prefab', off: !changed, do: () => ed.revertPrefab([top]) }, { text: 'Unpack', off: ed.playing, do: () => ed.unpackPrefab([top]) }];
}
/** New files. `folder`: null for the place where such files usually are. */
export function fileItems(d: Desk, folder: (kind: string) => string | null): Items {
  const own = d.ed.engine.scriptTypes().filter(t => t.menu && !FILES.some(f => f.name === t.menu)); return [...FILES.map(f => ({ text: f.name, do: () => d.newFile(f.name, folder(f.name)) })), { text: 'Scene', do: () => d.newFile('Scene', folder('Scene')) }, ...own.length ? ['-' as const, ...own.map(t => ({ text: t.menu!, do: () => d.newFile(t.menu!, folder(t.menu!)) }))] : []];
}
