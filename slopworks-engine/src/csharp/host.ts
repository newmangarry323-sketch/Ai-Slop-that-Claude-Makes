// Connects C# scripts with the engine: what they can use, how they are compiled, and how they are started.
import { alive, type Cls, type Engine, engineClasses, EVENT_FIELDS, type Project, publish, same } from '../engine';
import * as math from '../math/index';
import ENGINE from './api/engine.cs';
import { Compiler, load, type Result, type Script, type ScriptType, type SourceFile } from './index';

/** Compiled scripts. It is plain data, so a finished game can carry it and needs no compiler. */
export interface Program { scripts: Script[]; types: ScriptType[] }

let one: Compiler | null = null;
/** Knows the engine's classes. Getting it ready takes a moment, so there is only one. */
export const compiler = (): Compiler => one ??= new Compiler([{ path: 'engine.cs', text: ENGINE }], { UnityEvent: { fields: JSON.parse(JSON.stringify(EVENT_FIELDS)), widget: 'event' } });
export const compile = (files: SourceFile[]): Result => compiler().compile(files);
/** All C# files of a project. */
export const compileProject = (project: Project): Result => compile(project.scripts().map(r => ({ path: r.path, text: r.text ?? "" })));

for (const name of ['Vector2', 'Vector3', 'Vector2Int', 'Vector3Int', 'Quaternion', 'Matrix4x4', 'Mathf', 'Random', 'Noise', 'Ray', 'Plane', 'Bounds', 'Rect', 'Color', 'Color32', 'ColorUtility'] as const) publish(name, math[name] as unknown as Cls);
let all: Record<string, unknown> | null = null;
/** What compiled scripts find under `$x`. */
export const library = (): Record<string, unknown> => all ??= { ...engineClasses(), same, alive };

/** Gives compiled scripts to the engine. They replace the ones it had. */
export function connect(engine: Engine, program: Program) {
  let line = '';
  /** Console.Write can write parts of a line. */
  const write = (text: string) => { const lines = (line + text).split('\n'); line = lines.pop()!; for (const l of lines) engine.log('log', l); if (line) queueMicrotask(() => { if (line) engine.log('log', line); line = ''; }); };
  engine.setScripts(program.types, load(program.scripts, { engine: library(), write, failed: e => engine.fail(e, null) }));
}
