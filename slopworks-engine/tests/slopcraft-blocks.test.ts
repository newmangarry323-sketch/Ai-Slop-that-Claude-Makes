// Slopcraft Z, played without a screen: blocks and things.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEFT, RIGHT, TOP, p, wrong, frames, seconds, until, key, tap, about, arena } from './slopcraft/play';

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
