//! Rigid bodies: things that fall, stack, slide and push each other.
//!
//! One step: find what is close → work out where it touches → push things apart in a few small steps → put to sleep
//! what lies still → report what started and stopped touching.
pub mod blocks;
pub mod collide;
pub mod mesh;
pub mod query;
pub mod solver;
pub mod tree;
pub mod walk;

use crate::math::*;
use collide::{Gather, Touch};
use mesh::Mesh;
use solver::Sim;
use tree::{Tree, NONE};

/// Moves only when it is told to.
pub const MOVED: u8 = 1;
/// Falls and can be pushed.
pub const FREE: u8 = 2;

#[derive(Clone)]
#[repr(C)]
pub struct Body {
    // These numbers are read and written directly by the other side: see src/physics/core.ts.
    pub pos: V3,
    pub rot: Q,
    pub vel: V3,
    pub ang: V3,
    pub force: V3,
    pub torque: V3,
    pub awake: f64,
    /// Where something that moves by plan has to be after the next step.
    pub to: V3,
    pub to_rot: Q,
    pub planned: f64,
    pub com: V3,
    // Only for this side.
    pub used: bool,
    pub kind: u8,
    pub mass: f64,
    pub drag: f64,
    pub ang_drag: f64,
    pub gravity: f64,
    /// Bits: 1, 2, 4 no movement along x, y, z; 8, 16, 32 no turning around them.
    pub freeze: u8,
    pub max_spin: f64,
    /// The centre of mass, seen from `pos`.
    pub center: V3,
    pub own_center: bool,
    inertia: M3,
    pub shapes: Vec<u32>,
    /// How far it reaches from its centre of mass, and the radius of the largest ball inside.
    pub reach: f64,
    pub core: f64,
    rest: f64,
}
impl Body {
    fn new() -> Body {
        Body {
            pos: V3::ZERO, rot: Q::NONE, vel: V3::ZERO, ang: V3::ZERO, force: V3::ZERO, torque: V3::ZERO, awake: 1.0, to: V3::ZERO, to_rot: Q::NONE, planned: 0.0, com: V3::ZERO,
            used: true, kind: FREE, mass: 1.0, drag: 0.0, ang_drag: 0.05, gravity: 1.0, freeze: 0, max_spin: 50.0, center: V3::ZERO, own_center: false, inertia: M3::ONE, shapes: Vec::new(), reach: 0.5, core: 0.5, rest: 0.0,
        }
    }
    fn free(&self) -> bool {
        self.used && self.kind == FREE
    }
    fn active(&self) -> bool {
        self.free() && self.awake != 0.0
    }
}

#[derive(Clone, Copy, PartialEq, PartialOrd, Debug)]
pub enum Kind {
    Ball,
    Capsule,
    Box,
    Mesh,
    Blocks,
}
pub struct Shape {
    pub used: bool,
    /// The body it belongs to. NONE: it stands still.
    pub body: u32,
    pub kind: Kind,
    /// Ball: x is the radius. Capsule: x is the radius, y half the length of the line. Box: half of each side.
    pub size: V3,
    /// On its body, or in the world if it has none.
    pub at: V3,
    pub turn: Q,
    // In the world.
    pub p: V3,
    pub m: M3,
    pub min: V3,
    pub max: V3,
    node: u32,
    pub layer: u32,
    pub trigger: bool,
    /// Friction while it holds and while it slides, and how much it bounces.
    pub grip: f64,
    pub slide: f64,
    pub bounce: f64,
    pub grip_mix: u8,
    pub bounce_mix: u8,
    pub mesh: Option<Box<Mesh>>,
}
impl Shape {
    pub fn plain(kind: Kind, size: V3, p: V3, q: Q) -> Shape {
        let mut s = Shape { used: true, body: NONE, kind, size, at: p, turn: q, p, m: q.mat(), min: p, max: p, node: NONE, layer: 0, trigger: false, grip: 0.6, slide: 0.6, bounce: 0.0, grip_mix: 0, bounce_mix: 0, mesh: None };
        s.bound();
        s
    }
    /// The box around it.
    fn bound(&mut self) {
        let (mut mid, mut half) = (self.p, V3::all(self.size.x));
        match self.kind {
            Kind::Ball | Kind::Blocks => {}
            Kind::Capsule => half += (self.m.y * self.size.y).abs(),
            Kind::Box | Kind::Mesh => {
                let mut h = self.size;
                if let Some(m) = &self.mesh {
                    let (lo, hi) = m.bound();
                    mid += self.m.mul((lo + hi) * 0.5);
                    h = (hi - lo) * 0.5;
                }
                half = self.m.x.abs() * h.x + self.m.y.abs() * h.y + self.m.z.abs() * h.z;
            }
        }
        self.min = mid - half;
        self.max = mid + half;
    }
    /// A ball or capsule as a line with a radius.
    pub fn line(&self) -> (V3, V3, f64) {
        if self.kind == Kind::Ball {
            return (self.p, self.p, self.size.x);
        }
        let d = self.m.y * self.size.y;
        (self.p - d, self.p + d, self.size.x)
    }
    pub fn round(&self) -> bool {
        self.kind <= Kind::Capsule
    }
}

#[derive(Clone, Copy, Default)]
pub struct Point {
    pub p: V3,
    /// From each body's centre of mass.
    ra: V3,
    rb: V3,
    pub gap: f64,
    /// The push that keeps the two apart, and the two that keep them from sliding.
    push: f64,
    hold: [f64; 2],
    mass: f64,
    hold_mass: [f64; 2],
    /// How fast they came towards each other before the step.
    before: f64,
    most: f64,
    /// All pushes of the step together.
    pub sum: f64,
}
/// Where two shapes touch, in one direction.
#[derive(Clone)]
pub struct Contact {
    pub key: u64,
    pub a: u32,
    pub b: u32,
    ba: u32,
    bb: u32,
    pub n: V3,
    t1: V3,
    t2: V3,
    pub at: [Point; 4],
    pub count: usize,
    friction: f64,
    bounce: f64,
    /// How fast `b` moved, seen from `a`.
    pub speed: V3,
}
impl Contact {
    pub fn touching(&self) -> bool {
        self.at[..self.count].iter().any(|p| p.sum > 0.0 || p.push > 0.0 || p.gap < 0.005)
    }
}
/// Two shapes that touch, or a shape in a trigger.
#[derive(Clone, Copy, PartialEq)]
struct Pair {
    key: u64,
    trigger: bool,
    /// At least one of them moves.
    live: bool,
}
#[repr(C)]
pub struct Event {
    /// 0 started, 1 goes on, 2 ended.
    pub what: f64,
    pub trigger: f64,
    pub a: f64,
    pub b: f64,
    /// Where its points start in `points`, and how many there are.
    pub first: f64,
    pub count: f64,
    pub speed: V3,
}
#[repr(C)]
pub struct EventPoint {
    pub p: V3,
    /// From b to a.
    pub n: V3,
    pub gap: f64,
    pub push: f64,
}

pub struct World {
    pub bodies: Vec<Body>,
    free_bodies: Vec<u32>,
    pub shapes: Vec<Shape>,
    free_shapes: Vec<u32>,
    pub tree: Tree,
    pub gravity: V3,
    /// For each layer, a bit for every layer it collides with.
    pub layers: [u32; 32],
    /// Pairs of shapes that don't collide, sorted.
    pub ignored: Vec<u64>,
    contacts: Vec<Contact>,
    old: Vec<Contact>,
    pairs: Vec<Pair>,
    old_pairs: Vec<Pair>,
    pub events: Vec<Event>,
    pub points: Vec<EventPoint>,
    pub hits: Vec<query::Hit>,
    pub grid: Option<blocks::Grid>,
    // Kept to avoid asking for memory again and again.
    sims: Vec<Sim>,
    near: Vec<u64>,
    gather: Gather,
    touches: Vec<Touch>,
    islands: Vec<u32>,
}
pub fn key(a: u32, b: u32) -> u64 {
    (a.min(b) as u64) << 32 | a.max(b) as u64
}
/// How two materials work together. 0 average, 1 multiply, 2 minimum, 3 maximum; the stronger wish wins.
fn mix(a: f64, b: f64, ma: u8, mb: u8) -> f64 {
    let rank = |m: u8| [0, 2, 1, 3][m as usize & 3];
    match if rank(ma) > rank(mb) { ma } else { mb } {
        1 => a * b,
        2 => a.min(b),
        3 => a.max(b),
        _ => (a + b) * 0.5,
    }
}

impl Default for World {
    fn default() -> Self {
        World {
            bodies: Vec::new(), free_bodies: Vec::new(), shapes: Vec::new(), free_shapes: Vec::new(), tree: Tree::default(), gravity: v3(0.0, -9.81, 0.0), layers: [u32::MAX; 32], ignored: Vec::new(), contacts: Vec::new(), old: Vec::new(), pairs: Vec::new(), old_pairs: Vec::new(),
            events: Vec::new(), points: Vec::new(), hits: Vec::new(), grid: None, sims: Vec::new(), near: Vec::new(), gather: Gather::default(), touches: Vec::new(), islands: Vec::new(),
        }
    }
}
impl World {
    // --- things come and go ---------------------------------------------------------------------

    pub fn add_body(&mut self) -> u32 {
        if let Some(i) = self.free_bodies.pop() {
            self.bodies[i as usize] = Body::new();
            return i;
        }
        self.bodies.push(Body::new());
        self.bodies.len() as u32 - 1
    }
    /// Its shapes stay where they are, without a body.
    pub fn remove_body(&mut self, i: u32) {
        for s in std::mem::take(&mut self.bodies[i as usize].shapes) {
            let s = &mut self.shapes[s as usize];
            s.body = NONE;
        }
        self.bodies[i as usize].used = false;
        self.free_bodies.push(i);
        self.contacts.retain(|c| c.ba != i && c.bb != i);
    }
    pub fn add_shape(&mut self, s: Shape, body: u32) -> u32 {
        let i = if let Some(i) = self.free_shapes.pop() {
            self.shapes[i as usize] = s;
            i
        } else {
            self.shapes.push(s);
            self.shapes.len() as u32 - 1
        };
        self.shapes[i as usize].body = body;
        if body != NONE {
            self.bodies[body as usize].shapes.push(i);
            self.weigh(body);
        }
        self.place(i);
        self.track(i);
        i
    }
    pub fn remove_shape(&mut self, i: u32) {
        let (body, node, min, max) = { let s = &mut self.shapes[i as usize]; s.used = false; s.mesh = None; (s.body, s.node, s.min, s.max) };
        if node != NONE {
            self.tree.remove(node);
        }
        self.shapes[i as usize].node = NONE;
        self.wake(min, max);
        if body != NONE {
            self.bodies[body as usize].shapes.retain(|&s| s != i);
            self.weigh(body);
        }
        self.contacts.retain(|c| c.a != i && c.b != i);
        self.pairs.retain(|p| (p.key >> 32) as u32 != i && p.key as u32 != i);
        self.ignored.retain(|k| (k >> 32) as u32 != i && *k as u32 != i);
        self.free_shapes.push(i);
    }
    /// After a shape's place, size or body changed.
    pub fn move_shape(&mut self, i: u32, body: u32) {
        let (old, min, max) = { let s = &self.shapes[i as usize]; (s.body, s.min, s.max) };
        if old != body {
            if old != NONE {
                self.bodies[old as usize].shapes.retain(|&s| s != i);
                self.weigh(old);
            }
            self.shapes[i as usize].body = body;
            if body != NONE {
                self.bodies[body as usize].shapes.push(i);
            }
            self.contacts.retain(|c| c.a != i && c.b != i);
        }
        self.wake(min, max);
        if body != NONE {
            self.weigh(body);
        }
        self.place(i);
        self.track(i);
        let s = &self.shapes[i as usize];
        self.wake(s.min, s.max);
    }
    /// Wakes everything that touches this box.
    pub fn wake(&mut self, min: V3, max: V3) {
        let (shapes, bodies) = (&self.shapes, &mut self.bodies);
        self.tree.query(min - V3::all(0.05), max + V3::all(0.05), |i| {
            let b = shapes[i as usize].body;
            if b != NONE && bodies[b as usize].free() {
                bodies[b as usize].awake = 1.0;
                bodies[b as usize].rest = 0.0;
            }
        });
    }
    /// Works out where a body's weight is and how hard it is to turn, from its shapes.
    pub fn weigh(&mut self, body: u32) {
        let shapes = std::mem::take(&mut self.bodies[body as usize].shapes);
        let (mut volume, mut center, mut parts) = (0.0, V3::ZERO, Vec::new());
        let (mut core, mut reach) = (f64::MAX, 0.0f64);
        for &i in &shapes {
            let s = &self.shapes[i as usize];
            if s.trigger || s.kind >= Kind::Mesh {
                continue;
            }
            let (r, h) = (s.size.x, s.size.y);
            // Volume, and how hard a solid thing of that shape is to turn, per kilogram.
            let (v, d) = match s.kind {
                Kind::Ball => (4.1888 * r * r * r, V3::all(0.4 * r * r)),
                Kind::Capsule => {
                    let (cyl, ball) = (std::f64::consts::PI * r * r * 2.0 * h, 4.1888 * r * r * r);
                    let all = (cyl + ball).max(1e-12);
                    let y = (cyl * 0.5 + ball * 0.4) * r * r / all;
                    let x = (cyl * (r * r / 4.0 + h * h / 3.0) + ball * (0.4 * r * r + h * h + 0.75 * h * r)) / all;
                    (all, v3(x, y, x))
                }
                _ => { let q = s.size.times(s.size); (8.0 * s.size.x * s.size.y * s.size.z, v3(q.y + q.z, q.x + q.z, q.x + q.y) * (1.0 / 3.0)) }
            };
            let v = v.max(1e-9);
            volume += v;
            center += s.at * v;
            parts.push((v, d, s.at, s.turn.mat()));
            core = core.min(if s.kind == Kind::Box { r.min(h).min(s.size.z) } else { r });
        }
        let b = &mut self.bodies[body as usize];
        if !b.own_center {
            b.center = if volume > 0.0 { center * (1.0 / volume) } else { V3::ZERO };
        }
        let mut all = M3::ZERO;
        for (v, d, at, m) in &parts {
            let o = *at - b.center;
            let far = M3 { x: v3(o.y * o.y + o.z * o.z, -o.x * o.y, -o.x * o.z), y: v3(-o.x * o.y, o.x * o.x + o.z * o.z, -o.y * o.z), z: v3(-o.x * o.z, -o.y * o.z, o.x * o.x + o.y * o.y) };
            all = all.plus(&m.after(&M3::diag(*d)).after(&m.flip()).plus(&far).scaled(v / volume));
        }
        for &i in &shapes {
            let s = &self.shapes[i as usize];
            let r = match s.kind { Kind::Ball => s.size.x, Kind::Capsule => s.size.x + s.size.y, _ => s.size.len() };
            reach = reach.max((s.at - b.center).len() + r);
        }
        b.inertia = if parts.is_empty() { M3::ONE } else { all.inverse() };
        b.reach = if parts.is_empty() { 0.5 } else { reach };
        b.core = if core == f64::MAX { 0.0 } else { core };
        b.com = b.pos + b.rot.turn(b.center);
        b.shapes = shapes;
    }
    /// Works out where a shape is in the world.
    pub fn place(&mut self, i: u32) {
        let s = &mut self.shapes[i as usize];
        if s.body == NONE {
            s.p = s.at;
            s.m = s.turn.mat();
        } else {
            let b = &self.bodies[s.body as usize];
            let m = b.rot.mat();
            s.p = b.pos + m.mul(s.at);
            s.m = m.after(&s.turn.mat());
        }
        s.bound();
    }
    /// Tells the tree where a shape is. Things that move get a box with room to spare.
    pub fn track(&mut self, i: u32) {
        let s = &mut self.shapes[i as usize];
        if s.kind == Kind::Blocks {
            return;
        }
        if s.node != NONE && s.body != NONE && self.tree.holds(s.node, s.min, s.max) {
            return;
        }
        let room = if s.body == NONE { V3::ZERO } else { V3::all(0.1) };
        if s.node == NONE {
            s.node = self.tree.add(i, s.min - room, s.max + room);
        } else {
            self.tree.set(s.node, s.min - room, s.max + room);
        }
    }
    /// Pushes a body. `mode`: 0 force, 1 impulse, 2 change of speed, 5 acceleration.
    pub fn push(&mut self, i: u32, f: V3, t: V3, mode: u32) {
        let b = &mut self.bodies[i as usize];
        if b.kind != FREE || !(f.finite() && t.finite()) {
            return;
        }
        b.awake = 1.0;
        b.rest = 0.0;
        let m = b.rot.mat();
        match mode {
            0 => {
                b.force += f;
                b.torque += t;
            }
            5 => {
                b.force += f * b.mass;
                b.torque += m.mul(b.inertia.inverse().mul(m.back(t))) * b.mass;
            }
            1 => {
                b.vel += f * (1.0 / b.mass);
                b.ang += m.mul(b.inertia.mul(m.back(t))) * (1.0 / b.mass);
            }
            _ => {
                b.vel += f;
                b.ang += t;
            }
        }
    }
    pub fn wake_body(&mut self, i: u32) {
        self.bodies[i as usize].awake = 1.0;
        self.bodies[i as usize].rest = 0.0;
    }
    /// After a body was put somewhere else.
    pub fn move_body(&mut self, i: u32) {
        let b = &mut self.bodies[i as usize];
        b.rot = b.rot.norm();
        b.com = b.pos + b.rot.turn(b.center);
        for k in 0..self.bodies[i as usize].shapes.len() {
            let s = self.bodies[i as usize].shapes[k];
            self.place(s);
            self.track(s);
        }
    }

    // --- one step ----------------------------------------------------------------------------------

    pub fn step(&mut self, dt: f64) {
        self.events.clear();
        self.points.clear();
        if !(dt > 0.0) {
            return;
        }
        for b in self.bodies.iter_mut().filter(|b| b.used) {
            if !(b.pos.finite() && b.vel.finite() && b.ang.finite() && b.force.finite() && b.torque.finite()) {
                b.vel = V3::ZERO;
                b.ang = V3::ZERO;
                b.force = V3::ZERO;
                b.torque = V3::ZERO;
                if !b.pos.finite() {
                    b.pos = V3::ZERO;
                }
            }
            b.rot = b.rot.norm();
            b.com = b.pos + b.rot.turn(b.center);
            if b.kind == MOVED {
                let (v, w) = if b.planned != 0.0 { ((b.to - b.pos) * (1.0 / dt), b.to_rot.after(b.rot.back()).turned() * (1.0 / dt)) } else { (V3::ZERO, V3::ZERO) };
                b.vel = v;
                b.ang = w;
            }
        }
        self.find(dt);
        self.join();
        self.solve(dt);
        self.finish(dt);
        self.report();
    }

    fn allowed(&self, i: u32, j: u32) -> bool {
        let (s, t) = (&self.shapes[i as usize], &self.shapes[j as usize]);
        self.layers[s.layer as usize & 31] >> (t.layer & 31) & 1 == 1 && (self.ignored.is_empty() || self.ignored.binary_search(&key(i, j)).is_err())
    }
    /// How far a point of a shape can get in this step.
    fn travel(&self, i: u32, dt: f64) -> (V3, f64) {
        let b = self.shapes[i as usize].body;
        if b == NONE {
            return (V3::ZERO, 0.0);
        }
        let b = &self.bodies[b as usize];
        let fall = if b.kind == FREE { self.gravity * (b.gravity * dt) } else { V3::ZERO };
        ((b.vel + fall) * dt, b.ang.len() * b.reach * dt)
    }
    /// Finds what is close to each other, and where it touches.
    fn find(&mut self, dt: f64) {
        std::mem::swap(&mut self.contacts, &mut self.old);
        std::mem::swap(&mut self.pairs, &mut self.old_pairs);
        self.contacts.clear();
        self.pairs.clear();
        let mut near = std::mem::take(&mut self.near);
        near.clear();
        let looks = |b: u32, bodies: &Vec<Body>| b != NONE && (bodies[b as usize].active() || bodies[b as usize].kind == MOVED);
        // Fast things get a box in the tree for their whole way, so that two of them can't miss each other.
        for i in 0..self.shapes.len() as u32 {
            let s = &self.shapes[i as usize];
            if s.used && s.node != NONE && looks(s.body, &self.bodies) {
                let (go, room) = (self.travel(i, dt).0, V3::all(0.1));
                let (min, max) = (s.min.min(s.min + go), s.max.max(s.max + go));
                if go.len2() > 0.01 && !self.tree.holds(s.node, min, max) {
                    self.tree.set(s.node, min - room, max + room);
                }
            }
        }
        for i in 0..self.shapes.len() as u32 {
            let s = &self.shapes[i as usize];
            if !s.used || !looks(s.body, &self.bodies) {
                continue;
            }
            let falls = self.bodies[s.body as usize].kind == FREE;
            let (go, turn) = self.travel(i, dt);
            let room = V3::all(0.02 + turn);
            let (min, max) = (s.min.min(s.min + go) - room, s.max.max(s.max + go) + room);
            self.tree.query(min, max, |j| {
                let t = &self.shapes[j as usize];
                if j == i || t.body == s.body || looks(t.body, &self.bodies) && j < i {
                    return;
                }
                let other_falls = t.body != NONE && self.bodies[t.body as usize].kind == FREE;
                if (falls || other_falls || s.trigger || t.trigger) && self.allowed(i, j) {
                    near.push(key(i, j));
                }
            });
            if let Some(g) = &self.grid {
                if falls && !s.trigger && self.allowed(i, g.shape) {
                    near.push(key(i, g.shape));
                }
            }
        }
        near.sort_unstable();
        near.dedup();
        for &k in &near {
            self.touch((k >> 32) as u32, k as u32, dt);
        }
        // What lies still goes on touching.
        let still = |s: u32| !looks(self.shapes[s as usize].body, &self.bodies);
        for c in &self.old {
            if still(c.a) && still(c.b) {
                self.contacts.push(c.clone());
            }
        }
        for p in &self.old_pairs {
            if still((p.key >> 32) as u32) && still(p.key as u32) {
                self.pairs.push(Pair { live: false, ..*p });
            }
        }
        self.contacts.sort_by_key(|c| c.key);
        self.near = near;
    }
    /// Works out where two shapes touch, and remembers how hard they pushed in the last step.
    fn touch(&mut self, i: u32, j: u32, dt: f64) {
        let ((gi, ti), (gj, tj)) = (self.travel(i, dt), self.travel(j, dt));
        let (s, t) = (&self.shapes[i as usize], &self.shapes[j as usize]);
        let k = key(i, j);
        self.touches.clear();
        if s.trigger || t.trigger {
            query::collide(s, t, 0.0, V3::ZERO, &mut self.gather, &mut self.touches);
            if !self.touches.is_empty() {
                self.pairs.push(Pair { key: k, trigger: true, live: true });
            }
            return;
        }
        let go = gj - gi;
        let margin = 0.02 + (go.len() + ti + tj).min(4.0);
        if let Some(g) = &self.grid {
            if g.shape == i || g.shape == j {
                g.touch(if g.shape == i { t } else { s }, margin, if g.shape == i { go } else { -go }, &mut self.gather, &mut self.touches);
                if g.shape == j {
                    for t in &mut self.touches {
                        *t = t.turned();
                    }
                }
            } else {
                query::collide(s, t, margin, go, &mut self.gather, &mut self.touches);
            }
        } else {
            query::collide(s, t, margin, go, &mut self.gather, &mut self.touches);
        }
        let (ba, bb) = (s.body, t.body);
        let com = |b: u32| if b == NONE { V3::ZERO } else { self.bodies[b as usize].com };
        let (ca, cb) = (com(ba), com(bb));
        let start = self.old.partition_point(|c| c.key < k);
        for touch in &self.touches {
            let mut c = Contact { key: k, a: i, b: j, ba, bb, n: touch.n, t1: V3::ZERO, t2: V3::ZERO, at: [Point::default(); 4], count: touch.count, friction: 0.0, bounce: mix(s.bounce, t.bounce, s.bounce_mix, t.bounce_mix), speed: V3::ZERO };
            c.t1 = c.n.side();
            c.t2 = c.n.cross(c.t1);
            c.friction = -1.0; // decided when it is known whether it slides
            for (p, new) in c.at.iter_mut().zip(&touch.at[..touch.count]) {
                *p = Point { p: new.0, ra: new.0 - ca, rb: new.0 - touch.slip - cb, gap: new.1, ..Default::default() };
                let mut best = 0.05f64 * 0.05;
                for o in self.old[start..].iter().take_while(|o| o.key == k).filter(|o| o.n.dot(c.n) > 0.9) {
                    for q in &o.at[..o.count] {
                        let d = (q.ra - p.ra).len2().min((q.rb - p.rb).len2());
                        if d < best {
                            best = d;
                            p.push = q.push;
                            let hold = o.t1 * q.hold[0] + o.t2 * q.hold[1];
                            p.hold = [hold.dot(c.t1), hold.dot(c.t2)];
                        }
                    }
                }
            }
            self.contacts.push(c);
        }
    }

    /// Finds groups of things that touch each other. A group is awake or asleep as a whole.
    fn join(&mut self) {
        let mut up = std::mem::take(&mut self.islands);
        up.clear();
        up.extend(0..self.bodies.len() as u32);
        fn top(up: &mut [u32], mut i: u32) -> u32 {
            while up[i as usize] != i {
                up[i as usize] = up[up[i as usize] as usize];
                i = up[i as usize];
            }
            i
        }
        let kind = |b: u32, bodies: &Vec<Body>| if b == NONE { 0 } else { bodies[b as usize].kind };
        for c in &self.contacts {
            if !c.at[..c.count].iter().any(|p| p.gap < 0.02 || p.push > 0.0) {
                continue;
            }
            let (ka, kb) = (kind(c.ba, &self.bodies), kind(c.bb, &self.bodies));
            if ka == FREE && kb == FREE {
                let (a, b) = (top(&mut up, c.ba), top(&mut up, c.bb));
                up[a as usize] = b;
            } else {
                // Something that is moved by plan wakes what it touches.
                for (b, o, kb, ko) in [(c.ba, c.bb, ka, kb), (c.bb, c.ba, kb, ka)] {
                    if kb == FREE && ko == MOVED && (self.bodies[o as usize].vel.len2() > 1e-8 || self.bodies[o as usize].ang.len2() > 1e-8) {
                        self.bodies[b as usize].awake = 1.0;
                        self.bodies[b as usize].rest = 0.0;
                    }
                }
            }
        }
        for i in 0..up.len() as u32 {
            let t = top(&mut up, i);
            up[i as usize] = t;
        }
        let mut awake = vec![false; up.len()];
        for (i, b) in self.bodies.iter().enumerate() {
            awake[up[i] as usize] |= b.active();
        }
        for (i, b) in self.bodies.iter_mut().enumerate() {
            if b.free() && b.awake == 0.0 && awake[up[i] as usize] {
                b.awake = 1.0;
                b.rest = 0.0;
            }
        }
        self.islands = up;
    }

    /// Takes over the new places, stops what would go through a wall, and puts to sleep what lies still.
    fn finish(&mut self, dt: f64) {
        for i in 0..self.bodies.len() {
            let sim = self.sims[i + 1].clone();
            let b = &self.bodies[i];
            if b.used && b.kind == MOVED {
                let b = &mut self.bodies[i];
                if b.planned != 0.0 {
                    b.pos = b.to;
                    b.rot = b.to_rot.norm();
                    b.planned = 0.0;
                    self.move_body(i as u32);
                }
                continue;
            }
            if !b.active() {
                continue;
            }
            if self.grid.as_ref().map_or(false, |g| !g.here(b.com)) {
                // Its part of the block world isn't there yet: it waits.
                let b = &mut self.bodies[i];
                (b.vel, b.ang, b.force, b.torque) = (V3::ZERO, V3::ZERO, V3::ZERO, V3::ZERO);
                continue;
            }
            let (from, mut go, far) = (b.com, sim.dp, sim.dp.len());
            if b.core > 0.0 && far > b.core * 0.9 {
                let d = go * (1.0 / far);
                if let Some(t) = self.wall(from, d, far + b.core, i as u32) {
                    go = d * (t - b.core * 0.95).clamp(0.0, far);
                }
            }
            let b = &mut self.bodies[i];
            b.vel = sim.v;
            b.ang = sim.w;
            b.force = V3::ZERO;
            b.torque = V3::ZERO;
            b.rot = sim.dq.after(b.rot).norm();
            b.com = from + go;
            b.pos = b.com - b.rot.turn(b.center);
            // Things that are pushed apart move without having speed.
            b.rest = if b.vel.len().max(b.ang.len() * b.reach).max(go.len() / dt) > 0.06 { 0.0 } else { b.rest + dt };
            self.move_body(i as u32);
        }
        let mut rest = vec![f64::MAX; self.bodies.len()];
        for (i, b) in self.bodies.iter().enumerate().filter(|(_, b)| b.free()) {
            let t = self.islands[i] as usize;
            rest[t] = rest[t].min(b.rest);
        }
        for (i, b) in self.bodies.iter_mut().enumerate() {
            if b.active() && rest[self.islands[i] as usize] > 0.5 {
                b.awake = 0.0;
                b.vel = V3::ZERO;
                b.ang = V3::ZERO;
            }
        }
    }

    /// Compares what touches now with what touched before.
    fn report(&mut self) {
        let looks = |s: u32| { let b = self.shapes[s as usize].body; b != NONE && (self.bodies[b as usize].active() || self.bodies[b as usize].kind == MOVED) };
        let mut last = u64::MAX;
        for c in &self.contacts {
            if c.key != last && c.touching() {
                self.pairs.push(Pair { key: c.key, trigger: false, live: looks(c.a) || looks(c.b) });
                last = c.key;
            }
        }
        // A pair that was kept because it lies still is in the list twice if its contact is.
        self.pairs.sort_by_key(|p| (p.key, !p.live));
        self.pairs.dedup_by_key(|p| p.key);
        let mut old = self.old_pairs.iter().peekable();
        let mut add = |what: f64, p: &Pair, points: &mut Vec<EventPoint>| {
            let first = points.len();
            let mut speed = V3::ZERO;
            if !p.trigger && what < 2.0 {
                let start = self.contacts.partition_point(|c| c.key < p.key);
                for c in self.contacts[start..].iter().take_while(|c| c.key == p.key) {
                    speed = c.speed;
                    points.extend(c.at[..c.count].iter().filter(|q| q.sum > 0.0 || q.push > 0.0 || q.gap < 0.005).map(|q| EventPoint { p: q.p, n: -c.n, gap: q.gap, push: q.sum }));
                }
            }
            self.events.push(Event { what, trigger: p.trigger as u8 as f64, a: (p.key >> 32) as f64, b: p.key as u32 as f64, first: first as f64, count: (points.len() - first) as f64, speed });
        };
        for p in &self.pairs {
            while let Some(o) = old.next_if(|o| o.key < p.key) {
                add(2.0, o, &mut self.points);
            }
            if old.next_if(|o| o.key == p.key).is_some() {
                if p.live {
                    add(1.0, p, &mut self.points);
                }
            } else {
                add(0.0, p, &mut self.points);
            }
        }
        for o in old {
            add(2.0, o, &mut self.points);
        }
    }
}
