// The part of the engine that is written in Rust (see core/), compiled to WebAssembly: physics and the block world.
import bytes from '../core/slopcore.wasm';

/** What core/src/lib.rs offers. Worlds, bodies and shapes are numbers here. */
export interface Core {
  memory: WebAssembly.Memory;
  start(): void; take(bytes: number): number; give(at: number, bytes: number): void;
  world_new(): number; world_drop(w: number): void; gravity(w: number, x: number, y: number, z: number): void; layers(w: number, layer: number, mask: number): void; ignore(w: number, a: number, b: number, on: number): void;
  body_new(w: number): number; body_drop(w: number, i: number): void; bodies(w: number): number; body_size(): number;
  body_set(w: number, i: number, kind: number, mass: number, drag: number, angDrag: number, gravity: number, freeze: number, maxSpin: number): void;
  body_center(w: number, i: number, own: number, x: number, y: number, z: number): void; body_moved(w: number, i: number): void; body_wake(w: number, i: number): void;
  body_push(w: number, i: number, fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, mode: number): void;
  shape_new(w: number, body: number, kind: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, layer: number, trigger: number): number;
  shape_drop(w: number, i: number): void;
  shape_move(w: number, i: number, body: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number): void;
  shape_set(w: number, i: number, layer: number, trigger: number, grip: number, slide: number, bounce: number, gripMix: number, bounceMix: number): void;
  shape_mesh(w: number, i: number, corners: number, count: number, index: number, length: number): void; shape_bounds(w: number, i: number): void; shape_closest(w: number, i: number, x: number, y: number, z: number): void;
  step(w: number, dt: number): void; events(w: number): number; event_count(w: number): number; points(w: number): number; hits(w: number): number;
  ray(w: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, mask: number, how: number): number;
  shape_ray(w: number, i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): number;
  cast(w: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, dx: number, dy: number, dz: number, far: number, mask: number, how: number): number;
  overlap(w: number, kind: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, mask: number, how: number): number;
  walk(w: number, own: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, half: number, stair: number, slope: number): void;
  wake(w: number, x: number, y: number, z: number, x1: number, y1: number, z1: number): void; world_blocks(w: number, voxels: number, shape: number): void;
  voxel_new(): number; voxel_drop(v: number): void; voxel_kind(v: number, i: number, shape: number, render: number, flags: number, loss: number, glow: number, top: number, side: number, bottom: number): void; voxel_count(v: number, count: number): void; voxel_refresh(v: number): void;
  voxel_open(v: number, x: number, z: number): number; voxel_made(v: number, x: number, z: number): void; voxel_close(v: number, x: number, z: number): void; voxel_clear(v: number, all: number): void;
  voxel_get(v: number, x: number, y: number, z: number): number; voxel_set(v: number, x: number, y: number, z: number, block: number): number; voxel_light(v: number, x: number, y: number, z: number): number; voxel_height(v: number, x: number, z: number): number;
  voxel_ray(v: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, liquids: number): number; voxel_probe(v: number, x: number, y: number, z: number): void; voxel_found(v: number): number;
  voxel_build(v: number, x: number, z: number): number; voxel_faces(v: number): number; voxel_counts(v: number): number; voxel_dirty(v: number): number; voxel_list(v: number): number;
  voxel_save(v: number): number; voxel_bytes(v: number): number; voxel_load(v: number, at: number, bytes: number): number;
  noise_new(): number; noise_fill(n: number, x: number, z: number, wide: number, high: number, octaves: number): void;
}
export let core: Core;

let said = '';
/** What the Rust part said before it stopped. */
export const why = () => said;
const imports = { env: { trouble: (at: number, length: number) => { said = new TextDecoder().decode(new Uint8Array(core.memory.buffer, at, length)); } } };
const begin = (i: WebAssembly.Instance) => { core = i.exports as unknown as Core; core.start(); };
/** Done when the Rust part can be used. In Node that is right away; browsers may only want to compile it in the background. */
export const ready: Promise<void> = (() => {
  try { begin(new WebAssembly.Instance(new WebAssembly.Module(bytes), imports)); return Promise.resolve(); } catch { return WebAssembly.instantiate(bytes, imports).then(r => begin(r.instance)); }
})();

// Its memory. Ask again after every call: when it grows, it moves.
let f = new Float64Array(0), u = new Uint32Array(0);
export const f64 = () => f.length ? f : f = new Float64Array(core.memory.buffer);
export const u32 = () => u.length ? u : u = new Uint32Array(core.memory.buffer);
