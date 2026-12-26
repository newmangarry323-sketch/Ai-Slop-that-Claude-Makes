//! How a person moves: slides along walls, climbs steps and slopes, stops on the ground. Not pushed around by others.
use super::collide::along;
use super::query::{collide, ray_shape, sweep_shape, Filter, Hit};
use super::tree::NONE;
use super::World;
use crate::math::*;

pub struct Walker {
    pub r: f64,
    /// Half the length of the line in the capsule.
    pub half: f64,
    pub step: f64,
    /// Up part of the steepest ground that can be walked on.
    pub slope: f64,
    pub mask: u32,
    pub own: u32,
    pub own_body: u32,
}
pub const SIDES: u32 = 1;
pub const ABOVE: u32 = 2;
pub const BELOW: u32 = 4;
/// This much air stays between a person and a wall.
const AIR: f64 = 0.004;

impl World {
    fn walker_wants(&self, i: u32, w: &Walker) -> bool {
        let s = &self.shapes[i as usize];
        !s.trigger && i != w.own && (s.body == NONE || s.body != w.own_body) && w.mask >> (s.layer & 31) & 1 == 1 && (self.ignored.is_empty() || self.ignored.binary_search(&super::key(i, w.own)).is_err())
    }
    /// The first thing in the way. In a block world a person is as square as the blocks.
    fn first(&self, p: V3, d: V3, far: f64, w: &Walker) -> Option<Hit> {
        let up = v3(0.0, w.half, 0.0);
        let (a, b) = (p - up, p + up);
        let (lo, hi, go) = (a - V3::all(w.r), b + V3::all(w.r), d * far);
        let mut best: Option<Hit> = None;
        self.tree.query(lo.min(lo + go), hi.max(hi + go), |i| {
            if !self.walker_wants(i, w) {
                return;
            }
            if let Some((t, n, q, _)) = sweep_shape(&self.shapes[i as usize], a, b, w.r, d, best.map_or(far, |b| b.t)) {
                if best.map_or(true, |b| t < b.t) {
                    best = Some(Hit { shape: i as f64, t, p: q, n, ..Default::default() });
                }
            }
        });
        if let Some(g) = &self.grid {
            if self.walker_wants(g.shape, w) {
                if let Some(h) = g.slide(p, v3(w.r, w.r + w.half, w.r), d, best.map_or(far, |b| b.t)) {
                    if best.map_or(true, |b| h.t < b.t) {
                        best = Some(h);
                    }
                }
            }
        }
        best
    }
    /// Can one stand on what was hit? At an edge, what counts is the ground behind it.
    fn ground(&self, h: &Hit, w: &Walker) -> bool {
        if h.n.y >= w.slope {
            return true;
        }
        if h.n.y < 0.05 || Some(h.shape as u32) == self.grid.as_ref().map(|g| g.shape) {
            return false;
        }
        let inside = v3(-h.n.x, 0.0, -h.n.z).norm();
        ray_shape(&self.shapes[h.shape as usize], h.p + inside * 0.02 + V3::UP * 0.05, -V3::UP, 0.2).map_or(false, |g| g.1.y >= w.slope)
    }
    fn note(&mut self, mut h: Hit, d: V3) {
        h.a = d.x;
        h.b = d.y;
        h.c = d.z;
        if self.hits.len() < 32 && !self.hits.iter().any(|o| o.shape == h.shape && o.n.dot(h.n) > 0.99) {
            self.hits.push(h);
        }
    }
    /// Moves along `rest` and slides along what is in the way. Gives the new place, and whether anything was.
    fn glide(&mut self, mut p: V3, mut rest: V3, w: &Walker) -> (V3, bool) {
        let (start, mut hit) = (rest, false);
        for _ in 0..5 {
            let l = rest.len();
            if l < 1e-7 {
                break;
            }
            let d = rest * (1.0 / l);
            let Some(h) = self.first(p, d, l + AIR, w) else { p += rest; break };
            let into = -d.dot(h.n);
            let safe = (h.t - AIR / into.max(0.1)).clamp(0.0, l);
            p += d * safe;
            rest = rest - d * safe;
            self.note(h, d);
            // Walls and steep ground only let one go sideways.
            let n = if h.n.y > 0.0 && h.n.y < w.slope || h.n.y < 0.0 { let flat = v3(h.n.x, 0.0, h.n.z).norm(); if flat == V3::ZERO { h.n } else { flat } } else { h.n };
            hit |= h.n.y < w.slope;
            let push = rest.dot(n);
            if push < 0.0 {
                rest = rest - n * push;
            }
            if rest.dot(start) <= 0.0 {
                break;
            }
        }
        (p, hit)
    }
    /// Pushes a person out of things that moved into them.
    fn unstick(&mut self, mut p: V3, w: &Walker) -> V3 {
        let up = v3(0.0, w.half, 0.0);
        for _ in 0..4 {
            let mut probe = super::Shape::plain(super::Kind::Capsule, v3(w.r, w.half, 0.0), p, Q::NONE);
            probe.p = p;
            let mut worst: Option<(f64, V3)> = None;
            let (mut gather, mut found) = (std::mem::take(&mut self.gather), Vec::new());
            self.tree.query(p - up - V3::all(w.r), p + up + V3::all(w.r), |i| {
                if !self.walker_wants(i, w) {
                    return;
                }
                found.clear();
                collide(&self.shapes[i as usize], &probe, 0.0, V3::ZERO, &mut gather, &mut found);
                for t in &found {
                    let g = t.deepest();
                    if g < -1e-4 && worst.map_or(true, |x| g < x.0) {
                        worst = Some((g, t.n));
                    }
                }
            });
            self.gather = gather;
            let Some((g, n)) = worst else { break };
            p += n * (0.001 - g);
        }
        if let Some(g) = &self.grid {
            if self.walker_wants(g.shape, w) {
                p += g.free(p, v3(w.r, w.r + w.half, w.r));
            }
        }
        p
    }

    /// One move. `p` is the middle of the capsule. Gives the new middle, and what was touched.
    pub fn walk(&mut self, p: V3, go: V3, w: &Walker) -> (V3, u32) {
        self.hits.clear();
        if !(p.finite() && go.finite()) {
            return (p, 0);
        }
        let mut p = self.unstick(p, w);
        let mut flags = 0;
        let side = v3(go.x, 0.0, go.z);
        if go.y > 0.0 {
            let mut up = go.y;
            if let Some(h) = self.first(p, V3::UP, up + AIR, w) {
                up = (h.t - AIR).clamp(0.0, up);
                flags |= ABOVE;
                self.note(h, V3::UP);
            }
            p.y += up;
        }
        let l = side.len();
        if l > 1e-9 {
            let d = side * (1.0 / l);
            let stands = go.y <= 0.0 && w.step > 0.0 && self.first(p, -V3::UP, 0.05, w).map_or(false, |h| self.ground(&h, w));
            let (plain, blocked) = self.glide(p, side, w);
            let mut to = plain;
            if blocked {
                flags |= SIDES;
                if stands {
                    // The same again, one step higher.
                    let lift = self.first(p, V3::UP, w.step + AIR, w).map_or(w.step, |h| (h.t - AIR).clamp(0.0, w.step));
                    let noted = self.hits.len();
                    let (high, _) = self.glide(p + V3::UP * lift, side, w);
                    let down = self.first(high, -V3::UP, lift + AIR, w);
                    let low = high - V3::UP * down.map_or(lift, |h| (h.t - AIR).clamp(0.0, lift));
                    if (low - p).dot(d) > (plain - p).dot(d) + 1e-4 && down.map_or(true, |h| self.ground(&h, w)) {
                        to = low;
                        flags &= !SIDES;
                    }
                    self.hits.truncate(noted.max(1));
                }
            }
            p = to;
        }
        if go.y <= 0.0 {
            let mut rest = -go.y;
            for _ in 0..4 {
                let Some(h) = self.first(p, -V3::UP, rest + 0.02, w) else { p.y -= rest; break };
                let into = h.n.y.max(0.1);
                let safe = (h.t - AIR / into).clamp(0.0, rest);
                p.y -= safe;
                rest -= safe;
                self.note(h, -V3::UP);
                if self.ground(&h, w) {
                    flags |= BELOW;
                    break;
                }
                if rest < 1e-6 {
                    break;
                }
                // Too steep to stand on: slides down.
                let along = (-V3::UP + h.n * h.n.y) * rest;
                let before = p;
                p = self.glide(p, along, w).0;
                rest -= (before.y - p.y).max(0.0);
                if (before - p).len2() < 1e-12 {
                    flags |= BELOW; // stuck in a gap: that holds as well
                    break;
                }
            }
        }
        (p, flags)
    }
    /// For scripts: what is around a person.
    pub fn filter_for(&self, mask: u32, triggers: bool) -> Filter {
        Filter::new(mask, triggers)
    }
}
#[allow(dead_code)]
fn middle(a: V3, b: V3) -> V3 {
    along(a, b, 0.5)
}
