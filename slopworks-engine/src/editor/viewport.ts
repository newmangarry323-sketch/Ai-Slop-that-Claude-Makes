// The middle of the editor: the Scene window with its camera, handles and icons, and the Game window. Both share one picture.
import { AudioSource, Camera, type DebugLine, GameObject, Graphic, ParticleSystem, placedIn, type Transform, uiScale, UiSystem, VoxelWorld } from '../engine';
import { Bounds, Quaternion, Rect, Vector2, Vector3 } from '../math/index';
import { Stage } from '../player/stage';
import type { View } from '../render/index';
import { type Desk, objectItems, thingItems } from './desk';
import { ctrl, h, hold, type Load, menu, say, zone } from './dom';
import { type Change, Drag, type Gizmo, type Lens, type Part, partAt, type Point, rayAt, type Shape, shapesOf, type Tool, toScreen } from './handles';
import { drawIcon } from './icons';
import { outlinesOf } from './outlines';
import { boundsOf, chosen, elementAt, type Hit, hitBy, iconOf, within } from './pick';
import type { Pictures } from './pictures';
import { CURSORS, type Grip, gripAt, pulled } from './screen-frame';
import { EditorCamera } from './view';

export type Mode = 'scene' | 'game' | 'hidden';
export interface ViewSettings { tool: Tool; /** Handles along the object's own directions. */ local: boolean; /** Whole steps. */ snap: boolean; grid: boolean; /** Shows what is on the screen of the game, such as its texts and buttons. */ screen: boolean }
const COLORS: Record<Part, string> = { x: '#ef5b50', y: '#86c23c', z: '#4a97f5', xy: '#4a97f5', yz: '#ef5b50', zx: '#86c23c', all: '#e3e6ea', eye: '#c3c8d0' }, HOT = '#ffd84d', STEP = { move: 0.5, turn: 15, size: 0.25, view: 0 }, FLY: Record<string, [number, number, number]> = { KeyW: [0, 0, 1], KeyS: [0, 0, -1], KeyA: [-1, 0, 0], KeyD: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0], ArrowUp: [0, 0, 1], ArrowDown: [0, 0, -1], ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0] };
const v = (x: number, y: number, z: number) => new Vector3(x, y, z), plus = (a: Vector3, b: Vector3, k = 1) => v(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), tidy = (n: number, by = 1e4) => Math.round(n * by) / by || 0, tidied = (a: Vector3, by?: number) => v(tidy(a.x, by), tidy(a.y, by), tidy(a.z, by));
/** Where the little cross in the corner is, from the right and from the top, and how large. */
const CROSS = { x: 46, y: 46, r: 30 };

export class Viewport {
  readonly el: HTMLElement; readonly stage: Stage; readonly camera = new EditorCamera(); readonly settings: ViewSettings = { tool: 'move', local: false, snap: false, grid: true, screen: true };
  private readonly glass = h('canvas', { class: 'glass' }); private readonly note = h('div', { class: 'viewnote', hidden: true }); private readonly tag = h('div', { class: 'viewtag', hidden: true, role: 'status' });
  private mode: Mode = 'scene'; private need = true; private hot: Part | null = null; private side: string | null = null; private frame: [number, number, number, number] | null = null;
  /** What is being pulled right now. */
  private pull: { cancel(): void } | null = null; private readonly held = new Set<string>(); private flying = false; private aim: { hit: Hit | null; at: Vector3 | null; on: GameObject | null } | null = null; private moving: ParticleSystem[] = [];

  constructor(private readonly d: Desk, private readonly pictures: Pictures, private readonly changed: () => void) {
    const { ed } = d; this.el = h('div', { class: 'viewport', role: 'application', tabindex: 0, 'aria-label': 'Scene' }); this.stage = new Stage(this.el, ed.engine); this.stage.root.tabIndex = -1; this.stage.root.setAttribute('aria-label', 'Game'); this.stage.listening = false; this.el.append(this.glass, this.note, this.tag);
    for (const n of ['change', 'files', 'doc', 'play', 'scripts'] as const) ed.on(n, () => this.dirty()); ed.on('doc', () => this.arrive()); ed.on('pick', () => { this.preview(); this.dirty(); }); ed.on('play', () => { this.mind(); this.preview(); }); ed.spot = () => { const { at } = this.camera.goal, r = (n: number) => Math.round(n * 2) / 2; return v(r(at.x), r(at.y), r(at.z)); };
    const { el } = this; el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.over(e)); el.addEventListener('pointerleave', () => { if (!this.pull) this.hot = this.side = null; this.dirty(); }); el.addEventListener('dblclick', e => { if (this.mode === 'scene' && ed.picked.length && !this.part(this.at(e))) this.look(); }); el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { if (this.mode !== 'scene') return; e.preventDefault(); const n = -e.deltaY * (e.deltaMode ? 33 : 1) / 100; if (this.flying) { this.camera.speed = Math.max(0.2, Math.min(300, this.camera.speed * 1.2 ** n)); this.tell(`Flying at ${this.camera.speed < 10 ? this.camera.speed.toFixed(1) : Math.round(this.camera.speed)} m/s`); this.changed(); } else { this.camera.zoom(n); this.changed(); } this.dirty(); }, { passive: false });
    el.addEventListener('keydown', e => this.key(e)); el.addEventListener('keyup', e => this.held.delete(e.code)); el.addEventListener('blur', () => { if (!this.flying) this.held.clear(); }); this.stage.canvas.addEventListener('webglcontextrestored', () => this.dirty());
    zone(el, { over: (l, e) => this.carry(l, e), leave: () => { this.aim = null; this.dirty(); }, drop: (l, e) => this.drop(l, e) });
  }

  // --- which window it is ----------------------------------------------------------------------------------------

  get shown() { return this.mode; }
  show(m: Mode) { this.mode = m; this.el.hidden = m === 'hidden'; const scene = m === 'scene'; this.glass.hidden = !scene; this.el.setAttribute('aria-label', scene ? 'Scene' : 'Game'); this.el.setAttribute('role', scene ? 'application' : 'group'); this.el.tabIndex = scene ? 0 : -1; this.stage.root.tabIndex = m === 'game' ? 0 : -1; this.held.clear(); this.mind(); this.dirty(); }
  /** The game only hears the mouse and the keyboard in its own window, and only while it is running. */
  private mind() { const { ed } = this.d, on = this.mode === 'game' && ed.playing; if (this.stage.listening !== on) this.stage.listening = on; if (!on && document.pointerLockElement) document.exitPointerLock(); }
  focus() { (this.mode === 'game' ? this.stage.root : this.el).focus({ preventScroll: true }); }
  dirty() { this.need = true; }
  set<K extends keyof ViewSettings>(k: K, to: ViewSettings[K]) { this.settings[k] = to; this.hot = null; this.changed(); this.dirty(); }
  save() { return { camera: this.camera.save(), ...this.settings }; }
  restore(s: unknown) { const o = (s ?? {}) as Record<string, unknown>; this.camera.restore(o.camera); if (['view', 'move', 'turn', 'size'].includes(o.tool as string)) this.settings.tool = o.tool as Tool; for (const k of ['local', 'snap', 'grid', 'screen'] as const) if (typeof o[k] === 'boolean') this.settings[k] = o[k]; this.dirty(); }

  // --- one picture after the other ---------------------------------------------------------------------------------

  /** Time goes on. */
  tick(dt: number) {
    const { ed } = this.d, { camera, stage } = this, long = Math.min(dt, 0.1); if (this.held.size && this.mode === 'scene') { let x = 0, y = 0, z = 0; for (const k of this.held) { const w = FLY[k]; if (w) { x += w[0]; y += w[1]; z += w[2]; } } if (x || y || z) { camera.fly(v(x, y, z), long * (this.held.has('ShiftLeft') ? 3.5 : 1)); this.changed(); this.need = true; } }
    if (camera.step(long)) { this.changed(); this.need = true; } if (ed.playing) { ed.frame(dt); this.need = true; } else if (this.moving.length) { this.moving = this.moving.filter(p => !p._dead && p._on); for (const p of this.moving) p._step(long); this.need = true; }
    if (!ed.playing && ed.engine.scene.all(VoxelWorld).some(w => w.progress < 1)) this.need = true; if (stage.canvas.width !== this.glass.width || stage.canvas.height !== this.glass.height) { this.glass.width = stage.canvas.width; this.glass.height = stage.canvas.height; this.need = true; }
    if (!this.pictures.ready) { this.pictures.work(stage.painter); this.need = true; } if (this.need && this.mode !== 'hidden') { this.need = false; this.draw(); }
  }
  private get size(): [number, number] { return [Math.max(1, this.el.clientWidth), Math.max(1, this.el.clientHeight)]; }
  private lens(): Lens { const [width, height] = this.size; return { view: this.camera.view(width / height), width, height }; }
  private draw() {
    const { ed } = this.d, { engine } = ed, { stage, settings } = this, scene = this.mode === 'scene', ui = scene ? settings.screen && !ed.inPrefab || ed.picked.some(g => this.graphic(g)) : true; stage.overlay.style.visibility = ui ? '' : 'hidden'; if (ui && (!ed.playing || ed.paused)) engine.part(UiSystem).paint();
    if (!scene) { stage.draw(); const none = !engine.scene.all(Camera).length; this.note.hidden = !none; if (none && !this.note.firstChild) this.note.append(h('p', {}, 'There is no camera in this scene, so there is nothing to see.'), h('button', { type: 'button', onclick: () => { ed.create('Camera'); } }, 'Add a camera')); return; } this.note.hidden = true;
    const [w, height] = this.size, inside = new Set<GameObject>(); for (const g of ed.picked) if (!g._dead) for (const x of g._tree()) { if (inside.size < 300) inside.add(x); } let lines: DebugLine[] = [...outlinesOf(inside), ...engine.lines]; if (!ed.broken) lines = [...lines, ...engine.gizmos(ed.picked)];
    const views: View[] = [this.camera.view(w / height)], eye = this.eye(); if (eye) views.push(eye); stage.painter.draw(engine.scene, { views, outline: this.aim?.on ? [...ed.picked, this.aim.on] : ed.picked, lines, grid: settings.grid }); this.paint(eye);
  }
  /** What a selected camera sees, in a corner. */
  private eye(): View | null {
    const g = this.d.ed.picked.at(-1), c = g && !g._dead && g.activeInHierarchy ? g._components.find(c => c instanceof Camera && c._on) as Camera | undefined : undefined; if (!c) return null;
    const [w, height] = this.size, wide = Math.round(Math.max(150, Math.min(340, w * 0.3))), tall = Math.round(wide * 9 / 16); if (tall > height * 0.6) return null; return { ...c._view(16 / 9), rect: new Rect((w - wide - 12) / w, 12 / height, wide / w, tall / height), plain: true };
  }
  /** Particles of what is selected are shown right away. */
  private preview() { const { ed } = this.d, now: ParticleSystem[] = []; if (!ed.playing) for (const g of ed.picked) if (!g._dead) for (const x of g._tree()) for (const c of x._components) if (c instanceof ParticleSystem && c._on) now.push(c); for (const p of this.moving) if (!now.includes(p) && !p._dead && !ed.playing) { p.Stop(); p.Clear(); } for (const p of now) if (!this.moving.includes(p)) { p.Clear(); p.Play(); } this.moving = now; }

  // --- what is drawn in front of it ------------------------------------------------------------------------------------

  private gizmo(): Gizmo | null {
    const { ed } = this.d, all = this.tops(); if (!all.length || all.some(t => this.graphic(t._go))) return null; let at = Vector3.zero; for (const t of all) at = plus(at, t.position, 1 / all.length); const main = ed.picked.at(-1)!._t; return { tool: this.settings.tool, at, turn: this.settings.local || this.settings.tool === 'size' ? main.rotation : Quaternion.identity };
  }
  /** The selected objects that aren't inside of another one that is selected. */
  private tops(): Transform[] { const all = this.d.ed.picked.filter(g => !g._dead).map(g => g._t); return all.filter(t => !all.some(o => o !== t && t.IsChildOf(o))); }
  private graphic(g: GameObject): Graphic | null { return g._components.find(c => c instanceof Graphic) as Graphic | undefined ?? null; }
  /** Its frame in pixels of the page. */
  private box(g: Graphic) { const k = uiScale(), r = g._rect(); return { x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k }; }

  private paint(eye: View | null) {
    const c = this.glass.getContext('2d')!, [w, height] = this.size, k = this.glass.width / w, { ed } = this.d, lens = this.lens(); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, height); c.lineJoin = 'round';
    for (const g of ed.engine.scene.objects()) { const look = g.activeInHierarchy && iconOf(g); if (!look) continue; const p = toScreen(lens, g._t.position); if (p.depth <= 0.3 || p.x < -20 || p.y < -20 || p.x > w + 20 || p.y > height + 20) continue; const on = ed.picked.includes(g); c.globalAlpha = on ? 1 : Math.max(0.35, Math.min(0.92, 30 / p.depth)); c.fillStyle = 'rgba(20,22,26,.55)'; c.beginPath(); c.arc(p.x, p.y, 13, 0, 7); c.fill(); drawIcon(c, look, p.x, p.y, 17, on ? '#ffb45e' : '#eef0f3'); } c.globalAlpha = 1;
    if (this.aim?.at && this.aim.hit !== undefined) this.landing(c, lens, this.aim.at, this.aim.hit?.normal ?? Vector3.up);
    for (const g of ed.picked) { const u = !g._dead && this.graphic(g); if (!u) continue; const r = this.box(u); c.strokeStyle = '#ff9b3d'; c.lineWidth = 1.5; c.strokeRect(r.x, r.y, r.width, r.height); if (ed.picked.length === 1) for (const x of [0, 0.5, 1]) for (const y of [0, 0.5, 1]) if (x !== 0.5 || y !== 0.5) { c.fillStyle = '#fff'; c.fillRect(r.x + r.width * x - 3, r.y + r.height * y - 3, 6, 6); c.strokeRect(r.x + r.width * x - 3, r.y + r.height * y - 3, 6, 6); } }
    const g = this.gizmo(); if (g) for (const s of shapesOf(g, lens)) this.handle(c, s);
    if (this.frame) { const [a, b, x, y] = this.frame; c.fillStyle = 'rgba(106,169,240,.16)'; c.strokeStyle = '#6aa9f0'; c.lineWidth = 1; c.fillRect(a, b, x - a, y - b); c.strokeRect(a + 0.5, b + 0.5, x - a, y - b); }
    if (eye) { const r = eye.rect, x = r.x * w, y = (1 - r.y - r.height) * height, name = ed.picked.at(-1)!._name; c.strokeStyle = '#16181b'; c.lineWidth = 3; c.strokeRect(x, y, r.width * w, r.height * height); c.font = '12px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif'; const text = `What ${name} sees`, wide = Math.min(r.width * w, c.measureText(text).width + 14); c.fillStyle = 'rgba(22,24,27,.82)'; c.fillRect(x, y, wide, 20); c.fillStyle = '#d4d8de'; c.fillText(text, x + 7, y + 14, r.width * w - 14); }
    this.cross(c, w);
  }
  private handle(c: CanvasRenderingContext2D, s: Shape) {
    const hot = this.hot === s.part, color = hot ? HOT : COLORS[s.part], plane = s.part.length === 2, path = (p: Point[]) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); }; for (const l of s.lines) { path(l); c.strokeStyle = 'rgba(18,20,23,.55)'; c.lineWidth = plane ? 2.5 : hot ? 5.5 : 4.5; c.stroke(); c.strokeStyle = color; c.lineWidth = plane ? 1 : hot ? 3.2 : 2.3; c.stroke(); }
    if (s.solid.length) { path(s.solid); c.closePath(); c.fillStyle = color; c.globalAlpha = plane ? hot ? 0.6 : 0.3 : 1; c.fill(); c.globalAlpha = 1; if (!plane) { c.strokeStyle = 'rgba(18,20,23,.55)'; c.lineWidth = 1; c.stroke(); } }
  }
  /** A ring where something will stand. */
  private landing(c: CanvasRenderingContext2D, l: Lens, at: Vector3, n: Vector3) { const a = (Math.abs(n.y) > 0.9 ? Vector3.Cross(n, Vector3.right) : Vector3.Cross(n, Vector3.up)).normalized, b = Vector3.Cross(n, a); c.beginPath(); for (let i = 0; i <= 36; i++) { const t = i / 18 * Math.PI, p = toScreen(l, plus(plus(at, a, Math.cos(t) * 0.5), b, Math.sin(t) * 0.5)); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); } c.strokeStyle = HOT; c.lineWidth = 2; c.stroke(); }
  private ends() { const q = Quaternion.Inverse(this.camera.turn); return ([['x', 1, 0, 0], ['y', 0, 1, 0], ['z', 0, 0, 1], ['-x', -1, 0, 0], ['-y', 0, -1, 0], ['-z', 0, 0, -1]] as const).map(([side, x, y, z]) => { const p = Quaternion._rotate(q, v(x, y, z)); return { side, x: p.x * CROSS.r, y: -p.y * CROSS.r, z: p.z }; }).sort((a, b) => b.z - a.z); }
  /** Which way is up, to the right and forward. A click looks from there. */
  private cross(c: CanvasRenderingContext2D, w: number) {
    const x = w - CROSS.x, y = CROSS.y; c.textAlign = 'center'; c.font = '700 10px "Segoe UI",system-ui,sans-serif'; if (this.side) { c.fillStyle = 'rgba(20,22,26,.4)'; c.beginPath(); c.arc(x, y, CROSS.r + 12, 0, 7); c.fill(); }
    for (const e of this.ends()) { const k = e.side.at(-1) as 'x' | 'y' | 'z', front = e.side.length === 1, hot = this.side === e.side; c.strokeStyle = c.fillStyle = hot ? HOT : COLORS[k]; if (front) { c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + e.x, y + e.y); c.stroke(); } c.beginPath(); c.arc(x + e.x, y + e.y, front ? 8 : 5.5, 0, 7); c.globalAlpha = front || hot ? 1 : 0.45; c.fill(); c.globalAlpha = 1; if (front) { c.fillStyle = '#16181b'; c.fillText(k.toUpperCase(), x + e.x, y + e.y + 3.5); } } c.textAlign = 'left';
  }
  private sideAt([x, y]: Point) { const a = x - this.size[0] + CROSS.x, b = y - CROSS.y; if (Math.hypot(a, b) > CROSS.r + 12) return null; return this.ends().reverse().find(e => Math.hypot(e.x, e.y) > 6 && Math.hypot(a - e.x, b - e.y) < 10)?.side ?? 'middle'; } // an end in front of the middle is where one looks from already
  private quiet = 0; private tell(text: string, stay = false) { say(this.tag, text); this.tag.hidden = !text; clearTimeout(this.quiet); if (!stay) this.quiet = window.setTimeout(() => { this.tag.hidden = true; }, 900); }

  // --- the mouse ---------------------------------------------------------------------------------------------------------

  private at(e: MouseEvent): Point { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  private part(p: Point): Part | null { const g = this.gizmo(); return g ? partAt(shapesOf(g, this.lens()), ...p) : null; }
  private gripOn(p: Point): [Graphic, Grip] | null { const { picked } = this.d.ed; for (const g of picked) { const u = !g._dead && this.graphic(g), grip = u && gripAt(this.box(u), ...p); if (u && grip) return [u, picked.length > 1 ? 'all' : grip]; } return null; }
  private over(e: PointerEvent) {
    if (this.mode !== 'scene' || this.pull || e.buttons) return; const p = this.at(e), was = `${this.hot} ${this.side}`; this.side = this.sideAt(p); this.hot = this.side ? null : this.part(p); const u = !this.side && !this.hot && this.settings.tool !== 'view' && this.gripOn(p); this.el.style.cursor = this.side || this.hot ? 'pointer' : u ? CURSORS[u[1]] : this.settings.tool === 'view' ? 'grab' : ''; if (was !== `${this.hot} ${this.side}`) this.dirty();
  }
  private down(e: PointerEvent) {
    if (this.mode !== 'scene') return; e.preventDefault(); this.el.focus({ preventScroll: true }); const p = this.at(e), { camera } = this, { ed } = this.d; let [x, y] = p, far = false; const each = (f: (dx: number, dy: number, e: PointerEvent) => void) => (m: PointerEvent) => { const [a, b] = this.at(m); if (!far && Math.hypot(a - p[0], b - p[1]) < 4) return; far = true; f(a - x, b - y, m); x = a; y = b; this.dirty(); };
    if (e.button === 1 || !e.button && this.settings.tool === 'view' && !e.altKey && !this.sideAt(p)) { hold(e, each((a, b) => { camera.pan(a, b, this.size[1]); this.changed(); }), undefined, 'grabbing'); return; }
    if (e.button === 2) { this.fly(e, each, () => far); return; } if (e.button) return; if (e.altKey) { hold(e, each((a, b) => { camera.orbit(a, b); this.changed(); }), undefined, 'grabbing'); return; }
    const side = this.sideAt(p); if (side) { if (side === 'middle') { camera.flat = !camera.flat; this.tell(camera.flat ? 'Without perspective' : 'With perspective'); } else camera.lookFrom(side as 'x'); this.changed(); this.dirty(); return; }
    const part = this.part(p), g = this.gizmo(); if (part && g) { this.drag(e, new Drag(g, part, this.lens(), ...p), g, part); return; } const u = this.gripOn(p); if (u && !e.shiftKey && !ctrl(e)) { this.resize(e, ...u); return; }
    // A click selects what is there, pulling a frame selects everything in it.
    const more = e.shiftKey || ctrl(e); hold(e, m => { const q = this.at(m); if (!far && Math.hypot(q[0] - p[0], q[1] - p[1]) < 5) return; far = true; this.frame = [...p, ...q]; this.dirty(); }, m => {
      const f = this.frame; this.frame = null; this.dirty(); if (!m) return; if (!f) { const g = this.what(p), now = ed.picked; if (!g) { if (!more) ed.pick([]); } else if (more) ed.pick(now.includes(g) ? now.filter(x => x !== g) : [...now, g]); else ed.pick([g]); return; }
      const found = [...new Set(within(ed.engine.scene, this.lens(), ...f).map(g => placedIn(g) ?? g))]; ed.pick(more ? [...new Set([...ed.picked, ...found])] : found);
    });
  }
  /** With the right button held: look around, and fly with the keys. Without moving it is a menu. */
  private fly(e: PointerEvent, each: (f: (dx: number, dy: number, e: PointerEvent) => void) => (m: PointerEvent) => void, far: () => boolean) {
    const { ed } = this.d; this.flying = true; let flew = false; hold(e, each((a, b) => { this.camera.look(a, b); this.changed(); }), up => {
      flew ||= this.held.size > 0; this.flying = false; this.held.clear(); if (!up || far() || flew) return; const g = this.what(this.at(up)); if (g && !ed.picked.includes(g)) ed.pick([g]); menu({ x: up.clientX, y: up.clientY }, g ? objectItems(this.d) : [...thingItems(this.d), '-', { text: 'Paste', key: 'Ctrl+V', do: () => ed.paste() }]);
    });
  }
  /** The object at a place on the page: first what is on the screen, then the icons, then what is behind. */
  private what(p: Point): GameObject | null {
    const { ed } = this.d, { scene } = ed.engine, lens = this.lens(); if (this.settings.screen && !ed.inPrefab) { const u = elementAt(ed.engine, ...p); if (u) return chosen(u._go, ed.picked); } let best: GameObject | null = null, near = 15;
    for (const g of scene.objects()) { if (!g.activeInHierarchy || !iconOf(g)) continue; const s = toScreen(lens, g._t.position), d = Math.hypot(s.x - p[0], s.y - p[1]); if (s.depth > 0.3 && d < near) { near = d; best = g; } } const hit = best ?? hitBy(scene, rayAt(lens, ...p))?.object; return hit ? chosen(hit, ed.picked) : null;
  }

  private drag(e: PointerEvent, d: Drag, g: Gizmo, part: Part) {
    const { ed } = this.d, tool = g.tool as 'move' | 'turn' | 'size', all = this.tops().map(t => ({ t, at: t.position, turn: t.rotation, size: t.localScale, own: { p: t.localPosition, r: t.localEulerAngles } })); this.hot = part; let done = false, any = false;
    const back = () => { for (const o of all) { o.t.localPosition = o.own.p; o.t.localEulerAngles = o.own.r; o.t.localScale = o.size; } }, end = () => { done = true; this.pull = null; this.hot = null; this.tell(''); this.dirty(); }; this.pull = { cancel: () => { if (done) return; back(); end(); } };
    hold(e, m => {
      if (done) return; const p = this.at(m), snap = this.settings.snap !== ctrl(m), c = d.move(...p, snap ? STEP[tool] : 0); any = true; for (const o of all) this.apply(tool, o, g, c);
      const s = c.shift, k = c.stretch, n = part === 'all' ? [k.x] : [part === 'x' ? k.x : part === 'y' ? k.y : k.z], one = part.length === 1 ? { x: s.x, y: s.y, z: s.z }[part as 'x'] : 0; this.tell(tool === 'turn' ? `${tidy(c.angle, 10)}°` : tool === 'size' ? `× ${tidy(n[0], 100)}` : part.length === 1 && !this.settings.local ? `${part.toUpperCase()} ${one < 0 ? '−' : '+'}${Math.abs(one).toFixed(2)} m` : `${Math.hypot(s.x, s.y, s.z).toFixed(2)} m`, true); this.dirty();
    }, up => { if (done) return; end(); if (!up) back(); else if (any) ed.commit({ move: 'Move', turn: 'Turn', size: 'Change the size' }[tool]); }, 'grabbing');
  }
  private apply(tool: 'move' | 'turn' | 'size', o: { t: Transform; at: Vector3; turn: Quaternion; size: Vector3 }, g: Gizmo, c: Change) {
    const { t } = o; if (tool === 'size') { t.localScale = tidied(v(o.size.x * c.stretch.x, o.size.y * c.stretch.y, o.size.z * c.stretch.z)); return; }
    if (tool === 'move') { t.position = plus(o.at, c.shift); t.localPosition = tidied(t.localPosition); return; } t.position = plus(g.at, Quaternion._rotate(c.spin, plus(o.at, g.at, -1))); t.localPosition = tidied(t.localPosition); t.rotation = Quaternion.op_Multiply(c.spin, o.turn) as Quaternion; t.localEulerAngles = tidied(t.localEulerAngles, 1e3);
  }
  /** Something on the screen of the game. */
  private resize(e: PointerEvent, u: Graphic, grip: Grip) {
    const { ed } = this.d, p = this.at(e), all = ed.picked.map(g => this.graphic(g)).filter((x): x is Graphic => !!x).filter((x, _, l) => !l.some(o => o !== x && x._go._t.IsChildOf(o._go._t))).map(g => ({ g, was: { anchor: g.anchor, position: g.position.$clone(), size: g.size.$clone() }, is: g._rect() })); let far = false, done = false;
    const back = () => { for (const o of all) { o.g.position = o.was.position; o.g.size = o.was.size; } }, end = () => { done = true; this.pull = null; this.tell(''); this.dirty(); }; this.pull = { cancel: () => { if (!done) { back(); end(); } } };
    hold(e, m => {
      const q = this.at(m); if (done || !far && Math.hypot(q[0] - p[0], q[1] - p[1]) < 3) return; far = true; const k = uiScale(); for (const o of all) { const n = pulled(o.was, o.is, grip, (q[0] - p[0]) / k, (q[1] - p[1]) / k, this.settings.snap !== ctrl(m) ? 10 : 1); o.g.position = new Vector2(n.position.x, n.position.y); o.g.size = new Vector2(n.size.x, n.size.y); }
      const r = u._rect(); this.tell(grip === 'all' ? `${tidy(u.position.x, 10)}, ${tidy(u.position.y, 10)}` : `${Math.round(r.width)} × ${Math.round(r.height)}`, true); this.dirty();
    }, up => { if (done) return; end(); if (!up) back(); else if (far) ed.commit(grip === 'all' ? 'Move' : 'Change the size'); else { const g = this.what(p); if (g) ed.pick([g]); } }, CURSORS[grip]);
  }
  /** Something is being pulled: the Inspector should follow. */
  get busy() { return !!this.pull; }

  // --- the keyboard ---------------------------------------------------------------------------------------------------------

  private key(e: KeyboardEvent) {
    if (this.mode !== 'scene') return; if (e.key === 'Escape' && this.pull) { this.pull.cancel(); e.stopPropagation(); return; } if (ctrl(e) || e.altKey) return; if (e.code === 'ShiftLeft' || FLY[e.code] && (this.flying || e.code.startsWith('Arrow'))) { this.held.add(e.code); e.preventDefault(); e.stopPropagation(); return; }
    const tool = ({ KeyQ: 'view', KeyW: 'move', KeyE: 'turn', KeyR: 'size' } as Record<string, Tool>)[e.code]; if (tool) { this.set('tool', tool); e.preventDefault(); e.stopPropagation(); } else if (e.code === 'KeyF') { this.look(); e.preventDefault(); e.stopPropagation(); }
  }
  /** Every scene and every prefab has its own place to look from. What is opened for the first time is shown as a whole. */
  private arrive() {
    const { ed } = this.d, { camera, places } = this; if (ed.doc === this.here) return; if (this.here) places.set(this.here, camera.save()); const first = !this.here, was = places.get(ed.doc); this.here = ed.doc; if (was) camera.restore(was); else if (!first) { this.look(); camera.restore(camera.save()); }
  }
  private here = ''; private readonly places = new Map<string, unknown>();
  /** Goes to what is selected, or shows everything. */
  look() { const { ed } = this.d, [w, height] = this.size, all = ed.picked.filter(g => !g._dead && !this.graphic(g)), list = all.length ? all : ed.engine.scene.roots.filter(g => !iconOf(g) && !this.graphic(g)), b = boundsOf(list) ?? new Bounds(Vector3.zero, v(9, 9, 9)); this.camera.frame(b, w / height); this.changed(); this.dirty(); }

  // --- dropping files into the scene --------------------------------------------------------------------------------------------

  private carry(l: Load, e: PointerEvent): boolean {
    const { ed } = this.d; this.aim = null; this.dirty(); if (this.mode !== 'scene' || l.kind !== 'files') return false; const p = this.at(e), ids = l.list as string[], solid = ids.some(id => /\.(prefab|glb|obj)$/i.test(ed.project.record(id)?.path ?? '')), lens = this.lens(), hit = hitBy(ed.engine.scene, rayAt(lens, ...p));
    if (solid) { this.aim = { hit, at: hit?.point ?? this.floor(lens, p), on: null }; return true; } const on = this.what(p); this.aim = { hit: null, at: null, on }; return !!on && ids.some(id => /\.(cs|mat|physmat|png|jpe?g|webp|sound|wav|mp3|ogg|m4a|flac|blocks)$/i.test(ed.project.record(id)?.path ?? ''));
  }
  /** Where nothing is, things land on the floor at height 0, or in front of the camera. */
  private floor(l: Lens, p: Point): Vector3 { const r = rayAt(l, ...p), d = r.direction.normalized, t = -r.origin.y / d.y; return Math.abs(d.y) > 0.02 && t > 0 && t < this.camera.distance * 12 + 40 ? r.GetPoint(t) : r.GetPoint(this.camera.distance); }
  private drop(l: Load, e: PointerEvent) {
    const { ed } = this.d; this.carry(l, e); const { aim } = this; this.aim = null; if (!aim) return; let at = aim.at; const n = aim.hit?.normal ?? Vector3.up; for (const id of l.list as string[]) {
      const path = ed.project.record(id)?.path ?? ''; if (/\.(prefab|glb|obj)$/i.test(path)) { if (!at) continue; const put = at; ed.change(`Place ${l.text}`, () => { const g = ed.place(id, tidied(put, 100)); if (!g) return; const b = boundsOf([g]); if (!b || g._components.some(c => c instanceof AudioSource)) return; const c = b.center, s = b.extents, low = (c.x - put.x) * n.x + (c.y - put.y) * n.y + (c.z - put.z) * n.z - Math.abs(s.x * n.x) - Math.abs(s.y * n.y) - Math.abs(s.z * n.z); if (low < -1e-3) g.transform.position = tidied(plus(g.transform.position, n, -low), 1e3); at = plus(put, Vector3.right, s.x * 2 + 0.5); }); } else if (aim.on) ed.giveFile(id, aim.on);
    } this.el.focus({ preventScroll: true });
  }

  /** A small picture of the scene, as the game's own camera sees it. `here`: as this window sees it. */
  snapshot(w: number, height: number, here = false): string | null {
    const { canvas } = this.stage.painter.gpu, { scene } = this.d.ed.engine, c = scene.all(Camera)[0], v: View = c && !this.d.ed.inPrefab && !here ? { ...c._view(w / height), rect: new Rect(0, 0, 1, 1) } : this.camera.view(w / height); if (canvas.width < 64 || canvas.height < 64) return null; try { this.stage.painter.draw(scene, { views: [v] }); const out = h('canvas', { width: w, height }), x = out.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, w, height); this.dirty(); return out.toDataURL('image/webp', 0.8); } catch { return null; }
  }

  // --- for the tests ------------------------------------------------------------------------------------------------------------------

  private page([x, y]: Point): Point { const r = this.el.getBoundingClientRect(); return [r.left + x, r.top + y]; }
  /** Where to take hold of a handle, in pixels of the page. */
  grip(part: Part): Point | null { const g = this.gizmo(), s = g && shapesOf(g, this.lens()).find(s => s.part === part); return s ? this.page(s.grip) : null; }
  /** Where a place in the world is on the page. */
  where(x: number, y: number, z: number): Point { const s = toScreen(this.lens(), v(x, y, z)); return this.page([s.x, s.y]); }
}
