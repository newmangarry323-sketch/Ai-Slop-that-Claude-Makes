// The exceptions scripts can throw and catch, with .NET's messages.
import type { Type } from '../runtime';

/** Finds the script lines in a JavaScript stack trace. */
export interface Frame { name: string; file: string; line: number; col: number }
export function scriptFrames(stack: string | undefined): Frame[] {
  const out: Frame[] = [];
  for (const l of (stack ?? '').split('\n')) {
    const m = /^\s*at (?:async )?(?:(?:new )?(.*?) (?:\[as [^\]]*\] )?\()?(?:.*[\\/])?([^\\/()]+?\.cs):(\d+):(\d+)\)?$/.exec(l) ?? /^(.*?)@(?:.*[\\/])?([^\\/]+?\.cs):(\d+):(\d+)$/.exec(l);
    if (m) out.push({ name: clean(m[1] ?? ''), file: decodeURIComponent(m[2]), line: Number(m[3]), col: Number(m[4]) });
  }
  return out;
}
/** `Player.Hit$int` and `Player.$ctor$int` as a C# programmer would write them. */
const clean = (name: string) => name.replace(/^(Function|Object|Class)\./, '').replace(/^(?:static )/, '').replace(/\.?<static_initializer>$|\.?\$(s\d+|cctor)$/, ' (static values)').replace(/\.\$ctor.*$/, '.constructor').replace(/\.<(computed|anonymous)>|^<anonymous>$/, '').replace(/(\w)\$[\w$]*/g, '$1').replace(/^\$\w*$/, '');

export class Exception extends Error {
  static $full = 'System.Exception';
  protected _m: string | null = null;
  protected _inner: Exception | null = null;
  /** The JavaScript error this one stands for, if it came from one. */
  _from: Error | null = null;
  $ctor(message: string | null = null, inner: Exception | null = null): this { this._m = message; this._inner = inner; return this; }
  protected _default(): string { return `Exception of type '${(this.constructor as unknown as { $t?: Type }).$t?.FullName ?? this.constructor.name}' was thrown.`; }
  get Message(): string { return this._m ?? this._default(); }
  get InnerException() { return this._inner; }
  get StackTrace(): string { return scriptFrames((this._from ?? this).stack).map(f => `   at ${f.name || 'function'} (${f.file}:${f.line})`).join('\n'); }
  ToString(): string { return `${(this.constructor as unknown as { $t?: Type }).$t?.FullName ?? this.constructor.name}: ${this.Message}${this._inner ? ` ---> ${this._inner.ToString()}` : ''}\n${this.StackTrace}`.trimEnd(); }
  Equals(o: unknown) { return this === o; }
  override get message() { return this.Message; }
  override set message(_: string) { }
}
/** Makes a class with a fixed message for when none is given. */
const kind = <B extends typeof Exception>(base: B, full: string, message: string): typeof Exception => class extends (base as typeof Exception) { static override $full = full; protected override _default() { return message; } };

export const SystemException = kind(Exception, 'System.SystemException', 'System error.');
export const ApplicationException = kind(Exception, 'System.ApplicationException', 'Error in the application.');
export class ArgumentException extends SystemException {
  static override $full = 'System.ArgumentException'; protected _p: string | null = null;
  override $ctor(message: string | null = null, param: unknown = null): this { this._m = message; this._p = param as string | null; return this; }
  protected override _default() { return 'Value does not fall within the expected range.'; }
  override get Message() { return (this._m ?? this._default()) + (this._p ? ` (Parameter '${this._p}')` : ''); }
  get ParamName() { return this._p; }
}
export class ArgumentNullException extends ArgumentException { static override $full = 'System.ArgumentNullException'; override $ctor(param: string | null = null, message: unknown = null): this { this._p = param; this._m = message as string | null; return this; } protected override _default() { return 'Value cannot be null.'; } }
export class ArgumentOutOfRangeException extends ArgumentException { static override $full = 'System.ArgumentOutOfRangeException'; override $ctor(param: string | null = null, message: unknown = null): this { this._p = param; this._m = message as string | null; return this; } protected override _default() { return 'Specified argument was out of the range of valid values.'; } }
export const InvalidOperationException = kind(SystemException, 'System.InvalidOperationException', 'Operation is not valid due to the current state of the object.');
export const NotImplementedException = kind(SystemException, 'System.NotImplementedException', 'The method or operation is not implemented.');
export const NotSupportedException = kind(SystemException, 'System.NotSupportedException', 'Specified method is not supported.');
export const NullReferenceException = kind(SystemException, 'System.NullReferenceException', 'Object reference not set to an instance of an object.');
export const IndexOutOfRangeException = kind(SystemException, 'System.IndexOutOfRangeException', 'Index was outside the bounds of the array.');
export const InvalidCastException = kind(SystemException, 'System.InvalidCastException', 'Specified cast is not valid.');
export const FormatException = kind(SystemException, 'System.FormatException', 'One of the identified items was in an invalid format.');
export const ArithmeticException = kind(SystemException, 'System.ArithmeticException', 'Overflow or underflow in the arithmetic operation.');
export const DivideByZeroException = kind(ArithmeticException, 'System.DivideByZeroException', 'Attempted to divide by zero.');
export const OverflowException = kind(ArithmeticException, 'System.OverflowException', 'Arithmetic operation resulted in an overflow.');
export const TimeoutException = kind(SystemException, 'System.TimeoutException', 'The operation has timed out.');
export const KeyNotFoundException = kind(SystemException, 'System.Collections.Generic.KeyNotFoundException', 'The given key was not present in the dictionary.');
export const SwitchExpressionException = kind(InvalidOperationException, 'System.Runtime.CompilerServices.SwitchExpressionException', 'Non-exhaustive switch expression failed to match its input.');
/** Can't be caught by scripts: .NET would close the program. */
export const StackOverflowException = kind(SystemException, 'System.StackOverflowException', 'A method kept calling itself until there was no room left. Make sure it has a case where it stops.');
export const EndlessLoopException = kind(SystemException, 'Slopworks.EndlessLoopException', 'This loop ran for too long, so it was stopped. Check that its condition can become false, or that something in it changes.');

export const fail = (E: typeof Exception, message: string | null = null, extra: unknown = null): never => { throw new E().$ctor(message, extra as Exception); };
export const badArg = (message: string, param: string): never => fail(ArgumentException, message, param);
export const nullArg = (param: string): never => { throw new ArgumentNullException().$ctor(param); };
/** `actual` is added as .NET does for some checks. */
export const outOfRange = (param: string, message: string | null = null, actual?: unknown): never => { const e = new ArgumentOutOfRangeException().$ctor(param, message); if (actual !== undefined) Object.defineProperty(e, 'Message', { get: () => `${message} (Parameter '${param}')\nActual value was ${actual}.` }); throw e; };
export const outOfList = (param = 'index'): never => outOfRange(param, 'Index was out of range. Must be non-negative and less than the size of the collection.');

const NULLISH = /(of|for) (null|undefined)|(null|undefined) \((reading|setting)|is (null|undefined)|is not a function|is not iterable|null has no properties|(null|undefined) is not an object|can't access property/;
/** Turns any thrown thing into an Exception. */
export function wrap(e: unknown): Exception {
  if (e instanceof Exception) return e;
  const err = e instanceof Error ? e : new Error(String(e));
  let out: Exception;
  if (err instanceof RangeError && /call stack|recursion/i.test(err.message)) out = new StackOverflowException().$ctor();
  else if (err.name === 'InternalError') out = new StackOverflowException().$ctor();
  else if (err instanceof RangeError && /array length|allocation/i.test(err.message)) out = new OverflowException().$ctor();
  else if (err instanceof TypeError && NULLISH.test(err.message)) out = new NullReferenceException().$ctor();
  else out = new Exception().$ctor(err.message);
  out._from = err; return out;
}
/** For `catch`: as `wrap`, but lets through what no script may swallow. */
export function caught(e: unknown): Exception { const x = wrap(e); if ([StackOverflowException, EndlessLoopException].some(E => x instanceof E)) throw x; return x; }
