// Where a game is shown: the 3D picture, the UI in front of it, and what keeps both going.
import { AudioSystem } from '../audio/index';
import type { Engine } from '../core/index';
import { InputSystem, listen } from '../input/index';
import { type DrawOptions, Painter, setScreenSize } from '../render/index';
import { CanvasSurface, fontArrived, UiSystem } from '../ui/index';

const HINT = 'Click to look around with the mouse. Esc gives it back.';
export interface StageOptions { /** The game has the page for itself. */ whole?: boolean }

export class Stage {
  /** Everything is in here. It takes the size of what it is put into. */
  readonly root = document.createElement('div');
  readonly canvas = document.createElement('canvas'); readonly overlay = document.createElement('canvas');
  readonly painter: Painter; readonly surface: CanvasSurface;
  private readonly note = document.createElement('div'); private readonly watcher: ResizeObserver; private readonly end = new AbortController();
  private width = 1; private exact: [number, number] | null = null; private frame = 0; private last = 0; private unlisten = () => { };

  /** Throws `NoWebGL` where 3D pictures aren't possible. */
  constructor(parent: HTMLElement, private current: Engine, private readonly options: StageOptions = {}) {
    const { root, canvas, overlay, note } = this; root.tabIndex = 0; root.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;outline:none;user-select:none;-webkit-user-select:none;touch-action:none;background:#000';
    for (const c of [canvas, overlay]) c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; overlay.style.pointerEvents = 'none';
    note.style.cssText = 'position:absolute;left:50%;top:62%;transform:translateX(-50%);padding:8px 16px;border-radius:18px;background:rgba(12,14,18,.78);color:#e8ecf4;font:14px system-ui,sans-serif;white-space:nowrap;pointer-events:none;display:none';
    this.painter = new Painter(canvas); root.append(canvas, overlay, note); parent.append(root); this.surface = new CanvasSurface(overlay, () => this.width);
    this.watcher = new ResizeObserver(([e]) => { const b = e.devicePixelContentBoxSize?.[0]; this.exact = b ? [b.inlineSize, b.blockSize] : null; });
    try { this.watcher.observe(canvas, { box: 'device-pixel-content-box' }); } catch { this.watcher.observe(canvas); } // Safari doesn't know that one
    const { signal } = this.end; for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, () => AudioSystem.clicked(), { signal, capture: true });
    document.addEventListener('visibilitychange', () => this.engine.part(AudioSystem).hush(document.hidden), { signal }); fontArrived.add(this.fonts); this.engine = current; this.resize(); if (options.whole) root.focus({ preventScroll: true });
  }
  private readonly fonts = () => this.surface.forget();

  get engine() { return this.current; }
  set engine(e: Engine) { this.current = e; e.part(UiSystem).surface = this.surface; this.listening = this.on; }
  /** Whether the game gets the mouse and the keyboard. */
  get listening() { return this.on; }
  set listening(on: boolean) { this.unlisten(); this.on = on; this.unlisten = on ? listen(this.current.part(InputSystem), this.root, { whole: this.options.whole, waiting: on => { this.note.textContent = on ? HINT : ''; this.note.style.display = on ? '' : 'none'; } }) : () => { }; }
  private on = true;
  /** What it tells the player right now. */
  get hint() { return this.note.textContent ?? ''; }

  /** Takes over the size of the page. Pictures have as many pixels as the screen; scripts and the mouse count in the units of the page. */
  resize() {
    const w = this.root.clientWidth, h = this.root.clientHeight; if (!w || !h) return; const k = devicePixelRatio || 1, near = (a: number, b: number) => Math.abs(a - b) <= 2, e = this.exact, [pw, ph] = e && near(e[0], w * k) && near(e[1], h * k) ? e : [Math.round(w * k), Math.round(h * k)];
    this.width = w; setScreenSize(w, h); for (const c of [this.canvas, this.overlay]) if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
  }
  draw(o?: DrawOptions) { this.painter.draw(this.current.scene, { lines: this.current.lines, ...o }); }
  /** From now on, does this for every new picture on the screen. */
  run(each = (dt: number) => { this.current.frame(dt); this.draw(); }) {
    this.halt(); this.last = performance.now(); const step = (now: number) => { this.frame = requestAnimationFrame(step); const dt = Math.max(0, now - this.last) / 1000; this.last = now; this.resize(); each(dt); }; this.frame = requestAnimationFrame(step);
  }
  halt() { cancelAnimationFrame(this.frame); this.frame = 0; }
  /** Takes it off the page. */
  remove() { this.halt(); this.unlisten(); this.end.abort(); this.watcher.disconnect(); fontArrived.delete(this.fonts); for (const v of [...this.current.part(AudioSystem).voices]) this.current.part(AudioSystem).stop(v); this.root.remove(); this.painter.gpu.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
