//! Pushes things apart. Each step is cut into a few small ones. In each, contacts act like stiff springs with a damper,
//! then one more round without springs takes out the speed they added. Called "soft step": https://box2d.org/posts/2024/02/solver2d/
use super::{mix, World, FREE, MOVED};
use crate::math::*;

const PARTS: usize = 4;
/// Slower than this, nothing bounces.
const BOUNCE_FROM: f64 = 1.0;
/// How fast overlapping things may be pushed apart, in m/s.
const PUSH_OUT: f64 = 3.0;

/// A body while the step is worked out.
#[derive(Clone)]
pub struct Sim {
    pub v: V3,
    pub w: V3,
    /// How far it got since the start of the step.
    pub dp: V3,
    pub dq: Q,
    turn: M3,
    /// 1 / mass in each direction, and how easily it turns.
    im: V3,
    ii: M3,
}
impl Sim {
    const FIXED: Sim = Sim { v: V3::ZERO, w: V3::ZERO, dp: V3::ZERO, dq: Q::NONE, turn: M3::ONE, im: V3::ZERO, ii: M3::ZERO };
    #[inline(always)]
    fn at(&self, r: V3) -> V3 {
        self.v + self.w.cross(r)
    }
    #[inline(always)]
    fn hit(&mut self, r: V3, push: V3) {
        self.v += self.im.times(push);
        self.w += self.ii.mul(r.cross(push));
    }
    /// How easily a point gives way in a direction.
    fn gives(&self, r: V3, n: V3) -> f64 {
        let c = r.cross(n);
        self.im.dot(n.times(n)) + c.dot(self.ii.mul(c))
    }
}
/// A spring with a damper, worked out so that it can't explode.
#[derive(Clone, Copy)]
struct Soft {
    speed: f64,
    mass: f64,
    push: f64,
}
fn soft(hertz: f64, damping: f64, h: f64) -> Soft {
    let o = std::f64::consts::TAU * hertz;
    let a1 = 2.0 * damping + h * o;
    let a2 = h * o * a1;
    let a3 = 1.0 / (1.0 + a2);
    Soft { speed: o / a1, mass: a2 * a3, push: a3 }
}
#[inline(always)]
fn two(s: &mut [Sim], a: usize, b: usize) -> (&mut Sim, &mut Sim) {
    debug_assert!(a != b);
    if a < b { let (x, y) = s.split_at_mut(b); (&mut x[a], &mut y[0]) } else { let (x, y) = s.split_at_mut(a); (&mut y[0], &mut x[b]) }
}

impl World {
    pub(super) fn solve(&mut self, dt: f64) {
        let h = dt / PARTS as f64;
        let mut sims = std::mem::take(&mut self.sims);
        sims.clear();
        sims.push(Sim::FIXED);
        for b in &self.bodies {
            let mut s = Sim::FIXED;
            if b.used && b.kind == MOVED {
                s.v = b.vel;
                s.w = b.ang;
            } else if b.active() {
                let k = 1.0 / b.mass.max(1e-6);
                let open = |bit: u8| if b.freeze & bit != 0 { 0.0 } else { 1.0 };
                s.im = v3(open(1), open(2), open(4)) * k;
                let (m, o) = (b.rot.mat(), M3::diag(v3(open(8), open(16), open(32))));
                s.ii = o.after(&m.after(&b.inertia.scaled(k)).after(&m.flip())).after(&o);
                let one = |x: f64| if x > 0.0 { 1.0 } else { 0.0 };
                s.v = b.vel.times(v3(one(s.im.x), one(s.im.y), one(s.im.z)));
                s.w = o.mul(b.ang);
            }
            sims.push(s);
        }
        let mut contacts = std::mem::take(&mut self.contacts);
        let awake = |b: u32| b != u32::MAX && self.bodies[b as usize].active();
        let index = |b: u32| b.wrapping_add(1) as usize; // the world itself is number 0
        let mut work: Vec<usize> = Vec::with_capacity(contacts.len());
        for (i, c) in contacts.iter_mut().enumerate() {
            if !awake(c.ba) && !awake(c.bb) {
                continue;
            }
            work.push(i);
            let (a, b) = (&sims[index(c.ba)], &sims[index(c.bb)]);
            c.speed = b.at(c.at[0].rb) - a.at(c.at[0].ra);
            if c.friction < 0.0 {
                let (s, t) = (&self.shapes[c.a as usize], &self.shapes[c.b as usize]);
                let slides = (c.speed - c.n * c.speed.dot(c.n)).len2() > 0.1 * 0.1;
                c.friction = if slides { mix(s.slide, t.slide, s.grip_mix, t.grip_mix) } else { mix(s.grip, t.grip, s.grip_mix, t.grip_mix) };
            }
            for p in &mut c.at[..c.count] {
                let one = |n: V3| { let k = a.gives(p.ra, n) + b.gives(p.rb, n); if k > 1e-12 { 1.0 / k } else { 0.0 } };
                p.mass = one(c.n);
                p.hold_mass = [one(c.t1), one(c.t2)];
                p.before = (b.at(p.rb) - a.at(p.ra)).dot(c.n);
                p.most = 0.0;
                p.sum = 0.0;
            }
        }
        let hertz = 30.0f64.min(0.25 / h);
        let (loose, tight) = (soft(hertz, 10.0, h), soft(hertz * 2.0, 10.0, h));
        let gravity = self.gravity;
        for _ in 0..PARTS {
            for (s, b) in sims[1..].iter_mut().zip(&self.bodies) {
                if !b.active() {
                    continue;
                }
                s.v += (s.im.times(b.force) + gravity.times(s.im * b.mass) * b.gravity) * h;
                s.w += s.ii.mul(b.torque) * h;
                s.v = s.v * (1.0 / (1.0 + h * b.drag));
                s.w = s.w * (1.0 / (1.0 + h * b.ang_drag));
                let w = s.w.len();
                if w > b.max_spin {
                    s.w = s.w * (b.max_spin / w);
                }
            }
            for &i in &work {
                let c = &contacts[i];
                let (a, b) = two(&mut sims, index(c.ba), index(c.bb));
                for p in &c.at[..c.count] {
                    let push = c.n * p.push + c.t1 * p.hold[0] + c.t2 * p.hold[1];
                    a.hit(p.ra, -push);
                    b.hit(p.rb, push);
                }
            }
            for spring in [true, false] {
                for &i in &work {
                    let c = &mut contacts[i];
                    let (a, b) = two(&mut sims, index(c.ba), index(c.bb));
                    let fixed = a.im == V3::ZERO || b.im == V3::ZERO;
                    let k = if fixed { tight } else { loose };
                    for p in &mut c.at[..c.count] {
                        let way = b.dp - a.dp + (b.turn.mul(p.rb) - p.rb) - (a.turn.mul(p.ra) - p.ra);
                        let gap = p.gap + way.dot(c.n);
                        let (speed, mass, give) = if gap > 0.0 { (gap / h, 1.0, 0.0) } else if spring { ((k.speed * gap).max(-PUSH_OUT), k.mass, k.push) } else { (0.0, 1.0, 0.0) };
                        let v = (b.at(p.rb) - a.at(p.ra)).dot(c.n);
                        let new = (p.push - p.mass * mass * (v + speed) - give * p.push).max(0.0);
                        let d = c.n * (new - p.push);
                        p.push = new;
                        p.most = p.most.max(new);
                        a.hit(p.ra, -d);
                        b.hit(p.rb, d);
                    }
                    for p in &mut c.at[..c.count] {
                        let v = b.at(p.rb) - a.at(p.ra);
                        let mut x = p.hold[0] - p.hold_mass[0] * v.dot(c.t1);
                        let mut y = p.hold[1] - p.hold_mass[1] * v.dot(c.t2);
                        let (l, most) = ((x * x + y * y).sqrt(), c.friction * p.push);
                        if l > most {
                            let k = if l > 0.0 { most / l } else { 0.0 };
                            x *= k;
                            y *= k;
                        }
                        let d = c.t1 * (x - p.hold[0]) + c.t2 * (y - p.hold[1]);
                        p.hold = [x, y];
                        a.hit(p.ra, -d);
                        b.hit(p.rb, d);
                    }
                }
                if spring {
                    for (s, b) in sims[1..].iter_mut().zip(&self.bodies) {
                        if b.active() || b.used && b.kind == MOVED {
                            s.dp += s.v * h;
                            s.dq = s.dq.spin(s.w, h);
                            s.turn = s.dq.mat();
                        }
                    }
                }
            }
            for &i in &work {
                let c = &mut contacts[i];
                for p in &mut c.at[..c.count] {
                    p.sum += p.push;
                }
            }
        }
        for &i in &work {
            let c = &mut contacts[i];
            if c.bounce <= 0.0 {
                continue;
            }
            let (a, b) = two(&mut sims, index(c.ba), index(c.bb));
            for p in &mut c.at[..c.count] {
                if p.before > -BOUNCE_FROM || p.most == 0.0 {
                    continue;
                }
                let v = (b.at(p.rb) - a.at(p.ra)).dot(c.n);
                let new = (p.push - p.mass * (v + c.bounce * p.before)).max(0.0);
                let d = c.n * (new - p.push);
                p.sum += new - p.push;
                p.push = new;
                a.hit(p.ra, -d);
                b.hit(p.rb, d);
            }
        }
        for (s, b) in sims[1..].iter_mut().zip(&self.bodies) {
            if b.kind == FREE && b.active() && !(s.v.finite() && s.w.finite() && s.dp.finite()) {
                *s = Sim::FIXED; // better to stop than to disappear
            }
        }
        self.contacts = contacts;
        self.sims = sims;
    }
}
