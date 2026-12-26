// The scripting reference: made from what the compiler knows, so that it can't say anything else than what works.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES } from '../src/csharp/declare';
import { compiler } from '../src/csharp/host';
import { find, MESSAGE_WORDS, pages } from '../src/editor/reference-pages';

const all = pages(compiler().api), page = (name: string) => all.find(p => p.name === name)!;
test('a class with what it has and what that means', () => {
  const p = page('Rigidbody'), text = p.groups.flatMap(g => g.items.map(i => i.code)); assert.equal(p.kind, 'class'); assert.match(p.is, /Component/); assert.ok(text.includes('float mass { get; set; }')); assert.ok(text.some(t => t.startsWith('void AddForce(Vector3 force, ForceMode mode = '))); assert.equal(p.groups.flatMap(g => g.items).find(i => i.name === 'mass')!.doc, 'In kilograms.');
  const v = page('Vector3'); assert.ok(v.groups.some(g => g.title === 'Used as Vector3.…' && g.items.some(i => i.name === 'Distance'))); assert.ok(v.groups.some(g => g.title === 'Made with' && g.items.length)); assert.deepEqual(page('ForceMode').groups[0].items.map(i => i.name), ['Force', 'Impulse', 'VelocityChange', 'Acceleration']);
});
test('values that are used if nothing is given can be read', () => { const code = page('Physics').groups.flatMap(g => g.items).find(i => i.name === 'Raycast')!.code; assert.match(code, /= -?[\w.]+/); assert.ok(!all.some(p => p.groups.some(g => g.items.some(i => i.code.includes('…')))), 'some value isn’t written out'); });
test('every function that the engine calls is explained', () => { for (const m of MESSAGES) assert.ok(MESSAGE_WORDS[m]?.[1], `${m} isn’t explained`); const p = all[0]; assert.equal(p.name, 'What the engine calls'); assert.equal(p.groups.flatMap(g => g.items).length, Object.keys(MESSAGE_WORDS).length); });
test('nothing that is only for the engine itself', () => { for (const p of all) { assert.ok(!p.name.startsWith('_'), p.name); for (const g of p.groups) for (const i of g.items) assert.ok(!/\b_[a-z]|\$/.test(i.code), `${p.name}: ${i.code}`); } });
test('a word of a script leads to its page', () => {
  const to = (w: string) => { const f = find(all, w)[0]; return f && `${f.page.name}${f.item ? '.' + f.item.name : ''}`; }; assert.equal(to('Rigidbody'), 'Rigidbody'); assert.equal(to('AddForce'), 'Rigidbody.AddForce'); assert.equal(to('Update'), 'What the engine calls.Update'); assert.equal(to('GetKeyDown'), 'Input.GetKeyDown'); assert.equal(to('Nonsense'), undefined); assert.ok(find(all, 'veloc').length > 1);
});
