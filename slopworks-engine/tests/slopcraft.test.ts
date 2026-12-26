// Slopcraft Z, played without a screen: its world, its rules and its creatures.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile, connect } from '../src/csharp/host';
import { Engine, InputSystem, KeyCode, type LogEntry, Project, ready, setScreenSize, type Store, UiSystem } from '../src/engine';
import { readFolder } from '../tools/folder';
import { Paper } from './paper';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
await ready;
const root = process.cwd(), folder = readFolder(join(root, 'games/slopcraft')), files = folder.assets.filter(a => a.path.endsWith('.cs')).map(a => ({ path: a.path, text: a.text! }));
const built = compile([...files, { path: 'Probe.cs', text: readFileSync(join(root, 'tests/slopcraft/Probe.cs'), 'utf8') }]);
const SURVIVAL = 0, ENDURANCE = 1, CREATIVE = 2, W = KeyCode.W, LEFT = KeyCode.Mouse0, RIGHT = KeyCode.Mouse1;

let engine: Engine, input: InputSystem, logs: LogEntry[] = [], p: Any, store: Map<string, string>;
const shelf = (m: Map<string, string>): Store => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) });
const wrong = () => logs.filter(l => l.level !== 'log').map(l => `${l.file}:${l.line} ${l.text}\n${l.stack}`);
function open(scene = 'Scenes/World.scene', before = () => { }) {
  engine = new Engine(new Project(folder), { store: shelf(store) }); logs = []; engine.on('log', l => logs.push(l)); connect(engine, built); setScreenSize(1280, 720); input = engine.part(InputSystem); engine.part(UiSystem).surface = new Paper(); p = engine.kind('Probe'); before(); engine.start(scene); if (scene.includes('World')) until(() => p.View() === 'Play', 20);
}
beforeEach(() => { store = new Map(); });
const frames = (n: number, dt = 0.02) => { for (let i = 0; i < n; i++) engine.frame(dt); };
const seconds = (s: number) => frames(Math.round(s * 50));
/** Plays on until something is true, and says how long that took. */
function until(what: () => boolean, most: number): number { for (let t = 0; t < most; t += 0.02) { if (what()) return t; engine.frame(0.02); } assert.ok(what(), `didn't happen within ${most} s: ${what}`); return most; }
const key = (k: number, down: boolean) => input.key(k, down), tap = (k: number) => { key(k, true); frames(1); key(k, false); frames(1); };
const hold = (k: number, s: number) => { key(k, true); seconds(s); key(k, false); frames(1); };
const player = () => p.Player() as number[], about = (a: number, b: number, eps: number, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not about ${b}`);
/** A new game on a stone floor in the air, without creatures. */
const TOP = 110; function arena(mode = SURVIVAL, half = 14) { open(undefined, () => p.NewGame$int$int(mode, 5)); p.Spawning$bool(false); p.Arena$int$int(TOP, half); p.MoveTo$float$float$float(0.5, TOP, 0.5); p.EmptyBag(); p.Look$float$float(0, 0); seconds(0.5); }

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

// --- blocks and things ----------------------------------------------------------------------------------------

test('breaking takes as long as it should, and what comes out can be picked up', () => {
  arena(); p.Put$int$int$int$string(0, TOP + 1, 2, 'Dirt'); p.Look$float$float(0, 0); const dig = (tool: string, block: string, most = 30) => { p.Hold$string$int(tool, tool ? 1 : 0); p.Put$int$int$int$string(0, TOP + 1, 2, block); frames(3); key(LEFT, true); const t = until(() => p.Block$int$int$int(0, TOP + 1, 2) === 'Air', most); key(LEFT, false); frames(12); return t; };
  about(dig('', 'Dirt'), 0.75, 0.06, 'dirt by hand'); until(() => p.Count$string('Dirt') === 1, 3); about(dig('Wooden shovel', 'Dirt'), 0.375, 0.06); about(dig('', 'Log'), 3, 0.06); until(() => p.Count$string('Log') === 1, 3); about(dig('', 'Stone'), 7.5, 0.1, 'stone by hand'); seconds(2); assert.equal(p.Count$string('Stone'), 0, 'stone needs a pickaxe'); about(dig('Wooden pickaxe', 'Stone'), 1.125, 0.06); until(() => p.Count$string('Stone') === 1, 3); assert.match(p.Held(), /used 1 /);
  dig('Wooden pickaxe', 'Iron ore'); seconds(2); assert.equal(p.Count$string('Iron ore'), 0, 'iron needs a stone pickaxe'); dig('Stone pickaxe', 'Iron ore'); until(() => p.Count$string('Iron ore') === 1, 3); dig('', 'Grass'); until(() => p.Count$string('Dirt') === 2, 3); assert.deepEqual(wrong(), []);
});
test('letting go or looking away starts over; bedrock stays', () => {
  arena(); p.Put$int$int$int$string(0, TOP + 1, 2, 'Log'); p.Put$int$int$int$string(1, TOP + 1, 2, 'Log'); key(LEFT, true); seconds(2); p.Look$float$float(28, 0); seconds(0.5); p.Look$float$float(0, 0); seconds(2); assert.equal(p.Block$int$int$int(0, TOP + 1, 2), 'Log'); seconds(1.2); assert.equal(p.Block$int$int$int(0, TOP + 1, 2), 'Air'); p.Put$int$int$int$string(0, TOP + 1, 2, 'Bedrock'); p.Hold$string$int('Crystal pickaxe', 1); seconds(30); key(LEFT, false); assert.equal(p.Block$int$int$int(0, TOP + 1, 2), 'Bedrock');
});
test('tools wear out', () => { arena(); p.Hold$string$int('Wooden pickaxe', 1); key(LEFT, true); let n = 0; for (; n < 100 && p.Held().includes('Wooden'); n++) { p.Put$int$int$int$string(0, TOP + 1, 2, 'Sandstone'); until(() => p.Block$int$int$int(0, TOP + 1, 2) === 'Air', 5); } key(LEFT, false); about(n, 60, 1, 'blocks'); });
test('blocks can be placed against others, but not where someone stands', () => {
  arena(); p.Hold$string$int('Planks', 5); p.Put$int$int$int$string(0, TOP + 1, 3, 'Stone'); p.LookAt$float$float$float(0.5, TOP + 1.5, 3); frames(2); tap(RIGHT); assert.equal(p.Block$int$int$int(0, TOP + 1, 2), 'Planks'); assert.equal(p.Count$string('Planks'), 4); p.Look$float$float(0, 90); frames(2); tap(RIGHT); assert.equal(p.Block$int$int$int(0, TOP, 0), 'Air', 'that is where the player stands'); assert.equal(p.Count$string('Planks'), 4);
  p.Look$float$float(180, 45); frames(2); key(RIGHT, true); seconds(1); key(RIGHT, false); assert.equal(p.Block$int$int$int(0, TOP, -1), 'Planks', 'one can stand right next to it'); assert.deepEqual(wrong(), []);
});
test('crafting: from a log to a stone pickaxe', () => {
  arena(); assert.equal(p.Craft$string('Planks'), false); p.Give$string$int('Log', 2); for (const n of ['Planks', 'Planks', 'Stick']) assert.equal(p.Craft$string(n), true, n); assert.equal(p.Bag(), '4 Stick, 6 Planks'); assert.equal(p.Craft$string('Wooden pickaxe'), true); assert.equal(p.Bag(), '2 Stick, 3 Planks, 1 Wooden pickaxe'); assert.equal(p.Craft$string('Stone pickaxe'), false); p.Give$string$int('Stone', 3); assert.equal(p.Craft$string('Stone pickaxe'), true); assert.equal(p.Count$string('Stone'), 0);
});
test('a full bag takes no more, and what doesn’t fit stays outside', () => { arena(); assert.equal(p.Give$string$int('Stone', 36 * 99 + 7), 7); assert.equal(p.Give$string$int('Dirt', 1), 1); p.EmptyBag(); p.Give$string$int('Iron pickaxe', 2); assert.equal(p.Bag(), '1 Iron pickaxe, 1 Iron pickaxe', 'tools don’t share a slot'); });
test('a crate gives something useful', () => { arena(); p.Hold$string$int('', 0); p.Put$int$int$int$string(0, TOP + 1, 2, 'Crate'); key(LEFT, true); until(() => p.Block$int$int$int(0, TOP + 1, 2) === 'Air', 5); key(LEFT, false); until(() => p.Bag() !== '', 4); });

// --- day, night and creatures ---------------------------------------------------------------------------------------

test('a day has ten minutes; at night creatures come, in the morning they burn', () => {
  open(undefined, () => p.NewGame$int$int(SURVIVAL, 3)); assert.equal(p.Night(), false); assert.equal(p.Day(), 1); const t0 = p.TimeOfDay(); seconds(30); about(p.TimeOfDay() - t0, 0.05, 0.002); assert.equal(p.CreaturesOutside(), 0, 'by day they only live in caves'); const [x, y, z] = player(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let h = 0; h < 2; h++) p.Put$int$int$int$string(Math.floor(x) + a, Math.floor(y) + h, Math.floor(z) + b, 'Steel'); p.Put$int$int$int$string(Math.floor(x), Math.floor(y) + 2, Math.floor(z), 'Steel');
  p.SetTime$float(0.85); assert.equal(p.Night(), true); until(() => p.CreaturesOutside() >= 3, 40); assert.equal(p.Health(), 20, 'safe behind steel'); p.SetTime$float(0.3); p.Spawning$bool(false); until(() => p.CreaturesOutside() === 0, 40); p.SetTime$float(0.995); seconds(4); assert.equal(p.Day(), 2); assert.deepEqual(wrong(), []);
});
test('by day creatures stay in the dark and wait', () => {
  arena(); p.SetTime$float(0.4); for (let x = -4; x < 6; x++) for (let z = 5; z < 15; z++) p.Put$int$int$int$string(x, TOP + 3, z, 'Stone'); p.Spawn$string$float$float$float('Zombie', 0.5, TOP, 10.5); seconds(15); assert.equal(p.Health(), 20); assert.equal(p.CreaturesOutside(), 0); assert.equal((p.Creature0() as number[])[3], 20, 'it did not burn'); p.SetTime$float(0.85); until(() => p.Health() < 20, 15);
});
test('a zombie comes, hurts, and dies from bullets', () => {
  arena(); p.SetTime$float(0.9); p.Spawn$string$float$float$float('Zombie', 0.5, TOP, 9.5); until(() => p.Health() < 20, 12); const [x, , z, health] = p.Creature0() as number[]; assert.ok(Math.hypot(x - player()[0], z - player()[2]) < 2.2, 'it stands close'); assert.ok(health >= 20);
  p.SetHealth$int(20); p.Hold$string$int('Pistol', 1); p.Give$string$int('Bullets', 30); tap(KeyCode.R); until(() => /loaded 12/.test(p.Held()), 3); assert.equal(p.Count$string('Bullets'), 18); let shots = 0; for (; p.Creatures() && shots < 12; shots++) { const [a, b, c] = p.Creature0() as number[]; p.LookAt$float$float$float(a, b, c); frames(1); tap(LEFT); seconds(0.25); } assert.equal(p.Creatures(), 0); assert.ok(shots >= 3 && shots <= 7, `${shots} shots`); assert.match(p.Held(), new RegExp(`loaded ${12 - shots}`)); assert.deepEqual(wrong(), []);
});
test('an empty gun reloads by itself, as long as there is something to put in', () => {
  arena(); p.Hold$string$int('Rifle', 1); p.Give$string$int('Bullets', 40); tap(KeyCode.R); until(() => /loaded 30/.test(p.Held()), 3); assert.equal(p.Count$string('Bullets'), 10); key(LEFT, true); until(() => /loaded 0/.test(p.Held()), 6); until(() => p.Count$string('Bullets') === 0, 3); until(() => /loaded 0/.test(p.Held()), 4); seconds(2); key(LEFT, false); assert.match(p.Held(), /loaded 0/);
  p.Hold$string$int('Pistol', 1); p.Give$string$int('Bullets', 13); tap(KeyCode.R); until(() => /loaded 12/.test(p.Held()), 3); for (let i = 0; i < 12; i++) { tap(LEFT); seconds(0.25); } until(() => /loaded 1$/.test(p.Held()), 3); assert.deepEqual(wrong(), []);
});
test('the first night is calm enough to learn; later nights and Endurance are not', () => {
  // How many come in a minute of night, if each of them is gone at once?
  const come = (mode: number, day: number) => { open(undefined, () => p.NewGame$int$int(mode, 3)); p.SetDay$int(day); p.SetTime$float(0.8); let n = 0; for (let i = 0; i < 60 * 20; i++) { frames(1, 0.05); n += p.KillAll(); } return n; };
  const first = come(SURVIVAL, 1), fifth = come(SURVIVAL, 5), hard = come(ENDURANCE, 1); assert.ok(first >= 10 && first <= 22, `first night: ${first}`); assert.ok(fifth > first * 1.3, `fifth night: ${fifth}`); assert.ok(hard > first * 1.6, `Endurance: ${hard}`);
});
test('zombies break wood to get in, but not steel', () => {
  for (const [wall, gets] of [['Planks', true], ['Steel', false]] as const) {
    arena(); p.SetTime$float(0.9); for (let x = -2; x < 4; x++) for (let z = -2; z < 4; z++) for (let y = 0; y < 3; y++) if (x === -2 || x === 3 || z === -2 || z === 3 || y === 2) p.Put$int$int$int$string(x, TOP + y, z, wall); p.Spawn$string$float$float$float('Zombie', 0.5, TOP, 8.5); seconds(25); assert.equal(p.Health() < 20, gets, wall);
  }
});
test('death in Survival: back at the start with everything still in the bag', () => {
  arena(); p.Give$string$int('Gold', 3); p.HurtPlayer$int(100); frames(2); assert.equal(p.View(), 'Dead'); assert.equal(engine.playing, true); tap(KeyCode.Return); until(() => p.View() === 'Play', 3); assert.equal(p.Health(), 20); assert.equal(p.Count$string('Gold'), 3); assert.ok(Math.hypot(player()[0], player()[2]) < 30 && player()[1] < 90); assert.deepEqual(wrong(), []);
});
test('Endurance: one life, and the best distance is remembered', () => {
  arena(ENDURANCE, 20); p.MoveTo$float$float$float(15.5, TOP, 0.5); seconds(0.5); p.HurtPlayer$int(100); frames(2); assert.equal(p.View(), 'Dead'); engine.tell('OnApplicationQuit'); const saved = JSON.parse([...store.values()][0]) as Record<string, number | string>; about(Number(saved['Best distance']), 15, 1.5); assert.equal(saved['Best days'], 1); tap(KeyCode.Return); seconds(0.3); assert.equal(engine.scene.name, 'Title'); assert.deepEqual(wrong(), []);
});
test('Creative: blocks break at once, never run out, nothing hurts, and one can fly', () => {
  arena(CREATIVE); p.Hold$string$int('Planks', 1); p.Put$int$int$int$string(0, TOP + 1, 3, 'Stone'); p.LookAt$float$float$float(0.5, TOP + 1.5, 3); frames(2); tap(RIGHT); assert.equal(p.Count$string('Planks'), 1); assert.equal(p.Block$int$int$int(0, TOP + 1, 2), 'Planks'); tap(LEFT); frames(2); assert.equal(p.Block$int$int$int(0, TOP + 1, 2), 'Air'); p.HurtPlayer$int(100); frames(1); assert.equal(p.Health(), 20);
  tap(KeyCode.Space); frames(4); tap(KeyCode.Space); key(KeyCode.Space, true); seconds(1); key(KeyCode.Space, false); seconds(0.3); const y = player()[1]; assert.ok(y > TOP + 4, `${y}`); seconds(1); about(player()[1], y, 0.05, 'stays in the air'); p.SetTime$float(0.9); seconds(20); assert.equal(p.Creatures(), 0); assert.deepEqual(wrong(), []);
});
test('explosions tear holes, steel holds, and charges set off each other', () => {
  arena(); p.MoveTo$float$float$float(-10.5, TOP, 0.5); p.Put$int$int$int$string(3, TOP, 0, 'Steel'); p.Put$int$int$int$string(4, TOP, 0, 'Dirt'); p.Explode$float$float$float$float(4.5, TOP + 0.5, 1.5, 3); assert.equal(p.Block$int$int$int(3, TOP, 0), 'Steel'); assert.equal(p.Block$int$int$int(4, TOP, 0), 'Air'); assert.equal(p.Block$int$int$int(4, TOP - 1, 1), 'Air');
  p.Put$int$int$int$string(8, TOP, 6, 'Blast charge'); p.Put$int$int$int$string(10, TOP, 6, 'Blast charge'); p.Explode$float$float$float$float(8.5, TOP + 0.5, 4.5, 2); seconds(4); assert.equal(p.Block$int$int$int(10, TOP - 1, 6), 'Air'); assert.equal(p.Block$int$int$int(8, TOP - 1, 6), 'Air'); assert.deepEqual(wrong(), []);
});
test('the dragon attacks from the air, and leaves blast powder when it dies', () => {
  arena(SURVIVAL, 24); p.SetTime$float(0.8); p.Dragon(); assert.equal(p.Creatures(), 1); until(() => p.Health() < 20, 60); p.SetHealth$int(20); for (let i = 0; i < 200 && p.Creatures(); i++) { p.SetHealth$int(20); p.HurtCreature$int(10); frames(3); } assert.equal(p.Creatures(), 0); until(() => p.Pickups() > 0, 15); assert.deepEqual(wrong(), []);
});
test('a grenade is thrown and goes off', () => { arena(SURVIVAL, 20); p.Hold$string$int('Grenade', 3); p.Look$float$float(0, 10); tap(LEFT); assert.equal(p.Count$string('Grenade'), 2); seconds(4); let gone = 0; for (let x = -4; x < 6; x++) for (let z = 5; z < 15; z++) if (p.Block$int$int$int(x, TOP - 1, z) === 'Air') gone++; assert.ok(gone > 4, `${gone}`); assert.deepEqual(wrong(), []); });
test('bandages heal, and health comes back by itself', () => { arena(); p.SetHealth$int(6); p.Hold$string$int('Bandage', 2); tap(RIGHT); until(() => p.Health() >= 12, 3); assert.equal(p.Count$string('Bandage'), 1); p.HurtPlayer$int(5); const h = p.Health(); seconds(4); assert.equal(p.Health(), h); seconds(12); assert.ok(p.Health() > h + 2, `${p.Health()}`); });

// --- saving --------------------------------------------------------------------------------------------------------------

test('a saved world goes on where it was left', () => {
  arena(); p.Give$string$int('Torch', 7); p.Hold$string$int('Iron axe', 1); p.Put$int$int$int$string(2, TOP, 5, 'Gold ore'); p.MoveTo$float$float$float(5.5, TOP, 6.5); p.Look$float$float(90, 10); p.SetTime$float(0.6); p.HurtPlayer$int(4); seconds(1); engine.tell('OnApplicationPause', true); const had = p.Bag(), health = p.Health();
  open(undefined, () => p.Continue$int(SURVIVAL)); assert.equal(p.Block$int$int$int(2, TOP, 5), 'Gold ore'); const [x, y, z] = player(); about(x, 5.5, 0.1); about(y, TOP, 0.1); about(z, 6.5, 0.1); assert.equal(p.Bag(), had); about(p.Health(), health, 1); about(p.TimeOfDay(), 0.6, 0.02); assert.deepEqual(wrong(), []);
});
test('worlds of different modes don’t mix, and a damaged one gives a new world instead of an error', () => {
  arena(CREATIVE); p.Put$int$int$int$string(2, TOP, 5, 'Gold ore'); engine.tell('OnApplicationQuit'); arena(SURVIVAL); assert.equal(p.Block$int$int$int(2, TOP, 5), 'Air'); engine.tell('OnApplicationQuit'); const [k, v] = [...store][0], all = JSON.parse(v) as Record<string, string | number>; for (const n of Object.keys(all)) if (n.startsWith('Survival')) all[n] = '%%%'; store.set(k, JSON.stringify(all));
  open(undefined, () => p.Continue$int(SURVIVAL)); frames(5); assert.equal(p.View(), 'Play'); assert.deepEqual(logs.filter(l => l.level === 'error'), []); open(undefined, () => p.Continue$int(CREATIVE)); assert.equal(p.Block$int$int$int(2, TOP, 5), 'Gold ore');
});

// --- the screens ------------------------------------------------------------------------------------------------------------

const said = () => (engine.part(UiSystem).surface as Paper).said, press = (text: string) => { const t = (engine.part(UiSystem).surface as Paper).texts.find(t => t.text === text); assert.ok(t, `no "${text}" in: ${said()}`); input.point(t.x + 3, 720 - t.y + 2, 0, 0); frames(1); tap(LEFT); frames(1); };
test('from the title to a game and back', () => {
  open('Scenes/Title.scene'); seconds(1); assert.match(said(), /Survival/); press('Survival'); press('New world'); until(() => engine.scene.name === 'World' && p.View() === 'Play', 20); seconds(1); assert.ok(p.Goal(), 'something to do'); tap(KeyCode.Escape); assert.equal(p.View(), 'Pause'); assert.match(said(), /Go on/); const y = p.TimeOfDay(); seconds(1); assert.equal(p.TimeOfDay(), y, 'time stands still'); press('Go on'); assert.equal(p.View(), 'Play'); tap(KeyCode.E); assert.equal(p.View(), 'Bag'); assert.match(said(), /Planks/); tap(KeyCode.E); assert.equal(p.View(), 'Play'); tap(KeyCode.Escape); press('Save and quit'); until(() => engine.scene.name === 'Title', 3); seconds(0.5); press('Survival'); assert.match(said(), /Go on/); assert.deepEqual(wrong(), []);
});
test('goals lead through the first day', () => { arena(); const first = p.Goal(); p.Give$string$int('Log', 3); seconds(1.5); assert.notEqual(p.Goal(), first); });
