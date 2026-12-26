// What new things begin with: projects, scenes, scripts and other files.
import { jsonText, Project, type SceneData } from '../core/index';

/** A camera and a sun, which every scene needs. */
const SCENE: SceneData = {
  settings: {}, objects: [
    { id: '1', name: 'Main Camera', tag: 'MainCamera', position: [0, 2, -10], rotation: [6, 0, 0], components: [{ id: '2', type: 'Camera', data: {} }, { id: '3', type: 'AudioListener', data: {} }] },
    { id: '4', name: 'Sun', position: [0, 6, 0], rotation: [50, -30, 0], components: [{ id: '5', type: 'Light', data: { type: 'Directional', shadows: 'Soft' } }] },
  ],
};
export const sceneText = () => jsonText(SCENE);
export function emptyProject(name: string): Project { const p = new Project(); p.name = p.settings.title = name; p.settings.scenes = [p.add('Scenes/Main.scene', sceneText()).id]; return p; }

const WORDS = new Set('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while'.split(' '));
/** A name for a class: 'my player' is MyPlayer. */
export function className(name: string): string { const s = name.split(/[^\p{L}\p{N}_]+/u).filter(x => x).map((w, i) => i || WORDS.has(w) || name.includes(' ') ? w[0].toUpperCase() + w.slice(1) : w).join('') || 'NewScript'; return /^\p{N}/u.test(s) ? '_' + s : s; }
const script = (name: string) => `using UnityEngine;

public class ${className(name)} : MonoBehaviour
{
    // Runs once, before the first Update.
    void Start()
    {

    }

    // Runs once for every picture.
    void Update()
    {

    }
}
`;

/** Files that can be made in the Project window. */
export interface FileKind { name: string; end: string; /** The folder it goes into if none is open. */ folder: string; text(name: string): string }
export const FILES: FileKind[] = [
  { name: 'Script', end: '.cs', folder: 'Scripts', text: script }, { name: 'Material', end: '.mat', folder: 'Materials', text: () => '{}\n' }, { name: 'Sound', end: '.sound', folder: 'Sounds', text: () => '{}\n' }, { name: 'Block set', end: '.blocks', folder: 'Blocks', text: () => '{}\n' },
  { name: 'Physics material', end: '.physmat', folder: 'Materials', text: () => '{}\n' }, { name: 'Text file', end: '.txt', folder: '', text: () => '' },
];
