// Plays Slopcraft Z without a screen, for the tests in tests/slopcraft-*.test.ts. They are several files so that they can run at the same time.
import { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile, connect } from '../../src/csharp/host';
import { Engine, InputSystem, KeyCode, type LogEntry, Project, ready, setScreenSize, type Store, UiSystem } from '../../src/engine';
import { readFolder } from '../../tools/folder';
import { Paper } from '../paper';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Any = any;
await ready;
export const root = process.cwd(), folder = readFolder(join(root, 'games/slopcraft')), files = folder.assets.filter(a => a.path.endsWith('.cs')).map(a => ({ path: a.path, text: a.text! }));
export const built = compile([...files, { path: 'Probe.cs', text: readFileSync(join(root, 'tests/slopcraft/Probe.cs'), 'utf8') }]);
export const SURVIVAL = 0, ENDURANCE = 1, CREATIVE = 2, W = KeyCode.W, LEFT = KeyCode.Mouse0, RIGHT = KeyCode.Mouse1;

export let engine: Engine, input: InputSystem, logs: LogEntry[] = [], p: Any, store: Map<string, string>;
const shelf = (m: Map<string, string>): Store => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) });
export const wrong = () => logs.filter(l => l.level !== 'log').map(l => `${l.file}:${l.line} ${l.text}\n${l.stack}`);
export function open(scene = 'Scenes/World.scene', before = () => { }) {
  engine = new Engine(new Project(folder), { store: shelf(store) }); logs = []; engine.on('log', l => logs.push(l)); connect(engine, built); setScreenSize(1280, 720); input = engine.part(InputSystem); engine.part(UiSystem).surface = new Paper(); p = engine.kind('Probe'); before(); engine.start(scene); if (scene.includes('World')) until(() => p.View() === 'Play', 20);
}
beforeEach(() => { store = new Map(); });
export const frames = (n: number, dt = 0.02) => { for (let i = 0; i < n; i++) engine.frame(dt); };
export const seconds = (s: number) => frames(Math.round(s * 50));
/** Plays on until something is true, and says how long that took. */
export function until(what: () => boolean, most: number): number { for (let t = 0; t < most; t += 0.02) { if (what()) return t; engine.frame(0.02); } assert.ok(what(), `didn't happen within ${most} s: ${what}`); return most; }
export const key = (k: number, down: boolean) => input.key(k, down), tap = (k: number) => { key(k, true); frames(1); key(k, false); frames(1); };
export const hold = (k: number, s: number) => { key(k, true); seconds(s); key(k, false); frames(1); };
export const player = () => p.Player() as number[], about = (a: number, b: number, eps: number, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not about ${b}`);
/** A new game on a stone floor in the air, without creatures. */
export const TOP = 110; export function arena(mode = SURVIVAL, half = 14) { open(undefined, () => p.NewGame$int$int(mode, 5)); p.Spawning$bool(false); p.Arena$int$int(TOP, half); p.MoveTo$float$float$float(0.5, TOP, 0.5); p.EmptyBag(); p.Look$float$float(0, 0); seconds(0.5); }
/** What is written on the screen, and a click on one of those texts. */
export const said = () => (engine.part(UiSystem).surface as Paper).said, press = (text: string) => { const t = (engine.part(UiSystem).surface as Paper).texts.find(t => t.text === text); assert.ok(t, `no "${text}" in: ${said()}`); input.point(t.x + 3, 720 - t.y + 2, 0, 0); frames(1); tap(LEFT); frames(1); };
