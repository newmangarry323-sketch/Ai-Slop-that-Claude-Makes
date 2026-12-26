//! Smooth random hills for a whole column of blocks at once. The same numbers as src/math/noise.ts gives.
use crate::voxel::{place, H, N, W};

/// The 12 directions from the middle of a cube to its edges.
const X: [f64; 12] = [1.0, -1.0, 1.0, -1.0, 1.0, -1.0, 1.0, -1.0, 0.0, 0.0, 0.0, 0.0];
const Y: [f64; 12] = [1.0, 1.0, -1.0, -1.0, 0.0, 0.0, 0.0, 0.0, 1.0, -1.0, 1.0, -1.0];
const Z: [f64; 12] = [0.0, 0.0, 0.0, 0.0, 1.0, 1.0, -1.0, -1.0, 1.0, 1.0, -1.0, -1.0];
/// Noise is worked out for every second block. What is in between is mixed from that.
const EVERY: usize = 2;
const NX: usize = W / EVERY + 1;
const NY: usize = H / EVERY + 1;

#[repr(C)]
pub struct Noise {
    /// The numbers 0 to 255 in random order, twice. Written from outside.
    pub order: [u8; 512],
    pub out: [f32; N],
}
impl Noise {
    #[inline(always)]
    fn corner(x: f64, y: f64, z: f64, h: u8) -> f64 {
        let a = 0.6 - x * x - y * y - z * z;
        if a <= 0.0 {
            return 0.0;
        }
        let g = (h % 12) as usize;
        a * a * a * a * (X[g] * x + Y[g] * y + Z[g] * z)
    }
    pub fn at(&self, x: f64, y: f64, z: f64) -> f64 {
        const S: f64 = 1.0 / 6.0;
        let s = (x + y + z) / 3.0;
        let (i, j, k) = ((x + s).floor(), (y + s).floor(), (z + s).floor());
        let t = (i + j + k) / 6.0;
        let (x, y, z) = (x - i + t, y - j + t, z - k + t);
        let (a, b) = if x >= y {
            if y >= z { ([1, 0, 0], [1, 1, 0]) } else if x >= z { ([1, 0, 0], [1, 0, 1]) } else { ([0, 0, 1], [1, 0, 1]) }
        } else if y < z { ([0, 0, 1], [0, 1, 1]) } else if x < z { ([0, 1, 0], [0, 1, 1]) } else { ([0, 1, 0], [1, 1, 0]) };
        let cell = |v: f64| (v as i64 & 255) as usize;
        let (i, j, k, p) = (cell(i), cell(j), cell(k), &self.order);
        let h = |o: [usize; 3]| p[i + o[0] + p[j + o[1] + p[k + o[2]] as usize] as usize];
        let to = |o: [usize; 3], n: f64| Noise::corner(x - o[0] as f64 + n * S, y - o[1] as f64 + n * S, z - o[2] as f64 + n * S, h(o));
        32.0 * (to([0, 0, 0], 0.0) + to(a, 1.0) + to(b, 2.0) + to([1, 1, 1], 3.0))
    }
    /// Several layers, each finer and weaker than the one before.
    fn layers(&self, mut x: f64, mut y: f64, mut z: f64, octaves: u32) -> f64 {
        let (mut sum, mut amp, mut total) = (0.0, 1.0, 0.0);
        for o in 0..octaves {
            let o = o as f64;
            sum += amp * self.at(x + o * 17.3, y - o * 9.1, z + o * 5.7);
            total += amp;
            amp *= 0.5;
            x *= 2.0;
            y *= 2.0;
            z *= 2.0;
        }
        sum / total
    }
    /// Fills `out` for the column that starts at block (x, 0, z).
    pub fn fill(&mut self, x: f64, z: f64, wide: f64, high: f64, octaves: u32) {
        let mut grid = [[[0f32; NY]; NX]; NX];
        for (i, plane) in grid.iter_mut().enumerate() {
            for (k, line) in plane.iter_mut().enumerate() {
                for (j, v) in line.iter_mut().enumerate() {
                    *v = self.layers((x + (i * EVERY) as f64) * wide, (j * EVERY) as f64 * high, (z + (k * EVERY) as f64) * wide, octaves.clamp(1, 8)) as f32;
                }
            }
        }
        for x in 0..W {
            for z in 0..W {
                let (i, k, fx, fz) = (x / EVERY, z / EVERY, (x % EVERY) as f32 / EVERY as f32, (z % EVERY) as f32 / EVERY as f32);
                let mix = |j: usize| {
                    let (a, b) = (grid[i][k][j] + (grid[i + 1][k][j] - grid[i][k][j]) * fx, grid[i][k + 1][j] + (grid[i + 1][k + 1][j] - grid[i][k + 1][j]) * fx);
                    a + (b - a) * fz
                };
                let mut low = mix(0);
                for j in 0..NY - 1 {
                    let high = mix(j + 1);
                    for y in 0..EVERY {
                        self.out[place(x, j * EVERY + y, z)] = low + (high - low) * (y as f32 / EVERY as f32);
                    }
                    low = high;
                }
            }
        }
    }
}
