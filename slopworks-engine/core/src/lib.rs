//! What the engine calls from TypeScript. Worlds are passed around as addresses; lists are read straight from memory.
// Every address that comes in was given out by one of the `new` functions here, so a reference is safe.
#![allow(clippy::missing_safety_doc, clippy::too_many_arguments)]
pub mod math;
pub mod physics;

use math::*;
use physics::query::Filter;
use physics::walk::Walker;
use physics::*;

#[cfg(target_arch = "wasm32")]
#[link(wasm_import_module = "env")]
extern "C" {
    /// Tells the other side what went wrong.
    fn trouble(text: *const u8, length: usize);
}
#[no_mangle]
pub extern "C" fn start() {
    #[cfg(target_arch = "wasm32")]
    std::panic::set_hook(Box::new(|p| {
        let s = p.to_string();
        unsafe { trouble(s.as_ptr(), s.len()) }
    }));
}
/// Memory for lists that come from the other side. Always a multiple of 8 bytes, at an address that fits any number.
#[no_mangle]
pub extern "C" fn take(bytes: usize) -> *mut u8 {
    let mut v: Vec<u64> = Vec::with_capacity(bytes.div_ceil(8).max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p as *mut u8
}
#[no_mangle]
pub unsafe extern "C" fn give(p: *mut u8, bytes: usize) {
    drop(Vec::from_raw_parts(p as *mut u64, 0, bytes.div_ceil(8).max(1)));
}

#[no_mangle]
pub extern "C" fn world_new() -> *mut World {
    Box::into_raw(Box::default())
}
#[no_mangle]
pub unsafe extern "C" fn world_drop(w: *mut World) {
    drop(Box::from_raw(w));
}
#[no_mangle]
pub extern "C" fn gravity(w: &mut World, x: f64, y: f64, z: f64) {
    w.gravity = v3(x, y, z);
}
#[no_mangle]
pub extern "C" fn layers(w: &mut World, layer: usize, mask: u32) {
    w.layers[layer & 31] = mask;
}
#[no_mangle]
pub extern "C" fn ignore(w: &mut World, a: u32, b: u32, on: u32) {
    let (w, k) = (w, key(a, b));
    match w.ignored.binary_search(&k) {
        Ok(i) if on == 0 => { w.ignored.remove(i); }
        Err(i) if on != 0 => w.ignored.insert(i, k),
        _ => {}
    }
}

// --- bodies ---------------------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn body_new(w: &mut World) -> u32 {
    w.add_body()
}
#[no_mangle]
pub extern "C" fn body_drop(w: &mut World, i: u32) {
    w.remove_body(i);
}
/// The address of the first body. Changes when bodies are added.
#[no_mangle]
pub extern "C" fn bodies(w: &mut World) -> *const Body {
    w.bodies.as_ptr()
}
#[no_mangle]
pub extern "C" fn body_size() -> usize {
    std::mem::size_of::<Body>()
}
#[no_mangle]
pub extern "C" fn body_set(w: &mut World, i: u32, kind: u8, mass: f64, drag: f64, ang_drag: f64, gravity: f64, freeze: u8, max_spin: f64) {
    let b = &mut w.bodies[i as usize];
    b.kind = kind;
    b.mass = mass.max(1e-6);
    b.drag = drag.max(0.0);
    b.ang_drag = ang_drag.max(0.0);
    b.gravity = gravity;
    b.freeze = freeze;
    b.max_spin = max_spin;
    w.wake_body(i);
}
/// `own` 0: worked out from the shapes.
#[no_mangle]
pub extern "C" fn body_center(w: &mut World, i: u32, own: u32, x: f64, y: f64, z: f64) {
    let b = &mut w.bodies[i as usize];
    b.own_center = own != 0;
    b.center = v3(x, y, z);
    w.weigh(i);
}
/// After its place was written by hand. Wakes it, and everything around it.
#[no_mangle]
pub extern "C" fn body_moved(w: &mut World, i: u32) {
    for after in [false, true] {
        if after {
            w.move_body(i);
        }
        for k in 0..w.bodies[i as usize].shapes.len() {
            let s = &w.shapes[w.bodies[i as usize].shapes[k] as usize];
            let (min, max) = (s.min, s.max);
            w.wake(min, max);
        }
    }
    w.wake_body(i);
}
#[no_mangle]
pub extern "C" fn body_wake(w: &mut World, i: u32) {
    w.wake_body(i);
}
#[no_mangle]
pub extern "C" fn body_push(w: &mut World, i: u32, fx: f64, fy: f64, fz: f64, tx: f64, ty: f64, tz: f64, mode: u32) {
    w.push(i, v3(fx, fy, fz), v3(tx, ty, tz), mode);
}

// --- shapes -----------------------------------------------------------------------------------------

/// `body` u32::MAX: stands still in the world.
#[no_mangle]
pub extern "C" fn shape_new(w: &mut World, body: u32, kind: u32, sx: f64, sy: f64, sz: f64, x: f64, y: f64, z: f64, qx: f64, qy: f64, qz: f64, qw: f64, layer: u32, trigger: u32) -> u32 {
    let kind = [Kind::Ball, Kind::Capsule, Kind::Box, Kind::Mesh, Kind::Blocks][kind as usize];
    let mut s = Shape::plain(kind, v3(sx, sy, sz), v3(x, y, z), Q::new(qx, qy, qz, qw));
    s.layer = layer & 31;
    s.trigger = trigger != 0;
    w.add_shape(s, body)
}
#[no_mangle]
pub extern "C" fn shape_drop(w: &mut World, i: u32) {
    w.remove_shape(i);
}
#[no_mangle]
pub extern "C" fn shape_move(w: &mut World, i: u32, body: u32, sx: f64, sy: f64, sz: f64, x: f64, y: f64, z: f64, qx: f64, qy: f64, qz: f64, qw: f64) {
    let s = &mut w.shapes[i as usize];
    s.size = v3(sx, sy, sz);
    s.at = v3(x, y, z);
    s.turn = Q::new(qx, qy, qz, qw);
    w.move_shape(i, body);
}
#[no_mangle]
pub extern "C" fn shape_set(w: &mut World, i: u32, layer: u32, trigger: u32, grip: f64, slide: f64, bounce: f64, grip_mix: u8, bounce_mix: u8) {
    let s = &mut w.shapes[i as usize];
    s.layer = layer & 31;
    s.trigger = trigger != 0;
    s.grip = grip.max(0.0);
    s.slide = slide.max(0.0);
    s.bounce = bounce.clamp(0.0, 1.0);
    s.grip_mix = grip_mix;
    s.bounce_mix = bounce_mix;
    let (body, min, max) = (s.body, s.min, s.max);
    w.wake(min, max);
    if body != tree::NONE {
        w.weigh(body);
    }
}
/// Triangles for a mesh shape: `corners` numbers in threes, `index` numbers in threes.
#[no_mangle]
pub unsafe extern "C" fn shape_mesh(w: &mut World, i: u32, corners: *const f64, count: usize, index: *const u32, length: usize) {
    let v = std::slice::from_raw_parts(corners as *const V3, count).to_vec();
    let m = mesh::Mesh::new(v, std::slice::from_raw_parts(index, length));
    w.shapes[i as usize].mesh = Some(Box::new(m));
    w.place(i);
    w.track(i);
}
/// Writes the box around a shape into the list of hits: point and direction hold the smallest and the largest corner.
#[no_mangle]
pub extern "C" fn shape_bounds(w: &mut World, i: u32) {
    let s = &w.shapes[i as usize];
    let h = query::Hit { p: s.min, n: s.max, ..Default::default() };
    w.hits.clear();
    w.hits.push(h);
}
#[no_mangle]
pub extern "C" fn shape_closest(w: &mut World, i: u32, x: f64, y: f64, z: f64) {
    let p = query::closest_point(&w.shapes[i as usize], v3(x, y, z));
    w.hits.clear();
    w.hits.push(query::Hit { p, ..Default::default() });
}

// --- steps and questions ----------------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn step(w: &mut World, dt: f64) {
    w.step(dt);
}
#[no_mangle]
pub extern "C" fn events(w: &mut World) -> *const Event {
    w.events.as_ptr()
}
#[no_mangle]
pub extern "C" fn event_count(w: &mut World) -> usize {
    w.events.len()
}
#[no_mangle]
pub extern "C" fn points(w: &mut World) -> *const EventPoint {
    w.points.as_ptr()
}
#[no_mangle]
pub extern "C" fn hits(w: &mut World) -> *const query::Hit {
    w.hits.as_ptr()
}
fn direction(x: f64, y: f64, z: f64) -> V3 {
    v3(x, y, z).norm()
}
/// `how`: 1 also triggers, 2 everything instead of the first. Gives how many hits there are. The same for the others.
#[no_mangle]
pub extern "C" fn ray(w: &mut World, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64, far: f64, mask: u32, how: u32) -> usize {
    w.ray(v3(x, y, z), direction(dx, dy, dz), far, &Filter::new(mask, how & 1 != 0), how & 2 != 0);
    w.hits.len()
}
/// A ray against one shape.
#[no_mangle]
pub extern "C" fn shape_ray(w: &mut World, i: u32, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64, far: f64) -> usize {
    let (o, d) = (v3(x, y, z), direction(dx, dy, dz));
    w.hits.clear();
    if let Some((t, n, k)) = query::ray_shape(&w.shapes[i as usize], o, d, far) {
        w.hits.push(query::Hit { shape: i as f64, t, p: o + d * t, n, a: k as f64, ..Default::default() });
    }
    w.hits.len()
}
#[no_mangle]
pub extern "C" fn cast(w: &mut World, ax: f64, ay: f64, az: f64, bx: f64, by: f64, bz: f64, r: f64, dx: f64, dy: f64, dz: f64, far: f64, mask: u32, how: u32) -> usize {
    w.cast(v3(ax, ay, az), v3(bx, by, bz), r, direction(dx, dy, dz), far, &Filter::new(mask, how & 1 != 0), how & 2 != 0);
    w.hits.len()
}
#[no_mangle]
pub extern "C" fn overlap(w: &mut World, kind: u32, sx: f64, sy: f64, sz: f64, x: f64, y: f64, z: f64, qx: f64, qy: f64, qz: f64, qw: f64, mask: u32, how: u32) -> usize {
    let kind = [Kind::Ball, Kind::Capsule, Kind::Box][kind as usize];
    w.overlap(&Shape::plain(kind, v3(sx, sy, sz), v3(x, y, z), Q::new(qx, qy, qz, qw)), &Filter::new(mask, how & 1 != 0));
    w.hits.len()
}
/// Moves a person. The first hit holds the new place (point), what was touched (a) and how many hits follow (b).
#[no_mangle]
pub extern "C" fn walk(w: &mut World, own: u32, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64, r: f64, half: f64, stair: f64, slope: f64) {
    let s = &w.shapes[own as usize];
    let me = Walker { r, half, step: stair, slope, mask: w.layers[s.layer as usize], own, own_body: s.body };
    let (p, flags) = w.walk(v3(x, y, z), v3(dx, dy, dz), &me);
    let count = w.hits.len();
    w.hits.insert(0, query::Hit { p, a: flags as f64, b: count as f64, ..Default::default() });
}
