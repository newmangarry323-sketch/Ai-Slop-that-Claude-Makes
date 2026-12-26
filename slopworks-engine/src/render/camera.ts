// The camera: where the picture is taken from.
import { Color, mat4, type Mat4, Quaternion, Ray, Rect, Vector3 } from '../math/index';
import { Behaviour, state } from '../core/index';
import { Screen } from './screen';

/** All that painter.ts has to know to draw from somewhere. */
export interface View {
  eye: Vector3; turn: Quaternion; projection: Mat4; near: number; far: number;
  /** Half the width and height of what is seen, at a distance of 1 (or anywhere, without perspective). */
  halfX: number; halfY: number; flat: boolean;
  /** 1 sky, 2 one colour, 3 only depth, 4 nothing. */
  clear: number; background: Color; mask: number;
  /** Part of the picture, 0 to 1. */
  rect: Rect;
  /** Without what only the editor shows: grid, lines and outline. */
  plain?: boolean;
}
export function makeView(eye: Vector3, turn: Quaternion, aspect: number, o: { fov?: number; size?: number; near?: number; far?: number; flat?: boolean; clear?: number; background?: Color; mask?: number; rect?: Rect } = {}): View {
  const near = o.near ?? 0.1, far = o.far ?? 1000, flat = !!o.flat, halfY = flat ? o.size ?? 5 : Math.tan((o.fov ?? 60) * Math.PI / 360), halfX = halfY * aspect;
  return { eye, turn, near, far, halfX, halfY, flat, projection: flat ? mat4.orthographic(halfX, halfY, near, far) : mat4.perspective(o.fov ?? 60, aspect, near, far), clear: o.clear ?? 1, background: o.background ?? new Color(0, 0, 0, 1), mask: o.mask ?? -1, rect: o.rect ?? new Rect(0, 0, 1, 1) };
}

export class Camera extends Behaviour {
  clearFlags = 1;
  backgroundColor = new Color(0.19, 0.3, 0.47, 1);
  /** Which layers it sees, one bit each. */
  cullingMask = -1;
  orthographic = false;
  orthographicSize = 5;
  fieldOfView = 60;
  nearClipPlane = 0.1;
  farClipPlane = 1000;
  /** Cameras are drawn from low to high. */
  depth = 0;
  rect = new Rect(0, 0, 1, 1);

  get pixelRect() { const r = this.rect; return new Rect(r.x * Screen.width, r.y * Screen.height, r.width * Screen.width, r.height * Screen.height); }
  get pixelWidth() { return this.pixelRect.width; }
  get pixelHeight() { return this.pixelRect.height; }
  get aspect() { const r = this.pixelRect; return r.width / Math.max(1e-6, r.height); }
  _view(aspect = this.aspect): View {
    return makeView(this.transform.position, this.transform.rotation, aspect, { fov: this.fieldOfView, size: this.orthographicSize, near: this.nearClipPlane, far: Math.max(this.nearClipPlane + 0.01, this.farClipPlane), flat: this.orthographic, clear: this.clearFlags, background: this.backgroundColor, mask: this.cullingMask, rect: this.rect });
  }

  /** From the camera's own space, where z is how far away. `x` and `y` from -1 to 1. */
  private out(x: number, y: number, z: number) { const v = this._view(), k = v.flat ? 1 : z; return Vector3.op_Addition(Quaternion.op_Multiply(v.turn, new Vector3(x * v.halfX * k, y * v.halfY * k, z)) as Vector3, v.eye); }
  private in(p: Vector3) { const v = this._view(), q = Quaternion.op_Multiply(Quaternion.Inverse(v.turn), Vector3.op_Subtraction(p, v.eye)) as Vector3, k = v.flat ? 1 : q.z; return new Vector3(q.x / (v.halfX * k), q.y / (v.halfY * k), q.z); }
  ViewportToWorldPoint(p: Vector3) { return this.out(p.x * 2 - 1, p.y * 2 - 1, p.z); }
  WorldToViewportPoint(p: Vector3) { const q = this.in(p); return new Vector3(q.x / 2 + 0.5, q.y / 2 + 0.5, q.z); }
  ViewportPointToRay(p: Vector3) { const a = this.ViewportToWorldPoint(new Vector3(p.x, p.y, this.nearClipPlane)), b = this.ViewportToWorldPoint(new Vector3(p.x, p.y, this.nearClipPlane + 1)); return new Ray(a, Vector3.op_Subtraction(b, a)); }
  // On the screen, 0,0 is the corner at the bottom left.
  private share(p: Vector3) { const r = this.pixelRect; return new Vector3((p.x - r.x) / r.width, (p.y - r.y) / r.height, p.z); }
  ScreenPointToRay(p: Vector3) { return this.ViewportPointToRay(this.share(p)); }
  ScreenToWorldPoint(p: Vector3) { return this.ViewportToWorldPoint(this.share(p)); }
  ScreenToViewportPoint(p: Vector3) { return this.share(p); }
  WorldToScreenPoint(p: Vector3) { const q = this.WorldToViewportPoint(p), r = this.pixelRect; return new Vector3(r.x + q.x * r.width, r.y + q.y * r.height, q.z); }

  static get allCameras(): Camera[] { return [...state.engine.scene.all(Camera)].sort((a, b) => a.depth - b.depth); }
  static get allCamerasCount() { return state.engine.scene.all(Camera).length; }
  /** The camera with the tag MainCamera, or else the first one. */
  static get main(): Camera | null { const all = state.engine.scene.all(Camera); return all.find(c => c._go.tag === 'MainCamera') ?? all[0] ?? null; }
}
