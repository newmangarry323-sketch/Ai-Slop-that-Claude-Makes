// Everything the rest of the engine needs from the C# side.
import { collLib, collections } from './lib/collections';
import * as exceptions from './lib/exceptions';
import * as system from './lib/system';
import * as txt from './lib/text';
import { setLibrary } from './runtime';

const { numbers } = system;
setLibrary({
  sys: { ...system, ...collections, ...exceptions, Math: system.MathLib, MathF: system.MathFLib, StringBuilder: txt.StringBuilder },
  via: { obj: txt.objLib, cmp: system.cmpLib, bool: system.boolLib, char: txt.charLib, str: txt.strLib, arr: system.arrLib, enm: system.enmLib, fn: system.fnLib, coll: collLib, ...numbers },
  io: system.io, formatAs: txt.formatAs, align: txt.align, chr: String.fromCharCode,
});

export { Compiler, type FieldInfo, type FieldType, type Result, type ScriptType, type SourceFile } from './compiler';
export type { Completion } from './complete';
export type { Diagnostic } from './ast';
export { type Class, type Host, type Script, type ScriptError, describeError, load, loopClock, setLoopLimit } from './runtime';
