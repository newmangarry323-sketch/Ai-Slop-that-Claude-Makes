//! Makes the faces of a column of blocks for the graphics card: only those that can be seen, with soft shading in the corners.
// Every face has four corners of two numbers each. blocks.vert (in src/voxel) takes them apart again.
//   1st: x (9 bits) and z (9 bits) in sixteenths of a block, then y (12 bits), then whether it is a liquid (1)
//   2nd: side (3), shading 0–3 (2), daylight × 4 (6), lamplight × 4 (6), picture (8), "only its middle" (1), turned by (2), glow (4)
use super::*;

/// The blocks of the column and one block around it, with room below and above.
const HIGH: usize = H + 2;
const STEP: [isize; 3] = [((W + 2) * HIGH) as isize, 1, HIGH as isize];
const SIZE: usize = (W + 2) * (W + 2) * HIGH;

/// One side of a cube.
#[derive(Clone, Copy, Default)]
struct Side {
    /// How far to the block in front of it. And, seen from there, to the ones on the right and above.
    out: isize,
    right: isize,
    up: isize,
    /// Where its corners are: bottom left, top left, top right, bottom right.
    corner: [u32; 4],
}
pub struct Faces {
    blocks: Vec<u8>,
    light: Vec<u8>,
    hides: Vec<u8>,
    sides: [Side; 6],
    /// Solid ones, ones with holes, see-through ones. In the end all are in the first list.
    pub out: [Vec<u32>; 3],
    /// How many faces of each, then the lowest and the highest place that has any.
    pub counts: [u32; 5],
}
fn pack(x: usize, y: usize, z: usize) -> u32 {
    (x | z << 9 | y << 18) as u32
}
impl Default for Faces {
    fn default() -> Self {
        // The way out, to the right and up for somebody who looks at that side.
        const LOOK: [[usize; 2]; 6] = [[4, 2], [5, 2], [0, 4], [1, 4], [1, 2], [0, 2]];
        let far = |w: [i32; 3]| (0..3).map(|i| w[i] as isize * STEP[i]).sum::<isize>();
        let sides = std::array::from_fn(|i| {
            let (out, right, up) = (WAYS[i], WAYS[LOOK[i][0]], WAYS[LOOK[i][1]]);
            let corner = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(|[r, u]: [i32; 2]| {
                let p: [usize; 3] = std::array::from_fn(|k| if out[k] + right[k] * r + up[k] * u > 0 { 16 } else { 0 });
                pack(p[0], p[1], p[2])
            });
            Side { out: far(out), right: far(right), up: far(up), corner }
        });
        Faces { blocks: vec![0; SIZE], light: vec![0; SIZE], hides: vec![0; SIZE], sides, out: Default::default(), counts: [0; 5] }
    }
}
/// A random number that is always the same for the same place.
fn dice(x: i32, y: i32, z: i32) -> u32 {
    let h = (x.wrapping_mul(374761393) ^ y.wrapping_mul(668265263) ^ z.wrapping_mul(1440662683)) as u32;
    let h = (h ^ h >> 13).wrapping_mul(1274126177);
    h ^ h >> 16
}

impl Faces {
    /// Shading and light in one corner of a face. `n`: the block in front of it, `r` and `u`: the ways to that corner.
    #[inline(always)]
    fn corner(&self, n: usize, r: isize, u: isize) -> (u32, u32) {
        let (a, b, c) = ((n as isize + r) as usize, (n as isize + u) as usize, (n as isize + r + u) as usize);
        let (ha, hb, hc) = (self.hides[a] as u32, self.hides[b] as u32, self.hides[c] as u32);
        let wide = |i: usize| { let l = self.light[i] as u32; (l & 0xf0) << 12 | l & 15 }; // both kinds of light side by side
        let (mut sum, mut count) = (wide(n), 1);
        if ha == 0 { sum += wide(a); count += 1; }
        if hb == 0 { sum += wide(b); count += 1; }
        // Around a corner that is closed nothing gets through.
        if hc == 0 && ha + hb < 2 { sum += wide(c); count += 1; }
        let shade = if ha + hb == 2 { 0 } else { 3 - ha - hb - hc };
        let (sky, lamp) = (sum >> 16, sum & 0xffff);
        let (sky, lamp) = match count { 1 => (sky * 4, lamp * 4), 2 => (sky * 2, lamp * 2), 3 => ((sky * 4 + 1) / 3, (lamp * 4 + 1) / 3), _ => (sky, lamp) };
        (shade << 3 | sky << 5 | lamp << 11, shade * 16 + sky + lamp)
    }
}

impl Voxels {
    /// Makes the faces of a column. False: it isn't there.
    pub fn build(&mut self, cx: i32, cz: i32) -> bool {
        let Some(id) = self.find(cx, cz).filter(|id| self.chunks[*id as usize].ready) else { return false };
        self.chunks[id as usize].dirty = 0;
        let mut f = std::mem::take(&mut self.faces);
        self.around(cx, cz, &mut f);
        f.out.iter_mut().for_each(Vec::clear);
        let (mut lowest, mut highest) = (H as u32, 0);
        let kinds = &self.kinds;
        for x in 0..W {
            for z in 0..W {
                let base = ((x + 1) * (W + 2) + z + 1) * HIGH + 1;
                let Some(top) = f.blocks[base..base + H].iter().rposition(|b| *b != 0) else { continue };
                for y in 0..=top {
                    let i = base + y;
                    let b = f.blocks[i];
                    let k = &kinds[b as usize];
                    if k.shape == NOTHING {
                        continue;
                    }
                    let mut out = std::mem::take(&mut f.out[k.render as usize]);
                    let before = out.len();
                    let at = pack(x * 16, y * 16, z * 16) | (k.liquid as u32) << 30;
                    let glow = (k.glow as u32) << 28;
                    if k.shape == CUBE {
                        let lower = if k.liquid && f.blocks[i + 1] != b { 2 << 18 } else { 0 };
                        for (s, side) in f.sides.iter().enumerate() {
                            let n = (i as isize + side.out) as usize;
                            if f.hides[n] != 0 || k.joins && f.blocks[n] == b {
                                continue;
                            }
                            let Side { right: r, up: u, .. } = *side;
                            let c = [f.corner(n, -r, -u), f.corner(n, -r, u), f.corner(n, r, u), f.corner(n, r, -u)];
                            // A square is drawn as two triangles. It looks best if the cut is between the brighter corners.
                            let first = (c[0].1 + c[2].1 < c[1].1 + c[3].1) as usize;
                            let turned = if k.turns && (s == 2 || s == 3) { dice(cx * 16 + x as i32, y as i32, cz * 16 + z as i32) as usize } else { 0 };
                            let more = s as u32 | (k.faces[[1, 1, 0, 2, 1, 1][s]] as u32) << 17 | ((first + turned & 3) as u32) << 26 | glow;
                            let mut quad = [0; 8];
                            for j in 0..4 {
                                let q = first + j & 3;
                                let p = side.corner[q];
                                quad[j * 2] = at + p - if p >> 18 != 0 { lower } else { 0 };
                                quad[j * 2 + 1] = more | c[q].0;
                            }
                            out.extend_from_slice(&quad);
                        }
                    } else {
                        let l = f.light[i] as u32;
                        let shade = 3 << 3 | (l >> 4) << 7 | (l & 15) << 13 | glow;
                        let mut quad = |side: u32, picture: u8, more: u32, corners: [[usize; 3]; 4]| {
                            for [x, y, z] in corners {
                                out.extend_from_slice(&[at + pack(x, y, z), side | shade | (picture as u32) << 17 | more]);
                            }
                        };
                        if k.shape == PLANT {
                            // Two pictures that cross, each to be seen from both sides, and not all in rows.
                            let r = dice(cx * 16 + x as i32, 0, cz * 16 + z as i32) as usize;
                            let (a, c) = (r % 5, (r >> 8) % 5);
                            for [p, q] in [[[a, c], [a + 12, c + 12]], [[a, c + 12], [a + 12, c]]] {
                                for [p, q] in [[p, q], [q, p]] {
                                    quad(6, k.faces[1], 0, [[p[0], 0, p[1]], [p[0], 16, p[1]], [q[0], 16, q[1]], [q[0], 0, q[1]]]);
                                }
                            }
                        } else {
                            let p = k.faces[1];
                            quad(0, p, 0, [[9, 0, 0], [9, 16, 0], [9, 16, 16], [9, 0, 16]]);
                            quad(1, p, 0, [[7, 0, 16], [7, 16, 16], [7, 16, 0], [7, 0, 0]]);
                            quad(4, p, 0, [[16, 0, 9], [16, 16, 9], [0, 16, 9], [0, 0, 9]]);
                            quad(5, p, 0, [[0, 0, 7], [0, 16, 7], [16, 16, 7], [16, 0, 7]]);
                            quad(2, p, 1 << 25, [[7, 10, 7], [7, 10, 9], [9, 10, 9], [9, 10, 7]]);
                        }
                    }
                    if out.len() > before {
                        lowest = lowest.min(y as u32);
                        highest = highest.max(y as u32 + 1);
                    }
                    f.out[k.render as usize] = out;
                }
            }
        }
        f.counts = [(f.out[0].len() / 8) as u32, (f.out[1].len() / 8) as u32, (f.out[2].len() / 8) as u32, lowest, highest];
        let [all, holes, clear] = &mut f.out;
        all.extend_from_slice(holes);
        all.extend_from_slice(clear);
        self.faces = f;
        true
    }

    /// Copies the column and what is around it, so that nothing has to be looked up any more.
    fn around(&self, cx: i32, cz: i32, f: &mut Faces) {
        let near: [Option<&Chunk>; 9] = std::array::from_fn(|i| self.find(cx + i as i32 / 3 - 1, cz + i as i32 % 3 - 1).map(|id| &self.chunks[id as usize]).filter(|c| c.ready));
        for x in 0..W + 2 {
            for z in 0..W + 2 {
                let to = (x * (W + 2) + z) * HIGH;
                let (blocks, light) = (&mut f.blocks[to..to + HIGH], &mut f.light[to..to + HIGH]);
                match near[(x + 15) / 16 * 3 + (z + 15) / 16] {
                    Some(c) => {
                        let from = place(x + 15 & 15, 0, z + 15 & 15);
                        blocks[1..=H].copy_from_slice(&c.blocks[from..from + H]);
                        light[1..=H].copy_from_slice(&c.light[from..from + H]);
                        blocks[H + 1] = 0;
                    }
                    None => {
                        blocks.fill(UNKNOWN);
                        light.fill(0);
                    }
                }
                blocks[0] = UNKNOWN;
                light[0] = 0;
                light[H + 1] = 0xf0;
            }
        }
        for (h, b) in f.hides.iter_mut().zip(&f.blocks) {
            *h = self.kinds[*b as usize].hides as u8;
        }
    }
}
