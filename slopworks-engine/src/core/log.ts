// Messages for the Console.
import { str } from '../csharp/runtime';
import type { Color, Vector3 } from '../math/index';
import { Color as C, Vector3 as V } from '../math/index';
import { type EngineObject, state } from './object';

export interface LogEntry { level: 'log' | 'warning' | 'error'; text: string; /** Where it happened, in the C# files. */ file: string; line: number; stack: string; object: EngineObject | null }
/** A line drawn to see what a script is doing. */
export interface DebugLine { a: Vector3; b: Vector3; color: Color; until: number }

const text = (x: unknown) => x === null || x === undefined ? 'Null' : str(x);
const fill = (format: string, values: unknown[]) => format.replace(/\{(\d+)[^}]*\}/g, (_, i) => text(values[+i]));
export class Debug {
  static Log(x: unknown, about?: EngineObject | null) { state.engine.log('log', text(x), about); }
  static LogWarning(x: unknown, about?: EngineObject | null) { state.engine.log('warning', text(x), about); }
  static LogError(x: unknown, about?: EngineObject | null) { state.engine.log('error', text(x), about); }
  static LogFormat(format: string, ...values: unknown[]) { state.engine.log('log', fill(format, values)); }
  static LogWarningFormat(format: string, ...values: unknown[]) { state.engine.log('warning', fill(format, values)); }
  static LogErrorFormat(format: string, ...values: unknown[]) { state.engine.log('error', fill(format, values)); }
  static LogException(e: unknown, about?: EngineObject | null) { state.engine.fail(e, about ?? null); }
  static Assert(ok: boolean, what: unknown = undefined) { if (!ok) state.engine.log('error', what === undefined ? 'Assertion failed' : text(what)); }
  static DrawLine(a: Vector3, b: Vector3, color: Color = C.white, seconds = 0) { state.engine.lines.push({ a: a.$clone(), b: b.$clone(), color: color.$clone(), until: state.engine.clock.time + seconds }); }
  static DrawRay(from: Vector3, way: Vector3, color: Color = C.white, seconds = 0) { Debug.DrawLine(from, V.op_Addition(from, way), color, seconds); }
  static get isDebugBuild() { return state.engine.editing; }
  static Break() { state.engine.emit('break'); }
}
