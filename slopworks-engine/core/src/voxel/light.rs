//! Light flows from block to block and gets weaker by one each time. Daylight falls straight down without getting weaker.
use super::*;

const DOWN: usize = 3;

impl Voxels {
    /// The place next to another one. NONE at the edge of what is loaded.
    #[inline(always)]
    fn next(&self, c: u32, way: usize) -> u32 {
        let i = c & 0x7fff;
        let over = |side: usize, i: u32| {
            let n = self.chunks[(c >> 15) as usize].sides[side];
            if n == NONE { NONE } else { n << 15 | i }
        };
        match way {
            0 => if i >> 11 == 15 { over(0, i - (15 << 11)) } else { c + (1 << 11) },
            1 => if i >> 11 == 0 { over(1, i + (15 << 11)) } else { c - (1 << 11) },
            2 => if i & 127 == 127 { NONE } else { c + 1 },
            3 => if i & 127 == 0 { NONE } else { c - 1 },
            4 => if i >> 7 & 15 == 15 { over(2, i - (15 << 7)) } else { c + (1 << 7) },
            _ => if i >> 7 & 15 == 0 { over(3, i + (15 << 7)) } else { c - (1 << 7) },
        }
    }
    #[inline(always)]
    fn put(&mut self, c: u32, sky: bool, level: u8) {
        let l = &mut self.chunks[(c >> 15) as usize].light[(c & 0x7fff) as usize];
        *l = if sky { *l & 0x0f | level << 4 } else { *l & 0xf0 | level };
    }
    #[inline(always)]
    fn shine(&self, c: u32, sky: bool) -> u8 {
        let l = self.level(c);
        if sky { l >> 4 } else { l & 15 }
    }
    /// How much of the light in one place gets to the next one.
    #[inline(always)]
    fn passes(level: u8, loss: u8, sky: bool, way: usize) -> u8 {
        if loss >= 15 { 0 } else if sky && way == DOWN && level == 15 && loss == 0 { 15 } else { level.saturating_sub(loss.max(1)) }
    }

    /// Lets light flow on from all places in the queue.
    fn flow(&mut self, sky: bool) {
        let mut q = std::mem::take(&mut self.queue);
        let mut head = 0;
        while head < q.len() {
            let c = q[head];
            head += 1;
            let l = self.shine(c, sky);
            if l < 2 {
                continue;
            }
            for way in 0..6 {
                let n = self.next(c, way);
                if n == NONE {
                    continue;
                }
                let v = Voxels::passes(l, self.kinds[self.at(n) as usize].loss, sky, way);
                if v > self.shine(n, sky) {
                    self.put(n, sky, v);
                    self.touch(n);
                    q.push(n);
                }
            }
        }
        q.clear();
        self.queue = q;
    }
    /// Takes away the light that came from places where it went out. Where other light meets it, that goes on from there.
    fn fade(&mut self, sky: bool) {
        while let Some((c, l)) = self.gone.pop() {
            for way in 0..6 {
                let n = self.next(c, way);
                if n == NONE {
                    continue;
                }
                let ln = self.shine(n, sky);
                if ln == 0 {
                    continue;
                }
                let own = if sky { 0 } else { self.kinds[self.at(n) as usize].glow };
                if ln != own && (ln < l || sky && way == DOWN && l == 15 && ln == 15) {
                    self.put(n, sky, own);
                    self.touch(n);
                    self.gone.push((n, ln));
                    if own > 0 {
                        self.queue.push(n);
                    }
                } else {
                    self.queue.push(n);
                }
            }
        }
    }

    /// After one block was changed.
    pub(super) fn relight(&mut self, c: u32, old: u8, new: u8) {
        let (was, now) = (self.kinds[old as usize], self.kinds[new as usize]);
        if was.loss == now.loss && was.glow == now.glow {
            return;
        }
        for sky in [true, false] {
            let l = self.shine(c, sky);
            let mut own = if sky { 0 } else { now.glow };
            if sky && c as usize & (H - 1) == H - 1 {
                own = Voxels::passes(15, now.loss, true, DOWN); // straight from the sky
            }
            self.put(c, sky, own);
            if l > 0 {
                self.gone.push((c, l));
                self.fade(sky);
            }
            if own > 0 {
                self.queue.push(c);
            }
            if now.loss < 15 {
                for way in 0..6 {
                    let n = self.next(c, way);
                    if n != NONE && self.shine(n, sky) > 1 {
                        self.queue.push(n);
                    }
                }
            }
            self.flow(sky);
        }
    }

    /// The light of a new column, and what flows between it and the columns around it.
    pub(super) fn first_light(&mut self, id: u32) {
        let mut lamps = Vec::new();
        let mut low = [0usize; W * W];
        {
            let Voxels { kinds, chunks, .. } = self;
            let Chunk { blocks, light, .. } = &mut chunks[id as usize];
            light.fill(0);
            for (i, low) in low.iter_mut().enumerate() {
                let (from, to) = (i << 7, (i + 1) << 7);
                let clear = blocks[from..to].iter().rposition(|b| kinds[*b as usize].loss > 0).map_or(0, |y| y + 1);
                light[from + clear..to].fill(0xf0);
                *low = clear;
                for y in 0..H {
                    let glow = kinds[blocks[from + y] as usize].glow;
                    if glow > 0 {
                        light[from + y] |= glow;
                        lamps.push(id << 15 | (from + y) as u32);
                    }
                }
            }
        }
        // Daylight only has to flow where the next column of air doesn't get it by itself.
        for (i, &y) in low.iter().enumerate() {
            let (x, z) = (i / W, i % W);
            let cell = (id << 15) + ((i << 7) as u32);
            if y == H {
                let v = Voxels::passes(15, self.kinds[self.at(cell + 127) as usize].loss, true, DOWN);
                if v > 0 {
                    self.put(cell + 127, true, v);
                    self.queue.push(cell + 127);
                }
                continue;
            }
            let mut top = y + 1;
            if x > 0 { top = top.max(low[i - W]); }
            if x < 15 { top = top.max(low[i + W]); }
            if z > 0 { top = top.max(low[i - 1]); }
            if z < 15 { top = top.max(low[i + 1]); }
            self.queue.extend((y..top).map(|y| cell + y as u32));
        }
        // Over the edges, in both directions.
        for side in 0..4 {
            if self.chunks[id as usize].sides[side] == NONE {
                continue;
            }
            for k in 0..W {
                let (x, z) = [(15, k), (0, k), (k, 15), (k, 0)][side];
                for y in 0..H {
                    let a = id << 15 | place(x, y, z) as u32;
                    let b = self.next(a, [0, 1, 4, 5][side]);
                    let (la, lb) = (self.level(a), self.level(b));
                    if la >> 4 > (lb >> 4) + 1 { self.queue.push(a); }
                    if lb >> 4 > (la >> 4) + 1 { self.queue.push(b); }
                    if lb & 15 > (la & 15) + 1 { lamps.push(b); }
                }
            }
        }
        self.flow(true);
        self.queue.append(&mut lamps);
        self.flow(false);
    }
}
