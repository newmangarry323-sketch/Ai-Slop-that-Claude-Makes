// The handles in the Scene window that move, turn and stretch things. This is the geometry: where they are on the page, what is under the mouse, and what pulling them does.
import { Quaternion, Ray, Vector3 } from '../math/index';
import type { View } from '../render/index';

/** How the Scene window looks into the world, and how large it is on the page. */
export interface Lens { view: View; width: number; height: number }
export type Tool = 'view' | 'move' | 'turn' | 'size';
export interface Gizmo { tool: Tool; at: Vector3; turn: Quaternion }
export type Part = 'x' | 'y' | 'z' | 'xy' | 'yz' | 'zx' | 'all' | 'eye';
export type Point = [x: number, y: number];
/** One handle on the page. `grip` is the place to take hold of it, `depth` how far away that is. */
export interface Shape { part: Part; grip: Point; lines: Point[][]; solid: Point[]; depth: number }
/** What a pull does. `spin` turns around the world's axes, `stretch` is a factor along each of the handle's own axes. */
export interface Change { shift: Vector3; spin: Quaternion; angle: number; stretch: Vector3 }

/** Length of an arrow and radius of a ring, in pixels. */
export const LENGTH = 84;
const add = (a: Vector3, b: Vector3) => new Vector3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vector3, b: Vector3) => new Vector3(a.x - b.x, a.y - b.y, a.z - b.z), times = (a: Vector3, k: number) => new Vector3(a.x * k, a.y * k, a.z * k), dot = Vector3.Dot;
const turned = (q: Quaternion, v: Vector3) => Quaternion._rotate(q, v), clamp = (x: number, lo: number, hi: number) => x < lo ? lo : x > hi ? hi : x;
const AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }, SIDES = { xy: ['x', 'y', 'z'], yz: ['y', 'z', 'x'], zx: ['z', 'x', 'y'] } as const;

export function toScreen({ view: v, width, height }: Lens, p: Vector3): { x: number; y: number; depth: number } {
  const q = turned(Quaternion.Inverse(v.turn), sub(p, v.eye)), far = v.flat ? 1 : q.z || 1e-9; return { x: (1 + q.x / far / v.halfX) / 2 * width, y: (1 - q.y / far / v.halfY) / 2 * height, depth: q.z };
}
export function rayAt({ view: v, width, height }: Lens, x: number, y: number): Ray {
  const a = (x / width * 2 - 1) * v.halfX, b = (1 - y / height * 2) * v.halfY; return v.flat ? new Ray(add(v.eye, turned(v.turn, new Vector3(a, b, 0))), turned(v.turn, AXES.z)) : new Ray(v.eye, turned(v.turn, new Vector3(a, b, 1)));
}
export const metresPerPixel = (l: Lens, at: Vector3) => 2 * l.view.halfY * (l.view.flat ? 1 : Math.max(1e-6, toScreen(l, at).depth)) / l.height;

const flatPoint = (l: Lens, p: Vector3): Point => { const s = toScreen(l, p); return [s.x, s.y]; }, gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** All handles of a tool, the farthest first. */
export function shapesOf(g: Gizmo, l: Lens): Shape[] {
  const mid = toScreen(l, g.at), out: Shape[] = []; if (g.tool === 'view' || mid.depth <= l.view.near) return out;
  const size = LENGTH * metresPerPixel(l, g.at), o: Point = [mid.x, mid.y], toEye = l.view.flat ? times(turned(l.view.turn, AXES.z), -1) : sub(l.view.eye, g.at).normalized, axis = (k: 'x' | 'y' | 'z') => turned(g.turn, AXES[k]), at = (v: Vector3, k: number) => add(g.at, times(v, k * size));
  const box = ([x, y]: Point, r: number): Point[] => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
  if (g.tool === 'turn') {
    for (const k of ['x', 'y', 'z'] as const) out.push(ring(k, axis(k), size)); out.push(ring('eye', turned(l.view.turn, AXES.z), size * 1.2));
  } else {
    for (const k of ['x', 'y', 'z'] as const) {
      const end = at(axis(k), 1), s = toScreen(l, end), tip: Point = [s.x, s.y], long = gap(o, tip), from = flatPoint(l, at(axis(k), 0.14)); if (long < 14 || s.depth <= l.view.near) continue; // it points at the eye
      const dx = (tip[0] - o[0]) / long, dy = (tip[1] - o[1]) / long, head = 20 * Math.min(1, long / LENGTH), bx = tip[0] - dx * head, by = tip[1] - dy * head;
      out.push({ part: k, grip: g.tool === 'move' ? [tip[0] - dx * head * 0.4, tip[1] - dy * head * 0.4] : tip, lines: [[from, g.tool === 'move' ? [bx, by] : tip]], solid: g.tool === 'move' ? [tip, [bx - dy * 6, by + dx * 6], [bx + dy * 6, by - dx * 6]] : box(tip, 5.5), depth: s.depth });
    }
    if (g.tool === 'move') for (const part of ['xy', 'yz', 'zx'] as const) {
      const [a, b, n] = SIDES[part].map(axis); if (Math.abs(dot(n, toEye)) < 0.12) continue; const u = times(a, dot(a, toEye) < 0 ? -1 : 1), v = times(b, dot(b, toEye) < 0 ? -1 : 1), c = (i: number, k: number) => add(at(u, i), times(v, k * size)); // on the side that faces the eye
      const solid = [c(0.14, 0.14), c(0.42, 0.14), c(0.42, 0.42), c(0.14, 0.42)].map(p => flatPoint(l, p)), m = toScreen(l, c(0.28, 0.28)); out.push({ part, grip: [m.x, m.y], lines: [[...solid, solid[0]]], solid, depth: m.depth });
    }
    out.push({ part: 'all', grip: o, lines: [], solid: box(o, g.tool === 'move' ? 6 : 7), depth: mid.depth });
  }
  return out.sort((a, b) => b.depth - a.depth);

  /** Only the half of a ring that faces the eye. */
  function ring(part: Part, n: Vector3, r: number): Shape {
    const level = Math.abs(dot(n, toEye)) > 0.998, side = sub(toEye, times(n, dot(n, toEye))), u = level ? turned(l.view.turn, new Vector3(0.7071, 0.7071, 0)) : side.normalized, v = Vector3.Cross(n, u), half = level ? Math.PI : Math.PI / 2, line: Point[] = [];
    for (let i = -32; i <= 32; i++) { const a = i / 32 * half; line.push(flatPoint(l, add(g.at, add(times(u, Math.cos(a) * r), times(v, Math.sin(a) * r))))); } const front = toScreen(l, add(g.at, times(u, r))); return { part, grip: [front.x, front.y], lines: [line], solid: [], depth: front.depth };
  }
}

const toLine = (p: Point, a: Point, b: Point) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
export function inside(p: Point, shape: Point[]): boolean { let odd = false; for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) { const [ax, ay] = shape[i], [bx, by] = shape[j]; if (ay > p[1] !== by > p[1] && p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax) odd = !odd; } return odd; }
/** The handle under the mouse, or close to it. */
export function partAt(shapes: Shape[], x: number, y: number): Part | null {
  let best: Part | null = null, least = 7; const p: Point = [x, y];
  for (const s of shapes) { let d = Infinity; if (s.solid.length) d = inside(p, s.solid) ? 0 : 2 + Math.min(...s.solid.map((a, i) => toLine(p, a, s.solid[(i + 1) % s.solid.length]))); for (const line of s.lines) for (let i = 1; i < line.length; i++) d = Math.min(d, 1 + toLine(p, line[i - 1], line[i])); if (d <= least) { best = s.part; least = d; } }
  return best;
}

/** Pulling a handle. It is measured from where the pull began, so going back there undoes it. */
export class Drag {
  private readonly o: Point; private readonly way: Vector3; private readonly start: Vector3; private readonly far: number;
  /** Which way to pull on the page, and how many pixels count as one: an arrow's length, or a turn by one radian. */
  private readonly dir: Point; private readonly unit: number;
  constructor(private readonly g: Gizmo, private readonly part: Part, private readonly l: Lens, private readonly x: number, private readonly y: number) {
    const { view } = l, size = LENGTH * metresPerPixel(l, g.at), look = turned(view.turn, AXES.z), k = part === 'x' || part === 'y' || part === 'z' ? part : part === 'all' || part === 'eye' ? null : SIDES[part][2]; this.o = flatPoint(l, g.at); this.way = k ? turned(g.turn, AXES[k]) : look; this.far = Infinity; this.dir = [1, 0]; this.unit = LENGTH;
    if (g.tool === 'turn') {
      // The ring is pulled along its direction at the place where the mouse took hold of it.
      const u = (Math.abs(dot(this.way, AXES.y)) > 0.9 ? Vector3.Cross(this.way, AXES.x) : Vector3.Cross(this.way, AXES.y)).normalized, v = Vector3.Cross(this.way, u), r = part === 'eye' ? size * 1.2 : size, eye = view.flat ? times(look, -1) : sub(view.eye, g.at).normalized; let least = Infinity, best = u;
      for (let i = 0; i < 180; i++) { const a = i / 90 * Math.PI, p = add(times(u, Math.cos(a)), times(v, Math.sin(a))), d = gap(flatPoint(l, add(g.at, times(p, r))), [x, y]) + (dot(p, eye) < -0.05 ? 1000 : 0); if (d < least) { least = d; best = p; } }
      const p = add(g.at, times(best, r)), a = flatPoint(l, p), b = flatPoint(l, add(p, times(Vector3.Cross(this.way, best), size * 0.01))), n = gap(a, b) || 1; this.dir = [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; this.unit = part === 'eye' ? LENGTH * 1.2 : LENGTH;
    } else if (k && part === k) {
      const s = flatPoint(l, add(g.at, times(this.way, size * 0.01))), n = gap(this.o, s) || 1; this.dir = [(s[0] - this.o[0]) / n, (s[1] - this.o[1]) / n]; const away = dot(this.way, look); // where the line vanishes in the distance
      if (!view.flat && Math.abs(away) > 1e-4) { const [vx, vy] = flatPoint(l, add(view.eye, times(this.way, 1 / away))); this.far = (vx - this.o[0]) * this.dir[0] + (vy - this.o[1]) * this.dir[1]; }
    }
    this.start = this.place(x, y);
  }
  /** Pixels from the middle, along the direction to pull in. */
  private along(x: number, y: number) { return (x - this.o[0]) * this.dir[0] + (y - this.o[1]) * this.dir[1]; }
  /** The point of the arrow's line, or of the square's plane, that is under the mouse. */
  private place(x: number, y: number): Vector3 {
    const { l, way, g: { at } } = this, single = this.part.length === 1;
    if (single) {
      let u = this.along(x, y); if (this.far !== Infinity) u = this.far > 0 ? Math.min(u, this.far * 0.98) : Math.max(u, this.far * 0.98); const r = rayAt(l, this.o[0] + this.dir[0] * u, this.o[1] + this.dir[1] * u), w = sub(r.origin, at), b = dot(way, r.direction);
      return add(at, times(way, (dot(way, w) - b * dot(r.direction, w)) / Math.max(1e-9, 1 - b * b)));
    }
    const r = rayAt(l, x, y), b = dot(r.direction, way), t = Math.abs(b) < 1e-4 ? -1 : dot(sub(at, r.origin), way) / b, most = 60 * (dot(sub(at, r.origin), turned(l.view.turn, AXES.z)) + 1); return t > 0 && t < most || l.view.flat && t !== -1 ? r.GetPoint(t) : this.start ?? at;
  }

  /** `snap`: only whole steps of that size, in metres, degrees or as a factor. */
  move(x: number, y: number, snap = 0): Change {
    const { g, part, way } = this, out: Change = { shift: Vector3.zero, spin: Quaternion.identity, angle: 0, stretch: new Vector3(1, 1, 1) }, step = (n: number) => snap ? Math.round(n / snap) * snap : n;
    if (g.tool === 'turn') { const a = ((x - this.x) * this.dir[0] + (y - this.y) * this.dir[1]) / this.unit * 180 / Math.PI; out.angle = step(a); out.spin = Quaternion.AngleAxis(out.angle, way); return out; }
    if (g.tool === 'size') {
      if (part === 'all') { const k = Math.max(0.01, step(Math.exp((x - this.x - y + this.y) / 150))); out.stretch = new Vector3(k, k, k); return out; }
      const from = this.along(this.x, this.y), k = Math.max(0.01, step(Math.abs(from) < 1 ? 1 : this.along(x, y) / from)); out.stretch = new Vector3(part === 'x' ? k : 1, part === 'y' ? k : 1, part === 'z' ? k : 1); return out;
    }
    const d = sub(this.place(x, y), this.start); if (!snap) { out.shift = d; return out; }
    // Along the world's axes, things go to the lines of its grid. Otherwise they move by whole steps.
    const world = Math.abs(g.turn.w) > 0.999999, q = Quaternion.Inverse(g.turn), s = turned(q, d), used = part === 'all' ? 'xyz' : part, one = (k: 'x' | 'y' | 'z') => !used.includes(k) || Math.abs(s[k]) < 1e-9 ? used.includes(k) ? 0 : s[k] : world ? step(g.at[k] + s[k]) - g.at[k] : step(s[k]);
    out.shift = turned(g.turn, new Vector3(one('x'), one('y'), one('z'))); return out;
  }
}
