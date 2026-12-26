// Runs the UI: who is under the mouse, clicks, OnGUI, and drawing all of it.
import { type Engine, type GameObject, type MonoBehaviour, send, state, type System } from '../core/index';
import { InputSystem, KeyCode } from '../input/index';
import { Vector2 } from '../math/index';
import { Screen } from '../render/index';
import { Button, Graphic, uiScale } from './elements';
import { Event, EventType, GUI, GUIUtility, setMeasure } from './gui';
import { setRuler } from './style';
import { NOWHERE, type Surface } from './surface';

const { Mouse0, Mouse2, LeftShift, RightShift, LeftControl, RightControl, LeftAlt, RightAlt } = KeyCode;

export class UiSystem implements System {
  static get now(): UiSystem { return state.engine.part(UiSystem); }
  /** What it is drawn on. Whoever shows the game sets this. */
  surface: Surface = NOWHERE;
  /** The front one under the mouse. */
  over: Graphic | null = null;
  private held: Button | null = null;
  private last = new Vector2(); private readonly depths = new WeakMap<MonoBehaviour, number>();
  constructor(private readonly engine: Engine) { }

  reset() { GUI._reset(); this.over = this.held = null; }
  begin() { this.over = this.held = null; }
  private get input() { return this.engine.part(InputSystem); }
  private get pointer() { const p = this.input.position; return new Vector2(p.x, Screen.height - p.y); }

  /** All elements from back to front. */
  private elements(): Graphic[] {
    const all = this.engine.scene.all(Graphic); if (all.length < 2) return [...all]; const place = new Map<GameObject, number[]>();
    const of = (g: GameObject): number[] => { let p = place.get(g); if (!p) { const t = g._t, up = t._parent; place.set(g, p = up ? [...of(up._go), up._kids.indexOf(t)] : [this.engine.scene.roots.indexOf(g)]); } return p; };
    const before = (a: number[], b: number[]) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
    return [...all].sort((a, b) => a.order - b.order || before(of(a._go), of(b._go)) || a._go._components.indexOf(a) - b._go._components.indexOf(b));
  }

  early() {
    const { input } = this, k = uiScale(), p = this.pointer, at = new Vector2(p.x / k, p.y / k); this.over = null;
    if (input.lockState !== 1 && input.inside) for (const g of this.elements()) if (g._solid && g._rect().Contains(at)) this.over = g;
    input.covered = this.over !== null; for (const b of this.engine.scene.all(Button)) b._hover = b === this.over && b.interactable;
  }
  between() {
    const { input, over } = this; if (this.held && !this.held._on) this.held = null;
    if (input.isDown(Mouse0) && over instanceof Button && over.interactable) { this.held = over; over._down = true; }
    if (input.isUp(Mouse0) && this.held) { const b = this.held; this.held = null; b._down = false; if (b === over && b.interactable) b.onClick.Invoke(); }
  }

  late() { GUIUtility._time = this.engine.clock.real; this.events(); this.paint(); }
  /** One round of OnGUI for each thing that happened. */
  private events() {
    if (!this.engine.scene.loops.OnGUI.length) return; const { input } = this, free = input.lockState !== 1, p = this.pointer, flags = { shift: input.isHeld(LeftShift) || input.isHeld(RightShift), control: input.isHeld(LeftControl) || input.isHeld(RightControl), alt: input.isHeld(LeftAlt) || input.isHeld(RightAlt) };
    const round = (type: number, set: Partial<Event>) => this.round(Object.assign(new Event(type), flags, { _at: p }, set), null);
    if (GUI._hot && (p.x !== this.last.x || p.y !== this.last.y)) round(EventType.MouseDrag, { delta: new Vector2(p.x - this.last.x, p.y - this.last.y) }); this.last = p;
    for (const e of input.events) {
      if (e.kind === 'wheel') { round(EventType.ScrollWheel, { delta: new Vector2(input.scrolled.x * 3, -input.scrolled.y * 3) }); continue; }
      if (e.key >= Mouse0 && e.key <= Mouse2 + 4) { if (free && !e.again) round(e.kind === 'down' ? EventType.MouseDown : EventType.MouseUp, { button: e.key - Mouse0, _at: new Vector2(e.x, Screen.height - e.y), clickCount: 1 }); continue; }
      round(e.kind === 'down' ? EventType.KeyDown : EventType.KeyUp, { keyCode: e.key, character: e.text[0] ?? '\0', _text: e.text });
    }
  }
  private round(e: Event, s: Surface | null) {
    const { scene, life } = this.engine, all = scene.loops.OnGUI.slice(), depth = (s: MonoBehaviour) => this.depths.get(s) ?? 0; if (all.some(depth)) all.sort((a, b) => depth(b) - depth(a));
    GUI._round(e, s, this.input.lockState !== 1 && this.input.inside);
    for (const c of all) { if (!c._on) continue; if (!c._started) life.begin(c); if (!c._on) continue; GUI._script(); send(this.engine, c, 'OnGUI'); if (GUI.depth || this.depths.has(c)) this.depths.set(c, GUI.depth); }
    GUI._done();
  }
  /** Draws everything. Also while editing; then without OnGUI. */
  paint() {
    const s = this.surface, k = uiScale(); s.begin(); s.place(0, 0, null, [k, 0, 0, k, 0, 0]);
    for (const g of this.elements()) try { g._draw(s, g._rect()); } catch (e) { this.engine.fail(e, g); }
    s.place(0, 0, null); if (this.engine.playing && this.engine.scene.loops.OnGUI.length) this.round(Object.assign(new Event(EventType.Repaint), { _at: this.pointer }), s); s.end();
  }
}
setMeasure(() => UiSystem.now.surface); setRuler(() => UiSystem.now.surface);

/** `EventSystem.current.IsPointerOverGameObject()`: is the mouse on something on screen? */
export class EventSystem {
  private static readonly one = new EventSystem();
  static get current() { return EventSystem.one; }
  IsPointerOverGameObject() { return UiSystem.now.over !== null || GUI._hot !== 0; }
}
