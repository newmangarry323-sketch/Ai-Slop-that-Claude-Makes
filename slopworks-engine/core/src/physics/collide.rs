//! Where two shapes touch. Shapes with a round skin (spheres, capsules) are a line with a radius, the rest are boxes
//! and triangles. The direction `n` always points from the first shape to the second.
use crate::math::*;

/// Up to four points where two shapes touch, with one direction.
#[derive(Clone, Copy, Default)]
pub struct Touch {
    pub n: V3,
    /// Where, and how far apart (below zero: how deep).
    pub at: [(V3, f64); 4],
    pub count: usize,
    /// For a touch that is still to come in this step: how far the second shape moves until then.
    pub slip: V3,
}
impl Touch {
    pub fn one(n: V3, p: V3, gap: f64) -> Touch {
        let mut t = Touch { n, ..Default::default() };
        t.at[0] = (p, gap);
        t.count = 1;
        t
    }
    pub fn of(n: V3, points: &[(V3, f64)]) -> Touch {
        let mut t = Touch { n, ..Default::default() };
        if points.len() <= 4 {
            t.at[..points.len()].copy_from_slice(points);
            t.count = points.len();
        } else {
            t.at = four(n, points);
            t.count = 4;
        }
        t
    }
    /// Seen from the other shape.
    pub fn turned(mut self) -> Touch {
        self.n = -self.n;
        for p in &mut self.at[..self.count] {
            p.0 -= self.slip;
        }
        self.slip = -self.slip;
        self
    }
    /// From the space of a shape into the world.
    pub fn placed(mut self, at: V3, m: &M3) -> Touch {
        self.n = m.mul(self.n);
        self.slip = m.mul(self.slip);
        for p in &mut self.at[..self.count] {
            p.0 = at + m.mul(p.0);
        }
        self
    }
    /// Found with the second shape moved by `go`: turns it into one that is that much further away.
    pub fn later(mut self, go: V3) -> Touch {
        self.slip = go;
        for p in &mut self.at[..self.count] {
            p.1 -= go.dot(self.n);
        }
        self
    }
    pub fn deepest(&self) -> f64 {
        self.at[..self.count].iter().fold(f64::MAX, |m, p| m.min(p.1))
    }
}
/// The four points that carry best: the deepest, the one furthest from it, and the two furthest to either side.
fn four(n: V3, p: &[(V3, f64)]) -> [(V3, f64); 4] {
    let best = |f: &dyn Fn(&(V3, f64)) -> f64| (0..p.len()).max_by(|&a, &b| f(&p[a]).total_cmp(&f(&p[b]))).unwrap_or(0);
    let a = p[best(&|q| -q.1)];
    let b = p[best(&|q| (q.0 - a.0).len2())];
    let side = (b.0 - a.0).cross(n);
    let c = p[best(&|q| (q.0 - a.0).dot(side))];
    let d = p[best(&|q| -(q.0 - a.0).dot(side))];
    [a, b, c, d]
}

/// Collects touches of a shape with many small ones (blocks, triangles), and puts those with the same direction together.
#[derive(Default)]
pub struct Gather {
    groups: Vec<(V3, Vec<(V3, f64)>)>,
    used: usize,
}
impl Gather {
    pub fn clear(&mut self) {
        self.used = 0;
    }
    pub fn add(&mut self, t: &Touch) {
        let new = &t.at[..t.count];
        if let Some(g) = self.groups[..self.used].iter_mut().find(|g| g.0.dot(t.n) > 0.985) {
            g.1.extend_from_slice(new);
            return;
        }
        if self.used == self.groups.len() {
            self.groups.push((V3::ZERO, Vec::new()));
        }
        let g = &mut self.groups[self.used];
        g.0 = t.n;
        g.1.clear();
        g.1.extend_from_slice(new);
        self.used += 1;
    }
    pub fn has(&self, n: V3) -> bool {
        self.groups[..self.used].iter().any(|g| g.0.dot(n) > 0.95)
    }
    pub fn each(&self, mut f: impl FnMut(Touch)) {
        for (n, p) in &self.groups[..self.used] {
            f(Touch::of(*n, p));
        }
    }
}

// --- lines with a radius ---------------------------------------------------------------------------

/// The closest points of two lines, as how far along each (0 to 1).
pub fn closest_lines(a0: V3, a1: V3, b0: V3, b1: V3) -> (f64, f64) {
    let (d, e, r) = (a1 - a0, b1 - b0, a0 - b0);
    let (a, c) = (d.len2(), e.len2());
    let f = e.dot(r);
    if a < 1e-14 {
        return (0.0, if c < 1e-14 { 0.0 } else { (f / c).clamp(0.0, 1.0) });
    }
    let g = d.dot(r);
    if c < 1e-14 {
        return ((-g / a).clamp(0.0, 1.0), 0.0);
    }
    let b = d.dot(e);
    let m = a * c - b * b;
    let mut s = if m > 1e-12 * a * c { ((b * f - g * c) / m).clamp(0.0, 1.0) } else { 0.5 };
    let mut t = (b * s + f) / c;
    if t < 0.0 {
        t = 0.0;
        s = (-g / a).clamp(0.0, 1.0);
    } else if t > 1.0 {
        t = 1.0;
        s = ((b - g) / a).clamp(0.0, 1.0);
    }
    (s, t)
}
pub fn along(a: V3, b: V3, t: f64) -> V3 {
    a + (b - a) * t
}

/// Two shapes with a round skin.
pub fn round_round(a: (V3, V3, f64), b: (V3, V3, f64), margin: f64) -> Option<Touch> {
    let (s, t) = closest_lines(a.0, a.1, b.0, b.1);
    let (p, q) = (along(a.0, a.1, s), along(b.0, b.1, t));
    let (d, r) = (q - p, a.2 + b.2);
    let l = d.len();
    if l - r > margin {
        return None;
    }
    let (da, db) = (a.1 - a.0, b.1 - b.0);
    let n = if l > 1e-9 { d * (1.0 / l) } else { let c = da.cross(db); if c.len2() > 1e-12 { c.norm() } else if da.len2() > 1e-12 { da.side() } else { V3::UP } };
    let mid = |p: V3, gap: f64| p + n * (a.2 + gap * 0.5);
    // Two capsules side by side touch along a line.
    let (la, lb) = (da.len(), db.len());
    if la > 1e-6 && lb > 1e-6 && da.cross(db).len() < 0.05 * la * lb {
        let on = |v: V3| ((v - a.0).dot(da) / (la * la)).clamp(0.0, 1.0);
        let (u, v) = (on(b.0), on(b.1));
        let (lo, hi) = (u.min(v), u.max(v));
        if (hi - lo) * la > 0.05 {
            let mut out = Touch { n, ..Default::default() };
            for k in [lo, hi] {
                let p = along(a.0, a.1, k);
                let e = ((p - b.0).dot(db) / (lb * lb)).clamp(0.0, 1.0);
                let gap = (along(b.0, b.1, e) - p).dot(n) - r;
                if gap <= margin {
                    out.at[out.count] = (mid(p, gap), gap);
                    out.count += 1;
                }
            }
            if out.count > 0 {
                return Some(out);
            }
        }
    }
    Some(Touch::one(n, mid(p, l - r), l - r))
}

/// How a line lies to a box around zero: the closest points, and how far apart. Zero if the line goes through the box.
pub fn line_box(a: V3, b: V3, h: V3) -> (V3, V3, f64) {
    let d = b - a;
    // The distance along the line first falls, then rises. This is its slope.
    let slope = |t: f64| { let p = a + d * t; (p - p.max(-h).min(h)).dot(d) };
    let t = if slope(0.0) >= 0.0 { 0.0 } else if slope(1.0) <= 0.0 { 1.0 } else {
        let (mut lo, mut hi) = (0.0, 1.0);
        for _ in 0..40 {
            let m = (lo + hi) * 0.5;
            if slope(m) < 0.0 { lo = m } else { hi = m }
        }
        (lo + hi) * 0.5
    };
    let p = a + d * t;
    let q = p.max(-h).min(h);
    (p, q, (p - q).len())
}
/// For a line that goes through a box: the shortest way out, as a direction and a length.
pub fn way_out(a: V3, b: V3, h: V3) -> (V3, f64) {
    let mut best = (V3::UP, f64::MAX);
    for i in 0..3 {
        for s in [1.0, -1.0] {
            let push = h[i] - (a[i] * s).min(b[i] * s);
            if push < best.1 {
                let mut n = V3::ZERO;
                n[i] = s;
                best = (n, push);
            }
        }
    }
    let d = b - a;
    if d.len2() > 1e-12 {
        for i in 0..3 {
            let mut e = V3::ZERO;
            e[i] = 1.0;
            let c = d.cross(e);
            if c.len2() < 1e-6 * d.len2() {
                continue;
            }
            for n in [c.norm(), -c.norm()] {
                let push = n.abs().dot(h) - a.dot(n).min(b.dot(n));
                if push < best.1 * 0.95 - 0.002 {
                    best = (n, push);
                }
            }
        }
    }
    best
}
/// A round shape and a box around zero that isn't turned. The direction points from the box to the round shape.
pub fn box_round(h: V3, a: V3, b: V3, r: f64, margin: f64) -> Option<Touch> {
    let (p, q, l) = line_box(a, b, h);
    if l - r > margin {
        return None;
    }
    let n = if l > 1e-7 { (p - q) * (1.0 / l) } else { way_out(a, b, h).0 };
    if let Some(axis) = (0..3).find(|&i| n[i].abs() > 0.999) {
        return box_side(h, axis, n[axis].signum(), a, b, r, margin).or_else(|| Some(Touch::one(n, q, l - r)));
    }
    if l > 1e-7 { Some(Touch::one(n, q + n * ((l - r) * 0.5), l - r)) } else { let push = way_out(a, b, h).1; Some(Touch::one(n, (a + b) * 0.5, -push - r)) }
}
/// The same, for one side of the box: a capsule that lies on it touches in two points.
pub fn box_side(h: V3, axis: usize, sign: f64, a: V3, b: V3, r: f64, margin: f64) -> Option<Touch> {
    let d = b - a;
    let (mut lo, mut hi) = (0.0f64, 1.0f64);
    for i in (0..3).filter(|&i| i != axis) {
        if d[i].abs() < 1e-9 {
            if a[i].abs() > h[i] + 1e-6 {
                return None;
            }
            continue;
        }
        let (t0, t1) = ((-h[i] - a[i]) / d[i], (h[i] - a[i]) / d[i]);
        lo = lo.max(t0.min(t1));
        hi = hi.min(t0.max(t1));
    }
    if lo > hi {
        return None;
    }
    let mut n = V3::ZERO;
    n[axis] = sign;
    let mut out = Touch { n, ..Default::default() };
    let both = [lo, hi];
    for &t in &both[..if (hi - lo) * d.len() > 1e-3 { 2 } else { 1 }] {
        let p = a + d * t;
        let gap = p[axis] * sign - h[axis] - r;
        if gap <= margin {
            out.at[out.count] = (p - n * (r + gap * 0.5), gap);
            out.count += 1;
        }
    }
    if out.count > 0 { Some(out) } else { None }
}

/// How a line lies to a triangle: the closest points, how far apart, and which edge is closest (3: none, it is the middle).
pub fn line_triangle(a: V3, b: V3, c: &[V3; 3], n: V3) -> (V3, V3, f64, usize) {
    let mut best = (a, c[0], f64::MAX, 3);
    let over = |p: V3| (0..3).all(|i| (c[(i + 1) % 3] - c[i]).cross(p - c[i]).dot(n) >= 0.0);
    let (da, db) = ((a - c[0]).dot(n), (b - c[0]).dot(n));
    for (p, d) in [(a, da), (b, db)] {
        if over(p) && d.abs() < best.2 {
            best = (p, p - n * d, d.abs(), 3);
        }
    }
    if da * db < 0.0 {
        let p = along(a, b, da / (da - db));
        if over(p) {
            return (p, p, 0.0, 3);
        }
    }
    for i in 0..3 {
        let (s, t) = closest_lines(a, b, c[i], c[(i + 1) % 3]);
        let (p, q) = (along(a, b, s), along(c[i], c[(i + 1) % 3], t));
        let d = (p - q).len();
        if d < best.2 - 1e-9 {
            best = (p, q, d, i);
        }
    }
    best
}
/// A round shape and a triangle. The direction points from the triangle to the round shape.
pub fn triangle_round(c: &[V3; 3], n: V3, sharp: &[bool; 3], a: V3, b: V3, r: f64, margin: f64) -> Option<Touch> {
    let (da, db) = ((a - c[0]).dot(n), (b - c[0]).dot(n));
    if (da + db) * 0.5 < -r.max(0.05) || da.min(db) - r > margin {
        return None; // behind it, or too far away
    }
    let (p, q, l, edge) = line_triangle(a, b, c, n);
    if l - r > margin {
        return None;
    }
    let away = if l > 1e-7 { (p - q) * (1.0 / l) } else { n };
    if edge < 3 && l > 1e-7 && away.dot(n) < 0.999 && sharp[edge] {
        if away.dot(n) < -0.1 {
            return None;
        }
        return Some(Touch::one(away, q + away * ((l - r) * 0.5), l - r));
    }
    if edge < 3 && away.dot(n) < 0.3 {
        return None; // from the side, where the next triangle goes on
    }
    // On the flat: the ends of the part that is above the triangle.
    let (d, mut lo, mut hi) = (b - a, 0.0f64, 1.0f64);
    for i in 0..3 {
        let side = (c[(i + 1) % 3] - c[i]).cross(n); // points outwards
        let (s0, s1) = ((a - c[i]).dot(side), d.dot(side));
        if s1.abs() < 1e-12 {
            if s0 > 1e-6 {
                lo = 2.0; // next to it all the way
            }
            continue;
        }
        let t = -s0 / s1;
        if s1 > 0.0 { hi = hi.min(t) } else { lo = lo.max(t) }
    }
    let mut out = Touch { n, ..Default::default() };
    if lo <= hi && d.len2() > 1e-12 {
        let both = [lo, hi];
        for &t in &both[..if (hi - lo) * d.len() > 1e-3 { 2 } else { 1 }] {
            let p = a + d * t;
            let gap = (p - c[0]).dot(n) - r;
            if gap <= margin {
                out.at[out.count] = (p - n * (r + gap * 0.5), gap);
                out.count += 1;
            }
        }
    }
    if out.count == 0 {
        let gap = (p - c[0]).dot(n) - r;
        if gap > margin {
            return None;
        }
        return Some(Touch::one(n, p - n * (r + gap * 0.5), gap));
    }
    Some(out)
}

// --- boxes and triangles -------------------------------------------------------------------------------

/// A shape with flat sides: a box or a triangle.
#[derive(Clone, Copy)]
pub struct Hull {
    pub v: [V3; 8],
    pub count: usize,
    pub mid: V3,
    pub normals: [V3; 6],
    pub faces: usize,
    dirs: [V3; 3],
}
/// The corners of each side of a box, going round. Corner number: 1 for right, +2 for up, +4 for front.
const SIDES: [[u8; 4]; 6] = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]];
const EDGES: [[(u8, u8); 4]; 3] = [[(0, 1), (2, 3), (4, 5), (6, 7)], [(0, 2), (1, 3), (4, 6), (5, 7)], [(0, 4), (1, 5), (2, 6), (3, 7)]];

impl Hull {
    pub fn cube(c: V3, m: &M3, h: V3) -> Hull {
        let mut v = [V3::ZERO; 8];
        for (i, p) in v.iter_mut().enumerate() {
            let s = |b: usize, x: f64| if i & b != 0 { x } else { -x };
            *p = c + m.mul(v3(s(1, h.x), s(2, h.y), s(4, h.z)));
        }
        Hull { v, count: 8, mid: c, normals: [m.x, -m.x, m.y, -m.y, m.z, -m.z], faces: 6, dirs: [m.x, m.y, m.z] }
    }
    pub fn moved(mut self, by: V3) -> Hull {
        for p in &mut self.v[..self.count] {
            *p += by;
        }
        self.mid += by;
        self
    }
    pub fn triangle(c: &[V3; 3], n: V3) -> Hull {
        let mut v = [V3::ZERO; 8];
        v[..3].copy_from_slice(c);
        let mut normals = [V3::ZERO; 6];
        normals[0] = n;
        Hull { v, count: 3, mid: (c[0] + c[1] + c[2]) * (1.0 / 3.0), normals, faces: 1, dirs: [(c[1] - c[0]).norm(), (c[2] - c[1]).norm(), (c[0] - c[2]).norm()] }
    }
    fn side(&self, f: usize, k: usize) -> V3 {
        if self.faces == 1 { self.v[k] } else { self.v[SIDES[f][k] as usize] }
    }
    fn corners(&self) -> usize {
        if self.faces == 1 { 3 } else { 4 }
    }
    fn span(&self, n: V3) -> (f64, f64) {
        self.v[..self.count].iter().fold((f64::MAX, f64::MIN), |(lo, hi), p| { let d = p.dot(n); (lo.min(d), hi.max(d)) })
    }
    /// The edge with this direction that sticks out furthest.
    fn edge(&self, dir: usize, n: V3) -> (V3, V3) {
        if self.faces == 1 {
            return (self.v[dir], self.v[(dir + 1) % 3]);
        }
        let mut best = (self.v[0], self.v[0], f64::MIN);
        for (a, b) in EDGES[dir] {
            let (p, q) = (self.v[a as usize], self.v[b as usize]);
            let d = (p + q).dot(n);
            if d > best.2 {
                best = (p, q, d);
            }
        }
        (best.0, best.1)
    }
}

/// Which side of `a` keeps `b` out best, and by how much.
fn best_side(a: &Hull, b: &Hull, margin: f64) -> Option<(f64, usize)> {
    let mut best = (f64::MIN, 0);
    for i in 0..a.faces {
        let n = a.normals[i];
        let gap = b.span(n).0 - a.side(i, 0).dot(n);
        if gap > margin {
            return None;
        }
        if gap > best.0 {
            best = (gap, i);
        }
    }
    Some(best)
}
/// The part of `b` that lies on side `face` of `a`. The direction points away from `a`.
pub fn on_side(a: &Hull, face: usize, b: &Hull, margin: f64) -> Option<Touch> {
    let n = a.normals[face];
    // The side of the other one that looks the other way most.
    let mut f = 0;
    for i in 1..b.faces {
        if b.normals[i].dot(n) < b.normals[f].dot(n) {
            f = i;
        }
    }
    let mut poly = [V3::ZERO; 12];
    let mut count = b.corners();
    for (k, p) in poly[..count].iter_mut().enumerate() {
        *p = b.side(f, k);
    }
    let k = a.corners();
    let mid = (0..k).fold(V3::ZERO, |s, i| s + a.side(face, i)) * (1.0 / k as f64);
    for i in 0..k {
        let (p, q) = (a.side(face, i), a.side(face, (i + 1) % k));
        let mut out = (q - p).cross(n);
        if (mid - p).dot(out) > 0.0 {
            out = -out;
        }
        let mut next = [V3::ZERO; 12];
        let mut c = 0;
        for j in 0..count {
            let (u, v) = (poly[j], poly[(j + 1) % count]);
            let (du, dv) = ((u - p).dot(out), (v - p).dot(out));
            if du <= 0.0 && c < 12 {
                next[c] = u;
                c += 1;
            }
            if (du < 0.0) != (dv < 0.0) && du != 0.0 && dv != 0.0 && c < 12 {
                next[c] = along(u, v, du / (du - dv));
                c += 1;
            }
        }
        poly = next;
        count = c;
        if count == 0 {
            return None;
        }
    }
    let base = a.side(face, 0);
    let mut points = [(V3::ZERO, 0.0); 12];
    let mut c = 0;
    for p in &poly[..count] {
        let gap = (*p - base).dot(n);
        if gap <= margin {
            points[c] = (*p - n * (gap * 0.5), gap);
            c += 1;
        }
    }
    if c == 0 { None } else { Some(Touch::of(n, &points[..c])) }
}

/// Two shapes with flat sides. Looks for a direction in which they are apart, and otherwise takes the one with the least overlap.
pub fn hull_hull(a: &Hull, b: &Hull, margin: f64) -> Option<Touch> {
    let (ga, fa) = best_side(a, b, margin)?;
    let (gb, fb) = best_side(b, a, margin)?;
    let mut edge = (f64::MIN, V3::ZERO, 0, 0);
    for i in 0..3 {
        for j in 0..3 {
            let c = a.dirs[i].cross(b.dirs[j]);
            let l = c.len();
            if l < 0.02 {
                continue;
            }
            let n = c * (1.0 / l);
            let (sa, sb) = (a.span(n), b.span(n));
            let (g1, g2) = (sb.0 - sa.1, sa.0 - sb.1);
            let (g, n) = if g1 > g2 { (g1, n) } else { (g2, -n) };
            if g > margin {
                return None;
            }
            if g > edge.0 {
                edge = (g, n, i, j);
            }
        }
    }
    let side = ga.max(gb);
    // An edge only counts if it is clearly better, because sides give steadier contacts.
    if edge.0 > side + 0.05 * side.abs() + 0.005 {
        let n = edge.1;
        let ((p0, p1), (q0, q1)) = (a.edge(edge.2, n), b.edge(edge.3, -n));
        let (s, t) = closest_lines(p0, p1, q0, q1);
        let (p, q) = (along(p0, p1, s), along(q0, q1, t));
        if edge.0 > 0.0 && (q - p).len() > edge.0 + 0.01 {
            return None; // they pass each other
        }
        return Some(Touch::one(n, (p + q) * 0.5, edge.0));
    }
    if gb > ga + 0.05 * ga.abs() + 0.005 { on_side(b, fb, a, margin).map(Touch::turned) } else { on_side(a, fa, b, margin) }
}

/// A box and a triangle. The direction points from the triangle to the box.
pub fn triangle_hull(c: &[V3; 3], n: V3, b: &Hull, margin: f64) -> Option<Touch> {
    let t = Hull::triangle(c, n);
    if (b.mid - c[0]).dot(n) < 0.0 {
        return None; // behind it
    }
    let gap = b.span(n).0 - c[0].dot(n);
    if gap > margin {
        return None;
    }
    // Not deep: it can only have come from the front. This keeps boxes from bumping into the seams of a floor.
    if gap > -0.06 {
        return on_side(&t, 0, b, margin);
    }
    let found = hull_hull(&t, b, margin)?;
    if found.n.dot(n) < 0.0 { None } else { Some(found) }
}
