// A small game that notes down what the keyboard, the mouse and the sound system do.
import { ready } from '../../src/wasm';
import { Color, Rect, Vector2, Vector3 } from '../../src/math/index';
import { Engine, GameObject, MonoBehaviour, Project } from '../../src/core/index';
import { Cursor, Input, InputSystem, KeyCode } from '../../src/input/index';
import { Camera, ParticleSystem, QualitySettings, Screen } from '../../src/render/index';
import { AudioClip, AudioSource, AudioSystem } from '../../src/audio/index';
import { Button, GUI, GUIContent, GUIStyle, Image, Text } from '../../src/ui/index';
import { Stage } from '../../src/player/stage';

document.body.style.cssText = 'margin:0;height:100vh;overflow:hidden;background:#222';
QualitySettings.SetQualityLevel(0); // the picture doesn't matter here, so it can be quick
let stage: Stage, probe: Probe, errors: string[] = [];
const NAMES = Object.entries(KeyCode);
class Probe extends MonoBehaviour {
  frames = 0; down: string[] = []; up: string[] = []; looked = [0, 0]; scrolled = 0; clicks = 0; buttons = 0; text = ''; at: number[] = []; slider = 0.5; on = false; scroll = new Vector2(); show = false; bare = false;
  Update() {
    this.frames++; for (const [n, k] of NAMES) { if (Input.GetKeyDown(k)) this.down.push(n); if (Input.GetKeyUp(k)) this.up.push(n); }
    this.looked[0] += Input.GetAxis('Mouse X'); this.looked[1] += Input.GetAxis('Mouse Y'); this.scrolled += Input.mouseScrollDelta.y; if (Input.GetMouseButtonDown(0)) this.at = [Input.mousePosition.x, Input.mousePosition.y];
  }
  OnGUI() {
    if (this.bare) return; if (this.show) { gallery(this); return; }
    if (GUI.Button(new Rect(20, 20, 120, 40), 'Press')) this.clicks++; this.text = GUI.TextField(new Rect(20, 80, 200, 30), this.text, 20);
  }
}
const quiet = (hold: number) => { const c = AudioClip.Create('tone', 44100 * hold, 1, 44100); c.SetData(Float32Array.from({ length: 44100 * hold }, (_, i) => Math.sin(i / 20) * 0.5), 0); return c; };
const element = <T extends Image | Text | Button>(cls: new () => T, anchor: number, set: Partial<T>) => Object.assign(new GameObject(cls.name).AddComponent(cls)!, { anchor }, set) as T;
/** The colour of one pixel of the UI, or of everything together. */
const pixel = (x: number, y: number) => [...stage.overlay.getContext('2d')!.getImageData(Math.round(x * devicePixelRatio), Math.round(y * devicePixelRatio), 1, 1).data];

/** What the browser said about the mouse, for when a test fails on a computer that isn't at hand. */
const heard: string[] = []; let same = '', times = 0;
for (const n of ['mousemove', 'mousedown', 'mouseup', 'pointerlockchange', 'pointerlockerror', 'blur', 'focus']) window.addEventListener(n, e => {
  const m = e as MouseEvent, text = `${n}${'clientX' in e ? ` ${m.clientX},${m.clientY} by ${m.movementX},${m.movementY}` : ''}${document.pointerLockElement ? ' captured' : ''}`; if (text === same) { heard[heard.length - 1] = `${heard[heard.length - 1].split(' (')[0]} (${++times} times)`; return; } same = text; times = 1; heard.push(`${Math.round(performance.now())} ${text}`);
}, true);

const tests: Record<string, (...a: never[]) => unknown> = {
  heard: () => heard.slice(-40),
  start(whole = true) {
    stage?.remove(); errors = []; const engine = new Engine(new Project()); engine.on('log', l => { if (l.level !== 'log') errors.push(l.text); }); engine.play(); const cam = new GameObject('Main Camera').AddComponent(Camera)!; cam.tag = 'MainCamera'; cam.clearFlags = 2; cam.backgroundColor = Color.black;
    probe = new GameObject('probe').AddComponent(Probe)!; stage = new Stage(document.body, engine, { whole }); stage.run();
  },
  state: () => ({ ...probe, _go: undefined, _on: undefined, held: NAMES.filter(([, k]) => Input.GetKey(k)).map(([n]) => n), lock: Cursor.lockState, refused: InputSystem.now.refused, locked: document.pointerLockElement === stage.root, cursor: stage.root.style.cursor, hint: stage.hint, size: [Screen.width, Screen.height], errors }),
  capture() { Cursor.lockState = 1; }, letGo() { Cursor.lockState = 0; }, lose() { document.exitPointerLock(); }, blur() { window.dispatchEvent(new Event('blur')); },
  sound() { const s = new GameObject('radio').AddComponent(AudioSource)!; s.clip = quiet(2); s.loop = true; s.Play(); (window as never as { radio: AudioSource }).radio = s; return { context: AudioSystem.context !== null, playing: s.isPlaying }; },
  async listen() { const c = AudioSystem.context; if (!c) return { state: 'none', level: 0 }; const a = c.createAnalyser(); (AudioSystem as never as { out: GainNode }).out.connect(a); await new Promise(r => setTimeout(r, 200)); const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return { state: c.state, level: Math.max(...d.map(Math.abs)), time: (window as never as { radio: AudioSource }).radio.time }; },
  corners() { probe.bare = true; element(Image, 2, { color: Color.red, size: new Vector2(50, 30), position: new Vector2(-10, -10) }); element(Image, 6, { color: Color.green, size: new Vector2(50, 30), position: new Vector2(10, 10) }); },
  corner() { const k = Math.min(innerWidth / 1280, innerHeight / 720); return { right: pixel(innerWidth - 35 * k, 25 * k), left: pixel(35 * k, innerHeight - 25 * k), edge: pixel(innerWidth - 4 * k, 25 * k), canvas: [stage.overlay.width, stage.overlay.height, stage.canvas.width, stage.canvas.height] }; },
  button() { probe.bare = true; const b = element(Button, 4, { size: new Vector2(200, 80), text: 'Go' }); b.onClick.AddListener(() => { probe.buttons++; Cursor.lockState = 1; }); },
  particles() { probe.bare = true; const p = new GameObject('sparks').AddComponent(ParticleSystem)!; Object.assign(p, { startColor: new Color(1, 0.2, 0.1, 1), endColor: Color.white, startSize: 1, startSpeed: 0, shape: 2, radius: 0.4, rateOverTime: 0, burstCount: 40, looping: false, startLifetime: 100 }); p.transform.position = new Vector3(0, 0, 3); },
  middle() { stage.draw(); const gl = stage.painter.gpu.gl, d = new Uint8Array(4); gl.readPixels(stage.canvas.width >> 1, stage.canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return [...d]; },
  gallery() { probe.show = true; const c = Camera.main!; c.backgroundColor = new Color(0.25, 0.42, 0.55); element(Text, 1, { text: 'Text on the screen', fontSize: 40, shadow: true, position: new Vector2(0, -20), size: new Vector2(600, 60), alignment: 4 }); element(Button, 8, { position: new Vector2(-20, 20), text: 'A button' }); element(Image, 6, { position: new Vector2(20, 20), size: new Vector2(300, 24), color: new Color(0.1, 0.1, 0.1, 0.7) }); element(Image, 6, { position: new Vector2(23, 23), size: new Vector2(294, 18), color: new Color(0.85, 0.2, 0.2), fillAmount: 0.6 }); },
};
function gallery(p: Probe) {
  GUI.Box(new Rect(20, 20, 330, 420), 'GUI.Box'); GUI.Label(new Rect(40, 50, 290, 22), 'A label with <b>bold</b>, <i>italic</i> and <color=#ffcc44>colour</color>'); GUI.Button(new Rect(40, 80, 140, 30), 'Button'); GUI.enabled = false; GUI.Button(new Rect(190, 80, 140, 30), 'Switched off'); GUI.enabled = true;
  p.on = GUI.Toggle(new Rect(40, 120, 140, 24), p.on, ' Toggle'); GUI.Toggle(new Rect(190, 120, 140, 24), true, ' On'); p.slider = GUI.HorizontalSlider(new Rect(40, 155, 290, 20), p.slider, 0, 1); p.text = GUI.TextField(new Rect(40, 185, 290, 28), p.text, 30); GUI.PasswordField(new Rect(40, 220, 290, 28), 'secret', '*'); GUI.Toolbar(new Rect(40, 256, 290, 28), 1, ['One', 'Two', 'Three']);
  p.scroll = GUI.BeginScrollView(new Rect(40, 292, 290, 100), p.scroll, new Rect(0, 0, 260, 300)); for (let i = 0; i < 10; i++) GUI.Button(new Rect(4, i * 30 + 2, 250, 26), new GUIContent('Row ' + i, 'This is row ' + i)); GUI.EndScrollView(); GUI.Label(new Rect(40, 400, 290, 24), GUI.tooltip);
  const s = new GUIStyle(GUI.skin.label); s.fontSize = 30; s.alignment = 4; s.fontStyle = 1; GUI.color = new Color(1, 0.8, 0.3); GUI.Label(new Rect(380, 120, 300, 60), 'Own style', s);
}
(window as never as { run: unknown }).run = async (name: string, ...a: never[]) => { await ready; return await tests[name](...a) ?? null; };
