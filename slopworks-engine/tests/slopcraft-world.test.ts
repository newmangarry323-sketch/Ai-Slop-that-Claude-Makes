// Slopcraft Z, played without a screen: its files, its world and moving around.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyCode } from '../src/engine';
import { SURVIVAL, W, TOP, folder, files, built, p, wrong, open, frames, seconds, until, key, hold, player, about, arena } from './slopcraft/play';

// --- the files ---------------------------------------------------------------------------------

test('all scripts compile, without a single warning', () => { assert.deepEqual(built.diagnostics.map(d => `${d.file}:${d.line} ${d.message}`), []); });
test('every item has a picture, every recipe can be made from things that exist, and everything can be got', () => {
  open(undefined, () => p.NewGame$int$int(SURVIVAL, 1)); const names = p.ItemNames() as string[], pictures = new Set(folder.assets.map(a => a.path)); assert.ok(names.length > 40, `${names.length} items`); assert.equal(new Set(names).size, names.length, 'no name twice');
  for (const n of names) if (!p.IsBlock$string(n)) assert.ok(pictures.has(`Resources/Items/${n}.png`), `no picture of ${n}`);
  // Begin with what lies around, and see how far crafting gets.
  const have = new Set<string>((p.LootNames() as string).split(',')), recipes = (p.RecipeNames() as string[]).map(r => { const [to, from] = r.split(' < '); return { to: to.replace(/^\d+ /, ''), from: from.split(', ').map(f => f.replace(/^\d+ /, '')) }; });
  for (const r of recipes) for (const n of [r.to, ...r.from]) assert.ok(names.includes(n), `there's no ${n}`); for (let more = true; more;) { more = false; for (const r of recipes) if (!have.has(r.to) && r.from.every(f => have.has(f))) { have.add(r.to); more = true; } }
  assert.deepEqual(names.filter(n => !have.has(n)), ['Coal ore', 'Crystal ore', 'Crate'], 'these are only there in Creative, because breaking them gives something better'); assert.deepEqual(wrong(), []);
});
test('all sounds that scripts ask for are there', () => { const have = new Set(folder.assets.filter(a => a.path.startsWith('Resources/Sounds/')).map(a => a.path.slice(17).replace('.sound', ''))), used = files.flatMap(f => [...f.text.matchAll(f.path.endsWith('Blocks.cs') ? /return "([^"]+)"/g : /(?:Sfx\.Play\w*\(|Shout\(|sound = |hurtSound = )"([^"]+)"/g)].map(m => m[1])); assert.ok(used.length > 15); assert.deepEqual([...new Set(used)].filter(s => !have.has(s)), []); });

// --- the world ------------------------------------------------------------------------------------

test('a new world: the player stands on dry ground, with trees nearby, and the same number makes the same world', () => {
  const look = () => { const out: string[] = []; for (let x = -20; x < 20; x += 3) for (let z = -20; z < 20; z += 3) out.push(`${p.Height$int$int(x, z)}${p.Block$int$int$int(x, p.Height$int$int(x, z) - 1, z)}`); return out.join(); };
  const seen = new Set<string>(); for (const seed of [1, 2, 3, 77, 1234567]) {
    open(undefined, () => p.NewGame$int$int(SURVIVAL, seed)); const [x, y, z] = player(); assert.ok(Math.hypot(x, z) < 30, `starts at ${x} ${z}`); assert.equal(p.Block$int$int$int(Math.floor(x), Math.floor(y), Math.floor(z)), 'Air'); about(y, p.Height$int$int(Math.floor(x), Math.floor(z)), 0.6, 'on the ground');
    let logs = 0; p.Load$float$float$int(0, 0, 4); for (let a = -48; a < 48; a++) for (let b = -48; b < 48; b++) for (let h = 40; h < 80; h++) if (p.Block$int$int$int(a, h, b) === 'Log') logs++; assert.ok(logs > 20, `seed ${seed} has only ${logs} logs near the start`); seen.add(look()); assert.deepEqual(wrong(), []);
  }
  assert.equal(seen.size, 5, 'every seed looks different'); const a = look(); open(undefined, () => p.NewGame$int$int(SURVIVAL, 1234567)); assert.equal(look(), a);
});
test('what is under the ground: caves, and better ores further down', () => {
  open(undefined, () => p.NewGame$int$int(SURVIVAL, 4)); const at: Record<string, number[]> = {}; let air = 0, all = 0; p.Load$float$float$int(0, 0, 5);
  for (let x = -64; x < 64; x++) for (let z = -64; z < 64; z++) { assert.equal(p.Block$int$int$int(x, 0, z), 'Bedrock'); for (let y = 1; y < 38; y++) { const b = p.Block$int$int$int(x, y, z) as string; all++; if (b === 'Air') air++; else if (b.endsWith('ore') || b === 'Lava' || b === 'Crate') (at[b] ??= []).push(y); } }
  about(air / all, 0.07, 0.05, 'part that is caves'); const max = (n: string) => at[n].reduce((a, b) => Math.max(a, b), 0); for (const [n, least] of [['Coal ore', 1500], ['Iron ore', 700], ['Gold ore', 120], ['Crystal ore', 40]] as const) assert.ok((at[n]?.length ?? 0) > least, `${n}: ${at[n]?.length}`);
  assert.ok(max('Gold ore') < 32 && max('Crystal ore') < 20 && max('Lava') < 12); assert.ok(at.Crate?.length > 1, 'crates in caves');
});
test('zones lie in rings around the start, each with its own ground', () => {
  open(undefined, () => p.NewGame$int$int(SURVIVAL, 9)); const names: string[] = [], tops: Record<string, Set<string>> = {};
  for (const d of [40, 330, 620, 900, 1250]) { const n = p.ZoneName$float$float(d, 0) as string; names.push(n); p.Load$float$float$int(d, 0, 2); tops[n] = new Set(); for (let x = d - 16; x < d + 16; x++) for (let z = -16; z < 16; z++) tops[n].add(p.Block$int$int$int(x, p.Height$int$int(x, z) - 1, z)); }
  assert.deepEqual(names, ['Meadow', 'Desert', 'Mountains', 'Snow', 'Scorched land']); for (const [n, top] of [['Meadow', 'Grass'], ['Desert', 'Sand'], ['Mountains', 'Stone'], ['Snow', 'Snow'], ['Scorched land', 'Ash']]) assert.ok(tops[n].has(top), `${n} has ${[...tops[n]]}`); assert.deepEqual(wrong(), []);
});

// --- moving ----------------------------------------------------------------------------------------------

test('walking, sprinting and jumping are as fast and as high as they should be', () => {
  arena(); let a = player(); about(a[1], TOP, 0.02); key(W, true); seconds(0.5); a = player(); seconds(1); let b = player(); about(b[2] - a[2], 4.3, 0.1, 'metres in one second'); key(KeyCode.LeftShift, true); seconds(0.3); a = player(); seconds(0.5); b = player(); about(b[2] - a[2], 2.8, 0.1); key(W, false); key(KeyCode.LeftShift, false);
  p.MoveTo$float$float$float(0.5, TOP, 0.5); seconds(0.5); let high = 0; key(KeyCode.Space, true); for (let i = 0; i < 40; i++) { frames(1); if (i === 5) key(KeyCode.Space, false); high = Math.max(high, player()[1] - TOP); } about(high, 1.25, 0.06, 'jump'); about(player()[1], TOP, 0.02); assert.deepEqual(wrong(), []);
});
test('one block can be jumped on, two can’t', () => {
  arena(); for (let x = -3; x < 4; x++) { p.Put$int$int$int$string(x, TOP, 4, 'Stone'); p.Put$int$int$int$string(x, TOP, 8, 'Stone'); p.Put$int$int$int$string(x, TOP + 1, 8, 'Stone'); } hold(W, 1.5); about(player()[2], 3.7, 0.05, 'stops at the block'); key(W, true); key(KeyCode.Space, true); seconds(3); key(W, false); key(KeyCode.Space, false); seconds(0.6); assert.ok(player()[2] > 5 && player()[2] < 7.75, `${player()}`); about(player()[1], TOP, 0.02);
});
test('falling hurts from four blocks on, but not in water', () => {
  arena(); p.MoveTo$float$float$float(0.5, TOP + 3, 0.5); seconds(1.5); assert.equal(p.Health(), 20); p.MoveTo$float$float$float(0.5, TOP + 7, 0.5); seconds(1.5); assert.equal(p.Health(), 16); p.SetHealth$int(20); for (let x = -2; x < 4; x++) for (let z = -2; z < 4; z++) p.Put$int$int$int$string(x, TOP, z, 'Water'); p.MoveTo$float$float$float(0.5, TOP + 12, 0.5); seconds(2.5); assert.equal(p.Health(), 20);
});
test('under water the air runs out; swimming up helps', () => {
  arena(); for (let x = -3; x < 4; x++) for (let z = -3; z < 4; z++) for (let y = 0; y < 5; y++) p.Put$int$int$int$string(x, TOP + y, z, x === -3 || x === 3 || z === -3 || z === 3 ? 'Glass' : 'Water'); p.MoveTo$float$float$float(0.5, TOP, 0.5); seconds(8); assert.equal(p.Health(), 20); seconds(6); const h = p.Health(); assert.ok(h < 20 && h > 5, `${h}`); key(KeyCode.Space, true); until(() => player()[1] > TOP + 3, 5); key(KeyCode.Space, false);
});
