// Slopcraft Z, played without a screen: dying, explosions, the dragon, and playing without any danger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyCode } from '../src/engine';
import { SURVIVAL, ENDURANCE, CREATIVE, LEFT, RIGHT, TOP, engine, p, store, wrong, frames, seconds, until, key, tap, player, about, arena } from './slopcraft/play';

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
