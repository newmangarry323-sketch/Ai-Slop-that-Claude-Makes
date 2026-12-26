// The engine: holds the project and the scene that is open, and runs the game frame by frame.
import type { ScriptType } from '../csharp/compiler';
import { type Class, describeError, loopClock, type ScriptError } from '../csharp/index';
import type { FieldInfo } from '../csharp/compiler';
import { iter } from '../csharp/runtime';
import { Component, isScript, type MonoBehaviour } from './component';
import { Routines, Timers } from './coroutine';
import { type ObjectData, prefabData, Reader, readSettings, type SceneData, serializeScene } from './files';
import { GameObject } from './gameobject';
import { Gizmos } from './gizmos';
import { Life, send } from './life';
import type { DebugLine, LogEntry } from './log';
import { type Cls, EngineObject, isA, type Kind, state } from './object';
import { Prefs, type Store } from './prefs';
import { plainName, type Project } from './project';
import { describe, engineClass, engineComponent, infoOf, type TypeInfo, type ComponentInfo } from './registry';
import { AsyncOperation, SceneManager } from './scenes';
import { type Loop, Scene } from './scene';
import { Clock } from './time';

/** A part of the engine that takes part in every frame: input, physics, sound… */
export interface System {
  /** A scene was built, or play started. */
  begin?(): void;
  /** Play starts, with a new clock. */
  reset?(): void;
  /** Before anything else in a frame. */
  early?(dt: number): void;
  /** Before FixedUpdate. */
  before?(): void;
  /** After FixedUpdate. */
  fixed?(dt: number): void;
  /** Before Update. `part`: how far this picture is between the last two fixed steps, from 0 to 1. */
  between?(part: number): void;
  /** After Update. */
  update?(dt: number): void;
  /** After LateUpdate. */
  late?(dt: number): void;
  /** The scene is about to go away. */
  end?(): void;
}
interface Events { log: (l: LogEntry) => void; quit: () => void; break: () => void; scene: () => void }
export interface Options { store?: Store | null; /** The editor is around the game. */ editing?: boolean }

export class Engine {
  /** Every engine gets one of each of these. */
  static readonly parts: (new (e: Engine) => System)[] = [];
  readonly clock = new Clock();
  readonly life = new Life(this);
  readonly routines = new Routines(this);
  readonly timers = new Timers(this);
  readonly systems: System[] = [];
  private readonly byClass = new Map<unknown, System>();
  readonly prefs: Prefs;
  readonly editing: boolean;
  scene: Scene;
  playing = false;
  /** When the scene that is open now was loaded. */
  loadedAt = 0;
  /** Lines from Debug.DrawLine. */
  lines: DebugLine[] = [];
  lastLog: LogEntry | null = null;
  private readonly listeners: { [K in keyof Events]?: Events[K][] } = {};
  private scripts = new Map<string, TypeInfo>();
  /** Every class of the scripts, also those that are no components. */
  private classes = new Map<string, Class>();
  /** The scene as it was before play started. */
  private before: { data: SceneData; name: string; asset: string } | null = null;
  private next: { asset: string; op: AsyncOperation } | null = null;

  constructor(readonly project: Project, options: Options = {}) {
    state.engine = this; this.editing = !!options.editing; this.prefs = new Prefs(options.store ?? null, 'slopworks:' + project.settings.title); this.scene = new Scene(this);
    for (const C of Engine.parts) { const s = new C(this); this.byClass.set(C, s); this.systems.push(s); }
  }
  /** One of its systems, by class. */
  part<S extends System>(C: new (e: Engine) => S): S { return this.byClass.get(C) as S; }

  // --- news --------------------------------------------------------------------------

  on<K extends keyof Events>(what: K, f: Events[K]) { (this.listeners[what] ??= [] as never).push(f); }
  emit<K extends keyof Events>(what: K, ...a: Parameters<Events[K]>) { for (const f of this.listeners[what] ?? []) (f as (...a: unknown[]) => void)(...a); }
  log(level: LogEntry['level'], text: string, object: EngineObject | null = null, at?: { file: string; line: number; stack: string }) {
    const w = at ?? describeError(new Error()); this.lastLog = { level, text, file: w.file, line: w.line, stack: w.stack, object }; this.emit('log', this.lastLog);
  }
  warn(text: string, object: EngineObject | null = null) { this.log('warning', text, object); }
  /** A mistake in a script. */
  fail(e: unknown, object: EngineObject | null) {
    const d = describeError(e), off = d.type === 'EndlessLoopException' && object instanceof Component && isScript(object) && object.enabled ? object : null; this.log('error', `${d.type}: ${d.type === 'NullReferenceException' && this.empty(d, object) || d.message}${off ? ' The script is switched off now, so that the rest can go on.' : ''}`, object, d);
    if (off) off.enabled = false; // or everything would stand still again with the next picture
  }
  /** Most of the time, something is null because nobody filled in a field. This looks for one in the line where the script stumbled. (Finished games don't carry the lines.) */
  private empty(d: ScriptError, object: EngineObject | null): string {
    const info = object instanceof Component ? infoOf(object) : null; if (!info || info.script !== d.file) return ''; const line = (this.project.at(d.file)?.text ?? '').split('\n')[d.line - 1]?.replace(/\/\/.*/, '') ?? '', values = object as unknown as Record<string, unknown>;
    for (const { name, js, type: t } of info.fields) {
      const v = values[js], lone = t.k === 'ref' && v == null, gap = t.k === 'list' && t.of.k === 'ref' && v != null && Array.from(iter(v)).some(x => x == null);
      if ((lone || gap) && new RegExp(`(?<![\\w.])(this\\.)?${name}\\b`).test(line)) return `“${name}” of ${info.name} ${lone ? 'is empty' : 'has an empty place'}. Fill it in the Inspector, on the object “${(object as Component)._go?._name ?? ''}”.`;
    } return '';
  }

  // --- what there is --------------------------------------------------------------------

  /** Tells the engine about the project's scripts, after they were compiled. */
  setScripts(types: ScriptType[], classes: Map<string, Class>) {
    this.scripts = new Map(); this.classes = classes;
    for (const t of types) { const cls = classes.get(t.id) as unknown as Cls | undefined; if (!cls) continue; const info = { ...t, script: t.file, cls } as TypeInfo & { fields: FieldInfo[] }; describe(cls, info); this.scripts.set(t.id, info); }
  }
  scriptTypes(): TypeInfo[] { return [...this.scripts.values()]; }
  private script(id: string, file?: string): TypeInfo | null { const t = this.scripts.get(id); if (t && (!file || t.script === file)) return t; const inFile = [...this.scripts.values()].filter(x => x.script === file); return inFile.length === 1 ? inFile[0] : t ?? null; }
  /** For a component in a file. A script is found by its file as well, for when its class got another name. */
  componentInfo(id: string, file?: string): ComponentInfo | null { const t = file ? this.script(id, file) : engineComponent(id); return t && t.cls.prototype instanceof Component ? t as ComponentInfo : null; }
  assetInfo(id: string, file?: string): TypeInfo | null { const t = this.script(id, file); return t && !(t.cls.prototype instanceof Component) ? t : null; }
  /** A class by the name it has in scripts. */
  kind(name: string): Cls | null { const t = this.scripts.get(name) ?? [...this.scripts.values()].find(x => x.name === name); return t?.cls ?? (this.classes.get(name) as unknown as Cls | undefined) ?? engineClass(name); }
  isKind(o: EngineObject, kind: Kind): boolean { return isA(o, kind) || o instanceof GameObject && this.partOf(o, kind) !== null; }
  private partOf(g: GameObject, kind: Kind) { return g._components.find(c => isA(c, kind)) ?? null; }
  /** The object as a field of this type wants it: a field for a Rigidbody can be given an object that has one. */
  fit(o: EngineObject, type: string): EngineObject | null {
    const C = this.kind(type); if (!C) return null; if (o instanceof C) return o;
    const g = o instanceof GameObject ? o : o instanceof Component ? o._go : null; return g && (g instanceof C ? g : this.partOf(g, C));
  }

  // --- opening scenes ---------------------------------------------------------------------

  /** Opens a scene for editing. `null` gives an empty one. */
  open(data: SceneData | null, name = '', asset = '') { if (this.playing) this.finish(); this.playing = false; this.before = null; this.clear(); this.build(data, name, asset); }
  /** Starts to play: the scene that is open, or this one. */
  play(data?: SceneData, name = this.scene.name, asset = this.scene._asset) {
    if (this.playing) this.stop();
    data ??= serializeScene(this.scene); this.before = { data, name, asset };
    this.clear(); this.project.forget(); this.restart(); this.playing = true; this.build(data, name, asset);
  }
  /** Back to editing, with everything as it was before. */
  stop() {
    if (!this.playing) return;
    this.tell('OnApplicationQuit'); this.finish(); this.playing = false; this.project.forget(); const b = this.before; this.before = null; this.clear(); this.build(b?.data ?? null, b?.name, b?.asset);
  }
  /** Starts a finished game. */
  start(asset: string) { const r = this.project.record(asset), data = r && this.sceneFile(asset); if (!r || !data) throw new Error('This game has no scene to start with.'); this.clear(); this.restart(); this.playing = true; this.build(data, plainName(r.path), asset); }
  private restart() { Object.assign(this.clock, new Clock()); this.loadedAt = 0; this.lines = []; SceneManager.sceneLoaded = null; loopClock.start = performance.now(); for (const s of this.systems) s.reset?.(); }
  /** Ends every script. */
  private finish() { loopClock.start = performance.now(); for (const g of [...this.scene.roots]) this.life.destroy(g); this.prefs.save(); }
  private clear(stay: GameObject[] = []) {
    for (const s of this.systems) s.end?.();
    for (const g of [...this.scene.roots]) if (!stay.includes(g)) this.life.destroy(g);
    if (!stay.length) { this.life.clear(); this.routines.clear(); this.timers.clear(); } this.next = null;
  }
  private build(data: SceneData | null, name = '', asset = '', stay: GameObject[] = []) {
    const old = this.scene, s = this.scene = new Scene(this); s.name = name; s._asset = asset;
    const r = new Reader(this), tops = (data?.objects ?? []).map(o => r.object(o, null)); r.finish(); readSettings(s, data?.settings ?? {}, r); s.lastId = r.highest;
    for (const s of this.systems) s.begin?.();
    for (const g of stay) { old._unroot(g); s._root(g); for (const x of g._tree()) for (const c of x._components) if (c._on) { old._uncount(c); s._count(c); } }
    for (const g of tops) s._root(g);
    this.life.update(...tops); this.loadedAt = this.clock.time; this.emit('scene');
  }
  private sceneFile(asset: string): SceneData | null { const r = this.project.record(asset); try { return JSON.parse(r?.text ?? 'null') as SceneData | null; } catch { this.warn(`'${r?.path}' is damaged and can't be read.`); return null; } }
  /** Changes to another scene at the start of the next frame. */
  change(asset: string): AsyncOperation { const op = new AsyncOperation(); this.next = { asset, op }; return op; }
  private changeNow() {
    const { asset, op } = this.next!, data = this.sceneFile(asset), stay = this.scene.roots.filter(g => g._stays), name = plainName(this.project.record(asset)?.path ?? ''); this.next = null; if (!data) return;
    this.clear(stay); this.build(data, name, asset, stay); op.isDone = true;
    try { SceneManager.sceneLoaded?.(this.scene, 0); } catch (e) { this.fail(e, null); }
  }

  /** Puts a prefab into a scene, connected to its file. */
  place(prefab: string, scene: Scene, parent: GameObject | null = null): GameObject {
    const base = prefabData(this, prefab), r = new Reader(this), d: ObjectData = { id: String(++scene.lastId), prefab, position: base?.position ?? [0, 0, 0], rotation: base?.rotation ?? [0, 0, 0] }, g = r.object(d, parent?._t ?? null); r.finish();
    if (!parent) scene._root(g); else g._enter(scene); this.life.update(g); return g;
  }

  /** What scripts draw to be seen in the editor. `selected`: the objects that are selected there. */
  gizmos(selected: Iterable<GameObject>): DebugLine[] {
    const out: DebugLine[] = [], chosen = new Set<GameObject>(); for (const g of selected) for (const k of g._tree()) chosen.add(k);
    const draw = (s: MonoBehaviour, message: string) => { Gizmos._begin(out); send(this, s, message); }; loopClock.start = performance.now();
    for (const s of this.scene.loops.OnDrawGizmos.slice()) if (s._on) draw(s, 'OnDrawGizmos');
    for (const g of chosen) for (const c of g._components) if (isScript(c) && c._on) draw(c, 'OnDrawGizmosSelected');
    Gizmos._begin(null); return out;
  }

  // --- running ---------------------------------------------------------------------------------

  /** Calls a message on every script that has it. */
  loop(message: Loop) {
    for (const s of this.scene.loops[message].slice()) { if (!s._on) continue; if (!s._started) this.life.begin(s); if (s._on) send(this, s, message); }
  }
  /** Calls a message on every script that is switched on, and keeps what they save. For what happens outside of frames, like leaving the page. */
  tell(message: string, value?: unknown) {
    if (!this.playing) return; loopClock.start = performance.now();
    for (const g of [...this.scene.objects()]) if (g._active) for (const c of g._components.slice()) if (isScript(c) && c._on) send(this, c, message, value);
    this.prefs.save();
  }
  /** One picture's worth of game. `dt`: seconds since the last one. */
  frame(dt: number) {
    if (!this.playing) return;
    const c = this.clock; loopClock.start = performance.now();
    if (this.next) this.changeNow();
    c.advance(dt); this.lines = this.lines.filter(l => l.until >= c.time);
    for (const s of this.systems) s.early?.(c.delta);
    this.life.beginAll();
    while (c.next()) { for (const s of this.systems) s.before?.(); this.loop('FixedUpdate'); for (const s of this.systems) s.fixed?.(c.fixed); this.routines.step('fixed'); c.endFixed(); }
    for (const s of this.systems) s.between?.(c.between);
    this.loop('Update'); this.timers.step(); this.routines.step('update');
    for (const s of this.systems) s.update?.(c.delta);
    this.loop('LateUpdate');
    for (const s of this.systems) s.late?.(c.delta);
    this.routines.step('end'); this.life.sweep(); this.prefs.save();
  }
}
