//! Collisions with a world made of blocks. Every block is a cube, 1 m wide, at whole numbers.
use super::collide::*;
use super::query::{arrives, box_gap, sweep, Hit};
use super::tree::slopes;
use super::{Kind, Shape};
use crate::math::*;

/// Asks a block world whether there is something solid.
pub struct Grid {
    pub world: *const std::ffi::c_void,
    pub solid: fn(*const std::ffi::c_void, i32, i32, i32) -> bool,
    /// The shape that stands for the whole block world in collisions.
    pub shape: u32,
}
const HALF: V3 = v3(0.5, 0.5, 0.5);
fn floor(x: f64) -> i32 {
    x.floor().clamp(-1e9, 1e9) as i32
}
/// The blocks that a box reaches into.
fn blocks(min: V3, max: V3) -> impl Iterator<Item = [i32; 3]> {
    let (a, b) = ([floor(min.x), floor(min.y), floor(min.z)], [floor(max.x), floor(max.y), floor(max.z)]);
    let cells = (b[0] as i64 - a[0] as i64 + 1) * (b[1] as i64 - a[1] as i64 + 1) * (b[2] as i64 - a[2] as i64 + 1);
    let b = if cells > 40000 { [a[0] - 1; 3] } else { b }; // something went very wrong, or is very large
    (a[1]..=b[1]).flat_map(move |y| (a[2]..=b[2]).flat_map(move |z| (a[0]..=b[0]).map(move |x| [x, y, z])))
}
fn middle(b: [i32; 3]) -> V3 {
    v3(b[0] as f64 + 0.5, b[1] as f64 + 0.5, b[2] as f64 + 0.5)
}

impl Grid {
    #[inline(always)]
    pub fn at(&self, x: i32, y: i32, z: i32) -> bool {
        (self.solid)(self.world, x, y, z)
    }
    /// Bits for the sides of a block that nothing covers: right, left, up, down, front, back.
    fn open(&self, [x, y, z]: [i32; 3]) -> u8 {
        [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)].iter().enumerate().fold(0, |s, (i, d)| s | (!self.at(x + d.0, y + d.1, z + d.2) as u8) << i)
    }
    /// Does a direction away from a block lead into the block next to it? Then that one has the right answer.
    fn covered(open: u8, n: V3) -> bool {
        (0..3).any(|i| n[i].abs() > 0.03 && open >> (i * 2 + (n[i] < 0.0) as usize) & 1 == 0)
    }

    /// Where a shape touches the blocks, now or in this step. The direction points from the blocks to the shape.
    pub fn touch(&self, s: &Shape, margin: f64, go: V3, gather: &mut Gather, out: &mut Vec<Touch>) {
        gather.clear();
        let start = out.len();
        let far = go.len();
        if s.round() {
            let (a, b, r) = s.line();
            let room = V3::all(r + 0.03);
            let (lo, hi) = (a.min(b) - room, a.max(b) + room);
            let mut late: Option<Touch> = None;
            for c in blocks(lo.min(lo + go), hi.max(hi + go)) {
                if !self.at(c[0], c[1], c[2]) {
                    continue;
                }
                let open = self.open(c);
                if open == 0 {
                    continue;
                }
                let m = middle(c);
                let (a, b) = (a - m, b - m);
                let near = |o: V3| {
                    let x = box_round(HALF, a + o, b + o, r, margin.min(0.03))?;
                    if !Grid::covered(open, x.n) {
                        return Some(x);
                    }
                    if x.deepest() > -r * 0.5 {
                        return None;
                    }
                    // Deep inside: out through the nearest open side.
                    let side = (0..6).filter(|i| open >> i & 1 == 1).map(|i| { let s = if i % 2 == 0 { 1.0 } else { -1.0 }; (0.5 - (a[i / 2] * s).min(b[i / 2] * s), i / 2, s) }).min_by(|p, q| p.0.total_cmp(&q.0))?;
                    if side.0 > 0.6 { None } else { box_side(HALF, side.1, side.2, a + o, b + o, r, margin) }
                };
                if let Some(x) = near(V3::ZERO) {
                    gather.add(&x.placed(m, &M3::ONE));
                } else if far > 0.01 {
                    if let Some(x) = box_round(HALF, a, b, r, margin).and_then(|x| arrives(x, go, r, |o| box_gap(HALF, a + o, b + o), near)) {
                        if x.slip != V3::ZERO && x.n.dot(go) < 0.0 && !Grid::covered(open, x.n) && late.map_or(true, |l| x.deepest() < l.deepest()) {
                            late = Some(x.placed(m, &M3::ONE));
                        }
                    }
                }
            }
            gather.each(|x| out.push(x));
            out.extend(late.filter(|l| !gather.has(l.n)));
            return;
        }
        if s.kind != Kind::Box {
            return;
        }
        let hull = Hull::cube(s.p, &s.m, s.size);
        let parts = (far / (s.size.x.min(s.size.y).min(s.size.z) * 0.5).max(0.05)).ceil().clamp(1.0, 8.0);
        let room = margin - far + far / parts;
        for i in 0..parts as usize {
            let o = go * (i as f64 / parts);
            let b = hull.moved(o);
            gather.clear();
            for c in blocks(s.min + o - V3::all(room), s.max + o + V3::all(room)) {
                if !self.at(c[0], c[1], c[2]) {
                    continue;
                }
                let open = self.open(c);
                if open == 0 {
                    continue;
                }
                let cube = Hull::cube(middle(c), &M3::ONE, HALF);
                let Some(x) = hull_hull(&cube, &b, room) else { continue };
                if !Grid::covered(open, x.n) {
                    gather.add(&x);
                    continue;
                }
                // Only through a side that is open.
                let best = (0..6).filter(|f| open >> f & 1 == 1).map(|f| { let n = cube.normals[f]; (b.v.iter().fold(f64::MAX, |m, p| m.min(p.dot(n))) - cube.mid.dot(n) - 0.5, f) }).max_by(|p, q| p.0.total_cmp(&q.0));
                if let Some((gap, f)) = best {
                    if gap <= room && gap > -0.6 {
                        if let Some(x) = on_side(&cube, f, &b, room) {
                            gather.add(&x);
                        }
                    }
                }
            }
            let known = out.len();
            gather.each(|x| {
                if !out[start..known].iter().any(|y| y.n.dot(x.n) > 0.95) {
                    out.push(x.later(o));
                }
            });
        }
    }

    /// Goes along a ray from block to block.
    pub fn ray(&self, o: V3, d: V3, far: f64) -> Option<Hit> {
        let mut c = [floor(o.x), floor(o.y), floor(o.z)];
        let k = slopes(d);
        let mut next = V3::ZERO;
        for i in 0..3 {
            let edge = if d[i] > 0.0 { c[i] as f64 + 1.0 } else { c[i] as f64 };
            next[i] = ((edge - o[i]) * k[i]).max(0.0);
        }
        let mut first = true;
        let mut t = 0.0;
        let mut axis = 0;
        for _ in 0..100_000 {
            if !first && self.at(c[0], c[1], c[2]) {
                let mut n = V3::ZERO;
                n[axis] = -d[axis].signum();
                return Some(Hit { shape: self.shape as f64, t, p: o + d * t, n, a: c[0] as f64, b: c[1] as f64, c: c[2] as f64, extra: 0.0 });
            }
            first = false;
            axis = if next.x <= next.y && next.x <= next.z { 0 } else if next.y <= next.z { 1 } else { 2 };
            t = next[axis];
            if t > far {
                return None;
            }
            c[axis] += if d[axis] > 0.0 { 1 } else { -1 };
            next[axis] += k[axis].abs();
        }
        None
    }
    /// Moves a ball or capsule until it touches a block.
    pub fn cast(&self, a: V3, b: V3, r: f64, d: V3, far: f64) -> Option<Hit> {
        let (lo, hi, go) = (a.min(b) - V3::all(r), a.max(b) + V3::all(r), d * far);
        let mut best: Option<Hit> = None;
        for c in blocks(lo.min(lo + go), hi.max(hi + go)) {
            if !self.at(c[0], c[1], c[2]) {
                continue;
            }
            let m = middle(c);
            if let Some((t, n, q)) = sweep(|o| box_gap(HALF, a - m + o, b - m + o), d, far, r) {
                if best.map_or(true, |b| t < b.t) {
                    best = Some(Hit { shape: self.shape as f64, t, p: q + m, n, a: c[0] as f64, b: c[1] as f64, c: c[2] as f64, extra: 0.0 });
                }
            }
        }
        best
    }
    /// Moves an upright box (its middle is at `p`) until it touches a block. Blocks it is already in don't count.
    pub fn slide(&self, p: V3, h: V3, d: V3, far: f64) -> Option<Hit> {
        let (lo, hi, go) = (p - h, p + h, d * far);
        let k = slopes(d);
        let mut best: Option<Hit> = None;
        for c in blocks(lo.min(lo + go), hi.max(hi + go)) {
            if !self.at(c[0], c[1], c[2]) {
                continue;
            }
            let (m, r) = (middle(c), h + HALF);
            let (t0, t1) = ((m - r - p).times(k), (m + r - p).times(k));
            let (near, end) = (t0.min(t1), t0.max(t1));
            let axis = if near.x >= near.y && near.x >= near.z { 0 } else if near.y >= near.z { 1 } else { 2 };
            let t = near[axis];
            if t < -1e-9 || t > far || t >= end.x.min(end.y).min(end.z) || best.map_or(false, |b| b.t <= t) {
                continue;
            }
            let mut n = V3::ZERO;
            n[axis] = -d[axis].signum();
            let at = p + d * t;
            best = Some(Hit { shape: self.shape as f64, t: t.max(0.0), p: at.max(m - HALF).min(m + HALF), n, a: c[0] as f64, b: c[1] as f64, c: c[2] as f64, extra: 0.0 });
        }
        best
    }
    /// The shortest way out for an upright box that is inside blocks.
    pub fn free(&self, p: V3, h: V3) -> V3 {
        let mut o = V3::ZERO;
        for _ in 0..4 {
            let (lo, hi) = (p + o - h, p + o + h);
            let mut best: Option<(f64, V3)> = None;
            for c in blocks(lo, hi) {
                if !self.at(c[0], c[1], c[2]) {
                    continue;
                }
                let (open, m) = (self.open(c), middle(c));
                let q = p + o - m;
                if (0..3).any(|i| q[i].abs() >= h[i] + 0.5 - 1e-6) {
                    continue;
                }
                for f in (0..6).filter(|f| open >> f & 1 == 1) {
                    let (i, s) = (f / 2, if f % 2 == 0 { 1.0 } else { -1.0 });
                    let push = h[i] + 0.5 - q[i] * s;
                    if best.map_or(true, |b| push < b.0) {
                        let mut n = V3::ZERO;
                        n[i] = s * (push + 1e-4);
                        best = Some((push, n));
                    }
                }
            }
            match best {
                Some((push, n)) if push < 0.75 => o += n,
                _ => break,
            }
        }
        o
    }
}
