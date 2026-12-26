import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from '../src/math/index';
import { Engine, EngineObject, GameObject, type LogEntry, MonoBehaviour, Project, serializeScene, Time } from '../src/core/index';
import { Camera, quality, QualitySettings } from '../src/render/index';
import { AudioClip, AudioListener, AudioSource, AudioSystem, PRESETS, SoundRecipe } from '../src/audio/index';

let engine: Engine, project: Project, logs: LogEntry[] = [];
beforeEach(() => { engine = new Engine(project = new Project()); engine.on('log', l => logs.push(l)); logs = []; engine.play(); AudioListener.volume = 1; });
const about = (a: number, b: number, eps = 1e-6, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not about ${b}`);
const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds / 0.02); i++) engine.frame(0.02); };
const recipe = (set: Partial<SoundRecipe>) => Object.assign(new SoundRecipe(), { attack: 0, hold: 0.5, decay: 0, ...set }), data = (r: AudioClip) => r._samples()[0];
const loud = (d: Float32Array) => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length), crossings = (d: Float32Array) => { let n = 0; for (let i = 1; i < d.length; i++) if (d[i - 1] < 0 && d[i] >= 0) n++; return n; };
/** How much of a sound is above 2000 Hz, roughly: what is left after subtracting a smoothed copy. */
const bright = (d: Float32Array) => { let low = 0, high = 0, all = 0; const k = 1 - Math.exp(-2 * Math.PI * 2000 / 44100); for (const x of d) { low += (x - low) * k; high += (x - low) ** 2; all += x * x; } return high / all; };

test('Stop brings back the volume and the picture quality from before', () => {
  engine.stop(); QualitySettings.SetQualityLevel(1); engine.play(); AudioListener.volume = 0.2; AudioListener.pause = true; QualitySettings.SetQualityLevel(0); quality.shadows = 0; engine.stop(); assert.deepEqual([AudioListener.volume, AudioListener.pause, QualitySettings.GetQualityLevel(), quality.shadows, quality.samples], [1, false, 1, 1024, 2]); engine.play(); assert.equal(QualitySettings.GetQualityLevel(), 1); engine.stop(); QualitySettings.SetQualityLevel(2);
});

// --- making sounds --------------------------------------------------------------------------

test('every kind of wave makes a sound with the right length', () => {
  for (const wave of [0, 1, 2, 3, 4]) { const r = recipe({ wave, tone: 440 }), d = data(r); about(r.length, 0.5, 0.01, 'length'); assert.equal(r.frequency, 44100); assert.ok(d.every(x => Number.isFinite(x) && Math.abs(x) <= 1), `wave ${wave}`); assert.ok(loud(d) > 0.1, `wave ${wave} is silent`); }
});
test('the pitch is right, and slides and jumps', () => {
  const f = (r: SoundRecipe, a: number, b: number) => crossings(data(r).subarray(a * 44100, b * 44100)) / (b - a);
  about(f(recipe({ wave: 0, tone: 440 }), 0, 0.5), 440, 4); const up = recipe({ wave: 0, tone: 200, slide: 12 }); about(f(up, 0, 0.1), 215, 20); about(f(up, 0.4, 0.5), 385, 25); const jump = recipe({ wave: 0, tone: 300, jump: 12, jumpTime: 0.25 }); about(f(jump, 0, 0.24), 300, 10); about(f(jump, 0.26, 0.5), 600, 10);
});
test('it swells and dies away', () => { const d = data(recipe({ wave: 0, tone: 440, attack: 0.1, hold: 0.1, decay: 0.3 })), at = (a: number) => loud(d.subarray(a * 44100, (a + 0.02) * 44100)); assert.ok(at(0) < at(0.12) / 3); assert.ok(at(0.45) < at(0.12) / 5); assert.ok(Math.abs(d.at(-1)!) < 0.01, 'ends in silence, without a click'); });
test('filters take away high or low sounds', () => {
  const plain = bright(data(recipe({ wave: 4, tone: 20000 }))), low = bright(data(recipe({ wave: 4, tone: 20000, lowPass: 400 }))), high = bright(data(recipe({ wave: 3, tone: 100, highPass: 3000 }))), saw = bright(data(recipe({ wave: 3, tone: 100 }))); assert.ok(low < plain / 5, `${low} ${plain}`); assert.ok(high > saw * 3, `${high} ${saw}`);
});
test('the same recipe always gives the same sound, another seed another one', () => { const a = data(recipe({ wave: 4 })), b = data(recipe({ wave: 4 })), c = data(recipe({ wave: 4, seed: 2 })); assert.deepEqual(a, b); assert.notDeepEqual(a, c); });
test('changing a recipe changes the sound', () => { const r = recipe({ tone: 300 }), a = data(r); assert.equal(data(r), a, 'made only once'); r.tone = 600; r._changed(); assert.notEqual(data(r), a); });
test('a sound that is meant to be repeated has no gap where it starts again', () => { const d = data(recipe({ wave: 4, tone: 3000, lowPass: 300, hold: 1, seamless: true })), jump = Math.abs(d[0] - d.at(-1)!), usual = Math.max(...Array.from({ length: 2000 }, (_, i) => Math.abs(d[i + 1] - d[i]))); assert.ok(jump <= usual * 1.5, `${jump} ${usual}`); assert.ok(loud(d.subarray(0, 2000)) > loud(d) / 4); });
test('extremes are no problem', () => { for (const set of [{ tone: 0 }, { tone: 1e9 }, { lowPass: 0 }, { lowPass: 1e9, resonance: 1 }, { hold: 0 }, { attack: 1e9 }, { echo: 1, echoTime: 0 }, { crush: 1, voice: 1, vowel: 99, tremolo: 9, vibrato: 99 }, { slide: NaN }]) { const d = data(recipe(set)); assert.ok(d.length > 0 && d.length <= 44100 * 12 && d.every(x => Number.isFinite(x) && Math.abs(x) <= 1), JSON.stringify(set)); } });
test('all presets can be heard', () => { assert.ok(Object.keys(PRESETS).length >= 8); for (const [name, make] of Object.entries(PRESETS)) { const r = new SoundRecipe(); Object.assign(r, make(() => 0.5)); const d = data(r); assert.ok(loud(d) > 0.02 && r.length > 0.02 && r.length < 6, name); } });
test('scripts can make their own sounds', () => { const c = AudioClip.Create('beep', 1000, 2, 8000); c.SetData(Array.from({ length: 2000 }, (_, i) => i % 2 ? -0.5 : 0.25), 0); about(c.length, 0.125); const [l, r] = c._samples(); assert.deepEqual([l[7], r[7]], [0.25, -0.5]); const out = new Array(4).fill(0); c.GetData(out, 10); assert.deepEqual(out, [0.25, -0.5, 0.25, -0.5]); });
test('a sound file in the project', () => {
  const r = project.add('Sounds/jump.sound', JSON.stringify({ wave: 'Square', tone: 330, hold: 0.2, attack: 0, decay: 0 })), c = project.get(r.id) as SoundRecipe; assert.ok(c instanceof AudioClip); assert.deepEqual([c.name, c.wave, c.tone], ['jump', 1, 330]); about(c.length, 0.2, 0.01);
  class Holder extends MonoBehaviour { } void Holder; assert.equal(engine.fit(c, 'AudioClip'), c); project.add('broken.sound', '{'); project.all().forEach(x => project.get(x.id)); assert.match(logs[0].text, /broken\.sound/);
});

// --- playing ------------------------------------------------------------------------------------

const source = (set: Partial<AudioSource> = {}, clip: AudioClip = recipe({ hold: 1 })) => { const g = new GameObject('radio'), s = g.AddComponent(AudioSource)!; Object.assign(s, { clip, playOnAwake: false }, set); return s; };
test('it plays to the end', () => { const s = source(); assert.equal(s.isPlaying, false); s.Play(); assert.equal(s.isPlaying, true); run(0.5); about(s.time, 0.5, 0.021); assert.equal(s.isPlaying, true); run(0.6); assert.equal(s.isPlaying, false); s.pitch = 2; s.Play(); run(0.4); assert.equal(s.isPlaying, true); run(0.2); assert.equal(s.isPlaying, false); });
test('or over and over', () => { const s = source({ loop: true }); s.Play(); run(3.3); assert.equal(s.isPlaying, true); about(s.time, 0.3, 0.05); s.loop = false; run(1); assert.equal(s.isPlaying, false); });
test('pause keeps the place, stop does not', () => { const s = source(); s.Play(); run(0.4); s.Pause(); assert.equal(s.isPlaying, false); run(1); s.UnPause(); assert.equal(s.isPlaying, true); about(s.time, 0.4, 0.03); s.Stop(); s.Play(); about(s.time, 0, 1e-6); s.time = 0.8; run(0.3); assert.equal(s.isPlaying, false); });
test('sound goes on while the game is slowed down or stopped by timeScale', () => { const s = source(); s.Play(); Time.timeScale = 0; run(0.5); about(s.time, 0.5, 0.03); });
test('it can start by itself, and ends with its object', () => {
  engine.stop(); const g = new GameObject('radio'), s = g.AddComponent(AudioSource)!; s.clip = project.get(project.add('hum.sound', '{"hold": 2}').id) as AudioClip; s.loop = true; assert.equal(s.isPlaying, false, 'not while editing'); const data = serializeScene(engine.scene); engine.play(data); const t = engine.scene.roots[0].GetComponent(AudioSource)!; run(0.1); assert.equal(t.isPlaying, true);
  t.enabled = false; assert.equal(t.isPlaying, false); t.enabled = true; assert.equal(t.isPlaying, true); GameObject.Destroy(t.gameObject); run(0.1); assert.equal(engine.part(AudioSystem).voices.length, 0);
});
test('single sounds on top of each other', () => { const s = source(), a = engine.part(AudioSystem), c = recipe({ hold: 0.3 }); for (let i = 0; i < 5; i++) s.PlayOneShot(c, 0.5); assert.equal(a.voices.length, 5); run(0.2); assert.equal(a.voices.length, 5); run(0.2); assert.equal(a.voices.length, 0); AudioSource.PlayClipAtPoint(c, new Vector3(1, 2, 3)); assert.equal(a.voices.length, 1); run(0.4); assert.equal(a.voices.length, 0); });
test('not more sounds than anyone could hear', () => { const s = source(), a = engine.part(AudioSystem), keep = source({ loop: true }); keep.Play(); for (let i = 0; i < 300; i++) s.PlayOneShot(recipe({ hold: 1 })); assert.ok(a.voices.length <= 48); assert.equal(keep.isPlaying, true); });
test('without a clip there is a hint, not a crash', () => { const s = source({ clip: null }); s.Play(); assert.match(logs[0].text, /'radio' has no clip/); s.PlayOneShot(null); assert.equal(logs.length, 2); });
test('changing the scene ends sounds, except on objects that stay', () => { const s = source({ loop: true }), t = source({ loop: true }); s.Play(); t.Play(); EngineObject.DontDestroyOnLoad(t.gameObject); const r = project.add('next.scene', JSON.stringify({ settings: {}, objects: [] })); engine.change(r.id); run(0.1); assert.deepEqual(engine.part(AudioSystem).voices.map(v => v.source), [t]); });

// --- where sounds come from ------------------------------------------------------------------------

test('far away is quieter, and things to the right are on the right', () => {
  const ear = new GameObject('ear').AddComponent(AudioListener)!, a = engine.part(AudioSystem), s = source({ spatialBlend: 1, minDistance: 2, maxDistance: 50 }); s.Play(); const at = (x: number, y: number, z: number) => { s.transform.position = new Vector3(x, y, z); return a.place(a.voices[0]); };
  about(at(0, 0, 1).gain, 1); about(at(0, 0, 4).gain, 0.5, 1e-3); assert.ok(at(0, 0, 40).gain < 0.06); assert.equal(at(0, 0, 500).gain, 0); assert.ok(at(10, 0, 0).pan > 0.5); assert.ok(at(-10, 0, 0).pan < -0.5); about(at(0, 0, 10).pan, 0); ear.transform.rotation = Quaternion.Euler(0, 180, 0); assert.ok(at(10, 0, 0).pan < -0.5); assert.ok(Math.abs(at(0.01, 0, 0).pan) < 0.2, 'inside the head');
  s.rolloffMode = 1; about(at(0, 0, 26).gain, 0.5, 1e-3); s.spatialBlend = 0; s.volume = 0.4; const p = at(500, 0, 0); about(p.gain, 0.4); about(p.pan, 0); s.mute = true; assert.equal(at(0, 0, 0).gain, 0);
});
test('without a listener, the camera hears', () => { const c = new GameObject('cam').AddComponent(Camera)!; c.transform.position = new Vector3(100, 0, 0); const s = source({ spatialBlend: 1, minDistance: 1 }); s.Play(); const a = engine.part(AudioSystem); s.transform.position = new Vector3(100, 0, 1); about(a.place(a.voices[0]).gain, 1); });
