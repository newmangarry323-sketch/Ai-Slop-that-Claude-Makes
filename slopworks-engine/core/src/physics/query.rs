//! Questions about the world: what does a ray hit, what is inside a ball, where do two shapes touch.
use super::collide::*;
use super::tree::NONE;
use super::{Kind, Shape, World, FREE};
use crate::math::*;

#[repr(C)]
#[derive(Clone, Copy, Default, Debug)]
pub struct Hit {
    pub shape: f64,
    pub t: f64,
    pub p: V3,
    pub n: V3,
    /// Which triangle or block.
    pub a: f64,
    pub b: f64,
    pub c: f64,
    pub extra: f64,
}
#[derive(Clone, Copy)]
pub struct Filter {
    pub mask: u32,
    pub triggers: bool,
    /// Leaves out this shape, and everything on this body.
    pub skip: u32,
    pub skip_body: u32,
}
impl Filter {
    pub fn new(mask: u32, triggers: bool) -> Filter {
        Filter { mask, triggers, skip: NONE, skip_body: NONE }
    }
    #[inline(always)]
    fn wants(&self, i: u32, s: &Shape) -> bool {
        self.mask >> (s.layer & 31) & 1 == 1 && (self.triggers || !s.trigger) && i != self.skip && (s.body == NONE || s.body != self.skip_body)
    }
}

// --- things that come closer -----------------------------------------------------------------------

/// Moves a line with a radius along `d` until it touches. `gap(move)` tells how far apart it is then, from where, and
/// the closest point. Each jump goes to the plane in between, so it can't jump over anything.
pub fn sweep(gap: impl Fn(V3) -> (f64, V3, V3), d: V3, far: f64, r: f64) -> Option<(f64, V3, V3)> {
    let mut t = 0.0;
    let mut last = None;
    for i in 0..40 {
        let (l, n, q) = gap(d * t);
        let (s, a) = (l - r, -d.dot(n));
        if s < 1e-4 {
            return if a > 1e-6 && (i > 0 || s > -1e-3) { Some((t, n, q)) } else { None };
        }
        if a < 1e-6 {
            return None;
        }
        t += s / a;
        if t > far {
            return None;
        }
        last = Some((t, n, q));
    }
    last
}
/// Is a touch that is still to come real? Things may pass by each other. If so, it is worked out for the moment they meet.
pub fn arrives(x: Touch, go: V3, r: f64, gap: impl Fn(V3) -> (f64, V3, V3), touch: impl Fn(V3) -> Option<Touch>) -> Option<Touch> {
    if x.deepest() < 0.03 {
        return Some(x);
    }
    let l = go.len();
    if l < 1e-9 {
        return None;
    }
    let d = go * (1.0 / l);
    let (t, n, _) = sweep(gap, d, l + 0.02, r)?;
    let y = touch(d * t)?;
    if y.n.dot(n) < 0.7 { None } else { Some(y.later(d * t)) }
}
pub fn box_gap(h: V3, a: V3, b: V3) -> (f64, V3, V3) {
    let (p, q, l) = line_box(a, b, h);
    if l > 1e-7 { (l, (p - q) * (1.0 / l), q) } else { let (n, push) = way_out(a, b, h); (-push, n, p) }
}
pub fn line_gap(t: (V3, V3, f64), a: V3, b: V3) -> (f64, V3, V3) {
    let (i, j) = closest_lines(a, b, t.0, t.1);
    let (p, q) = (along(a, b, i), along(t.0, t.1, j));
    let l = (p - q).len();
    let n = if l > 1e-9 { (p - q) * (1.0 / l) } else { V3::UP };
    (l - t.2, n, q + n * t.2)
}

/// Where two shapes touch now, or will in this step. `go`: how far `t` moves, seen from `s`.
pub fn collide(s: &Shape, t: &Shape, margin: f64, go: V3, gather: &mut Gather, out: &mut Vec<Touch>) {
    if s.kind > t.kind {
        let n = out.len();
        collide(t, s, margin, -go, gather, out);
        for x in &mut out[n..] {
            *x = x.turned();
        }
        return;
    }
    let far = go.len();
    // Boxes that are fast are looked at in several places on their way.
    let parts = |core: f64| ((far / (core * 0.5).max(0.05)).ceil()).clamp(1.0, 8.0);
    match (s.kind, t.kind) {
        (_, Kind::Blocks) | (Kind::Mesh, _) => {}
        (_, Kind::Mesh) => {
            let Some(mesh) = &t.mesh else { return };
            let (at, m) = (t.p, &t.m);
            let to = |p: V3| m.back(p - at);
            let go = m.back(-go); // how `s` moves, seen from the mesh
            let start = out.len();
            gather.clear();
            if s.round() {
                let (a, b, r) = s.line();
                let (a, b) = (to(a), to(b));
                let (lo, hi) = (a.min(b) - V3::all(r + 0.03), a.max(b) + V3::all(r + 0.03));
                let mut late: Option<Touch> = None;
                mesh.near(lo.min(lo + go), hi.max(hi + go), |i| {
                    let (c, n, sharp) = (mesh.corners(i), mesh.n[i], &mesh.sharp[i]);
                    let touch = |o: V3| triangle_round(&c, n, sharp, a + o, b + o, r, margin.min(0.03));
                    if let Some(x) = touch(V3::ZERO) {
                        gather.add(&x);
                    } else if far > 0.01 {
                        let gap = |o: V3| { let (p, q, l, _) = line_triangle(a + o, b + o, &c, n); (l, if l > 1e-7 { (p - q) * (1.0 / l) } else { n }, q) };
                        if let Some((k, _, _)) = sweep(gap, go * (1.0 / far), far + 0.02, r) {
                            let o = go * (k / far);
                            if let Some(x) = touch(o).map(|x| x.later(o)) {
                                if x.n.dot(go) < 0.0 && late.map_or(true, |l| x.deepest() < l.deepest()) {
                                    late = Some(x);
                                }
                            }
                        }
                    }
                });
                gather.each(|x| out.push(x));
                out.extend(late.filter(|l| !gather.has(l.n)));
            } else {
                let h = Hull::cube(to(s.p), &m.flip().after(&s.m), s.size);
                let k = parts(s.size.x.min(s.size.y).min(s.size.z));
                let room = margin - far + far / k;
                for i in 0..k as usize {
                    let o = go * (i as f64 / k);
                    let b = h.moved(o);
                    let (lo, hi) = b.v.iter().fold((b.v[0], b.v[0]), |(lo, hi), p| (lo.min(*p), hi.max(*p)));
                    gather.clear();
                    mesh.near(lo - V3::all(room), hi + V3::all(room), |i| {
                        if let Some(x) = triangle_hull(&mesh.corners(i), mesh.n[i], &b, room) {
                            gather.add(&x);
                        }
                    });
                    let known = out.len();
                    gather.each(|x| {
                        if !out[start..known].iter().any(|y| y.n.dot(x.n) > 0.95) {
                            out.push(x.later(o));
                        }
                    });
                }
            }
            for x in &mut out[start..] {
                *x = x.placed(at, m).turned();
            }
        }
        (Kind::Box, Kind::Box) => {
            let (a, b) = (Hull::cube(s.p, &s.m, s.size), Hull::cube(t.p, &t.m, t.size));
            let least = |v: V3| v.x.min(v.y).min(v.z);
            let k = parts(least(s.size).min(least(t.size)));
            for i in 0..k as usize {
                let o = go * (i as f64 / k);
                if let Some(x) = hull_hull(&a, &b.moved(o), margin - far + far / k) {
                    out.push(x.later(o));
                    break;
                }
            }
        }
        (_, Kind::Box) => {
            let (a, b, r) = s.line();
            let (a, b) = (t.m.back(a - t.p), t.m.back(b - t.p));
            let x = box_round(t.size, a, b, r, margin).and_then(|x| arrives(x, t.m.back(-go), r, |o| box_gap(t.size, a + o, b + o), |o| box_round(t.size, a + o, b + o, r, 0.03)));
            out.extend(x.map(|x| x.placed(t.p, &t.m).turned()));
        }
        _ => {
            let (a, b) = (s.line(), t.line());
            let x = round_round(a, b, margin).and_then(|x| arrives(x, go, b.2, |o| line_gap(a, b.0 + o, b.1 + o), |o| round_round(a, (b.0 + o, b.1 + o, b.2), 0.03)));
            out.extend(x);
        }
    }
}

// --- rays ----------------------------------------------------------------------------------------------

fn ray_ball(o: V3, d: V3, c: V3, r: f64) -> Option<f64> {
    let m = o - c;
    let (b, c) = (m.dot(d), m.len2() - r * r);
    if c < 0.0 || b > 0.0 {
        return None;
    }
    let h = b * b - c;
    if h < 0.0 { None } else { Some((-b - h.sqrt()).max(0.0)) }
}
fn ray_line(o: V3, d: V3, a: V3, b: V3, r: f64) -> Option<f64> {
    let (e, m) = (b - a, o - a);
    let l = e.len2();
    if l < 1e-12 {
        return ray_ball(o, d, a, r);
    }
    let on = (m.dot(e) / l).clamp(0.0, 1.0);
    if (m - e * on).len2() < r * r {
        return None; // starts inside
    }
    // The round side first, then the ends.
    let (de, me) = (d.dot(e), m.dot(e));
    let (k, i, j) = (l - de * de, l * m.dot(d) - me * de, l * (m.len2() - r * r) - me * me);
    let h = i * i - k * j;
    let mut best = None;
    if k > 1e-12 * l && h >= 0.0 {
        let t = (-i - h.sqrt()) / k;
        let y = me + t * de;
        if t >= 0.0 && y >= 0.0 && y <= l {
            best = Some(t);
        }
    }
    [ray_ball(o, d, a, r), ray_ball(o, d, b, r)].into_iter().flatten().fold(best, |m: Option<f64>, t| Some(m.map_or(t, |m| m.min(t))))
}
/// A box around zero. Gives how far, and the side.
pub fn ray_box(o: V3, d: V3, h: V3) -> Option<(f64, V3)> {
    let (mut near, mut far, mut n) = (f64::MIN, f64::MAX, V3::ZERO);
    for i in 0..3 {
        if d[i].abs() < 1e-12 {
            if o[i].abs() > h[i] {
                return None;
            }
            continue;
        }
        let s = -d[i].signum();
        let (t0, t1) = ((s * h[i] - o[i]) / d[i], (-s * h[i] - o[i]) / d[i]);
        if t0 > near {
            near = t0;
            n = V3::ZERO;
            n[i] = s;
        }
        far = far.min(t1);
    }
    if near > far || near < 0.0 { None } else { Some((near, n)) }
}
/// Where a ray enters a shape. Shapes that it starts in don't count.
pub fn ray_shape(s: &Shape, o: V3, d: V3, far: f64) -> Option<(f64, V3, usize)> {
    let hit = match s.kind {
        Kind::Ball => ray_ball(o, d, s.p, s.size.x).map(|t| (t, (o + d * t - s.p).norm(), 0)),
        Kind::Capsule => {
            let (a, b, r) = s.line();
            ray_line(o, d, a, b, r).map(|t| {
                let p = o + d * t;
                let e = b - a;
                (t, (p - along(a, b, ((p - a).dot(e) / e.len2().max(1e-12)).clamp(0.0, 1.0))).norm(), 0)
            })
        }
        Kind::Box => ray_box(s.m.back(o - s.p), s.m.back(d), s.size).map(|(t, n)| (t, s.m.mul(n), 0)),
        Kind::Mesh => s.mesh.as_ref().and_then(|m| m.ray(s.m.back(o - s.p), s.m.back(d), far).map(|(t, i)| (t, s.m.mul(m.n[i]), i))),
        Kind::Blocks => None,
    };
    hit.filter(|h| h.0 <= far)
}

impl World {
    /// The first thing a ray hits, or everything it hits (in no order).
    pub fn ray(&mut self, o: V3, d: V3, far: f64, f: &Filter, all: bool) {
        let mut hits = std::mem::take(&mut self.hits);
        hits.clear();
        let mut end = far;
        if let Some(g) = &self.grid {
            if f.wants(g.shape, &self.shapes[g.shape as usize]) {
                if let Some(h) = g.ray(o, d, far, false) {
                    hits.push(h);
                    if !all {
                        end = h.t;
                    }
                }
            }
        }
        self.tree.ray(o, d, end, |i, end| {
            let s = &self.shapes[i as usize];
            if !f.wants(i, s) {
                return end;
            }
            let Some((t, n, k)) = ray_shape(s, o, d, end) else { return end };
            if !all {
                hits.clear();
            }
            hits.push(Hit { shape: i as f64, t, p: o + d * t, n, a: k as f64, ..Default::default() });
            if all { end } else { t }
        });
        self.hits = hits;
    }
    /// For fast bodies: how far to the next thing that stands still.
    pub(super) fn wall(&self, o: V3, d: V3, far: f64, body: u32) -> Option<f64> {
        let meets = |g: &&super::blocks::Grid| self.bodies[body as usize].shapes.first().map_or(true, |k| self.allowed(*k, g.shape));
        let mut best = self.grid.as_ref().filter(meets).and_then(|g| g.ray(o, d, far, true)).map(|h| h.t);
        self.tree.ray(o, d, best.unwrap_or(far), |i, end| {
            let s = &self.shapes[i as usize];
            if s.trigger || s.body == body || s.body != NONE && self.bodies[s.body as usize].kind == FREE || self.layers[s.layer as usize & 31] == 0 {
                return end;
            }
            if let Some(&k) = self.bodies[body as usize].shapes.first() {
                if self.layers[s.layer as usize & 31] >> (self.shapes[k as usize].layer & 31) & 1 == 0 {
                    return end;
                }
            }
            match ray_shape(s, o, d, end) {
                Some((t, _, _)) => { best = Some(t); t }
                None => end,
            }
        });
        best
    }
    /// Moves a ball or capsule until it touches something.
    pub fn cast(&mut self, a: V3, b: V3, r: f64, d: V3, far: f64, f: &Filter, all: bool) {
        let mut hits = std::mem::take(&mut self.hits);
        hits.clear();
        let (lo, hi, go) = (a.min(b) - V3::all(r), a.max(b) + V3::all(r), d * far);
        let mut end = far;
        let mut add = |h: Hit| {
            if all || h.t < end {
                if !all {
                    end = h.t;
                    hits.clear();
                }
                hits.push(h);
            }
        };
        self.tree.query(lo.min(lo + go), hi.max(hi + go), |i| {
            let s = &self.shapes[i as usize];
            if f.wants(i, s) {
                if let Some((t, n, q, k)) = sweep_shape(s, a, b, r, d, far) {
                    add(Hit { shape: i as f64, t, p: q, n, a: k as f64, ..Default::default() });
                }
            }
        });
        if let Some(g) = &self.grid {
            if f.wants(g.shape, &self.shapes[g.shape as usize]) {
                if let Some(h) = g.cast(a, b, r, d, far) {
                    add(h);
                }
            }
        }
        self.hits = hits;
    }
    /// Everything that a shape touches.
    pub fn overlap(&mut self, probe: &Shape, f: &Filter) {
        self.hits.clear();
        let (mut gather, mut found) = (std::mem::take(&mut self.gather), Vec::new());
        self.tree.query(probe.min, probe.max, |i| {
            let s = &self.shapes[i as usize];
            if f.wants(i, s) {
                found.clear();
                collide(probe, s, 0.0, V3::ZERO, &mut gather, &mut found);
                if !found.is_empty() {
                    self.hits.push(Hit { shape: i as f64, ..Default::default() });
                }
            }
        });
        if let Some(g) = &self.grid {
            if f.wants(g.shape, &self.shapes[g.shape as usize]) {
                found.clear();
                g.touch(probe, 0.0, V3::ZERO, &mut gather, &mut found);
                if !found.is_empty() {
                    self.hits.push(Hit { shape: g.shape as f64, ..Default::default() });
                }
            }
        }
        self.gather = gather;
    }
}
/// The closest point of a shape, or the point itself if it is inside.
pub fn closest_point(s: &Shape, p: V3) -> V3 {
    let (l, _, q) = match s.kind {
        Kind::Ball | Kind::Capsule => line_gap(s.line(), p, p),
        Kind::Box => { let o = s.m.back(p - s.p); let (l, n, q) = box_gap(s.size, o, o); (l, n, s.p + s.m.mul(q)) }
        Kind::Mesh => {
            let o = s.m.back(p - s.p);
            let mut best = (f64::MAX, V3::UP, p);
            if let Some(m) = &s.mesh {
                for i in 0..m.t.len() {
                    let (_, q, l, _) = line_triangle(o, o, &m.corners(i), m.n[i]);
                    if l < best.0 {
                        best = (l, V3::UP, s.p + s.m.mul(q));
                    }
                }
            }
            best
        }
        Kind::Blocks => (0.0, V3::UP, p),
    };
    if l <= 0.0 { p } else { q }
}
/// Moves a ball or capsule until it touches this shape: how far, the direction, the point and the triangle.
pub fn sweep_shape(s: &Shape, a: V3, b: V3, r: f64, d: V3, far: f64) -> Option<(f64, V3, V3, usize)> {
    match s.kind {
        Kind::Ball | Kind::Capsule => sweep(|o| line_gap(s.line(), a + o, b + o), d, far, r).map(|(t, n, q)| (t, n, q, 0)),
        Kind::Box => {
            let (a, b) = (s.m.back(a - s.p), s.m.back(b - s.p));
            sweep(|o| box_gap(s.size, a + o, b + o), s.m.back(d), far, r).map(|(t, n, q)| (t, s.m.mul(n), s.p + s.m.mul(q), 0))
        }
        Kind::Mesh => {
            let m = s.mesh.as_ref()?;
            let (a, b, d) = (s.m.back(a - s.p), s.m.back(b - s.p), s.m.back(d));
            let (lo, hi, go) = (a.min(b) - V3::all(r), a.max(b) + V3::all(r), d * far);
            let mut best: Option<(f64, V3, V3, usize)> = None;
            m.near(lo.min(lo + go), hi.max(hi + go), |i| {
                let (c, n) = (m.corners(i), m.n[i]);
                if d.dot(n) >= 0.0 || ((a + b) * 0.5 - c[0]).dot(n) < 0.0 {
                    return; // only from the front
                }
                let gap = |o: V3| { let (p, q, l, _) = line_triangle(a + o, b + o, &c, n); (l, if l > 1e-7 { (p - q) * (1.0 / l) } else { n }, q) };
                if let Some((t, k, q)) = sweep(gap, d, far, r) {
                    if best.map_or(true, |b| t < b.0) {
                        let edge = line_triangle(a + d * t, b + d * t, &c, n).3;
                        best = Some((t, if edge < 3 && !m.sharp[i][edge] { n } else { k }, q, i));
                    }
                }
            });
            best.map(|(t, n, q, i)| (t, s.m.mul(n), s.p + s.m.mul(q), i))
        }
        Kind::Blocks => None,
    }
}
