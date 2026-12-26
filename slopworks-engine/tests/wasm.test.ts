import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { core, f64, ready, why } from '../src/wasm';

test('the compiled Rust part belongs to the Rust code that is there', () => { const r = spawnSync(process.execPath, ['tools/build.mjs', 'check-core'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); });
test('memory can grow while it is used', async () => {
  await ready; const a = core.take(80); f64()[a / 8 + 9] = 42; const old = f64(), big = core.take(64 << 20); f64()[(big + (64 << 20)) / 8 - 1] = 7; assert.notEqual(f64(), old); assert.equal(f64()[a / 8 + 9], 42); core.give(a, 80); core.give(big, 64 << 20);
});
test('a mistake in the Rust part says what it was', () => { const w = core.world_new(); assert.throws(() => core.body_wake(w, 5)); assert.match(why(), /index out of bounds/); });
