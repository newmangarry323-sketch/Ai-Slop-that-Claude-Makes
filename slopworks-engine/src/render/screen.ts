// The size of the picture.
import { Rect } from '../math/index';

const size = { width: 1280, height: 720 };
/** Whoever shows the game says how large the picture is, in the units that scripts and the mouse use. */
export function setScreenSize(width: number, height: number) { size.width = Math.max(1, width); size.height = Math.max(1, height); }

export class Screen {
  static get width() { return size.width; }
  static get height() { return size.height; }
  static get safeArea() { return new Rect(0, 0, size.width, size.height); }
  static get dpi() { return 96 * (globalThis.devicePixelRatio ?? 1); }
  static get fullScreen() { return typeof document !== 'undefined' && !!document.fullscreenElement; }
  static set fullScreen(on: boolean) { if (typeof document === 'undefined') return; if (on) document.documentElement.requestFullscreen?.().catch(() => { /* only allowed right after a click */ }); else if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); }
}
