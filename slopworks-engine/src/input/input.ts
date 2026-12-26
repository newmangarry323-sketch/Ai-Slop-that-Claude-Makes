// Keyboard and mouse. The browser reports things whenever they happen; the game sees them once per frame.
import { ArgumentException, fail } from '../csharp/lib/exceptions';
import { didYouMean } from '../csharp/near';
import { type Engine, MonoBehaviour, send, state, type System } from '../core/index';
import { type Ref, Vector2, Vector3 } from '../math/index';
import { Physics, RaycastHit } from '../physics/index';
import { Camera, Screen } from '../render/index';
import { KeyCode, NAMES } from './keys';

/** Something that happened, in the order it happened. Text fields want every single one. */
export interface InputEvent { kind: 'down' | 'up' | 'wheel'; /** Key or mouse button. */ key: number; /** What the key writes. */ text: string; /** The key is held and repeats itself. */ again: boolean; x: number; y: number }

/** Keys behind the named axes and buttons: for less, for more. */
const AXES: Record<string, [number[], number[]]> = {
  Horizontal: [[KeyCode.A, KeyCode.LeftArrow], [KeyCode.D, KeyCode.RightArrow]], Vertical: [[KeyCode.S, KeyCode.DownArrow], [KeyCode.W, KeyCode.UpArrow]],
  Fire1: [[], [KeyCode.LeftControl, KeyCode.Mouse0]], Fire2: [[], [KeyCode.LeftAlt, KeyCode.Mouse1]], Fire3: [[], [KeyCode.LeftShift, KeyCode.Mouse2]], Jump: [[], [KeyCode.Space]], Submit: [[], [KeyCode.Return, KeyCode.KeypadEnter]], Cancel: [[], [KeyCode.Escape]],
};
const MOUSE = ['Mouse X', 'Mouse Y', 'Mouse ScrollWheel'];
/** One pixel counts as this much on the axes 'Mouse X' and 'Mouse Y'. */
const PIXEL = 0.05;
/** Without mouse capture: how fast the view turns when the pointer is at the edge, as if the mouse moved this many pixels per second. */
const EDGE_SPEED = 900;
const { Escape, Mouse0 } = KeyCode;

const writes = (e: InputEvent) => e.kind === 'down' && (e.text !== '' || e.key === KeyCode.Return || e.key === KeyCode.Backspace);

export class InputSystem implements System {
  static get now(): InputSystem { return state.engine.part(InputSystem); }
  /** Whether the pointer is over the game. */
  inside = true;
  /** The browser doesn't let this page capture the mouse. */
  refused = false;
  /** The pointer is over a button on screen, so things in the world don't hear about it. Set by the UI. */
  covered = false;
  /** What happened in this frame. */
  events: InputEvent[] = [];
  /** For whoever shows the game: `Cursor` was changed. */
  onCursor: (() => void) | null = null;

  private queue: InputEvent[] = [];
  private readonly held = new Set<number>(); private readonly went = new Set<number>(); private readonly came = new Set<number>();
  private x = 0; private y = 0; private dx = 0; private dy = 0; private wx = 0; private wy = 0;
  private moved = new Vector2(); private turned = new Vector2(); private typed = '';
  private readonly smooth: Record<string, number> = { Horizontal: 0, Vertical: 0 };
  private lock = 0; private shown = true; private isCaptured = false;
  private over: { _dead: boolean; _components: unknown[] } | null = null; private pressed: { _dead: boolean; _components: unknown[] } | null = null;
  constructor(private readonly engine: Engine) { }

  // --- from outside: these can come at any time ---------------------------------------------

  /** A key or mouse button. `text`: what it writes. */
  key(key: number, down: boolean, text = '') { this.queue.push({ kind: down ? 'down' : 'up', key, text, again: false, x: this.x, y: this.y }); }
  /** The pointer is here, counted from the bottom left, and moved this far. */
  point(x: number, y: number, dx: number, dy: number) { this.x = x; this.y = y; this.dx += dx; this.dy += dy; }
  /** In notches; up and right are positive. */
  wheel(x: number, y: number) { this.wx += x; this.wy += y; this.queue.push({ kind: 'wheel', key: 0, text: '', again: false, x: this.x, y: this.y }); }
  /** The game isn't in front any more: nobody holds a key down. */
  release() { const down = new Set(this.held); for (const e of this.queue) if (e.kind === 'down') down.add(e.key); else if (e.kind === 'up') down.delete(e.key); for (const k of down) if (k) this.key(k, false); }
  /** The browser captured the mouse, or took it away. */
  captured(on: boolean) { if (on === this.isCaptured) return; this.isCaptured = on; if (!on && this.lock === 1) this.free(true); }
  private free(tell: boolean) { this.lock = 0; if (tell) { this.key(Escape, true); this.key(Escape, false); } this.onCursor?.(); }

  get lockState() { return this.lock; }
  set lockState(v: number) { if (v === this.lock) return; this.lock = v; this.onCursor?.(); }
  get visible() { return this.shown; }
  set visible(v: boolean) { if (v === this.shown) return; this.shown = v; this.onCursor?.(); }

  // --- once per frame --------------------------------------------------------------------------

  reset() { this.queue = []; this.events = []; for (const s of [this.held, this.went, this.came]) s.clear(); this.dx = this.dy = this.wx = this.wy = 0; this.typed = ''; this.smooth.Horizontal = this.smooth.Vertical = 0; this.over = this.pressed = null; }
  /** Back to editing: the mouse belongs to the editor again. */
  begin() { this.over = this.pressed = null; if (this.engine.playing) return; this.reset(); this.lockState = 0; this.visible = true; }
  early() {
    const later: InputEvent[] = [], done = new Set<number>(); this.went.clear(); this.came.clear(); this.typed = ''; this.events = [];
    for (const e of this.queue) {
      if (e.kind === 'wheel') { this.events.push(e); continue; }
      // Each key changes once per frame. A quick tap is down in this frame and up in the next, so no script misses it. What waits keeps its order.
      const change = e.kind === 'down' ? !this.held.has(e.key) || !e.key : this.held.has(e.key); if (done.has(e.key) && change || later.some(l => l.key === e.key || writes(l) && writes(e))) { later.push(e); continue; }
      if (e.kind === 'down') { e.again = !change; this.typed += e.text || (e.key === KeyCode.Return ? '\n' : e.key === KeyCode.Backspace ? '\b' : ''); }
      if (change && e.key) { done.add(e.key); if (e.kind === 'down') { this.held.add(e.key); this.went.add(e.key); if (e.key === Escape && this.lock === 1) this.free(false); } else { this.held.delete(e.key); this.came.add(e.key); } }
      if (change || e.again) this.events.push(e);
    }
    this.queue = later; const dt = this.engine.clock.realDelta;
    if (this.lock === 1 && !this.isCaptured && this.refused && this.inside) { this.dx += edge(this.x, Screen.width) * EDGE_SPEED * dt; this.dy += edge(this.y, Screen.height) * EDGE_SPEED * dt; }
    this.moved.x = this.dx; this.moved.y = this.dy; this.turned.x = this.wx; this.turned.y = this.wy; this.dx = this.dy = this.wx = this.wy = 0;
    for (const n of ['Horizontal', 'Vertical']) { const to = this.axis(n), v = this.smooth[n], from = v * to < 0 ? 0 : v, step = 3 * dt; this.smooth[n] = Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step; }
  }

  /** Tells objects that the mouse is over them or was pressed on them. */
  between() {
    if (this.pressed?._dead) this.pressed = null; if (this.over?._dead) this.over = null;
    if (!this.engine.scene.all(MonoBehaviour).some(listens)) { this.over = this.pressed = null; return; }
    const cam = Camera.main, hit: Ref<RaycastHit> = { v: new RaycastHit() }, r = cam && this.inside && !this.covered ? cam.ScreenPointToRay(this.position) : null, now = r && Physics.Raycast(r.origin, r.direction, hit, cam!.farClipPlane, cam!.cullingMask & ~4) ? hit.v.collider!._go : null, down = this.went.has(Mouse0), up = this.came.has(Mouse0);
    if (now !== this.over) { this.tell(this.over, 'OnMouseExit'); this.tell(now, 'OnMouseEnter'); this.over = now; }
    this.tell(now, 'OnMouseOver'); if (down) { this.pressed = now; this.tell(now, 'OnMouseDown'); }
    if (this.pressed && this.held.has(Mouse0)) this.tell(this.pressed, 'OnMouseDrag');
    if (up && this.pressed) { const p = this.pressed; this.pressed = null; this.tell(p, 'OnMouseUp'); if (p === now) this.tell(p, 'OnMouseUpAsButton'); }
  }
  private tell(o: typeof this.over, message: string) { if (o && !o._dead) for (const c of [...o._components]) if (c instanceof MonoBehaviour && c._on) send(this.engine, c, message); }

  // --- questions ----------------------------------------------------------------------------------

  /** A captured mouse counts as being in the middle. */
  get position() { return this.lock === 1 ? new Vector3(Math.floor(Screen.width / 2), Math.floor(Screen.height / 2), 0) : new Vector3(this.x, this.y, 0); }
  get movement() { return this.moved; }
  get scrolled() { return this.turned; }
  get text() { return this.typed; }
  isHeld(k: number) { return this.held.has(k); } isDown(k: number) { return this.went.has(k); } isUp(k: number) { return this.came.has(k); }
  get any() { return this.held.size > 0; } get anyDown() { return this.went.size > 0; }
  axis(name: string): number { const [less, more] = AXES[name]; return (more.some(k => this.held.has(k)) ? 1 : 0) - (less.some(k => this.held.has(k)) ? 1 : 0); }
  smoothed(name: string): number { return this.smooth[name] ?? this.axis(name); }
}
/** How far into the outer part of the screen something is: -1 left or bottom, 1 right or top. */
const edge = (at: number, size: number) => { const m = size * 0.15; return Math.max(0, Math.min(1, (at - size + m) / m)) - Math.max(0, Math.min(1, (m - at) / m)); };
const MOUSE_MESSAGES = ['Enter', 'Exit', 'Over', 'Down', 'Up', 'UpAsButton', 'Drag'].map(m => 'OnMouse' + m), listeners = new WeakMap<object, boolean>();
function listens(s: MonoBehaviour): boolean { let l = listeners.get(s.constructor); if (l === undefined) listeners.set(s.constructor, l = MOUSE_MESSAGES.some(m => typeof (s as unknown as Record<string, unknown>)[m] === 'function')); return l; }

/** A key by number or by name. */
function find(k: number | string): number { if (typeof k === 'number') return k; const n = NAMES.get(k.toLowerCase()); return n ?? fail(ArgumentException, `There's no key called '${k}'. Names look like: a, 1, space, left shift, up, f1, mouse 0. Or use KeyCode.`); }
const known = (name: string) => name in AXES || fail(ArgumentException, `There's no axis called '${name}'.${didYouMean(name, [...Object.keys(AXES), ...MOUSE])} There are: ${[...Object.keys(AXES), ...MOUSE].join(', ')}.`);

export class Input {
  static GetKey(k: number | string) { return InputSystem.now.isHeld(find(k)); }
  static GetKeyDown(k: number | string) { return InputSystem.now.isDown(find(k)); }
  static GetKeyUp(k: number | string) { return InputSystem.now.isUp(find(k)); }
  static GetMouseButton(i: number) { return InputSystem.now.isHeld(Mouse0 + i); }
  static GetMouseButtonDown(i: number) { return InputSystem.now.isDown(Mouse0 + i); }
  static GetMouseButtonUp(i: number) { return InputSystem.now.isUp(Mouse0 + i); }
  static GetAxis(name: string): number { const i = InputSystem.now, m = Input.mouse(i, name); return m ?? (known(name) ? Math.fround(i.smoothed(name)) : 0); }
  static GetAxisRaw(name: string): number { const i = InputSystem.now, m = Input.mouse(i, name); return m ?? (known(name) ? i.axis(name) : 0); }
  private static mouse(i: InputSystem, name: string): number | null { return name === MOUSE[0] ? i.movement.x * PIXEL : name === MOUSE[1] ? i.movement.y * PIXEL : name === MOUSE[2] ? i.scrolled.y * 0.1 : null; }
  static GetButton(name: string) { known(name); return AXES[name].flat().some(k => InputSystem.now.isHeld(k)); }
  static GetButtonDown(name: string) { known(name); return AXES[name].flat().some(k => InputSystem.now.isDown(k)); }
  static GetButtonUp(name: string) { known(name); return AXES[name].flat().some(k => InputSystem.now.isUp(k)); }
  static get mousePosition() { return InputSystem.now.position; }
  static get mousePositionDelta() { const m = InputSystem.now.movement; return new Vector3(m.x, m.y, 0); }
  static get mouseScrollDelta() { return InputSystem.now.scrolled.$clone(); }
  static get mousePresent() { return true; }
  static get anyKey() { return InputSystem.now.any; }
  static get anyKeyDown() { return InputSystem.now.anyDown; }
  static get inputString() { return InputSystem.now.text; }
  /** Forgets what is pressed right now. */
  static ResetInputAxes() { InputSystem.now.reset(); }
}

/** The mouse pointer. */
export class Cursor {
  /** 0 free, 1 captured: hidden and in the middle, for looking around. */
  static get lockState() { return InputSystem.now.lockState; } static set lockState(v: number) { InputSystem.now.lockState = v; }
  static get visible() { return InputSystem.now.visible && InputSystem.now.lockState !== 1; } static set visible(v: boolean) { InputSystem.now.visible = v; }
}
