// The camera of the Scene window. It looks at a point from some distance, and can turn around it, fly, or jump to something.
import { Bounds, Quaternion, Vector3 } from '../math/index';
import { makeView, type View } from '../render/index';

export interface Aim { at: Vector3; yaw: number; pitch: number; distance: number }
const add = (a: Vector3, b: Vector3, k = 1) => new Vector3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), HALF = Math.tan(Math.PI / 6);
const FROM = { x: [270, 0], y: [0, 90], z: [180, 0], '-x': [90, 0], '-y': [0, -90], '-z': [0, 0] } as const;

export class EditorCamera implements Aim {
  /** What it looks at. */
  at = Vector3.zero; yaw = -35; pitch = 25; distance = 14;
  /** Without perspective: things look the same size at any distance. */
  flat = false;
  /** Metres per second while flying. */
  speed = 6;
  /** Where it is going, when it was told to look at something. */
  goal: Aim = this.now;

  private get now(): Aim { return { at: this.at.$clone(), yaw: this.yaw, pitch: this.pitch, distance: this.distance }; }
  get turn() { return Quaternion.Euler(this.pitch, this.yaw, 0); }
  get forward() { return Quaternion._rotate(this.turn, Vector3.forward); }
  get eye() { return add(this.at, this.forward, -this.distance); }
  view(aspect: number, more: object = {}): View {
    const { distance: d, flat } = this, back = flat ? 500 : 0; return makeView(add(this.eye, this.forward, -back), this.turn, aspect, { near: Math.min(0.5, Math.max(0.02, d / 200)), far: Math.max(1500, d * 5) + back, flat, size: d * HALF, ...more });
  }

  private set(f: () => void) { f(); this.pitch = Math.max(-90, Math.min(90, this.pitch)); this.yaw = ((this.yaw + 180) % 360 + 360) % 360 - 180; this.goal = this.now; }
  /** Turns its head. The numbers are pixels that the mouse moved. */
  look(dx: number, dy: number) { const { eye } = this; this.set(() => { this.yaw += dx * 0.2; this.pitch += dy * 0.2; }); this.at = add(eye, this.forward, this.distance); this.goal = this.now; }
  /** Turns around the point that it looks at. */
  orbit(dx: number, dy: number) { this.set(() => { this.yaw += dx * 0.35; this.pitch += dy * 0.35; }); }
  /** Moves sideways, so that the world follows the mouse. `height`: of the window, in pixels. */
  pan(dx: number, dy: number, height: number) { const k = 2 * this.distance * HALF / height; this.set(() => { this.at = add(this.at, Quaternion._rotate(this.turn, new Vector3(-dx * k, dy * k, 0))); }); }
  zoom(steps: number) { this.set(() => { this.distance = Math.max(0.05, Math.min(5000, this.distance * 0.85 ** steps)); }); }
  /** `way`: to the right, up and forward. */
  fly(way: Vector3, seconds: number) { this.set(() => { this.at = add(this.at, Quaternion._rotate(this.turn, way), this.speed * seconds); }); }

  /** Goes to where all of something can be seen. */
  frame(b: Bounds, aspect = 1) { const angle = Math.atan(HALF * Math.min(1, aspect)); this.goal = { ...this.now, at: b.center.$clone(), distance: Math.max(1, b.extents.magnitude / Math.sin(angle) * 1.1) }; }
  /** Looks from one side: `y` is from above. */
  lookFrom(side: keyof typeof FROM) { const [yaw, pitch] = FROM[side]; this.goal = { ...this.now, yaw: this.yaw + ((yaw - this.yaw + 180) % 360 + 360) % 360 - 180, pitch }; }
  /** Moves on towards its goal. Says whether it is still on its way. */
  step(seconds: number): boolean {
    const g = this.goal, k = 1 - Math.exp(-seconds * 16), to = (a: number, b: number) => Math.abs(b - a) < 1e-4 ? b : a + (b - a) * k; if (this.at.Equals(g.at) && this.yaw === g.yaw && this.pitch === g.pitch && this.distance === g.distance) return false;
    this.at = new Vector3(to(this.at.x, g.at.x), to(this.at.y, g.at.y), to(this.at.z, g.at.z)); this.yaw = to(this.yaw, g.yaw); this.pitch = to(this.pitch, g.pitch); this.distance = to(this.distance, g.distance); return true;
  }

  save() { return { at: [this.goal.at.x, this.goal.at.y, this.goal.at.z], yaw: this.goal.yaw, pitch: this.goal.pitch, distance: this.goal.distance, flat: this.flat, speed: this.speed }; }
  restore(s: unknown) {
    const o = (s ?? {}) as Record<string, unknown>, n = (v: unknown, or: number) => typeof v === 'number' && Number.isFinite(v) ? v : or, a = Array.isArray(o.at) ? o.at : [];
    this.set(() => { this.at = new Vector3(n(a[0], this.at.x), n(a[1], this.at.y), n(a[2], this.at.z)); this.yaw = n(o.yaw, this.yaw); this.pitch = n(o.pitch, this.pitch); this.distance = Math.max(0.05, n(o.distance, this.distance)); this.flat = o.flat === true; this.speed = Math.max(0.1, n(o.speed, this.speed)); });
  }
}
