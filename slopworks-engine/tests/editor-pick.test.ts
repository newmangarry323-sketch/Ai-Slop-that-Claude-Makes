// What the mouse points at in the Scene window, and the lines that show what can't be seen.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Bounds, Ray, Vector3 } from '../src/math/index';
import { BoxCollider, Camera, CapsuleCollider, Engine, GameObject, type Graphic, Image, Light, makePrefab, makeView, Project, SphereCollider, Text } from '../src/engine';
import { boundsOf, chosen, elementAt, hitBy, iconOf, within } from '../src/editor/pick';
import { outlinesOf } from '../src/editor/outlines';
import type { Lens } from '../src/editor/handles';
import { setScreenSize } from '../src/render/index';
import { Quaternion, Vector2 } from '../src/math/index';

let e: Engine; const down = new Vector3(0, -1, 0), v = (x: number, y: number, z: number) => new Vector3(x, y, z);
beforeEach(() => { e = new Engine(new Project(), { editing: true }); e.open(null, 'Main'); });
const cube = (name: string, at = v(0, 0, 0), kind = 3) => { const g = GameObject.CreatePrimitive(kind); g.name = name; g.transform.position = at; return g; };
const round = (p: Vector3) => [p.x, p.y, p.z].map(n => Math.round(n * 100) / 100 || 0);

test('a click finds the nearest thing, at the right place', () => {
  const a = cube('Low'), b = cube('High', v(0, 3, 0)); b.transform.localScale = v(4, 1, 1); let h = hitBy(e.scene, new Ray(v(0.2, 10, 0), down))!; assert.equal(h.object, b); assert.equal(h.distance, 6.5); assert.deepEqual(round(h.point), [0.2, 3.5, 0]); assert.deepEqual(round(h.normal), [0, 1, 0]);
  h = hitBy(e.scene, new Ray(v(0.2, 10, 0), down), new Set([b]))!; assert.equal(h.object, a); b.SetActive(false); assert.equal(hitBy(e.scene, new Ray(v(0.2, 10, 0), down))!.object, a); assert.equal(hitBy(e.scene, new Ray(v(9, 10, 0), down)), null);
});
test('a click goes past the corner of a ball', () => { cube('Ball', v(0, 0, 0), 0); assert.equal(hitBy(e.scene, new Ray(v(0.45, 10, 0.45), down)), null); assert.ok(hitBy(e.scene, new Ray(v(0.1, 10, 0.1), down))); });
test('of a placed prefab, the first click takes all of it and the second one the part', () => {
  const g = new GameObject('Tower'), part = cube('Part'), lamp = new GameObject('Lamp'); part._t._place(g._t); lamp._t._place(part._t); makePrefab(g, 'Tower.prefab'); const other = cube('Other');
  assert.equal(chosen(part, []), g); assert.equal(chosen(part, [g]), part); assert.equal(chosen(part, [part]), part); assert.equal(chosen(lamp, [part]), lamp); assert.equal(chosen(part, [other]), g); assert.equal(chosen(other, []), other);
});

const lens = (): Lens => ({ view: makeView(v(0, 0, -10), Quaternion.identity, 2), width: 800, height: 400 });
test('a frame takes everything that it touches', () => {
  const a = cube('A', v(-3, 0, 0)), b = cube('B', v(3, 0, 0)), l = new GameObject('Light'); l.AddComponent(Light); l.transform.position = v(0, 2, 0); cube('Behind', v(0, 0, -20)); assert.deepEqual(within(e.scene, lens(), 0, 0, 390, 400), [a]); assert.deepEqual(within(e.scene, lens(), 0, 0, 800, 400), [a, b, l]); assert.deepEqual(within(e.scene, lens(), 380, 100, 420, 160), [l]); assert.deepEqual(within(e.scene, lens(), 380, 180, 420, 220), []);
});
test('things without a shape have an icon', () => {
  const g = new GameObject('X'); assert.equal(iconOf(g), null); g.AddComponent(Camera); assert.equal(iconOf(g), 'camera'); const s = new GameObject('Sun'); s.AddComponent(Light)!.type = 1; assert.equal(iconOf(s), 'sun'); const c = cube('C'); c.AddComponent(Light); assert.equal(iconOf(c), null);
});
test('what is on the screen can be clicked, the front one first', () => {
  setScreenSize(1280, 720); const at = (C: new () => Graphic, x: number, order = 0) => { const g = new GameObject(C.name), c = g.AddComponent(C as never) as Graphic; c.anchor = 0; c.position = new Vector2(x, 0); c.size = new Vector2(100, 50); c.order = order; return g; }; const a = at(Image, 0, 1), b = at(Text, 50); void a;
  assert.equal(elementAt(e, 20, 20)?._go, a); assert.equal(elementAt(e, 70, 20)?._go, a); assert.equal(elementAt(e, 120, 20)?._go, b); assert.equal(elementAt(e, 500, 20), null); setScreenSize(640, 360); assert.equal(elementAt(e, 60, 10)?._go, b);
});
test('the camera knows how large something is', () => {
  const a = cube('A', v(2, 0, 0)), b = new GameObject('B'); let r = boundsOf([a])!; assert.deepEqual([round(r.center), round(r.size)], [[2, 0, 0], [1, 1, 1]]); r = boundsOf([b])!; assert.deepEqual(round(r.center), [0, 0, 0]); assert.ok(r.size.x > 0.5); cube('C', v(0, 4, 0))._t._place(b._t); r = boundsOf([b])!; assert.deepEqual(round(r.center), [0, 4, 0]); r = boundsOf([a, b])!; assert.deepEqual([round(r.min), round(r.max)], [[-0.5, -0.5, -0.5], [2.5, 4.5, 0.5]]); assert.equal(boundsOf([]), null);
});

/** The box around all lines. */
const around = (g: GameObject) => { const l = outlinesOf([g]), b = new Bounds(l[0].a, Vector3.zero); for (const x of l) { b.Encapsulate(x.a); b.Encapsulate(x.b); } return [round(b.center), round(b.size)]; };
test('lines show colliders where they really are', () => {
  const g = new GameObject('G'); g.transform.position = v(1, 2, 3); assert.deepEqual(outlinesOf([g]), []); const box = g.AddComponent(BoxCollider)!; box.center = v(0, 1, 0); box.size = v(2, 1, 1); g.transform.localScale = v(1, 2, 1); assert.deepEqual(around(g), [[1, 4, 3], [2, 2, 1]]); g.transform.localEulerAngles = v(0, 90, 0); assert.deepEqual(around(g), [[1, 4, 3], [1, 2, 2]]);
  const s = new GameObject('S'), ball = s.AddComponent(SphereCollider)!; ball.radius = 1; s.transform.localScale = v(1, 3, 1); assert.deepEqual(around(s), [[0, 0, 0], [6, 6, 6]]); const c = new GameObject('C'), cap = c.AddComponent(CapsuleCollider)!; cap.height = 4; cap.radius = 0.5; cap.direction = 0; assert.deepEqual(around(c), [[0, 0, 0], [4, 1, 1]]);
});
test('lines show how far a lamp reaches and what a camera sees', () => {
  const g = new GameObject('Lamp'), l = g.AddComponent(Light)!; l.range = 5; assert.deepEqual(around(g), [[0, 0, 0], [10, 10, 10]]); l.type = 0; l.spotAngle = 90; const [mid, size] = around(g); assert.deepEqual(mid, [0, 0, 2.5]); assert.deepEqual(size, [10, 10, 5]); l.type = 1; assert.ok(outlinesOf([g]).length > 4);
  const c = new GameObject('Camera'), cam = c.AddComponent(Camera)!; cam.fieldOfView = 90; cam.nearClipPlane = 1; cam.farClipPlane = 10; const b = around(c); assert.deepEqual(b[0], [0, 0, 5.5]); assert.equal(b[1][1], 20); assert.equal(b[1][2], 9);
});
