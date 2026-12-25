import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatNumber, parseReal, parseWhole, type NumKind } from '../src/csharp/format';

test('numbers print exactly as in .NET (900 cases recorded from .NET 8)', () => {
  const rows = readFileSync('tests/csharp/formats.txt', 'utf8').trimEnd().split('\n').map(l => l.split('|'));
  const wrong = rows.filter(([kind, value, format, want]) => formatNumber(kind === 'float' ? Math.fround(Number(value)) : Number(value), format, kind as NumKind) !== want);
  assert.deepEqual(wrong, []); assert.equal(rows.length, 900);
});

test('reading numbers', () => {
  assert.deepEqual([' 1.5 ', '-2e3', '1,234.5', '.5', 'NaN', '-Infinity'].map(parseReal), [1.5, -2000, 1234.5, 0.5, NaN, -Infinity]);
  assert.deepEqual(['', 'abc', '1.2.3', '1 2', '--1'].map(parseReal), [null, null, null, null, null]);
  assert.deepEqual([' 42', '-7', '+3', '4.0', '', '99999999999'].map(parseWhole), [42n, -7n, 3n, null, null, 99999999999n]);
});
