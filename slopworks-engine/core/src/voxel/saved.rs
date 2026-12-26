//! Turns what was changed in the world into few bytes, and back.
// A column is a list of runs: how many unchanged blocks come first, how many changed ones follow, and which block they are now.
use super::*;

/// Small numbers take one byte, larger ones more.
fn write(out: &mut Vec<u8>, mut n: u32) {
    while n > 127 {
        out.push(n as u8 | 128);
        n >>= 7;
    }
    out.push(n as u8);
}
struct Reader<'a> {
    bytes: &'a [u8],
}
impl<'a> Reader<'a> {
    fn byte(&mut self) -> Option<u8> {
        let (first, rest) = self.bytes.split_first()?;
        self.bytes = rest;
        Some(*first)
    }
    fn number(&mut self) -> Option<u32> {
        let mut n = 0u32;
        for shift in (0..35).step_by(7) {
            let b = self.byte()?;
            n |= ((b & 127) as u32).checked_shl(shift)?;
            if b < 128 {
                return Some(n);
            }
        }
        None
    }
    fn signed(&mut self) -> Option<i32> {
        self.number().map(|n| (n >> 1) as i32 ^ -((n & 1) as i32))
    }
    /// The next run: where it starts, how long it is, and the block.
    fn run(&mut self, at: usize) -> Option<(usize, usize, u8)> {
        let n = self.number()?;
        let long = if n & 1 == 1 { self.number()? as usize + 2 } else { 1 };
        let from = at + (n >> 1) as usize;
        (long <= N && from + long <= N).then_some((from, long, self.byte()?))
    }
}
pub fn pack(original: &[u8; N], now: &[u8; N]) -> Vec<u8> {
    let (mut out, mut last, mut i) = (Vec::new(), 0, 0);
    while i < N {
        if original[i] == now[i] {
            i += 1;
            continue;
        }
        let start = i;
        while i < N && now[i] == now[start] && original[i] != now[i] {
            i += 1;
        }
        let long = i - start;
        write(&mut out, ((start - last) as u32) << 1 | (long > 1) as u32);
        if long > 1 {
            write(&mut out, long as u32 - 2);
        }
        out.push(now[start]);
        last = i;
    }
    out
}
/// Puts changes into a column. False: these bytes make no sense.
pub fn unpack(bytes: &[u8], blocks: &mut [u8; N], count: usize) -> bool {
    let (mut r, mut at) = (Reader { bytes }, 0);
    while !r.bytes.is_empty() {
        let Some((from, long, b)) = r.run(at) else { return false };
        blocks[from..from + long].fill(if (b as usize) < count { b } else { 0 });
        at = from + long;
    }
    true
}
/// Tells whether something got lost on the way.
fn sum(bytes: &[u8]) -> u32 {
    bytes.iter().fold(0x811c_9dc5, |h, b| (h ^ *b as u32).wrapping_mul(0x0100_0193))
}
const VERSION: u8 = 1;

impl Voxels {
    /// Puts all changes into `bytes`.
    pub fn save(&mut self) {
        let mut all: Vec<((i32, i32), Vec<u8>)> = self.saved.iter().map(|(k, v)| (*k, v.clone())).collect();
        all.extend(self.chunks.iter().filter(|c| c.used).filter_map(|c| c.original.as_ref().map(|o| ((c.x, c.z), pack(o, &c.blocks)))).filter(|c| !c.1.is_empty()));
        all.sort();
        let mut out = vec![VERSION, 0, 0, 0, 0];
        write(&mut out, all.len() as u32);
        for ((x, z), bytes) in all {
            for n in [x, z] {
                write(&mut out, (n << 1 ^ n >> 31) as u32);
            }
            write(&mut out, bytes.len() as u32);
            out.extend(bytes);
        }
        let s = sum(&out[5..]);
        out[1..5].copy_from_slice(&s.to_le_bytes());
        self.bytes = out;
    }
    /// Takes changes from there. They show when the columns are made again. False: damaged, and nothing happened.
    pub fn load(&mut self, bytes: &[u8]) -> bool {
        let Some(saved) = read(bytes) else { return false };
        for c in &mut self.chunks {
            c.original = None;
        }
        self.clear();
        self.saved = saved;
        true
    }
}
fn read(bytes: &[u8]) -> Option<HashMap<(i32, i32), Vec<u8>>> {
    if bytes.len() < 6 || bytes[0] != VERSION || bytes[1..5] != sum(&bytes[5..]).to_le_bytes() {
        return None;
    }
    let mut r = Reader { bytes: &bytes[5..] };
    let mut saved = HashMap::new();
    let mut test = empty();
    for _ in 0..r.number()? {
        let (x, z, long) = (r.signed()?, r.signed()?, r.number()? as usize);
        if long > r.bytes.len() {
            return None;
        }
        let (own, rest) = r.bytes.split_at(long);
        r.bytes = rest;
        if !unpack(own, &mut test, 256) {
            return None;
        }
        saved.insert((x, z), own.to_vec());
    }
    r.bytes.is_empty().then_some(saved)
}
