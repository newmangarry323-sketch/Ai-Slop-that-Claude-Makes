//! A shape made of triangles that doesn't move. Triangles can be hit from the front only.
use super::tree::{enters, overlap, slopes};
use crate::math::*;
use std::collections::BTreeMap;

struct Node {
    min: V3,
    max: V3,
    /// The first triangle, or the first of two branches if `count` is 0.
    first: u32,
    count: u32,
}
pub struct Mesh {
    pub v: Vec<V3>,
    pub t: Vec<[u32; 3]>,
    pub n: Vec<V3>,
    /// For each corner of a triangle, whether the edge that starts there sticks out. Only then can something bump into it.
    pub sharp: Vec<[bool; 3]>,
    nodes: Vec<Node>,
}

impl Mesh {
    pub fn new(v: Vec<V3>, index: &[u32]) -> Mesh {
        let mut t: Vec<[u32; 3]> = index.chunks_exact(3).map(|c| [c[0], c[1], c[2]]).filter(|c| c.iter().all(|&i| (i as usize) < v.len())).collect();
        t.retain(|c| corner(&v, c).1.len2() > 1e-20);
        let mut m = Mesh { v, t, n: Vec::new(), sharp: Vec::new(), nodes: Vec::new() };
        if !m.t.is_empty() {
            m.nodes.push(Node { min: V3::ZERO, max: V3::ZERO, first: 0, count: m.t.len() as u32 });
            m.split(0, 0);
        }
        m.n = m.t.iter().map(|c| corner(&m.v, c).1.norm()).collect();
        m.find_edges();
        m
    }
    fn bounds(&self, a: usize, b: usize) -> (V3, V3) {
        let (mut lo, mut hi) = (V3::all(f64::MAX), V3::all(f64::MIN));
        for t in &self.t[a..b] {
            for &i in t {
                lo = lo.min(self.v[i as usize]);
                hi = hi.max(self.v[i as usize]);
            }
        }
        (lo, hi)
    }
    fn split(&mut self, i: usize, depth: usize) {
        let (a, n) = (self.nodes[i].first as usize, self.nodes[i].count as usize);
        let (lo, hi) = self.bounds(a, a + n);
        self.nodes[i].min = lo;
        self.nodes[i].max = hi;
        if n <= 4 || depth > 40 {
            return;
        }
        let d = hi - lo;
        let axis = if d.x >= d.y && d.x >= d.z { 0 } else if d.y >= d.z { 1 } else { 2 };
        let v = &self.v;
        let mid = |t: &[u32; 3]| v[t[0] as usize][axis] + v[t[1] as usize][axis] + v[t[2] as usize][axis];
        self.t[a..a + n].select_nth_unstable_by(n / 2, |p, q| mid(p).total_cmp(&mid(q)));
        let k = self.nodes.len();
        let empty = |first: usize, count: usize| Node { min: V3::ZERO, max: V3::ZERO, first: first as u32, count: count as u32 };
        self.nodes.push(empty(a, n / 2));
        self.nodes.push(empty(a + n / 2, n - n / 2));
        self.nodes[i].first = k as u32;
        self.nodes[i].count = 0;
        self.split(k, depth + 1);
        self.split(k + 1, depth + 1);
    }
    /// An edge between two triangles that lie flat, or that form a valley, isn't an edge for things that roll over it.
    fn find_edges(&mut self) {
        let mut same: BTreeMap<[i64; 3], u32> = BTreeMap::new();
        let id: Vec<u32> = self.v.iter().map(|p| { let n = same.len() as u32; *same.entry([(p.x * 1e4).round() as i64, (p.y * 1e4).round() as i64, (p.z * 1e4).round() as i64]).or_insert(n) }).collect();
        let mut edges: BTreeMap<(u32, u32), Vec<(u32, u8)>> = BTreeMap::new();
        for (i, t) in self.t.iter().enumerate() {
            for e in 0..3 {
                let (a, b) = (id[t[e] as usize], id[t[(e + 1) % 3] as usize]);
                edges.entry((a.min(b), a.max(b))).or_default().push((i as u32, e as u8));
            }
        }
        self.sharp = vec![[true; 3]; self.t.len()];
        for list in edges.values() {
            if list.len() != 2 {
                continue;
            }
            for k in 0..2 {
                let ((i, e), (j, f)) = (list[k], list[1 - k]);
                let far = self.v[self.t[j as usize][(f as usize + 2) % 3] as usize] - self.v[self.t[i as usize][0] as usize];
                self.sharp[i as usize][e as usize] = far.norm().dot(self.n[i as usize]) < -0.02;
            }
        }
    }
    pub fn corners(&self, i: usize) -> [V3; 3] {
        let t = self.t[i];
        [self.v[t[0] as usize], self.v[t[1] as usize], self.v[t[2] as usize]]
    }
    pub fn bound(&self) -> (V3, V3) {
        self.nodes.first().map_or((V3::ZERO, V3::ZERO), |n| (n.min, n.max))
    }
    /// The triangles whose box touches this one.
    pub fn near(&self, min: V3, max: V3, mut f: impl FnMut(usize)) {
        let mut stack = vec![0usize];
        while let Some(i) = stack.pop() {
            let Some(n) = self.nodes.get(i) else { return };
            if !overlap(n.min, n.max, min, max) {
                continue;
            }
            if n.count == 0 {
                stack.push(n.first as usize);
                stack.push(n.first as usize + 1);
            } else {
                for k in n.first..n.first + n.count {
                    let (c, i) = (self.corners(k as usize), k as usize);
                    if overlap(c[0].min(c[1]).min(c[2]), c[0].max(c[1]).max(c[2]), min, max) {
                        f(i);
                    }
                }
            }
        }
    }
    pub fn ray(&self, o: V3, d: V3, mut far: f64) -> Option<(f64, usize)> {
        let (k, mut stack, mut hit) = (slopes(d), vec![0usize], None);
        while let Some(i) = stack.pop() {
            let n = self.nodes.get(i)?;
            if !enters(n.min, n.max, o, k, far) {
                continue;
            }
            if n.count == 0 {
                stack.push(n.first as usize);
                stack.push(n.first as usize + 1);
            } else {
                for j in n.first..n.first + n.count {
                    if let Some(t) = ray_triangle(o, d, &self.corners(j as usize)) {
                        if t <= far {
                            far = t;
                            hit = Some((t, j as usize));
                        }
                    }
                }
            }
        }
        hit
    }
}
fn corner(v: &[V3], c: &[u32; 3]) -> (V3, V3) {
    let a = v[c[0] as usize];
    (a, (v[c[1] as usize] - a).cross(v[c[2] as usize] - a))
}
/// From the front only.
pub fn ray_triangle(o: V3, d: V3, c: &[V3; 3]) -> Option<f64> {
    let (e1, e2) = (c[1] - c[0], c[2] - c[0]);
    let p = d.cross(e2);
    let det = e1.dot(p);
    if det < 1e-14 {
        return None;
    }
    let s = o - c[0];
    let u = s.dot(p);
    let q = s.cross(e1);
    let v = d.dot(q);
    if u < -1e-9 * det || v < -1e-9 * det || u + v > det * (1.0 + 1e-9) {
        return None;
    }
    let t = e2.dot(q) / det;
    if t >= 0.0 { Some(t) } else { None }
}
