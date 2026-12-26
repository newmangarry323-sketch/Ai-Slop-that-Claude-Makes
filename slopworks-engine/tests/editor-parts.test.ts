// The parts of the editor that need no page: undo, numbers that people type, colours in code, handles, and the camera of the Scene window.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edit, type Edit, find, kindsIn, paint, wordAt, likeness } from '../src/editor/code-text';
import { Drag, type Gizmo, type Lens, metresPerPixel, partAt, rayAt, shapesOf, toScreen } from '../src/editor/handles';
import { History, type Step } from '../src/editor/history';
import { calc, labelOf, tidy } from '../src/editor/words';
import { EditorCamera } from '../src/editor/view';
import { Bounds, Quaternion, Vector3 } from '../src/math/index';
import { makeView } from '../src/engine';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const near = (a: Vector3, b: Vector3, eps = 1e-3) => assert.ok(Vector3.Distance(a, b) < eps, `${a.ToString()} is not ${b.ToString()}`), about = (a: number, b: number, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

// --- undo -----------------------------------------------------------------------------------

const rec = (text: string, id = 'a') => ({ id, path: id + '.mat', text }), step = (name: string, a: number, b: number, key?: string): Step => ({ name, key, doc: ['main', 'main'], files: [{ id: 'a', before: rec(String(a)), after: rec(String(b)) }], picked: [[String(a)], [String(b)]] });
test('undo and redo go through the steps', () => {
  const h = new History(); assert.equal(h.undo(), null); h.push(step('Move', 1, 2)); h.push(step('Turn', 2, 3)); assert.deepEqual([h.next?.name, h.again?.name], ['Turn', undefined]);
  assert.equal(h.undo()!.name, 'Turn'); assert.equal(h.undo()!.name, 'Move'); assert.equal(h.undo(), null); assert.equal(h.redo()!.name, 'Move'); h.push(step('Size', 2, 5)); assert.equal(h.redo(), null, 'something new was done instead'); assert.deepEqual(h.done.map(s => s.name), ['Move', 'Size']);
});
test('typing into one field is one step', () => {
  const h = new History(); h.push(step('Mass', 1, 2, 'mass')); h.push(step('Mass', 2, 25, 'mass')); assert.equal(h.done.length, 1); assert.deepEqual([h.done[0].files[0].before!.text, h.done[0].files[0].after!.text, h.done[0].picked], ['1', '25', [['1'], ['25']]]);
  h.seal(); h.push(step('Mass', 25, 3, 'mass')); assert.equal(h.done.length, 2); h.push(step('Drag', 3, 4, 'drag')); assert.equal(h.done.length, 3); h.undo(); h.push(step('Drag', 3, 9, 'drag')); assert.equal(h.done.length, 3); h.push(step('Other', 9, 1)); h.push(step('Other', 1, 2)); assert.equal(h.done.length, 5);
});
test('one step can change several files', () => {
  const h = new History(), s = step('Colour', 1, 2, 'c'); h.push(s); h.push({ ...step('Colour', 2, 3, 'c'), files: [{ id: 'a', before: rec('2'), after: rec('3') }, { id: 'b', before: null, after: rec('x', 'b') }] }); assert.deepEqual(h.done[0].files.map(f => [f.id, f.before?.text, f.after?.text]), [['a', '1', '3'], ['b', undefined, 'x']]);
});
test('very old steps are forgotten', () => { const h = new History(50); for (let i = 0; i < 80; i++) h.push(step('S' + i, i, i + 1)); assert.equal(h.done.length, 50); assert.equal(h.done[0].name, 'S30'); });

// --- names and numbers -------------------------------------------------------------------------

test('names from code become words', () => { for (const [a, b] of [['speed', 'Speed'], ['moveSpeed', 'Move speed'], ['_health', 'Health'], ['m_MaxHP', 'Max HP'], ['maxHPBonus', 'Max HP bonus'], ['point2', 'Point 2'], ['Texture2D', 'Texture 2D'], ['isTrigger', 'Is trigger'], ['sharedMesh', 'Mesh'], ['sharedMaterials', 'Materials'], ['URL', 'URL'], ['x', 'X']]) assert.equal(labelOf(a), b); });
test('number fields can calculate', () => {
  for (const [t, n] of [['2', 2], ['1.5', 1.5], ['1,5', 1.5], ['-3', -3], ['2*(3+1)', 8], ['10/4', 2.5], ['2^3', 8], ['-2^2', -4], ['7%4', 3], [' 1 + 2 * 3 ', 7], ['.5', 0.5], ['1e3', 1000], ['+=2', 12], ['-=2', 8], ['*=3', 30], ['/=4', 2.5], ['-(2+3)', -5], ['sqrt(16)', 4], ['pi', Math.PI]] as const) assert.equal(calc(t, 10), n, t);
  for (const t of ['', 'abc', '2+', '(2', '1/0', '2 3', '1..2']) assert.equal(calc(t, 10), null, t);
});
test('numbers are shown without the dust of their calculation', () => { for (const [n, t] of [[0.1 + 0.2, '0.3'], [Math.fround(0.1), '0.1'], [1e-9, '0'], [-0, '0'], [123456.789, '123456.8'], [1 / 3, '0.3333333'], [16777217, '16777217'], [1e9, '1000000000'], [-2.5, '-2.5'], [Infinity, 'Infinity']] as const) assert.equal(tidy(n), t); });

// --- C# in colour ----------------------------------------------------------------------------------

const kinds = (t: string) => kindsIn(t).map(k => `${k.kind}:${t.slice(k.from, k.to)}`).join(' ');
test('what is what in C#', () => {
  assert.equal(kinds('public int count = 12; // how many'), 'word:public word:int number:12 note:// how many'); assert.equal(kinds('Rigidbody body; body.AddForce(Vector3.up * 0.5f);'), 'type:Rigidbody call:AddForce type:Vector3 number:0.5f'); assert.equal(kinds('"a \\" b" + \'x\' + @"c:\\" + $"n {x + 1} {{y}}"'), 'text:"a \\" b" text:\'x\' text:@"c:\\" text:$"n { number:1 text:} {{y}}"');
  assert.equal(kinds('/* two\nlines */\n#if X\n#region Walking'), 'note:/* two\nlines */ rule:#if X rule:#region Walking'); assert.equal(kinds('[Range(0, 1)] class A : B { }'), 'type:Range number:0 number:1 word:class type:A type:B'); assert.equal(kinds('$"{(a ? "x" : $"{b}")}"'), 'text:$"{ text:"x" text:$"{ text:}" text:}"');
});
test('half-written code is coloured as well', () => { for (const t of ['"open', "'", '/* open', '$"a {b', '@"open', '$"{"', '"', '$', '@', '#', '0x', '1.', 'a.b.', '$"{{']) { const k = kindsIn(t); assert.ok(k.every((x, i) => x.from < x.to && (!i || x.from >= k[i - 1].to)), t); } });
test('painted code still says the same', () => { const t = 'if (a < b && c > d) { s = "<b>&amp;</b>"; } // <i>\n\n  x'; assert.equal(paint(t).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'), t); assert.match(paint('// a\n/* b\nc */'), /^<i class="note">\/\/ a<\/i>\n<i class="note">\/\* b<\/i>\n<i class="note">c \*\/<\/i>$/); });

const apply = (text: string, e: Edit | null) => { assert.ok(e); return `${text.slice(0, e!.from)}${e!.text}${text.slice(e!.to)}`; }, at = (t: string) => [t.replace(/\|/g, ''), t.indexOf('|'), t.lastIndexOf('|') - (t.split('|').length > 2 ? 1 : 0)] as const;
/** `|` is the text cursor, twice for a selection. */
const does = (key: string, before: string, after: string, shift = false) => { const [t, a, b] = at(before), e = edit(key, t, a, b, shift), [want, c, d] = at(after); assert.equal(apply(t, e), want); assert.deepEqual([e!.select[0], e!.select[1]], [c, d], `${key} in ${JSON.stringify(before)}`); };
test('a new line starts where the last one did, and further in after a brace', () => { does('Enter', '    a;|', '    a;\n    |'); does('Enter', 'void A()\n{|', 'void A()\n{\n    |'); does('Enter', '  {|}', '  {\n      |\n  }'); does('Enter', 'if (x)|', 'if (x)\n|'); does('Enter', '\t{|', '\t{\n\t    |'); does('Enter', '  a|b', '  a\n  |b'); });
test('Tab moves lines in and out', () => { does('Tab', 'a|', 'a   |'); does('Tab', '|a', '    |a'); does('Tab', '|a\nb|\nc', '|    a\n    b|\nc'); does('Tab', '|    a\n  b|', '|a\nb|', true); does('Tab', '    a|', 'a|', true); });
test('brackets and quotes come in pairs', () => { does('(', 'f|', 'f(|)'); does('(', 'f|x', 'f(|x'); does('"', '|', '"|"'); does('"', 'a|', 'a"|'); does('{', '|', '{|}'); does('[', '|a|', '[|a|]'); does(')', 'f(|)', 'f()|'); does('"', '"a|"', '"a"|'); does('Backspace', 'f(|)', 'f|'); does('Backspace', '        |', '    |'); assert.equal(edit('Backspace', 'ab', 2, 2, false), null); assert.equal(edit('x', 'ab', 1, 1, false), null); });
test('a brace moves back to where its block began', () => does('}', '  {\n    |', '  {\n  }|'));
test('lines become notes and back', () => { does('/', '  a|\n', '  // a|\n'); does('/', '  // a|', '  a|'); does('/', '|  a\n\n    b|', '|  // a\n\n  //   b|'); does('/', '|// a\n//b|', '|a\nb|'); });
test('finding text and words', () => { assert.deepEqual(find('Ab ab aB', 'ab', false), [0, 3, 6]); assert.deepEqual(find('Ab ab aB', 'ab', true), [3]); assert.deepEqual(find('aaa', 'aa', false), [0]); assert.deepEqual(find('a', '', false), []); assert.deepEqual(wordAt('foo.Bar(1)', 5), { from: 4, to: 7, word: 'Bar' }); assert.deepEqual(wordAt('a  b', 2), { from: 2, to: 2, word: '' }); });

// --- handles ------------------------------------------------------------------------------------------

const lens = (eye = v(0, 0, -10), turn = Quaternion.identity, more = {}): Lens => ({ view: makeView(eye, turn, 800 / 600, more), width: 800, height: 600 });
const gizmo = (tool: Gizmo['tool'], at = v(0, 0, 0), turn = Quaternion.identity): Gizmo => ({ tool, at, turn });
const looking = (from: Vector3, to = v(0, 0, 0), more = {}) => lens(from, Quaternion.LookRotation(Vector3.op_Subtraction(to, from)), more), views = [lens(), looking(v(5, 6, -7)), looking(v(-3, 2, 8)), looking(v(4, 9, 3), v(0, 0, 0), { flat: true, size: 6 })];
const tip = (g: Gizmo, l: Lens, part: string) => shapesOf(g, l).find(s => s.part === part)!.grip;
test('from the world to the page and back', () => {
  const l = lens(), p = toScreen(l, v(0, 0, 0)); assert.deepEqual([p.x, p.y, p.depth], [400, 300, 10]); assert.ok(toScreen(l, v(1, 0, 0)).x > 400); assert.ok(toScreen(l, v(0, 1, 0)).y < 300); assert.ok(toScreen(l, v(0, 0, -20)).depth < 0); near(rayAt(l, 400, 300).direction, v(0, 0, 1));
  for (const l of views) for (const q of [v(1, 2, 3), v(-2, 0, 1)]) { const s = toScreen(l, q), r = rayAt(l, s.x, s.y); near(r.GetPoint(Vector3.Dot(Vector3.op_Subtraction(q, r.origin), r.direction)), q); }
});
test('handles have the same size on the page, however far away they are', () => { for (const z of [-4, -40, -400]) { const l = lens(v(0, 0, z)), a = toScreen(l, v(0, 0, 0)), b = tip(gizmo('move'), l, 'x'); about(Math.hypot(b[0] - a.x, b[1] - a.y), 84, 12); } });
test('the mouse finds each handle', () => {
  for (const l of views.slice(1)) for (const [tool, parts] of [['move', ['x', 'y', 'z', 'xy', 'yz', 'zx', 'all']], ['turn', ['x', 'y', 'z', 'eye']], ['size', ['x', 'y', 'z', 'all']]] as const) { const g = gizmo(tool, v(0.5, 0.2, 0), Quaternion.Euler(v(0, 20, 0))); for (const p of parts) { const [x, y] = tip(g, l, p); assert.equal(partAt(shapesOf(g, l), x, y), p, `${tool} ${p}`); } assert.equal(partAt(shapesOf(g, l), 5, 5), null); }
  assert.equal(shapesOf(gizmo('move'), lens()).some(s => s.part === 'z'), false, 'an arrow that points at the eye can’t be pulled'); assert.deepEqual(shapesOf(gizmo('move', v(0, 0, -20)), lens()), [], 'nothing behind the camera'); assert.deepEqual(shapesOf(gizmo('view'), lens()), []);
});
test('an arrow moves things along itself, under the mouse', () => {
  for (const l of views.slice(1)) for (const part of ['x', 'y', 'z'] as const) {
    const g = gizmo('move', v(1, 0, 2), Quaternion.Euler(v(10, 30, 5))), [x, y] = tip(g, l, part), d = new Drag(g, part, l, x, y), o = toScreen(l, g.at), k = 1.7, c = d.move(o.x + (x - o.x) * k, o.y + (y - o.y) * k), way = Quaternion.op_Multiply(g.turn, v(+(part === 'x'), +(part === 'y'), +(part === 'z'))) as Vector3; near(Vector3.Cross(c.shift, way), v(0, 0, 0)); assert.ok(Vector3.Dot(c.shift, way) > 0);
    const s = toScreen(l, Vector3.op_Addition(g.at, c.shift)); assert.ok(Math.hypot(s.x - o.x, s.y - o.y) > 20); near(d.move(x, y).shift, v(0, 0, 0));
  }
  const l = lens(), [x, y] = tip(gizmo('move'), l, 'x'), c = new Drag(gizmo('move'), 'x', l, x, y).move(x + 100, y + 55); about(c.shift.x, 100 * metresPerPixel(l, v(0, 0, 0))); near(v(0, c.shift.y, c.shift.z), v(0, 0, 0));
});
test('a square moves things in its plane, and the middle moves them in front of the camera', () => {
  for (const l of views.slice(1)) for (const part of ['xy', 'yz', 'zx', 'all'] as const) { const g = gizmo('move', v(0.3, 0.1, 0)), [x, y] = tip(g, l, part), d = new Drag(g, part, l, x, y), c = d.move(x + 30, y - 20).shift, s = toScreen(l, Vector3.op_Addition(g.at, c)), o = toScreen(l, g.at); if (part === 'all') { about(s.x - o.x, 30, 0.5); about(s.y - o.y, -20, 0.5); } else about(c[({ xy: 'z', yz: 'x', zx: 'y' } as const)[part]], 0); }
});
test('things can snap to whole steps', () => {
  const l = looking(v(5, 6, -7)), g = gizmo('move', v(0.3, 0, 0)), [x, y] = tip(g, l, 'x'), o = toScreen(l, g.at), c = new Drag(g, 'x', l, x, y).move(x + (x - o.x), y + (y - o.y), 0.5).shift; about((g.at.x + c.x) * 2, Math.round((g.at.x + c.x) * 2)); assert.ok(c.x > 0.4);
  const t = gizmo('turn'), [a, b] = tip(t, l, 'y'), e = new Drag(t, 'y', l, a, b).move(a + 60, b + 10, 15).angle; about(e / 15, Math.round(e / 15)); assert.notEqual(e, 0);
});
test('rings turn things around their axis', () => {
  for (const l of views.slice(1)) for (const part of ['x', 'y', 'z', 'eye'] as const) {
    const g = gizmo('turn', v(0, 0, 0), Quaternion.Euler(v(0, 40, 0))), [x, y] = tip(g, l, part), d = new Drag(g, part, l, x, y), zero = d.move(x, y); about(zero.angle, 0);
    const way = part === 'eye' ? (Quaternion.op_Multiply(l.view.turn, v(0, 0, 1)) as Vector3) : (Quaternion.op_Multiply(g.turn, v(+(part === 'x'), +(part === 'y'), +(part === 'z'))) as Vector3), c = d.move(x + 25, y + 15), c2 = d.move(x - 15, y + 25); near(Quaternion.op_Multiply(c.spin, way) as Vector3, way); assert.ok(Math.hypot(c.angle, c2.angle) > 13, `${part} ${c.angle} ${c2.angle}`);
  }
  // Pulling the front of the ring around y to the right turns the front to the right.
  const l = looking(v(0, 3, -10)), g = gizmo('turn'), [x, y] = tip(g, l, 'y'), c = new Drag(g, 'y', l, x, y).move(x + 40, y), front = Quaternion.op_Multiply(c.spin, v(0, 0, -1)) as Vector3; assert.ok(front.x > 0.2, front.ToString());
});
test('boxes stretch things', () => {
  for (const l of views.slice(1)) { const g = gizmo('size', v(0, 0, 0)), [x, y] = tip(g, l, 'x'), o = toScreen(l, g.at), c = new Drag(g, 'x', l, x, y).move(o.x + (x - o.x) * 2, o.y + (y - o.y) * 2).stretch; about(c.x, 2, 0.12); assert.deepEqual([c.y, c.z], [1, 1]); }
  const l = views[1], g = gizmo('size'), [x, y] = tip(g, l, 'all'), d = new Drag(g, 'all', l, x, y), big = d.move(x + 50, y - 50).stretch, small = d.move(x - 40, y + 40).stretch; assert.ok(big.x > 1.5 && big.x === big.y && big.y === big.z); assert.ok(small.x < 0.7 && small.x > 0);
});

// --- the camera of the Scene window ----------------------------------------------------------------------

const cam = () => { const c = new EditorCamera(); c.at = v(1, 2, 3); c.yaw = 30; c.pitch = 25; c.distance = 8; return c; };
test('looking around, turning around something, and moving sideways', () => {
  let c = cam(); const eye = c.eye; near(Vector3.op_Addition(eye, Vector3.op_Multiply(c.forward, 8)), c.at); c.look(40, 10); near(c.eye, eye); assert.ok(c.yaw > 30 && c.pitch > 25); c = cam(); c.orbit(40, 10); near(c.at, v(1, 2, 3)); about(Vector3.Distance(c.eye, c.at), 8); assert.ok(Vector3.Distance(c.eye, eye) > 0.5); c.orbit(0, 9999); assert.ok(c.pitch <= 90);
  c = cam(); const l: Lens = { view: c.view(4 / 3), width: 800, height: 600 }, was = toScreen(l, c.at), point = c.at; c.pan(30, -12, 600); const now = toScreen({ ...l, view: c.view(4 / 3) }, point); about(now.x - was.x, 30, 0.01); about(now.y - was.y, -12, 0.01);
});
test('zooming, flying, and jumping to something', () => {
  const c = cam(); c.zoom(1); assert.ok(c.distance < 8); near(c.at, v(1, 2, 3)); c.zoom(-1); about(c.distance, 8); const eye = c.eye; c.fly(v(0, 0, 1), 0.5); near(Vector3.Cross(Vector3.op_Subtraction(c.eye, eye), c.forward), v(0, 0, 0)); assert.ok(Vector3.Distance(c.eye, eye) > 0.5); about(Vector3.Distance(c.eye, c.at), 8);
  const b = new Bounds(v(50, 0, 0), v(4, 4, 4)); c.frame(b); near(c.goal.at, v(50, 0, 0)); for (let i = 0; i < 60; i++) c.step(0.016); near(c.at, v(50, 0, 0), 0.01); const l: Lens = { view: c.view(4 / 3), width: 800, height: 600 }; for (const x of [48, 52]) for (const y of [-2, 2]) for (const z of [-2, 2]) { const p = toScreen(l, v(x, y, z)); assert.ok(p.x > 0 && p.x < 800 && p.y > 0 && p.y < 600); }
  c.frame(new Bounds(v(0, 0, 0), v(0, 0, 0))); assert.ok(c.goal.distance >= 1); const d = new EditorCamera(); d.restore(JSON.parse(JSON.stringify(c.save()))); while (c.step(0.016)); near(d.eye, c.eye); d.restore({ at: ['x'], yaw: NaN }); assert.ok(Number.isFinite(d.eye.x));
});
test('looking along an axis', () => { const c = cam(); c.lookFrom('y'); for (let i = 0; i < 60; i++) c.step(0.016); near(c.forward, v(0, -1, 0), 0.01); near(c.at, v(1, 2, 3)); c.lookFrom('x'); for (let i = 0; i < 60; i++) c.step(0.016); near(c.forward, v(-1, 0, 0), 0.01); });
test('suggestions: what is spelled the same comes first', () => {
  const order = (part: string, ...all: string[]) => all.map(n => [n, likeness(n, part)] as const).filter(([, k]) => k).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  assert.deepEqual(order('Tra', 'transform', 'GetTransform', 'Translate', 'other'), ['Translate', 'transform', 'GetTransform']); assert.deepEqual(order('tra', 'Translate', 'transform'), ['transform', 'Translate']); assert.deepEqual(order('time', 'Time', 'time', 'timeScale'), ['time', 'Time', 'timeScale']);
  assert.deepEqual(order('gc', 'magic', 'GetComponent', 'gcount'), ['gcount', 'GetComponent'], 'capital letters stand for their words'); assert.deepEqual(order('', 'a', 'B').length, 2, 'without anything typed, everything fits');
});
