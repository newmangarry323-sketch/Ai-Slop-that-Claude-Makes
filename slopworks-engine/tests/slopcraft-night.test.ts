// Slopcraft Z, played without a screen: day, night and creatures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyCode } from '../src/engine';
import { SURVIVAL, ENDURANCE, LEFT, TOP, p, wrong, open, frames, seconds, until, key, tap, player, about, arena } from './slopcraft/play';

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
