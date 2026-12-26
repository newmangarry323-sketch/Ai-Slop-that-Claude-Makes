//! A tree of boxes that finds what is near without looking at everything. It keeps itself in balance.
use crate::math::*;

pub const NONE: u32 = u32::MAX;

#[derive(Clone, Copy)]
struct Node {
    min: V3,
    max: V3,
    up: u32,
    a: u32,
    b: u32,
    /// 0: a single thing. More: two branches.
    height: i32,
    item: u32,
}
pub struct Tree {
    nodes: Vec<Node>,
    root: u32,
    free: Vec<u32>,
}

#[inline(always)]
fn area(min: V3, max: V3) -> f64 {
    let d = max - min;
    d.x * d.y + d.y * d.z + d.z * d.x
}
#[inline(always)]
pub fn overlap(amin: V3, amax: V3, bmin: V3, bmax: V3) -> bool {
    amin.x <= bmax.x && amax.x >= bmin.x && amin.y <= bmax.y && amax.y >= bmin.y && amin.z <= bmax.z && amax.z >= bmin.z
}
/// When a ray enters a box. `k`: 1 / direction.
#[inline(always)]
pub fn enters(min: V3, max: V3, o: V3, k: V3, far: f64) -> bool {
    let (a, b) = ((min - o).times(k), (max - o).times(k));
    let (n, f) = (a.min(b), a.max(b));
    n.x.max(n.y).max(n.z).max(0.0) <= f.x.min(f.y).min(f.z).min(far)
}
/// 1 / direction, without endless numbers that turn into "not a number".
pub fn slopes(d: V3) -> V3 {
    let f = |x: f64| if x.abs() < 1e-12 { 1e12_f64.copysign(x) } else { 1.0 / x };
    v3(f(d.x), f(d.y), f(d.z))
}

impl Default for Tree {
    fn default() -> Self {
        Tree { nodes: Vec::new(), root: NONE, free: Vec::new() }
    }
}
impl Tree {
    fn take(&mut self, n: Node) -> u32 {
        if let Some(i) = self.free.pop() {
            self.nodes[i as usize] = n;
            return i;
        }
        self.nodes.push(n);
        self.nodes.len() as u32 - 1
    }
    #[inline(always)]
    fn at(&mut self, i: u32) -> &mut Node {
        &mut self.nodes[i as usize]
    }
    pub fn add(&mut self, item: u32, min: V3, max: V3) -> u32 {
        let n = self.take(Node { min, max, up: NONE, a: NONE, b: NONE, height: 0, item });
        self.link(n);
        n
    }
    pub fn remove(&mut self, n: u32) {
        self.unlink(n);
        self.free.push(n);
    }
    pub fn set(&mut self, n: u32, min: V3, max: V3) {
        self.unlink(n);
        self.at(n).min = min;
        self.at(n).max = max;
        self.link(n);
    }
    /// Is this box still inside the one the tree has for it?
    pub fn holds(&self, n: u32, min: V3, max: V3) -> bool {
        let m = &self.nodes[n as usize];
        m.min.x <= min.x && m.min.y <= min.y && m.min.z <= min.z && m.max.x >= max.x && m.max.y >= max.y && m.max.z >= max.z
    }

    fn link(&mut self, leaf: u32) {
        let (lmin, lmax) = (self.at(leaf).min, self.at(leaf).max);
        if self.root == NONE {
            self.root = leaf;
            self.at(leaf).up = NONE;
            return;
        }
        // Goes down to where the boxes grow the least.
        let mut i = self.root;
        while self.nodes[i as usize].height > 0 {
            let n = self.nodes[i as usize];
            let all = area(n.min.min(lmin), n.max.max(lmax));
            let down = 2.0 * (all - area(n.min, n.max));
            let price = |c: u32| {
                let m = &self.nodes[c as usize];
                let u = area(m.min.min(lmin), m.max.max(lmax));
                down + if m.height == 0 { u } else { u - area(m.min, m.max) }
            };
            let (pa, pb) = (price(n.a), price(n.b));
            if 2.0 * all < pa && 2.0 * all < pb {
                break;
            }
            i = if pa < pb { n.a } else { n.b };
        }
        let s = self.nodes[i as usize];
        let p = self.take(Node { min: s.min.min(lmin), max: s.max.max(lmax), up: s.up, a: i, b: leaf, height: s.height + 1, item: NONE });
        self.replace(s.up, i, p);
        self.at(i).up = p;
        self.at(leaf).up = p;
        self.fix(p);
    }
    fn replace(&mut self, up: u32, old: u32, new: u32) {
        if up == NONE {
            self.root = new;
        } else if self.at(up).a == old {
            self.at(up).a = new;
        } else {
            self.at(up).b = new;
        }
    }
    fn unlink(&mut self, leaf: u32) {
        if self.root == leaf {
            self.root = NONE;
            return;
        }
        let p = self.at(leaf).up;
        let n = self.nodes[p as usize];
        let s = if n.a == leaf { n.b } else { n.a };
        self.replace(n.up, p, s);
        self.at(s).up = n.up;
        self.free.push(p);
        self.fix(n.up);
    }
    /// Works out boxes and heights again, all the way up.
    fn fix(&mut self, mut i: u32) {
        while i != NONE {
            i = self.balance(i);
            self.sum(i);
            i = self.at(i).up;
        }
    }
    fn sum(&mut self, i: u32) {
        let n = self.nodes[i as usize];
        let (a, b) = (self.nodes[n.a as usize], self.nodes[n.b as usize]);
        let m = self.at(i);
        m.min = a.min.min(b.min);
        m.max = a.max.max(b.max);
        m.height = 1 + a.height.max(b.height);
    }
    /// If one branch is more than one level higher than the other, its root takes this one's place.
    fn balance(&mut self, i: u32) -> u32 {
        let n = self.nodes[i as usize];
        let tilt = self.nodes[n.b as usize].height - self.nodes[n.a as usize].height;
        if tilt.abs() < 2 {
            return i;
        }
        let high = if tilt > 0 { n.b } else { n.a };
        let h = self.nodes[high as usize];
        let (keep, give) = if self.nodes[h.a as usize].height > self.nodes[h.b as usize].height { (h.a, h.b) } else { (h.b, h.a) };
        self.replace(n.up, i, high);
        self.at(high).up = n.up;
        self.at(high).a = i;
        self.at(high).b = keep;
        self.at(i).up = high;
        if tilt > 0 {
            self.at(i).b = give;
        } else {
            self.at(i).a = give;
        }
        self.at(give).up = i;
        self.sum(i);
        high
    }

    pub fn query(&self, min: V3, max: V3, mut f: impl FnMut(u32)) {
        if self.root == NONE {
            return;
        }
        let mut stack = [0u32; 96];
        let mut n = 1;
        stack[0] = self.root;
        while n > 0 {
            n -= 1;
            let m = &self.nodes[stack[n] as usize];
            if !overlap(m.min, m.max, min, max) {
                continue;
            }
            if m.height == 0 {
                f(m.item);
            } else if n + 2 <= stack.len() {
                stack[n] = m.a;
                stack[n + 1] = m.b;
                n += 2;
            }
        }
    }
    /// Calls `f` for what the ray may meet. It gives back how far the ray still has to go.
    pub fn ray(&self, o: V3, d: V3, mut far: f64, mut f: impl FnMut(u32, f64) -> f64) {
        if self.root == NONE {
            return;
        }
        let k = slopes(d);
        let mut stack = [0u32; 96];
        let mut n = 1;
        stack[0] = self.root;
        while n > 0 {
            n -= 1;
            let m = &self.nodes[stack[n] as usize];
            if !enters(m.min, m.max, o, k, far) {
                continue;
            }
            if m.height == 0 {
                far = f(m.item, far);
            } else if n + 2 <= stack.len() {
                stack[n] = m.a;
                stack[n + 1] = m.b;
                n += 2;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_same_as_looking_at_everything() {
        let mut seed = 7u64;
        let mut r = || {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            (seed >> 40) as f64 / (1u64 << 24) as f64
        };
        let mut t = Tree::default();
        let mut boxes: Vec<Option<(u32, V3, V3)>> = Vec::new();
        for i in 0..3000u32 {
            let p = v3(r() * 100.0, r() * 20.0, r() * 100.0);
            let s = V3::all(r() * 3.0);
            if i % 3 == 2 {
                let j = (r() * boxes.len() as f64) as usize;
                if let Some((n, _, _)) = boxes[j].take() {
                    t.remove(n);
                }
            }
            if i % 5 == 4 {
                let j = (r() * boxes.len() as f64) as usize;
                if let Some(b) = boxes[j].as_mut() {
                    *b = (b.0, p, p + s);
                    t.set(b.0, p, p + s);
                }
            }
            let n = t.add(boxes.len() as u32, p, p + s);
            boxes.push(Some((n, p, p + s)));
        }
        assert!(t.nodes[t.root as usize].height < 24, "too high: {}", t.nodes[t.root as usize].height);
        for _ in 0..200 {
            let p = v3(r() * 100.0, r() * 20.0, r() * 100.0);
            let q = p + V3::all(6.0);
            let mut found = Vec::new();
            t.query(p, q, |i| found.push(i));
            found.sort();
            let all: Vec<u32> = boxes.iter().enumerate().filter(|(_, b)| b.map_or(false, |b| overlap(b.1, b.2, p, q))).map(|(i, _)| i as u32).collect();
            assert_eq!(found, all);
        }
    }
}
