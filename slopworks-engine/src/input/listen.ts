// The real keyboard and mouse: passes on to the game what the browser reports.
import { Screen } from '../render/index';
import type { InputSystem } from './input';
import { KeyCode, PLACES } from './keys';

export interface Listening {
  /** The game has the page for itself, so keys count wherever the focus is. */
  whole?: boolean;
  /** The game wants the mouse for itself, but the browser only hands it over after a click. */
  waiting?(on: boolean): void;
}
/** Left to the browser: reloading, full screen, its own tools, zooming, copying and pasting. */
const browsers = (e: KeyboardEvent) => ['F5', 'F11', 'F12'].includes(e.code) || e.metaKey || e.ctrlKey && e.key.length === 1 && (e.shiftKey ? 'IJCRV+' : 'RVCX+-=0').includes(e.key.toUpperCase());
/** What the browser counts as button 0, 1, 2…: left, middle, right, back, forward. */
const BUTTONS = [KeyCode.Mouse0, KeyCode.Mouse2, KeyCode.Mouse1, KeyCode.Mouse3, KeyCode.Mouse4];

/** Gives back a function that ends it. */
export function listen(input: InputSystem, el: HTMLElement, o: Listening = {}): () => void {
  const doc = el.ownerDocument, win = doc.defaultView!, end = new AbortController(); let x = 0, y = 0, worked = false, clicking = false, lost = -1e9, asked = 0;
  const on = <T extends Event>(to: EventTarget, name: string, f: (e: T) => void, more: AddEventListenerOptions = {}) => to.addEventListener(name, f as (e: Event) => void, { signal: end.signal, ...more });
  const locked = () => doc.pointerLockElement === el, wants = () => input.lockState === 1, mine = () => { const a = doc.activeElement; return !!a && el.contains(a) || !!o.whole && (!a || a === doc.body); };

  // --- keyboard -------------------------------------------------------------------------------

  on<KeyboardEvent>(win, 'keydown', e => {
    if (!mine()) return; if (!browsers(e)) e.preventDefault(); if (e.code === 'Escape' && performance.now() - lost < 500) return; // that one gave the mouse back, and the game knows
    const text = [...e.key].length === 1 && (!e.ctrlKey && !e.metaKey || e.getModifierState('AltGraph')) ? e.key : '', key = PLACES[e.code] ?? 0; if (key || text) input.key(key, true, text);
  });
  on<KeyboardEvent>(win, 'keyup', e => { if (e.key === 'Meta') input.release(); else if (PLACES[e.code]) input.key(PLACES[e.code], false); }); // while ⌘ is held, Macs don't tell which keys come up
  on<ClipboardEvent>(win, 'paste', e => { const text = e.clipboardData?.getData('text/plain'); if (text && mine()) input.key(0, true, text); });
  on(win, 'blur', () => input.release()); on(doc, 'visibilitychange', () => { if (doc.hidden) input.release(); });
  on<FocusEvent>(el, 'focusout', e => { if (!o.whole && !el.contains(e.relatedTarget as Node | null)) input.release(); });

  // --- mouse -----------------------------------------------------------------------------------

  const move = (e: MouseEvent) => {
    if (locked()) { if (Math.abs(e.movementX) < 500 && Math.abs(e.movementY) < 500) input.point(x, y, e.movementX, -e.movementY); return; } // some browsers jump now and then
    const r = el.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width * Screen.width, ny = (r.bottom - e.clientY) / r.height * Screen.height, still = wants() && !input.refused; input.inside = el.contains(e.target as Node | null); input.point(nx, ny, still ? 0 : nx - x, still ? 0 : ny - y); x = nx; y = ny;
  };
  on<MouseEvent>(win, 'mousemove', move); on(doc.documentElement, 'mouseleave', () => { if (!locked()) input.inside = false; });
  on<MouseEvent>(el, 'mousedown', e => {
    e.preventDefault(); el.focus({ preventScroll: true }); move(e); if (wants() && !locked() && !input.refused) { clicking = true; ask(); clicking = false; return; } // this click only captures the mouse
    if (e.button in BUTTONS) input.key(BUTTONS[e.button], true);
  });
  on<MouseEvent>(win, 'mouseup', e => { if (e.button > 2 && el.contains(e.target as Node | null)) e.preventDefault(); if (e.button in BUTTONS) input.key(BUTTONS[e.button], false); });
  on(el, 'contextmenu', e => e.preventDefault());
  on<WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number }>(el, 'wheel', e => {
    e.preventDefault(); const unit = [100, 3, 1][e.deltaMode], sx = e.wheelDeltaX ? -e.wheelDeltaX / 120 : e.deltaX / unit, sy = e.wheelDeltaY ? e.wheelDeltaY / 120 : -e.deltaY / unit;
    if (e.shiftKey && !sy) input.wheel(0, -sx); else input.wheel(sx, sy); // holding Shift turns the wheel sideways; games rather want it as it was
  }, { passive: false });

  // --- the mouse for the game alone ---------------------------------------------------------------

  /** Browsers only capture the mouse just after a click, some not for a moment after Escape, and pages inside other pages may not at all. */
  function ask() {
    if (locked() || asked || input.refused) return; const allowed = win.navigator.userActivation?.isActive ?? clicking, no = () => { if (!asked) return; win.clearTimeout(asked); asked = 0; if (allowed && !worked) input.refused = true; show(); };
    failed = no; asked = win.setTimeout(no, 1000); if (!el.requestPointerLock) { no(); return; } try { (el.requestPointerLock() as Promise<void> | undefined)?.catch?.(no); } catch { no(); }
  }
  let failed = () => { };
  const show = () => { const w = wants(), got = locked(); el.style.cursor = w && (got || input.refused) || !input.visible ? 'none' : ''; o.waiting?.(w && !got && !input.refused); };
  on(doc, 'pointerlockerror', () => failed());
  on(doc, 'pointerlockchange', () => { win.clearTimeout(asked); asked = 0; const got = locked(); if (got) { worked = true; input.refused = false; } else if (wants()) lost = performance.now(); input.captured(got); if (got && !wants()) doc.exitPointerLock(); show(); }); // it may come late, after it was given up
  input.onCursor = () => { if (wants()) ask(); else if (locked()) doc.exitPointerLock(); show(); }; if (wants()) input.onCursor(); else show();
  return () => { end.abort(); win.clearTimeout(asked); if (locked()) doc.exitPointerLock(); input.onCursor = null; input.release(); el.style.cursor = ''; o.waiting?.(false); };
}
