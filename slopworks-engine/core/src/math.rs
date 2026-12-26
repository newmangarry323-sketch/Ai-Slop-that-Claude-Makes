//! Vectors, rotations and 3×3 matrices in 64-bit numbers.
use std::ops::{Add, AddAssign, Index, IndexMut, Mul, Neg, Sub, SubAssign};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
#[repr(C)]
pub struct V3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}
#[inline(always)]
pub const fn v3(x: f64, y: f64, z: f64) -> V3 {
    V3 { x, y, z }
}
impl V3 {
    pub const ZERO: V3 = v3(0.0, 0.0, 0.0);
    pub const UP: V3 = v3(0.0, 1.0, 0.0);
    #[inline(always)]
    pub fn all(a: f64) -> V3 {
        v3(a, a, a)
    }
    #[inline(always)]
    pub fn dot(self, o: V3) -> f64 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }
    #[inline(always)]
    pub fn cross(self, o: V3) -> V3 {
        v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x)
    }
    #[inline(always)]
    pub fn len2(self) -> f64 {
        self.dot(self)
    }
    #[inline(always)]
    pub fn len(self) -> f64 {
        self.len2().sqrt()
    }
    /// The same direction, 1 long. Zero stays zero.
    #[inline(always)]
    pub fn norm(self) -> V3 {
        let l = self.len();
        if l > 1e-12 { self * (1.0 / l) } else { V3::ZERO }
    }
    #[inline(always)]
    pub fn abs(self) -> V3 {
        v3(self.x.abs(), self.y.abs(), self.z.abs())
    }
    #[inline(always)]
    pub fn min(self, o: V3) -> V3 {
        v3(self.x.min(o.x), self.y.min(o.y), self.z.min(o.z))
    }
    #[inline(always)]
    pub fn max(self, o: V3) -> V3 {
        v3(self.x.max(o.x), self.y.max(o.y), self.z.max(o.z))
    }
    /// Each part times the same part of the other.
    #[inline(always)]
    pub fn times(self, o: V3) -> V3 {
        v3(self.x * o.x, self.y * o.y, self.z * o.z)
    }
    /// Some direction at a right angle to this one.
    pub fn side(self) -> V3 {
        let a = if self.x.abs() < 0.57 { v3(1.0, 0.0, 0.0) } else { v3(0.0, 1.0, 0.0) };
        self.cross(a).norm()
    }
    pub fn finite(self) -> bool {
        (self.x + self.y + self.z).is_finite()
    }
}
impl Add for V3 {
    type Output = V3;
    #[inline(always)]
    fn add(self, o: V3) -> V3 {
        v3(self.x + o.x, self.y + o.y, self.z + o.z)
    }
}
impl Sub for V3 {
    type Output = V3;
    #[inline(always)]
    fn sub(self, o: V3) -> V3 {
        v3(self.x - o.x, self.y - o.y, self.z - o.z)
    }
}
impl Mul<f64> for V3 {
    type Output = V3;
    #[inline(always)]
    fn mul(self, k: f64) -> V3 {
        v3(self.x * k, self.y * k, self.z * k)
    }
}
impl Neg for V3 {
    type Output = V3;
    #[inline(always)]
    fn neg(self) -> V3 {
        v3(-self.x, -self.y, -self.z)
    }
}
impl AddAssign for V3 {
    #[inline(always)]
    fn add_assign(&mut self, o: V3) {
        *self = *self + o;
    }
}
impl SubAssign for V3 {
    #[inline(always)]
    fn sub_assign(&mut self, o: V3) {
        *self = *self - o;
    }
}
impl Index<usize> for V3 {
    type Output = f64;
    #[inline(always)]
    fn index(&self, i: usize) -> &f64 {
        match i {
            0 => &self.x,
            1 => &self.y,
            _ => &self.z,
        }
    }
}
impl IndexMut<usize> for V3 {
    #[inline(always)]
    fn index_mut(&mut self, i: usize) -> &mut f64 {
        match i {
            0 => &mut self.x,
            1 => &mut self.y,
            _ => &mut self.z,
        }
    }
}

/// A rotation.
#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(C)]
pub struct Q {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub w: f64,
}
impl Q {
    pub const NONE: Q = Q { x: 0.0, y: 0.0, z: 0.0, w: 1.0 };
    pub fn new(x: f64, y: f64, z: f64, w: f64) -> Q {
        Q { x, y, z, w }.norm()
    }
    pub fn norm(self) -> Q {
        let l = (self.x * self.x + self.y * self.y + self.z * self.z + self.w * self.w).sqrt();
        if l < 1e-12 {
            return Q::NONE;
        }
        let k = 1.0 / l;
        Q { x: self.x * k, y: self.y * k, z: self.z * k, w: self.w * k }
    }
    pub fn back(self) -> Q {
        Q { x: -self.x, y: -self.y, z: -self.z, w: self.w }
    }
    /// First `o`, then this.
    pub fn after(self, o: Q) -> Q {
        Q {
            x: self.w * o.x + self.x * o.w + self.y * o.z - self.z * o.y,
            y: self.w * o.y - self.x * o.z + self.y * o.w + self.z * o.x,
            z: self.w * o.z + self.x * o.y - self.y * o.x + self.z * o.w,
            w: self.w * o.w - self.x * o.x - self.y * o.y - self.z * o.z,
        }
    }
    pub fn mat(self) -> M3 {
        let Q { x, y, z, w } = self;
        M3 {
            x: v3(1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + z * w), 2.0 * (x * z - y * w)),
            y: v3(2.0 * (x * y - z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + x * w)),
            z: v3(2.0 * (x * z + y * w), 2.0 * (y * z - x * w), 1.0 - 2.0 * (x * x + y * y)),
        }
    }
    pub fn turn(self, v: V3) -> V3 {
        self.mat().mul(v)
    }
    /// Turns on with a speed (radians per second, around each axis) for some time.
    pub fn spin(self, w: V3, h: f64) -> Q {
        let k = h * 0.5;
        let d = Q { x: w.x * k, y: w.y * k, z: w.z * k, w: 0.0 }.after(self);
        Q { x: self.x + d.x, y: self.y + d.y, z: self.z + d.z, w: self.w + d.w }.norm()
    }
    /// The turn as an axis times an angle in radians.
    pub fn turned(self) -> V3 {
        let q = if self.w < 0.0 { Q { x: -self.x, y: -self.y, z: -self.z, w: -self.w } } else { self };
        let v = v3(q.x, q.y, q.z);
        let s = v.len();
        if s < 1e-9 { v * 2.0 } else { v * (2.0 * s.atan2(q.w) / s) }
    }
}

/// A 3×3 matrix, as three columns.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct M3 {
    pub x: V3,
    pub y: V3,
    pub z: V3,
}
impl M3 {
    pub const ONE: M3 = M3 { x: v3(1.0, 0.0, 0.0), y: v3(0.0, 1.0, 0.0), z: v3(0.0, 0.0, 1.0) };
    pub const ZERO: M3 = M3 { x: V3::ZERO, y: V3::ZERO, z: V3::ZERO };
    pub fn diag(d: V3) -> M3 {
        M3 { x: v3(d.x, 0.0, 0.0), y: v3(0.0, d.y, 0.0), z: v3(0.0, 0.0, d.z) }
    }
    #[inline(always)]
    pub fn mul(&self, v: V3) -> V3 {
        self.x * v.x + self.y * v.y + self.z * v.z
    }
    /// With rows and columns swapped. For a rotation: turns back.
    #[inline(always)]
    pub fn back(&self, v: V3) -> V3 {
        v3(self.x.dot(v), self.y.dot(v), self.z.dot(v))
    }
    pub fn flip(&self) -> M3 {
        M3 { x: v3(self.x.x, self.y.x, self.z.x), y: v3(self.x.y, self.y.y, self.z.y), z: v3(self.x.z, self.y.z, self.z.z) }
    }
    pub fn after(&self, o: &M3) -> M3 {
        M3 { x: self.mul(o.x), y: self.mul(o.y), z: self.mul(o.z) }
    }
    pub fn plus(&self, o: &M3) -> M3 {
        M3 { x: self.x + o.x, y: self.y + o.y, z: self.z + o.z }
    }
    pub fn scaled(&self, k: f64) -> M3 {
        M3 { x: self.x * k, y: self.y * k, z: self.z * k }
    }
    pub fn inverse(&self) -> M3 {
        let a = self.y.cross(self.z);
        let d = self.x.dot(a);
        if d.abs() < 1e-300 {
            return M3::ZERO;
        }
        let k = 1.0 / d;
        M3 { x: a * k, y: self.z.cross(self.x) * k, z: self.x.cross(self.y) * k }.flip()
    }
}
