//! The block world: columns of 16 × 16 × 128 blocks with their light, their faces, rays, and what was changed in them.
pub mod faces;
pub mod light;
pub mod saved;

use crate::math::*;
use std::collections::HashMap;
use std::ffi::c_void;
use std::hash::{BuildHasherDefault, Hasher};

/// Blocks in a column: sideways, upwards, all together.
pub const W: usize = 16;
pub const H: usize = 128;
pub const N: usize = W * W * H;
pub const NONE: u32 = u32::MAX;
/// Stands for blocks that aren't loaded.
pub const UNKNOWN: u8 = 255;
/// Shapes of blocks.
pub const CUBE: u8 = 0;
pub const PLANT: u8 = 1;
pub const TORCH: u8 = 2;
pub const NOTHING: u8 = 255;
/// The six ways to go: right, left, up, down, forward, back.
pub const WAYS: [[i32; 3]; 6] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/// Where a block is in its column: blocks that are on top of each other are next to each other.
#[inline(always)]
pub fn place(x: usize, y: usize, z: usize) -> usize {
    x << 11 | z << 7 | y
}

/// What there is to know about one kind of block.
#[derive(Clone, Copy, Default)]
pub struct Kind {
    pub shape: u8,
    /// 0 solid colour, 1 with holes, 2 see-through.
    pub render: u8,
    /// Nobody can see what is behind it.
    pub hides: bool,
    /// Nobody can walk through it.
    pub solid: bool,
    pub liquid: bool,
    /// No faces between two of these.
    pub joins: bool,
    /// The picture on top is turned at random.
    pub turns: bool,
    /// How much light is lost in it. 15: all of it.
    pub loss: u8,
    /// How much light it gives.
    pub glow: u8,
    /// Numbers of the pictures: top, sides, bottom.
    pub faces: [u8; 3],
}

/// A column of blocks.
pub struct Chunk {
    pub x: i32,
    pub z: i32,
    pub used: bool,
    /// Its blocks and its light are there.
    pub ready: bool,
    pub blocks: Box<[u8; N]>,
    /// For every block: light from the sky (upper half of the byte) and from lamps (lower half), from 0 to 15.
    pub light: Box<[u8; N]>,
    /// The blocks as they were made, if some of them were changed.
    pub original: Option<Box<[u8; N]>>,
    /// The columns next to it: right, left, forward, back.
    pub sides: [u32; 4],
    /// Its faces have to be made: 1 for the first time, 2 again.
    pub dirty: u8,
    /// In which of the 9 columns around it (and itself) faces may look different now.
    touched: u16,
}

/// Mixes numbers for the table of columns. The standard way is safe against attackers, and slow.
#[derive(Default)]
pub struct Quick(u64);
impl Hasher for Quick {
    fn finish(&self) -> u64 {
        self.0
    }
    fn write(&mut self, bytes: &[u8]) {
        for &b in bytes {
            self.write_i32(b as i32);
        }
    }
    fn write_i32(&mut self, x: i32) {
        self.0 = (self.0.rotate_left(5) ^ x as u32 as u64).wrapping_mul(0x517c_c1b7_2722_0a95);
    }
}

/// What a ray found.
#[derive(Clone, Copy, Default)]
#[repr(C)]
pub struct Found {
    pub t: f64,
    pub p: V3,
    pub n: V3,
    pub block: V3,
    pub kind: f64,
}

pub struct Voxels {
    pub kinds: [Kind; 256],
    /// How many kinds of blocks there are.
    pub count: usize,
    pub chunks: Vec<Chunk>,
    map: HashMap<(i32, i32), u32, BuildHasherDefault<Quick>>,
    /// Changes in columns that aren't loaded.
    pub saved: HashMap<(i32, i32), Vec<u8>>,
    /// Columns with something in `touched`.
    changed: Vec<u32>,
    /// Places from which light goes on, and places where it went out.
    queue: Vec<u32>,
    gone: Vec<(u32, u8)>,
    pub faces: faces::Faces,
    pub found: Found,
    pub bytes: Vec<u8>,
    pub list: Vec<i32>,
}

impl Default for Voxels {
    fn default() -> Self {
        let mut kinds = [Kind { shape: NOTHING, ..Default::default() }; 256];
        kinds[UNKNOWN as usize] = Kind { shape: NOTHING, hides: true, solid: true, loss: 15, ..Default::default() };
        Voxels {
            kinds, count: 1, chunks: Vec::new(), map: HashMap::default(), saved: HashMap::new(), changed: Vec::new(), queue: Vec::new(), gone: Vec::new(),
            faces: faces::Faces::default(), found: Found::default(), bytes: Vec::new(), list: Vec::new(),
        }
    }
}

fn empty() -> Box<[u8; N]> {
    vec![0u8; N].into_boxed_slice().try_into().unwrap()
}

impl Voxels {
    pub fn find(&self, x: i32, z: i32) -> Option<u32> {
        self.map.get(&(x, z)).copied()
    }
    /// Starts a new column, full of air. None: it is there already.
    pub fn open(&mut self, x: i32, z: i32) -> Option<u32> {
        if self.map.contains_key(&(x, z)) {
            return None;
        }
        let id = self.chunks.iter().position(|c| !c.used).unwrap_or_else(|| {
            self.chunks.push(Chunk { x, z, used: false, ready: false, blocks: empty(), light: empty(), original: None, sides: [NONE; 4], dirty: 0, touched: 0 });
            self.chunks.len() - 1
        });
        let c = &mut self.chunks[id];
        c.x = x;
        c.z = z;
        c.used = true;
        c.ready = false;
        c.blocks.fill(0);
        c.dirty = 0;
        c.sides = [NONE; 4];
        self.map.insert((x, z), id as u32);
        Some(id as u32)
    }
    /// All blocks of a column are in place. Puts the player's changes in and lets the light flow.
    pub fn made(&mut self, x: i32, z: i32) {
        let Some(id) = self.find(x, z) else { return };
        if self.chunks[id as usize].ready {
            return;
        }
        for b in self.chunks[id as usize].blocks.iter_mut().filter(|b| **b as usize >= self.count) {
            *b = 0;
        }
        if let Some(bytes) = self.saved.remove(&(x, z)) {
            let c = &mut self.chunks[id as usize];
            c.original = Some(c.blocks.clone());
            saved::unpack(&bytes, &mut c.blocks, self.count);
        }
        for (side, d) in [(1, 0), (-1, 0), (0, 1), (0, -1)].iter().enumerate() {
            if let Some(n) = self.find(x + d.0, z + d.1).filter(|n| self.chunks[*n as usize].ready) {
                self.chunks[id as usize].sides[side] = n;
                self.chunks[n as usize].sides[side ^ 1] = id;
            }
        }
        let c = &mut self.chunks[id as usize];
        c.ready = true;
        c.dirty = 1;
        self.first_light(id);
    }
    /// Forgets a column, but not what was changed in it.
    pub fn close(&mut self, x: i32, z: i32) {
        let Some(id) = self.map.remove(&(x, z)) else { return };
        let c = &mut self.chunks[id as usize];
        if let Some(o) = c.original.take() {
            let bytes = saved::pack(&o, &c.blocks);
            if !bytes.is_empty() {
                self.saved.insert((x, z), bytes);
            }
        }
        c.used = false;
        c.ready = false;
        c.touched = 0;
        let sides = std::mem::replace(&mut c.sides, [NONE; 4]);
        for (side, n) in sides.into_iter().enumerate().filter(|s| s.1 != NONE) {
            self.chunks[n as usize].sides[side ^ 1] = NONE;
        }
        self.changed.retain(|i| *i != id);
    }
    pub fn clear(&mut self) {
        for (x, z) in self.map.keys().copied().collect::<Vec<_>>() {
            self.close(x, z);
        }
    }

    // --- single blocks ------------------------------------------------------------------------------

    /// The number of a place: its column, then where it is in there. NONE if that isn't loaded.
    #[inline]
    pub fn cell(&self, x: i32, y: i32, z: i32) -> u32 {
        if !(0..H as i32).contains(&y) {
            return NONE;
        }
        match self.map.get(&(x >> 4, z >> 4)) {
            Some(&id) if self.chunks[id as usize].ready => id << 15 | place((x & 15) as usize, y as usize, (z & 15) as usize) as u32,
            _ => NONE,
        }
    }
    #[inline(always)]
    pub fn at(&self, cell: u32) -> u8 {
        self.chunks[(cell >> 15) as usize].blocks[(cell & 0x7fff) as usize]
    }
    #[inline(always)]
    pub fn level(&self, cell: u32) -> u8 {
        self.chunks[(cell >> 15) as usize].light[(cell & 0x7fff) as usize]
    }
    pub fn get(&self, x: i32, y: i32, z: i32) -> u8 {
        let c = self.cell(x, y, z);
        if c == NONE { 0 } else { self.at(c) }
    }
    /// Is there something that stops people and things? What isn't loaded does, and so does the bottom of the world.
    pub fn solid(&self, x: i32, y: i32, z: i32) -> bool {
        if y < 0 {
            return true;
        }
        match self.map.get(&(x >> 4, z >> 4)) {
            Some(&id) if self.chunks[id as usize].ready => y < H as i32 && self.kinds[self.chunks[id as usize].blocks[place((x & 15) as usize, y as usize, (z & 15) as usize)] as usize].solid,
            _ => true,
        }
    }
    pub fn here(&self, x: i32, z: i32) -> bool {
        self.find(x >> 4, z >> 4).map_or(false, |id| self.chunks[id as usize].ready)
    }
    /// Light, as in `Chunk::light`. Full daylight above the world and where nothing is loaded.
    pub fn light_at(&self, x: i32, y: i32, z: i32) -> u8 {
        let c = self.cell(x, y, z);
        if c != NONE { self.level(c) } else if y < 0 { 0 } else { 0xf0 }
    }
    /// The first free place above the ground.
    pub fn height(&self, x: i32, z: i32) -> i32 {
        let c = self.cell(x, 0, z);
        if c == NONE {
            return 0;
        }
        let i = (c & 0x7fff) as usize;
        self.chunks[(c >> 15) as usize].blocks[i..i + H].iter().rposition(|b| self.kinds[*b as usize].solid).map_or(0, |y| y as i32 + 1)
    }
    /// Changes one block, its light and what is around it. False: nothing changed.
    pub fn set(&mut self, x: i32, y: i32, z: i32, b: u8) -> bool {
        let cell = self.cell(x, y, z);
        if cell == NONE || self.at(cell) == b {
            return false;
        }
        let old = self.at(cell);
        let c = &mut self.chunks[(cell >> 15) as usize];
        if c.original.is_none() {
            c.original = Some(c.blocks.clone());
        }
        c.blocks[(cell & 0x7fff) as usize] = b;
        self.touch(cell);
        self.relight(cell, old, b);
        true
    }

    // --- what has to be drawn again ---------------------------------------------------------------------

    /// Notes that a block or its light changed. At an edge, that can be seen in the next column as well.
    #[inline]
    pub(crate) fn touch(&mut self, cell: u32) {
        const EDGE: [u16; 16] = [0b011, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b010, 0b110];
        let (x, z) = (EDGE[(cell >> 11 & 15) as usize], EDGE[(cell >> 7 & 15) as usize]);
        let c = &mut self.chunks[(cell >> 15) as usize];
        if c.touched == 0 {
            self.changed.push(cell >> 15);
        }
        c.touched |= (x & 1) * z | (x >> 1 & 1) * (z << 3) | (x >> 2 & 1) * (z << 6);
    }
    /// Lists the columns whose faces have to be made: x, z, and 1 for new ones or 2 for changed ones.
    pub fn dirty(&mut self) -> usize {
        for id in std::mem::take(&mut self.changed) {
            let c = &mut self.chunks[id as usize];
            let (x, z, t) = (c.x, c.z, std::mem::take(&mut c.touched));
            for i in (0..9).filter(|i| t >> i & 1 == 1) {
                if let Some(n) = self.find(x + i / 3 - 1, z + i % 3 - 1) {
                    let c = &mut self.chunks[n as usize];
                    if c.dirty == 0 {
                        c.dirty = 2;
                    }
                }
            }
        }
        self.list.clear();
        for c in self.chunks.iter().filter(|c| c.ready && c.dirty != 0) {
            self.list.extend([c.x, c.z, c.dirty as i32]);
        }
        self.list.len() / 3
    }
    /// The kinds of blocks changed: works out all light again.
    pub fn refresh(&mut self) {
        for c in &mut self.chunks {
            c.light.fill(0);
            c.dirty = c.dirty.max(c.ready as u8);
        }
        for id in 0..self.chunks.len() {
            if self.chunks[id].ready {
                self.first_light(id as u32);
            }
        }
    }

    // --- questions ------------------------------------------------------------------------------------------

    /// Goes along a ray to the first block. Liquids only count if asked for.
    pub fn ray(&mut self, o: V3, d: V3, far: f64, liquids: bool) -> bool {
        let floor = |x: f64| x.floor().clamp(-1e9, 1e9) as i32;
        let mut c = [floor(o.x), floor(o.y), floor(o.z)];
        let (mut next, mut k) = (V3::ZERO, V3::ZERO);
        for i in 0..3 {
            k[i] = if d[i] == 0.0 { f64::INFINITY } else { 1.0 / d[i].abs() };
            next[i] = if d[i] == 0.0 { f64::INFINITY } else { ((if d[i] > 0.0 { c[i] as f64 + 1.0 } else { c[i] as f64 }) - o[i]).abs() * k[i] };
        }
        let (mut t, mut axis) = (0.0, 3);
        for _ in 0..100_000 {
            let cell = self.cell(c[0], c[1], c[2]);
            if cell != NONE {
                let b = self.at(cell);
                let kind = &self.kinds[b as usize];
                let corner = v3(c[0] as f64, c[1] as f64, c[2] as f64);
                let hit = if kind.shape == NOTHING || kind.liquid && !liquids {
                    None
                } else if kind.shape == CUBE {
                    // The block that one is in doesn't count.
                    (axis < 3).then(|| { let mut n = V3::ZERO; n[axis] = -d[axis].signum(); (t, n) })
                } else {
                    let (r, high) = if kind.shape == PLANT { (0.4, 0.8) } else { (0.15, 0.7) };
                    into_box(o - corner, d, v3(0.5 - r, 0.0, 0.5 - r), v3(0.5 + r, high, 0.5 + r))
                };
                if let Some((t, n)) = hit.filter(|h| h.0 <= far) {
                    self.found = Found { t, p: o + d * t, n, block: corner, kind: b as f64 };
                    return true;
                }
            }
            axis = if next.x <= next.y && next.x <= next.z { 0 } else if next.y <= next.z { 1 } else { 2 };
            t = next[axis];
            if !(t <= far) {
                return false;
            }
            c[axis] += if d[axis] > 0.0 { 1 } else { -1 };
            next[axis] += k[axis];
        }
        false
    }
    /// Light at any point, smoothly from block to block: from the sky and from lamps, 0 to 1.
    pub fn probe(&self, p: V3) -> (f64, f64) {
        let q = p - V3::all(0.5);
        let (x, y, z) = (q.x.floor(), q.y.floor(), q.z.floor());
        let part = [q.x - x, q.y - y, q.z - z];
        let (mut sky, mut lamp, mut all) = (0.0, 0.0, 0.0);
        for i in 0..8 {
            let at = [x as i32 + (i & 1), y as i32 + (i >> 1 & 1), z as i32 + (i >> 2)];
            let c = self.cell(at[0], at[1], at[2]);
            if at[1] < 0 || c != NONE && self.kinds[self.at(c) as usize].loss >= 15 {
                continue; // inside a block it is always dark
            }
            let w = (0..3).map(|k| if i >> k & 1 == 1 { part[k] } else { 1.0 - part[k] }).product::<f64>() + 1e-6;
            let l = self.light_at(at[0], at[1], at[2]);
            sky += (l >> 4) as f64 * w;
            lamp += (l & 15) as f64 * w;
            all += w;
        }
        if all == 0.0 { (0.0, 0.0) } else { (sky / all / 15.0, lamp / all / 15.0) }
    }
}

/// Where a ray gets into a box.
fn into_box(o: V3, d: V3, min: V3, max: V3) -> Option<(f64, V3)> {
    let (mut near, mut end, mut n) = (0.0, f64::INFINITY, V3::ZERO);
    for i in 0..3 {
        if d[i] == 0.0 {
            if o[i] < min[i] || o[i] > max[i] {
                return None;
            }
            continue;
        }
        let (a, b) = ((min[i] - o[i]) / d[i], (max[i] - o[i]) / d[i]);
        if a.min(b) > near {
            near = a.min(b);
            n = V3::ZERO;
            n[i] = -d[i].signum();
        }
        end = end.min(a.max(b));
    }
    (near <= end && n != V3::ZERO).then_some((near, n))
}

/// For physics, which knows nothing else about this.
pub fn solid(world: *const c_void, x: i32, y: i32, z: i32) -> bool {
    unsafe { &*(world as *const Voxels) }.solid(x, y, z)
}
pub fn here(world: *const c_void, x: i32, z: i32) -> bool {
    unsafe { &*(world as *const Voxels) }.here(x, z)
}
