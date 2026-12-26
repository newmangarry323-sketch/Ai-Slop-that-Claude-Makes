// The pictures, the models and the font of Slopcraft Z are made by tools/. Are those in the folder the ones that the tools make now?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { art } from '../tools/index';
import { fromPng, Picture, toPng } from '../tools/png';

const folder = join(process.cwd(), 'games/slopcraft'), all = Object.entries(art('games/slopcraft')), hint = 'Run: node tools/build.mjs textures';
test('a picture is the same after writing and reading it', () => { const p = new Picture(5, 3).paint((x, y) => [x * 50, y * 100, x * y, x === y ? 0 : 255]), q = fromPng(toPng(p)); assert.deepEqual([q.width, q.height, [...q.data]], [5, 3, [...p.data]]); });
test('everything that is drawn is in the folder, and looks as it would when drawn now', () => {
  assert.ok(all.length > 100); for (const [path, x] of all) {
    assert.ok(existsSync(join(folder, path)), `${path} is missing. ${hint}`); const file = readFileSync(join(folder, path)); if (x instanceof Picture) { const q = fromPng(file); assert.ok(q.width === x.width && q.height === x.height && Buffer.from(q.data).equals(Buffer.from(x.data)), `${path} looks different. ${hint}`); } else assert.ok(file.equals(Buffer.from(x)), `${path} is different. ${hint}`);
  }
});
