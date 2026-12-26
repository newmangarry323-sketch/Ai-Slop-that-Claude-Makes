// Slopcraft Z, played without a screen: saving, and the screens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyCode, QualitySettings, VoxelWorld } from '../src/engine';
import { SURVIVAL, CREATIVE, TOP, engine, logs, p, store, wrong, open, frames, seconds, until, tap, player, about, arena, said, press } from './slopcraft/play';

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

test('from the title to a game and back', () => {
  open('Scenes/Title.scene'); seconds(1); assert.match(said(), /Survival/); press('Survival'); press('New world'); until(() => engine.scene.name === 'World' && p.View() === 'Play', 20); seconds(1); assert.ok(p.Goal(), 'something to do'); tap(KeyCode.Escape); assert.equal(p.View(), 'Pause'); assert.match(said(), /Go on/); const y = p.TimeOfDay(); seconds(1); assert.equal(p.TimeOfDay(), y, 'time stands still'); press('Go on'); assert.equal(p.View(), 'Play'); tap(KeyCode.E); assert.equal(p.View(), 'Bag'); assert.match(said(), /Planks/); tap(KeyCode.E); assert.equal(p.View(), 'Play'); tap(KeyCode.Escape); press('Save and quit'); until(() => engine.scene.name === 'Title', 3); seconds(0.5); press('Survival'); assert.match(said(), /Go on/); assert.deepEqual(wrong(), []);
});
test('a slow computer gets a simpler picture by itself, a fast one keeps it, and what the player chose stays', () => {
  const now = () => [QualitySettings.GetQualityLevel(), engine.scene.all(VoxelWorld)[0].viewDistance], title = (perSecond: number, s: number) => { QualitySettings.SetQualityLevel(2); open('Scenes/Title.scene'); const first = now(); frames(s * perSecond, 1 / perSecond); return first; };
  const first = title(60, 12); assert.deepEqual(now(), first); title(12, 3); assert.equal(now()[0], 1, 'one step after the other'); title(12, 20); assert.equal(now()[0], 0); assert.ok(now()[1] < first[1], 'and one doesn’t see as far'); assert.ok(now()[1] >= 4, String(now()[1]));
  press('Survival'); press('New world'); until(() => engine.scene.name === 'World' && p.View() === 'Play', 20); assert.equal(now()[0], 0, 'also in the game'); assert.ok(now()[1] < 8); tap(KeyCode.Escape); press('Options'); seconds(0.5); press('Low'); assert.equal(now()[0], 1); title(12, 20); assert.equal(now()[0], 1, 'the player chose that'); assert.deepEqual(wrong(), []); QualitySettings.SetQualityLevel(2);
});
test('goals lead through the first day', () => { arena(); const first = p.Goal(); p.Give$string$int('Log', 3); seconds(1.5); assert.notEqual(p.Goal(), first); });
