import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from '../src/math/index';
import { Engine, GameObject, type LogEntry, MonoBehaviour, Project } from '../src/core/index';
import { Camera, setScreenSize } from '../src/render/index';
import '../src/physics/index';
import { Cursor, Input, InputSystem, KeyCode } from '../src/input/index';

let engine: Engine, input: InputSystem, logs: LogEntry[] = [];
beforeEach(() => { setScreenSize(800, 600); engine = new Engine(new Project()); engine.on('log', l => logs.push(l)); logs = []; engine.play(); input = engine.part(InputSystem); });
const frame = (dt = 0.02) => engine.frame(dt), about = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not about ${b}`);
const state = (k: number | string) => [Input.GetKeyDown(k), Input.GetKey(k), Input.GetKeyUp(k)].map(Number).join('');
const { W, A, D, Space, LeftShift, Escape, Mouse0, Mouse1 } = KeyCode;

// --- keys ---------------------------------------------------------------------------------

test('a key is down for one frame, then held, then up for one frame', () => {
  assert.equal(state(W), '000'); input.key(W, true); assert.equal(state(W), '000', 'nothing changes in the middle of a frame');
  const seen: string[] = []; for (let i = 0; i < 6; i++) { if (i === 3) input.key(W, false); frame(); seen.push(state(W)); }
  assert.deepEqual(seen, ['110', '010', '010', '001', '000', '000']);
});
test('a tap that is shorter than a frame still counts', () => {
  input.key(Space, true); input.key(Space, false); frame(); assert.equal(state(Space), '110'); frame(); assert.equal(state(Space), '001'); frame(); assert.equal(state(Space), '000');
});
test('two quick taps are two presses', () => {
  for (const down of [true, false, true, false]) input.key(Space, down);
  const seen: string[] = []; for (let i = 0; i < 5; i++) { frame(); seen.push(state(Space)); } assert.deepEqual(seen, ['110', '001', '110', '001', '000']);
});
test('a key that repeats itself is still one press', () => { input.key(A, true); frame(); input.key(A, true); frame(); assert.equal(state(A), '010'); });
test('when the window loses focus, everything is let go', () => {
  input.key(W, true); input.key(LeftShift, true); input.key(Mouse0, true); frame(); frame(); input.release(); frame();
  for (const k of [W, LeftShift, Mouse0]) assert.equal(state(k), '001'); frame(); for (const k of [W, LeftShift, Mouse0]) assert.equal(state(k), '000');
});
test('keys can be named', () => {
  input.key(W, true); input.key(LeftShift, true); input.key(KeyCode.Alpha1, true); input.key(KeyCode.UpArrow, true); input.key(KeyCode.Keypad5, true); input.key(KeyCode.F2, true); frame();
  for (const n of ['w', 'W', 'left shift', '1', 'up', '[5]', 'f2']) assert.equal(state(n), '110', n);
  assert.throws(() => Input.GetKey('wasd'), /There's no key called 'wasd'/);
});
test('fast typing on a slow computer: several keys in one picture keep their order', () => {
  for (const c of 'there!') { const k = c === '!' ? KeyCode.Alpha1 : KeyCode[c.toUpperCase() as 'T']; input.key(k, true, c); input.key(k, false); }
  let typed = ''; for (let i = 0; i < 6; i++) { frame(); typed += Input.inputString; } assert.equal(typed, 'there!'); assert.equal(Input.anyKey, false, 'and none of them is still held');
});
test('any key, and what was typed', () => {
  assert.equal(Input.anyKey, false); input.key(A, true, 'a'); input.key(A, false); input.key(KeyCode.B, true, 'B'); frame(); assert.equal(Input.anyKeyDown, true); assert.equal(Input.inputString, 'aB');
  frame(); assert.equal(Input.anyKeyDown, false); assert.equal(Input.anyKey, true); assert.equal(Input.inputString, '');
});

// --- axes ---------------------------------------------------------------------------------

test('axes go from -1 to 1, smoothly or at once', () => {
  input.key(D, true); frame(0.1); assert.equal(Input.GetAxisRaw('Horizontal'), 1); about(Input.GetAxis('Horizontal'), 0.3); for (let i = 0; i < 5; i++) frame(0.1); about(Input.GetAxis('Horizontal'), 1);
  input.key(D, false); input.key(A, true); frame(0.1); assert.equal(Input.GetAxisRaw('Horizontal'), -1); about(Input.GetAxis('Horizontal'), -0.3, 1e-6); input.key(D, true); frame(0.1); assert.equal(Input.GetAxisRaw('Horizontal'), 0);
  assert.throws(() => Input.GetAxis('Hoizontal'), /There's no axis called 'Hoizontal'.*Did you mean 'Horizontal'/);
});
test('buttons have names', () => { input.key(Space, true); input.key(Mouse0, true); frame(); assert.ok(Input.GetButtonDown('Jump') && Input.GetButton('Fire1')); frame(); assert.ok(!Input.GetButtonDown('Jump') && Input.GetButton('Jump')); input.key(Space, false); frame(); assert.ok(Input.GetButtonUp('Jump')); });

// --- mouse --------------------------------------------------------------------------------

test('the mouse: where it is, how far it moved, buttons and wheel', () => {
  input.point(200, 150, 0, 0); frame(); const p = Input.mousePosition; assert.deepEqual([p.x, p.y, p.z], [200, 150, 0]);
  input.point(210, 154, 10, 4); input.point(220, 158, 10, 4); input.key(Mouse1, true); input.wheel(0, 1); input.wheel(0, 1); frame();
  about(Input.GetAxis('Mouse X'), 20 * 0.05); about(Input.GetAxis('Mouse Y'), 8 * 0.05); about(Input.mouseScrollDelta.y, 2); about(Input.GetAxis('Mouse ScrollWheel'), 0.2); assert.ok(Input.GetMouseButtonDown(1) && !Input.GetMouseButton(0));
  frame(); assert.equal(Input.GetAxis('Mouse X'), 0); assert.equal(Input.mouseScrollDelta.y, 0); assert.ok(!Input.GetMouseButtonDown(1) && Input.GetMouseButton(1));
});
test('a captured mouse stays in the middle and still tells how far it moved', () => {
  Cursor.lockState = 1; input.captured(true); input.point(300, 10, 40, -10); frame(); const p = Input.mousePosition; assert.deepEqual([p.x, p.y], [400, 300]); about(Input.GetAxis('Mouse X'), 2); about(Input.GetAxis('Mouse Y'), -0.5);
});
test('when the browser takes the captured mouse away, the game gets Escape and the mouse is free', () => {
  Cursor.lockState = 1; input.captured(true); frame(); input.captured(false); frame(); assert.equal(Cursor.lockState, 0); assert.equal(state(Escape), '110'); frame(); assert.equal(state(Escape), '001');
});
test('letting go of the mouse yourself is not an Escape', () => { Cursor.lockState = 1; input.captured(true); frame(); Cursor.lockState = 0; input.captured(false); frame(); assert.equal(state(Escape), '000'); });
test('without mouse capture, you can still look around: by moving, and further at the edge', () => {
  Cursor.lockState = 1; input.refused = true; input.point(400, 300, 30, 0); frame(); about(Input.GetAxis('Mouse X'), 1.5); frame(); assert.equal(Input.GetAxis('Mouse X'), 0); assert.equal(Cursor.lockState, 1);
  input.point(799, 300, 5, 0); frame(); frame(); assert.ok(Input.GetAxis('Mouse X') > 0.2, String(Input.GetAxis('Mouse X'))); assert.equal(Input.GetAxis('Mouse Y'), 0); input.point(2, 599, -5, 0); frame(); frame(); assert.ok(Input.GetAxis('Mouse X') < -0.2 && Input.GetAxis('Mouse Y') > 0.2);
  input.inside = false; frame(); assert.equal(Input.GetAxis('Mouse X'), 0); input.inside = true; input.key(Escape, true); frame(); assert.equal(Cursor.lockState, 0); assert.equal(state(Escape), '110');
});
test('Stop gives the mouse back', () => { Cursor.lockState = 1; Cursor.visible = false; input.key(W, true); frame(); engine.stop(); assert.equal(Cursor.lockState, 0); assert.equal(Cursor.visible, true); engine.play(); frame(); assert.equal(state(W), '000'); });

// --- messages ------------------------------------------------------------------------------

class Listener extends MonoBehaviour { said: string[] = []; }
for (const m of ['Down', 'Up', 'Enter', 'Exit', 'Over', 'UpAsButton', 'Drag']) (Listener.prototype as unknown as Record<string, () => void>)['OnMouse' + m] = function (this: Listener) { this.said.push(m); };
const scene = () => {
  const cam = new GameObject('cam').AddComponent(Camera)!; cam.transform.position = new Vector3(0, 0, -5); cam.transform.rotation = Quaternion.identity;
  const box = GameObject.CreatePrimitive(3), l = box.AddComponent(Listener)!; return { box, l, take: () => { frame(); return l.said.splice(0).join(' '); } };
};
test('objects hear about the mouse', () => {
  const { take } = scene(); input.point(10, 10, 0, 0); assert.equal(take(), ''); input.point(400, 300, 0, 0); assert.equal(take(), 'Enter Over'); assert.equal(take(), 'Over');
  input.key(Mouse0, true); assert.equal(take(), 'Over Down Drag'); input.key(Mouse0, false); assert.equal(take(), 'Over Up UpAsButton');
  input.key(Mouse0, true); frame(); input.point(10, 10, 0, 0); assert.match(take(), /Exit Drag$/); input.key(Mouse0, false); assert.equal(take(), 'Up');
});
test('an object that goes away under the mouse is no problem', () => { const { box, take } = scene(); input.point(400, 300, 0, 0); input.key(Mouse0, true); take(); GameObject.Destroy(box); frame(); input.key(Mouse0, false); frame(); frame(); assert.deepEqual(logs, []); });
test('nothing is listening, nothing is asked', () => { const cam = new GameObject('cam').AddComponent(Camera)!; void cam; GameObject.CreatePrimitive(3); input.point(400, 300, 0, 0); frame(); assert.deepEqual(logs, []); });
