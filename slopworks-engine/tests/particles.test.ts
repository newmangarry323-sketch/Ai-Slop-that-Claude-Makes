import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from '../src/math/index';
import { Engine, GameObject, type LogEntry, Project, serializeScene } from '../src/core/index';
import { type Material, ParticleSystem } from '../src/render/index';
import '../src/physics/index';

let engine: Engine, logs: LogEntry[] = [];
beforeEach(() => { engine = new Engine(new Project()); engine.on('log', l => logs.push(l)); logs = []; engine.play(); });
const about = (a: number, b: number, eps = 1e-6, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not about ${b}`);
const run = (seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / 0.02); i++) { engine.frame(0.02); each?.(); } };
const particles = (set: Partial<ParticleSystem>, name = 'fx') => { const p = new GameObject(name).AddComponent(ParticleSystem)!; Object.assign(p, { startLifetime: 1, startSpeed: 0, startSize: 0.1, lifetimeSpread: 0, speedSpread: 0, sizeSpread: 0, rateOverTime: 0, shape: 0 }, set); p.Clear(); return p; };
/** Where they all are, in the world. */
const where = (p: ParticleSystem) => Array.from({ length: p.particleCount }, (_, i) => p._position(i));

test('so many per second, each for as long as it lives', () => { const p = particles({ rateOverTime: 50 }); run(0.5); about(p.particleCount, 25, 2); run(2); about(p.particleCount, 50, 2); });
test('a burst at the start, and again with every loop', () => { const p = particles({ burstCount: 30, duration: 0.5, startLifetime: 0.2 }); run(0.04); assert.equal(p.particleCount, 30); run(0.3); assert.equal(p.particleCount, 0); run(0.2); assert.equal(p.particleCount, 30); });
test('without loop it ends by itself', () => { const p = particles({ rateOverTime: 50, duration: 0.5, looping: false }); run(0.4); assert.ok(p.isPlaying && p.isEmitting); run(0.3); assert.ok(p.isPlaying && !p.isEmitting); run(1); assert.ok(!p.isPlaying); assert.equal(p.particleCount, 0); });
test('afterwards its object can go away', () => { particles({ burstCount: 5, duration: 0.1, looping: false, startLifetime: 0.2, stopAction: 2 }, 'bang'); particles({ burstCount: 5, duration: 0.1, looping: false, startLifetime: 0.2, stopAction: 1 }, 'smoke'); run(1); assert.equal(GameObject.Find('bang'), null); const s = engine.scene.roots.find(g => g.name === 'smoke')!; assert.equal(s.activeSelf, false); });
test('Play, Stop, Pause, Clear, Emit', () => {
  const p = particles({ rateOverTime: 100, playOnAwake: false }); assert.equal(p.isPlaying, false); run(0.2); assert.equal(p.particleCount, 0); p.Emit(7); run(0.02); assert.equal(p.particleCount, 7); p.Play(); run(0.2); assert.ok(p.particleCount > 20); p.Pause(); const n = p.particleCount; run(1); assert.equal(p.particleCount, n); p.Play(); p.Stop(); run(0.1); assert.ok(p.particleCount > 0, 'those that are there live on'); assert.equal(p.isEmitting, false); p.Clear(); assert.equal(p.particleCount, 0);
});
test('they fly and fall', () => {
  const p = particles({ startSpeed: 5, playOnAwake: false, shape: 1, angle: 0, radius: 0, startLifetime: 10 }); p.transform.position = new Vector3(10, 20, 30); p.transform.rotation = Quaternion.LookRotation(Vector3.right); p.Emit(1); run(1); const [a] = where(p); about(a.x, 15, 0.15); about(a.y, 20, 1e-3); about(a.z, 30, 1e-3); p.Clear(); p.gravityModifier = 1; p.Emit(1); run(1); about(where(p)[0].y, 20 - 4.9, 0.2);
});
test('shapes: a ball, a cone and a box', () => {
  const p = particles({ playOnAwake: false, shape: 2, radius: 2 }); p.Emit(400); run(0.02); const r = where(p).map(a => a.magnitude); assert.ok(Math.max(...r) <= 2 + 1e-6 && Math.max(...r) > 1.8 && Math.min(...r) < 1.2); p.Clear(); p.shape = 3; p.boxSize = new Vector3(10, 2, 0); p.Emit(400); run(0.02); const b = where(p); assert.ok(b.every(a => Math.abs(a.x) <= 5 && Math.abs(a.y) <= 1 && Math.abs(a.z) < 1e-6)); assert.ok(b.some(a => a.x > 4) && b.some(a => a.x < -4));
  p.Clear(); p.shape = 1; p.angle = 30; p.radius = 0; p.startSpeed = 1; p.Emit(300); run(0.02); assert.ok(where(p).every(a => a.z > 0 && Math.hypot(a.x, a.y) / a.z <= Math.tan(Math.PI / 6) + 1e-3)); assert.ok(where(p).some(a => Math.hypot(a.x, a.y) / a.z > 0.4));
});
test('in its own space they move with it, in the world they stay behind', () => { for (const [space, x] of [[0, 5], [1, 0]]) { const p = particles({ playOnAwake: false, simulationSpace: space, startLifetime: 9 }); p.Emit(1); run(0.1); p.transform.position = new Vector3(5, 0, 0); run(0.1); about(where(p)[0].x, x, 1e-3, 'space ' + space); } });
test('never more than allowed', () => { const p = particles({ rateOverTime: 1e6, maxParticles: 200 }); run(0.5); assert.equal(p.particleCount, 200); p.maxParticles = 1e9; run(0.1); assert.ok(p.particleCount <= 20000); });
test('they change size and colour while they live', () => { const p = particles({ playOnAwake: false, startSize: 2, endSize: 0, startLifetime: 1 }); p.endColor.a = 0; p.Emit(1); run(0.5); about(p._size(0), 1, 0.05); about(p._color(0).a, 0.5, 0.05); });
test('they can bounce off things', () => {
  const g = GameObject.CreatePrimitive(3); g.transform.localScale = new Vector3(20, 1, 20); g.transform.position = new Vector3(0, -0.5, 0); const p = particles({ playOnAwake: false, collision: true, bounce: 0.5, gravityModifier: 1, startLifetime: 10 }); p.transform.position = new Vector3(0, 3, 0); p.Emit(20); let low = 1, high = 0; run(0.75); run(1, () => { for (const a of where(p)) { low = Math.min(low, a.y); high = Math.max(high, a.y); } }); assert.ok(low > -0.01, `fell through: ${low}`); assert.ok(high > 0.3 && high < 1.6, String(high)); run(4); assert.ok(where(p).every(a => a.y > -0.01 && a.y < 0.1));
});
test('its box holds all of them, for finding out whether it can be seen', () => { const p = particles({ playOnAwake: false, shape: 2, radius: 3, startSize: 1 }); p.transform.position = new Vector3(100, 0, 0); p.Emit(100); run(0.02); assert.ok(p._measure()); const b = p.bounds; assert.ok(where(p).every(a => b.Contains(a))); about(b.center.x, 100, 0.6); assert.ok(b.size.x < 8); });
test('it is saved, and has a soft round picture to start with', () => { engine.stop(); const p = particles({ rateOverTime: 12, shape: 3 }), m = p.sharedMaterial as Material; assert.equal(m.name, 'Default particle material'); assert.ok(m.mainTexture!.GetPixel(32, 32).a > 0.9 && m.mainTexture!.GetPixel(0, 0).a === 0); const d = JSON.parse(JSON.stringify(serializeScene(engine.scene))); engine.open(d); const q = engine.scene.roots[0].GetComponent(ParticleSystem)!; assert.deepEqual([q.rateOverTime, q.shape, q.sharedMaterial === m], [12, 3, true]); });
test('no time passes for it while the game stands still', () => { const p = particles({ rateOverTime: 50 }); run(0.5); const n = p.particleCount; engine.clock.scale = 0; run(1); assert.equal(p.particleCount, n); assert.deepEqual(logs, []); });
