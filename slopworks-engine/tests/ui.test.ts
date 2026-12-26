import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Color, Matrix4x4, Quaternion, Rect, Vector2, Vector3 } from '../src/math/index';
import { Engine, GameObject, type LogEntry, MonoBehaviour, Project, serializeScene } from '../src/core/index';
import { Camera, setScreenSize, Texture2D } from '../src/render/index';
import '../src/physics/index';
import { Cursor, InputSystem, KeyCode } from '../src/input/index';
import { Button, Event, EventSystem, type FontUse, Graphic, GUI, GUIContent, GUIStyle, GUIUtility, Image, type Surface, Text, UiSystem, UnityEvent } from '../src/ui/index';

/** Writes down what would be drawn. Every letter is half as wide as it is high. */
class Paper implements Surface {
  readonly texts: { text: string; x: number; y: number; font: FontUse; color: Color }[] = []; readonly boxes: { r: Rect; color: Color; line: number }[] = []; readonly pictures: { t: Texture2D; from: Rect; to: Rect; tint: Color; clip: Rect | null }[] = [];
  private x = 0; private y = 0; private clip: Rect | null = null; private m = [1, 0, 0, 1, 0, 0];
  begin() { this.texts.length = this.boxes.length = this.pictures.length = 0; this.place(0, 0, null); } end() { }
  place(x: number, y: number, clip: Rect | null, m = [1, 0, 0, 1, 0, 0]) { this.x = x; this.y = y; this.clip = clip; this.m = m; }
  private at(r: Rect) { const [a, , , d, e, f] = this.m; return new Rect((r.x + this.x) * a + e, (r.y + this.y) * d + f, r.width * a, r.height * d); }
  box(r: Rect, color: Color, _round = 0, line = 0) { this.boxes.push({ r: this.at(r), color, line }); }
  picture(t: Texture2D, from: Rect, to: Rect, tint: Color) { this.pictures.push({ t, from, to: this.at(to), tint, clip: this.clip }); }
  write(text: string, x: number, y: number, font: FontUse, color: Color) { const p = this.at(new Rect(x, y, 0, 0)); this.texts.push({ text, x: p.x, y: p.y, font, color }); }
  width(text: string, font: FontUse) { return text.length * font.size / 2; }
  up(font: FontUse) { return font.size * 0.8; } down(font: FontUse) { return font.size * 0.2; }
  get said() { return this.texts.map(t => t.text).join('|'); }
}

let engine: Engine, input: InputSystem, ui: UiSystem, paper: Paper, logs: LogEntry[] = [];
beforeEach(() => { setScreenSize(1280, 720); engine = new Engine(new Project()); engine.on('log', l => logs.push(l)); logs = []; engine.play(); input = engine.part(InputSystem); ui = engine.part(UiSystem); ui.surface = paper = new Paper(); });
const frame = (dt = 0.02) => engine.frame(dt), about = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not about ${b}`);
const mouse = (x: number, y: number) => input.point(x, 720 - y, 0, 0), press = (down: boolean) => input.key(KeyCode.Mouse0, down);
/** Moves the mouse there (from the top left), presses and lets go, over a few frames. */
const click = (x: number, y: number) => { mouse(x, y); frame(); press(true); frame(); frame(); press(false); frame(); frame(); };
class Gui extends MonoBehaviour { draw = () => { }; OnGUI() { this.draw(); } }
const gui = (draw: () => void) => { const g = new GameObject('gui').AddComponent(Gui)!; g.draw = draw; return g; };
const R = (x: number, y: number, w: number, h: number) => new Rect(x, y, w, h);

// --- OnGUI ----------------------------------------------------------------------------------

test('a button says yes once per click', () => {
  let clicks = 0, others = 0; gui(() => { if (GUI.Button(R(10, 10, 100, 30), 'Play')) clicks++; if (GUI.Button(R(10, 50, 100, 30), 'Quit')) others++; });
  for (let i = 0; i < 3; i++) frame(); assert.equal(clicks, 0); assert.equal(paper.said, 'Play|Quit'); click(50, 20); assert.deepEqual([clicks, others], [1, 0]); click(50, 60); assert.deepEqual([clicks, others], [1, 1]); for (let i = 0; i < 3; i++) frame(); assert.deepEqual([clicks, others], [1, 1]);
});
test('a click shorter than a frame counts too', () => { let clicks = 0; gui(() => { if (GUI.Button(R(10, 10, 100, 30), 'Play')) clicks++; }); mouse(50, 20); press(true); press(false); for (let i = 0; i < 4; i++) frame(); assert.equal(clicks, 1); });
test('it has to be pressed and let go on the button', () => {
  let clicks = 0; gui(() => { if (GUI.Button(R(10, 10, 100, 30), 'Play')) clicks++; });
  mouse(50, 20); press(true); frame(); mouse(500, 500); frame(); press(false); frame(); frame(); mouse(500, 500); press(true); frame(); mouse(50, 20); frame(); press(false); frame(); frame(); assert.equal(clicks, 0);
});
test('no clicks while switched off, or while the mouse is captured', () => {
  let clicks = 0; const g = gui(() => { GUI.enabled = false; if (GUI.Button(R(10, 10, 100, 30), 'Play')) clicks++; GUI.enabled = true; }); click(50, 20); assert.equal(clicks, 0);
  g.draw = () => { if (GUI.Button(R(600, 340, 100, 50), 'Middle')) clicks++; }; Cursor.lockState = 1; input.captured(true); click(640, 360); assert.equal(clicks, 0);
});
test('the button under a button does not notice', () => { const all: string[] = []; gui(() => { if (GUI.Button(R(0, 0, 100, 100), 'top')) all.push('top'); if (GUI.Button(R(0, 0, 200, 200), 'below')) all.push('below'); }); click(50, 50); assert.deepEqual(all, ['top']); });
test('a switch changes with each click', () => { let on = false; gui(() => { on = GUI.Toggle(R(10, 10, 150, 20), on, 'Music'); }); click(20, 20); assert.equal(on, true); click(20, 20); assert.equal(on, false); assert.equal(paper.said, 'Music'); });
test('a slider follows the mouse while it is held, also outside', () => {
  let v = 5; gui(() => { v = GUI.HorizontalSlider(R(100, 10, 200, 20), v, 0, 10); }); mouse(200, 20); press(true); frame(); about(v, 5, 0.3); mouse(290, 90); frame(); assert.ok(v > 9); mouse(900, 90); frame(); assert.equal(v, 10); mouse(0, 0); frame(); assert.equal(v, 0); press(false); frame(); mouse(200, 20); frame(); assert.equal(v, 0);
});
test('typing into a text field', () => {
  let name = 'Wor', other = ''; const type = (s: string) => { for (const c of s) { input.key(0, true, c); } frame(); }, key = (k: number) => { input.key(k, true); input.key(k, false); frame(); frame(); };
  gui(() => { name = GUI.TextField(R(10, 10, 200, 24), name, 8); other = GUI.TextField(R(10, 50, 200, 24), other); });
  type('x'); assert.equal(name, 'Wor', 'not before it was clicked'); click(190, 20); type('ld'); assert.equal(name, 'World'); key(KeyCode.Backspace); assert.equal(name, 'Worl'); key(KeyCode.LeftArrow); key(KeyCode.LeftArrow); type('X'); assert.equal(name, 'WoXrl'); key(KeyCode.Delete); assert.equal(name, 'WoXl'); key(KeyCode.Home); type('_'); assert.equal(name, '_WoXl'); key(KeyCode.End); type('12345'); assert.equal(name, '_WoXl123');
  assert.equal(GUIUtility.keyboardControl > 0, true); key(KeyCode.Return); assert.equal(name, '_WoXl123'); click(100, 60); type('hi'); assert.deepEqual([name, other], ['_WoXl123', 'hi']); click(600, 600); type('zz'); assert.equal(other, 'hi');
});
test('pasting puts in many letters at once, without line breaks', () => { let s = ''; gui(() => { s = GUI.TextField(R(10, 10, 200, 24), s); }); click(50, 20); input.key(0, true, 'one\ntwo'); frame(); assert.equal(s, 'one two'); });
test('events: each key press is its own round of OnGUI, and can be used up', () => {
  const seen: string[] = []; gui(() => { const e = Event.current!; if (e.type === 4) { seen.push(`down ${e.keyCode} ${e.character}`); if (e.character === 'a') e.Use(); } }); gui(() => { const e = Event.current!; if (e.type === 4) seen.push('second ' + e.character); if (e.type === 6) seen.push(`wheel ${e.delta.y}`); });
  input.key(KeyCode.A, true, 'a'); input.key(KeyCode.B, true, 'b'); input.wheel(0, 1); frame(); assert.deepEqual(seen, ['down 97 a', 'down 98 b', 'second b', 'wheel -3']);
});
test('groups move what is inside, for drawing and for clicking, and cut it off', () => {
  let clicks = 0; gui(() => { GUI.BeginGroup(R(100, 100, 50, 50)); if (GUI.Button(R(10, 10, 100, 20), 'In')) clicks++; GUI.EndGroup(); }); click(120, 120); assert.equal(clicks, 1); click(180, 120); assert.equal(clicks, 1, 'outside of the group'); click(20, 20); assert.equal(clicks, 1); about(paper.texts[0].y, 100 + 20 + 13 * 0.3, 0.6);
});
test('a scroll view moves with the wheel and stops at its ends', () => {
  let at = Vector2.zero, hit = ''; gui(() => { at = GUI.BeginScrollView(R(0, 0, 200, 100), at, R(0, 0, 180, 400)); for (let i = 0; i < 10; i++) if (GUI.Button(R(0, i * 40, 180, 40), 'b' + i)) hit += i; GUI.EndScrollView(); });
  mouse(50, 50); frame(); input.wheel(0, 1); frame(); assert.equal(at.y, 0); input.wheel(0, -2); frame(); frame(); assert.ok(at.y > 20 && at.y < 200, String(at.y)); const first = Math.floor((at.y + 10) / 40); click(50, 10); assert.equal(hit, String(first)); for (let i = 0; i < 30; i++) { input.wheel(0, -1); frame(); } assert.equal(at.y, 300); click(50, 150); assert.equal(hit, String(first));
  mouse(500, 500); input.wheel(0, 5); frame(); assert.equal(at.y, 300, 'only when the mouse is there');
});
test('a mistake in OnGUI is reported, and the next script still draws in the right place', () => {
  gui(() => { GUI.BeginGroup(R(300, 300, 50, 50)); throw new Error('oops'); }); gui(() => { GUI.color = Color.red; GUI.Label(R(5, 5, 100, 20), 'fine'); }); gui(() => GUI.Label(R(5, 30, 100, 20), 'next')); frame();
  assert.equal(logs.length, 1); assert.match(logs[0].text, /oops/); assert.equal(paper.said, 'fine|next'); about(paper.texts[0].x, 5, 5); assert.deepEqual([paper.texts[0].color.g, paper.texts[1].color.g], [0, 1], 'colours are back to normal for the next script');
});
test('pictures: whole, a part, and tinted', () => {
  const t = new Texture2D(4, 4); gui(() => { GUI.DrawTexture(R(10, 20, 40, 40), t); GUI.color = new Color(1, 0, 0, 0.5); GUI.DrawTextureWithTexCoords(R(0, 0, 8, 8), t, R(0.5, 0, 0.5, 0.5)); GUI.DrawTexture(R(0, 0, 100, 50), t, 2); }); frame();
  const [a, b, c] = paper.pictures; assert.deepEqual([a.to.x, a.to.y, a.to.width, a.from.width], [10, 20, 40, 1]); assert.deepEqual([b.from.x, b.tint.g, b.tint.a], [0.5, 0, 0.5]); assert.deepEqual([c.to.x, c.to.width], [25, 50], 'ScaleToFit keeps the shape');
});
test('Stop in the middle of a click leaves nothing behind', () => { let clicks = 0; gui(() => { if (GUI.Button(R(10, 10, 100, 30), 'Play')) clicks++; }); const data = serializeScene(engine.scene); void data; mouse(50, 20); press(true); frame(); engine.stop(); engine.play(); gui(() => { if (GUI.Button(R(10, 10, 100, 30), 'Play')) clicks++; }); press(false); frame(); frame(); assert.equal(clicks, 0); });

test('GUI.matrix scales everything, also where the mouse is', () => {
  let clicks = 0; const seen: number[] = []; gui(() => { GUI.matrix = Matrix4x4.TRS(new Vector3(20, 0, 0), Quaternion.identity, new Vector3(2, 2, 1)); GUI.BeginGroup(R(10, 10, 100, 100)); if (GUI.Button(R(0, 0, 50, 20), 'x')) clicks++; GUI.EndGroup(); seen[0] = Event.current!.mousePosition.x; }); gui(() => GUI.Label(R(5, 5, 50, 20), 'plain'));
  click(20 + 2 * 50, 2 * 25); assert.equal(clicks, 1); click(55, 15); assert.equal(clicks, 1); assert.equal(seen[0], 17.5); const [a, b] = paper.boxes; assert.deepEqual([a.r.x, a.r.y, a.r.width], [40, 20, 100]); void b; assert.ok(paper.texts[1].x < 10);
});

// --- text -------------------------------------------------------------------------------------

const style = (o: Partial<GUIStyle>) => Object.assign(new GUIStyle(), o);
test('text is placed by its alignment', () => {
  const at = (alignment: number) => { const g = gui(() => GUI.Label(R(100, 100, 200, 100), 'four', style({ fontSize: 20, alignment }))); frame(); const { x, y } = paper.texts[0]; GameObject.DestroyImmediate(g.gameObject); return [x, y]; };
  const w = 40, up = 16, h = 20; assert.deepEqual(at(0), [100, 100 + up]); assert.deepEqual(at(4), [200 - w / 2, 150 - h / 2 + up]); assert.deepEqual(at(8), [300 - w, 200 - h + up]);
});
test('long text goes on in the next line', () => {
  const s = style({ fontSize: 20, wordWrap: true }); gui(() => GUI.Label(R(0, 0, 100, 100), 'one two three\nfour verylongword', s)); frame(); assert.deepEqual(paper.texts.map(t => t.text), ['one two', 'three', 'four', 'verylongwo', 'rd']); assert.deepEqual(paper.texts.map(t => t.y), [16, 40, 64, 88, 112]);
  assert.equal(s.CalcHeight(new GUIContent('one two three'), 100), 44); assert.equal(s.CalcSize(new GUIContent('one two three')).x, 130);
});
test('tags change how parts of a text look', () => {
  gui(() => GUI.Label(R(0, 0, 500, 50), 'a <b>big</b> <color=#ff0000>red <i>x</i></color><size=40>!</size> <c>', style({ fontSize: 20 }))); frame();
  assert.deepEqual(paper.texts.map(t => [t.text, t.font.bold, t.font.italic, t.font.size, t.color.g]), [['a ', false, false, 20, 1], ['big', true, false, 20, 1], [' ', false, false, 20, 1], ['red ', false, false, 20, 0], ['x', false, true, 20, 0], ['!', false, false, 40, 1], [' <c>', false, false, 20, 1]]); assert.equal(new Set(paper.texts.map(t => t.y)).size, 1, 'all on one line');
});

// --- components --------------------------------------------------------------------------------

const element = <T extends Graphic>(C: new () => T, set: Partial<T>, parent?: Graphic) => { const c = new GameObject('ui').AddComponent(C)!; Object.assign(c, set); if (parent) c.transform.SetParent(parent.transform); return c; };
test('things on screen stay in their corner at every size', () => {
  element(Text, { text: 'tl', anchor: 0, position: new Vector2(10, -10), size: new Vector2(100, 20), fontSize: 20 } as Partial<Text>); element(Image, { anchor: 8, position: new Vector2(-10, 10), size: new Vector2(100, 50) } as Partial<Image>); element(Image, { anchor: 4, size: new Vector2(200, 100) } as Partial<Image>);
  const look = () => { frame(); const t = paper.texts[0], [a, b] = paper.boxes; return { t: [t.x, t.y], a: [a.r.xMax, a.r.yMax, a.r.width], b: [b.r.center.x, b.r.center.y, b.r.width] }; };
  assert.deepEqual(look(), { t: [10, 26], a: [1270, 710, 100], b: [640, 360, 200] }); setScreenSize(640, 360); assert.deepEqual(look(), { t: [5, 13], a: [635, 355, 50], b: [320, 180, 100] }); setScreenSize(2000, 720); assert.deepEqual(look(), { t: [10, 26], a: [1990, 710, 100], b: [1000, 360, 200] });
});
test('a child is placed inside its parent, and 0 fills it', () => {
  const p = element(Image, { anchor: 4, size: new Vector2(400, 200), color: Color.black } as Partial<Image>); element(Image, { anchor: 0, position: new Vector2(10, -10), size: new Vector2(50, 50), color: Color.red } as Partial<Image>, p); element(Image, { anchor: 4, size: new Vector2(0, -20), color: Color.blue } as Partial<Image>, p); frame();
  assert.deepEqual(paper.boxes.map(b => [b.r.x, b.r.y, b.r.width, b.r.height]), [[440, 260, 400, 200], [450, 270, 50, 50], [440, 270, 400, 180]]);
});
test('a bar shows only part of its picture', () => { const i = element(Image, { anchor: 0, size: new Vector2(200, 20), fillAmount: 0.25 } as Partial<Image>); frame(); assert.equal(paper.boxes[0].r.width, 50); i.fillMethod = 1; frame(); assert.deepEqual([paper.boxes[0].r.y, paper.boxes[0].r.height], [15, 5]); });
class Door extends MonoBehaviour { opened = 0; Open() { this.opened++; } Close$bool() { } }
test('a Button calls scripts once per click', () => {
  const b = element(Button, { anchor: 4, size: new Vector2(200, 50), text: 'Open' } as Partial<Button>), door = new GameObject('door').AddComponent(Door)!; let heard = 0; b.onClick.AddListener(() => heard++); b.onClick._add(door.gameObject, 'Open'); frame(); assert.equal(paper.said, 'Open');
  click(640, 360); assert.deepEqual([door.opened, heard], [1, 1]); click(10, 10); b.interactable = false; click(640, 360); assert.deepEqual([door.opened, heard], [1, 1]); b.interactable = true; b.onClick.RemoveAllListeners(); click(640, 360); assert.deepEqual([door.opened, heard], [2, 1], 'what was set in the Inspector stays');
});
test('only the top one of two buttons is clicked, and things in the world are not', () => {
  const a = element(Button, { size: new Vector2(200, 50) } as Partial<Button>), b = element(Button, { size: new Vector2(100, 50) } as Partial<Button>), all: string[] = []; a.onClick.AddListener(() => all.push('a')); b.onClick.AddListener(() => all.push('b'));
  class World extends MonoBehaviour { OnMouseDown() { all.push('world'); } } const cam = new GameObject('cam').AddComponent(Camera)!; cam.transform.position = new Vector3(0, 0, -5); cam.transform.rotation = Quaternion.identity; const cube = GameObject.CreatePrimitive(3); cube.transform.localScale = new Vector3(3, 3, 3); cube.AddComponent(World);
  click(640, 360); assert.deepEqual(all.splice(0), ['b']); assert.ok(EventSystem.current.IsPointerOverGameObject()); click(560, 360); assert.deepEqual(all.splice(0), ['a']); click(640, 420); assert.deepEqual(all, ['world']); assert.ok(!EventSystem.current.IsPointerOverGameObject());
});
test('an order can be set, and hidden things take no clicks', () => {
  const a = element(Button, { size: new Vector2(200, 50), order: 1 } as Partial<Button>), b = element(Button, { size: new Vector2(200, 50) } as Partial<Button>), all: string[] = []; a.onClick.AddListener(() => all.push('a')); b.onClick.AddListener(() => all.push('b')); click(640, 360); a.gameObject.SetActive(false); click(640, 360); assert.deepEqual(all, ['a', 'b']);
});
test('a mistake in a click handler is reported', () => { const b = element(Button, {}); b.onClick.AddListener(() => { throw new Error('bad click'); }); let after = 0; b.onClick.AddListener(() => after++); click(640, 360); assert.match(logs[0].text, /bad click/); assert.equal(after, 1); });
test('what a Button calls is saved with the scene', () => {
  engine.stop(); const b = element(Button, { text: 'Go', fontSize: 30 } as Partial<Button>), door = new GameObject('door').AddComponent(Door)!; b.onClick._add(door.gameObject, 'Open'); const e = new UnityEvent(); assert.equal(e.GetPersistentEventCount(), 0);
  const data = JSON.parse(JSON.stringify(serializeScene(engine.scene))); engine.open(data); const c = engine.scene.roots[0].GetComponent(Button)!; assert.deepEqual([c.text, c.fontSize, c.onClick.GetPersistentEventCount(), c.onClick.calls[0].method, c.onClick.calls[0].target!.name], ['Go', 30, 1, 'Open', 'door']);
});
test('text on screen is there while editing too, OnGUI is not', () => { gui(() => GUI.Label(R(0, 0, 100, 20), 'gui')); engine.stop(); element(Text, { text: 'title' } as Partial<Text>); ui.paint(); assert.equal(paper.said, 'title'); });
